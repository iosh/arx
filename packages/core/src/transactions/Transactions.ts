import type { Accounts } from "../accounts/Accounts.js";
import { AccountNotFoundError } from "../accounts/errors.js";
import type { ChainRef } from "../networks/chainRef.js";
import { NetworkNotFoundError } from "../networks/errors.js";
import type { NetworksReader } from "../networks/types.js";
import type { CoreMutationQueue } from "../persistence/mutationQueue.js";
import type { CoreTime } from "../time.js";
import { TransactionNotFoundError, TransactionReplacementUnavailableError } from "./errors.js";
import type { TransactionsNamespaceAdapters } from "./namespaceAdapter.js";
import {
  type PendingTransactionRecord,
  type TransactionRecord,
  type TransactionsReader,
  transactionRecordToTransaction,
  transactionWrites,
} from "./persistence.js";
import type { PreparedTransaction, PrepareTransactionInput } from "./preparedTransaction.js";
import type {
  Transaction,
  TransactionId,
  TransactionPage,
  TransactionQuery,
  TransactionReplacementQuote,
  TransactionReplacementState,
  TransactionReplacementStatus,
  TransactionReplacementType,
  TransactionSubmission,
} from "./types.js";

export type TransactionsChanged = Readonly<{
  type: "transactionsChanged";
  transactionIds: readonly TransactionId[];
}>;

export type Transactions = Readonly<{
  prepare(input: PrepareTransactionInput): Promise<PreparedTransaction>;
  submit(prepared: PreparedTransaction): Promise<TransactionSubmission>;
  prepareReplacement(input: {
    transactionId: TransactionId;
    type: TransactionReplacementType;
  }): Promise<TransactionReplacementQuote>;
  getReplacementStatus(transactionId: TransactionId): Promise<TransactionReplacementStatus | null>;
  get(transactionId: TransactionId): Promise<Transaction | null>;
  list(query: TransactionQuery): Promise<TransactionPage>;
}>;

type TransactionsOptions = Readonly<{
  readers: Readonly<{
    transactions: Pick<TransactionsReader, "get" | "list" | "listPending">;
  }>;
  accounts: Pick<Accounts, "getAccount" | "getAddress">;
  networks: Pick<NetworksReader, "get">;
  mutations: CoreMutationQueue;
  time: Pick<CoreTime, "now">;
  adapters: TransactionsNamespaceAdapters;
  monitor: Readonly<{
    track(record: PendingTransactionRecord): void;
    untrack(transactionId: TransactionId): void;
    inspectChain?(chainRef: ChainRef): void;
  }>;
  publishChanged(change: TransactionsChanged): void;
}>;

export const createTransactions = (params: TransactionsOptions): Transactions => ({
  async prepare(input) {
    const adapter = params.adapters[input.namespace];
    if (!params.accounts.getAccount(input.accountId)) throw new AccountNotFoundError(input.accountId);
    if (!params.networks.get(input.chainRef)) throw new NetworkNotFoundError(input.chainRef);

    const { canonicalAddress } = params.accounts.getAddress({
      chainRef: input.chainRef,
      accountId: input.accountId,
    });
    return adapter.prepare({ request: input, from: canonicalAddress });
  },

  async prepareReplacement(input) {
    const { root, latest, pendingGroup } = await readReplaceableChain(params.readers.transactions, input.transactionId);

    const adapter = params.adapters[root.namespace];
    if (!params.accounts.getAccount(root.accountId)) throw new AccountNotFoundError(root.accountId);
    if (!params.networks.get(root.chainRef)) throw new NetworkNotFoundError(root.chainRef);

    // Speeding up while already cancelling accelerates the cancellation itself rather than restoring the original tx.
    const effectiveType: TransactionReplacementType =
      input.type === "speed-up" && latest.replacementType === "cancel" ? "cancel" : input.type;
    const baseTarget = effectiveType === "speed-up" ? root : latest;

    const quote = await adapter.prepareReplacement({
      target: baseTarget,
      type: effectiveType,
      pendingGroup,
    });

    if (quote.status === "insufficient_balance") return quote;

    return {
      status: "ready",
      prepared: {
        ...quote.prepared,
        initiator: { type: "wallet" },
        replacesTransactionId: latest.transactionId,
        replacementType: effectiveType,
        ...(effectiveType === "speed-up" && root.transfer !== undefined ? { transfer: root.transfer } : {}),
      },
      estimatedFee: quote.estimatedFee,
      feeReserve: quote.feeReserve,
    };
  },

  async submit(prepared) {
    const adapter = params.adapters[prepared.namespace];

    // Recheck before and after RPC-backed preparation because these prerequisites may change while it awaits.
    if (!params.accounts.getAccount(prepared.accountId)) throw new AccountNotFoundError(prepared.accountId);
    if (!params.networks.get(prepared.chainRef)) throw new NetworkNotFoundError(prepared.chainRef);
    const replacementChain =
      prepared.replacesTransactionId === undefined
        ? undefined
        : await readExactReplaceableTip(params.readers.transactions, prepared.replacesTransactionId);
    const replacement =
      prepared.replacesTransactionId === undefined || replacementChain === undefined
        ? undefined
        : {
            target: replacementChain.latest,
            type: prepared.replacementType,
          };

    const { record, signed } = await adapter.withSigningInput(
      prepared,
      (signingInput) =>
        params.mutations.run(async (commit) => {
          if (!params.accounts.getAccount(prepared.accountId)) throw new AccountNotFoundError(prepared.accountId);
          if (!params.networks.get(prepared.chainRef)) throw new NetworkNotFoundError(prepared.chainRef);
          if (replacement) {
            await readExactReplaceableTip(params.readers.transactions, replacement.target.transactionId);
          }

          const signed = await adapter.sign(signingInput);
          const now = params.time.now();
          const record: PendingTransactionRecord = {
            ...signed,
            transactionId: globalThis.crypto.randomUUID(),
            accountId: prepared.accountId,
            initiator: prepared.initiator,
            ...(replacement
              ? { replacesTransactionId: replacement.target.transactionId, replacementType: replacement.type }
              : {}),
            ...(prepared.transfer === undefined ? {} : { transfer: prepared.transfer }),
            state: { status: "pending" },
            createdAt: now,
            updatedAt: now,
          };

          await commit([transactionWrites.put(record)]);

          params.monitor.track(record);
          const changedIds =
            replacementChain && replacementChain.root.transactionId !== record.transactionId
              ? [record.transactionId, replacementChain.root.transactionId]
              : [record.transactionId];
          params.publishChanged({ type: "transactionsChanged", transactionIds: changedIds });
          return { record, signed };
        }),
      replacement,
    );

    const broadcast = await adapter.broadcast(signed);
    let transaction: Transaction = record;
    if (broadcast.status !== "accepted") {
      const { transactionId } = record;
      transaction = await params.mutations.run(async (commit) => {
        const current = await readTransaction(params.readers.transactions, transactionId);
        if (broadcast.status !== "rejected" || current.state.status !== "pending") return current;

        if (replacement) {
          // A rejected replacement does not add a separate failed entry; the original tx stays pending.
          await commit([transactionWrites.remove(transactionId)]);
          params.monitor.untrack(transactionId);
          const changedIds = replacementChain ? [transactionId, replacementChain.root.transactionId] : [transactionId];
          params.publishChanged({ type: "transactionsChanged", transactionIds: changedIds });
          return {
            ...current,
            state: { status: "failed", failure: broadcast.failure },
            updatedAt: params.time.now(),
          };
        }

        const failed: TransactionRecord = {
          ...current,
          state: { status: "failed", failure: broadcast.failure },
          updatedAt: params.time.now(),
        };

        await commit([transactionWrites.put(failed)]);

        params.monitor.untrack(transactionId);
        params.publishChanged({ type: "transactionsChanged", transactionIds: [transactionId] });
        return failed;
      });

      if (broadcast.status === "unknown") {
        params.monitor.inspectChain?.(prepared.chainRef);
      }
    }
    return adapter.createSubmission({ transaction, broadcast, signed });
  },

  async get(transactionId) {
    const tx = await params.readers.transactions.get(transactionId);
    if (!tx) return null;
    if (tx.replacesTransactionId !== undefined) return tx;

    const pending =
      tx.state.status === "pending"
        ? (await params.readers.transactions.listPending()).map(transactionRecordToTransaction)
        : undefined;
    return withReplacementResolution(params.readers.transactions, tx, pending);
  },

  async list(query) {
    const page = await params.readers.transactions.list(query);
    if (!query.excludeReplacements || page.transactions.length === 0) return page;

    const hasPending = page.transactions.some((tx) => tx.state.status === "pending");
    const pending = hasPending
      ? (await params.readers.transactions.listPending()).map(transactionRecordToTransaction)
      : undefined;

    const transactions = await Promise.all(
      page.transactions.map((tx) => withReplacementResolution(params.readers.transactions, tx, pending)),
    );
    return {
      transactions,
      ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
    };
  },

  async getReplacementStatus(transactionId) {
    const target = await params.readers.transactions.get(transactionId);
    if (target?.state.status !== "pending") return null;

    const root = await findRootTransaction(params.readers.transactions, target);
    const pending = (await params.readers.transactions.listPending()).map(transactionRecordToTransaction);
    const chain = await collectPendingChain(params.readers.transactions, root, pending);
    const latest = findLatestInChain(chain) ?? target;
    const state: TransactionReplacementState =
      latest.transactionId === root.transactionId
        ? "none"
        : latest.replacementType === "cancel"
          ? "cancelling"
          : "speeding-up";

    const capabilities = params.adapters[root.namespace].getReplacementCapabilities({
      target: latest,
      state,
      pending,
    });

    return {
      state,
      ...capabilities,
    };
  },
});

const readTransaction = async (
  reader: Pick<TransactionsReader, "get">,
  transactionId: TransactionId,
): Promise<Transaction> => {
  const transaction = await reader.get(transactionId);
  if (!transaction) throw new TransactionNotFoundError(transactionId);
  return transaction;
};

const findRootTransaction = async (
  reader: Pick<TransactionsReader, "get">,
  transaction: Transaction,
): Promise<Transaction> => {
  let current = transaction;
  const visited = new Set<TransactionId>([current.transactionId]);

  while (current.replacesTransactionId !== undefined && !visited.has(current.replacesTransactionId)) {
    visited.add(current.replacesTransactionId);
    const parent = await reader.get(current.replacesTransactionId);
    if (!parent) break;
    current = parent;
  }

  return current;
};

const collectPendingChain = async (
  reader: Pick<TransactionsReader, "get">,
  root: Transaction,
  pending: readonly Transaction[],
): Promise<Transaction[]> => {
  const byId = new Map(pending.map((tx) => [tx.transactionId, tx]));
  const chain: Transaction[] = [];

  for (const tx of pending) {
    let current: Transaction = tx;
    const visited = new Set<TransactionId>([current.transactionId]);
    while (current.transactionId !== root.transactionId && current.replacesTransactionId !== undefined) {
      if (visited.has(current.replacesTransactionId)) break;
      visited.add(current.replacesTransactionId);
      const parent = byId.get(current.replacesTransactionId) ?? (await reader.get(current.replacesTransactionId));
      if (!parent) break;
      current = parent;
    }
    if (current.transactionId === root.transactionId) chain.push(tx);
  }

  return chain;
};

/** Locate the leaf transaction in a replacement chain by topology rather than timestamps. */
const findLatestInChain = (chain: readonly Transaction[]): Transaction | undefined => {
  if (chain.length <= 1) return chain[0];

  const replacedIds = new Set<TransactionId>();
  for (const tx of chain) {
    if (tx.replacesTransactionId !== undefined) replacedIds.add(tx.replacesTransactionId);
  }

  const tips = chain.filter((tx) => !replacedIds.has(tx.transactionId));
  return tips.at(-1) ?? chain.at(-1);
};

const readReplaceableChain = async (
  reader: Pick<TransactionsReader, "get" | "listPending">,
  transactionId: TransactionId,
): Promise<{ root: Transaction; latest: Transaction; pendingGroup: readonly Transaction[] }> => {
  const target = await readTransaction(reader, transactionId);
  if (target.state.status !== "pending") {
    throw new TransactionReplacementUnavailableError({
      transactionId,
      status: target.state.status,
    });
  }

  const root = await findRootTransaction(reader, target);
  const pending = (await reader.listPending()).map(transactionRecordToTransaction);
  const pendingGroup = await collectPendingChain(reader, root, pending);
  const latest = findLatestInChain(pendingGroup) ?? target;

  return { root, latest, pendingGroup: pendingGroup.length > 0 ? pendingGroup : [target] };
};

const readExactReplaceableTip = async (
  reader: Pick<TransactionsReader, "get" | "listPending">,
  expectedTipId: TransactionId,
): Promise<{ root: Transaction; latest: Transaction; pendingGroup: readonly Transaction[] }> => {
  const chain = await readReplaceableChain(reader, expectedTipId);
  if (chain.latest.transactionId !== expectedTipId) {
    throw new TransactionReplacementUnavailableError({
      transactionId: expectedTipId,
      status: "pending",
      reason: "superseded",
    });
  }
  return chain;
};

const withReplacementResolution = async (
  reader: Pick<TransactionsReader, "get">,
  root: Transaction,
  pending: readonly Transaction[] | undefined,
): Promise<Transaction> => {
  if (root.state.status === "pending" && pending) {
    const chain = await collectPendingChain(reader, root, pending);
    const latest = findLatestInChain(chain);
    if (latest && latest.transactionId !== root.transactionId) {
      const status = latest.replacementType === "cancel" ? "cancelling" : "speeding-up";
      return {
        ...root,
        ...(latest.hash !== undefined ? { hash: latest.hash } : {}),
        resolution: { status },
      };
    }
    return root;
  }

  if (root.state.status === "replaced" && root.state.replacement.type === "local") {
    const winner = await reader.get(root.state.replacement.transactionId);
    if (!winner) return root;

    if (winner.state.status === "confirmed") {
      if (winner.replacementType === "cancel") {
        return {
          ...root,
          ...(winner.hash !== undefined ? { hash: winner.hash } : {}),
          resolution: {
            status: "cancelled",
            confirmation: winner.state.confirmation,
          },
          updatedAt: winner.updatedAt,
        };
      }
      return {
        ...root,
        ...(winner.hash !== undefined ? { hash: winner.hash } : {}),
        state: winner.state,
        updatedAt: winner.updatedAt,
      };
    }

    if (winner.state.status === "failed") {
      return {
        ...root,
        ...(winner.hash !== undefined ? { hash: winner.hash } : {}),
        state: winner.state,
        updatedAt: winner.updatedAt,
      };
    }
  }

  return root;
};
