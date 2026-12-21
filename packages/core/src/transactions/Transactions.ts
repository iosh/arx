import type { Accounts } from "../accounts/Accounts.js";
import { AccountNotFoundError } from "../accounts/errors.js";
import type { Namespace } from "../namespaces/types.js";
import { assertChainNamespace, type ChainRef } from "../networks/chainRef.js";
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
import type { PreparedTransaction, PrepareTransactionInput, TransactionQuote } from "./preparedTransaction.js";
import { collectChainForRoot, findChainTip, getReplacementState, getRootTransactionId } from "./replacementChain.js";
import type {
  Transaction,
  TransactionId,
  TransactionPage,
  TransactionQuery,
  TransactionReplacementQuote,
  TransactionReplacementStatus,
  TransactionReplacementType,
  TransactionSubmission,
} from "./types.js";

export type TransactionsChanged = Readonly<{
  type: "transactionsChanged";
  transactionIds: readonly TransactionId[];
  chainRefs: readonly ChainRef[];
}>;

export type Transactions = Readonly<{
  prepare(input: PrepareTransactionInput): Promise<TransactionQuote>;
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
    scheduleCheck?(): void;
    inspectChain?(chainRef: ChainRef): void;
  }>;
  publishChanged(change: TransactionsChanged): void;
}>;

export const createTransactions = (params: TransactionsOptions): Transactions => {
  function requireNetwork(chainRef: ChainRef, expectedNamespace?: Namespace) {
    if (expectedNamespace !== undefined) assertChainNamespace(chainRef, expectedNamespace);
    const network = params.networks.get(chainRef);
    if (!network) throw new NetworkNotFoundError(chainRef);
    return network;
  }

  return {
    async prepare(input) {
      const adapter = params.adapters[input.namespace];
      if (!params.accounts.getAccount(input.accountId)) throw new AccountNotFoundError(input.accountId);
      requireNetwork(input.chainRef, input.namespace);

      const { canonicalAddress } = params.accounts.getAddress({
        chainRef: input.chainRef,
        accountId: input.accountId,
      });
      return adapter.prepare({ request: input, from: canonicalAddress });
    },

    async prepareReplacement(input) {
      const { root, latest, pendingGroup } = await readReplaceableChain(
        params.readers.transactions,
        input.transactionId,
      );

      const adapter = params.adapters[root.namespace];
      if (!params.accounts.getAccount(root.accountId)) throw new AccountNotFoundError(root.accountId);
      requireNetwork(root.chainRef, root.namespace);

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
      requireNetwork(prepared.chainRef, prepared.namespace);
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
            requireNetwork(prepared.chainRef, prepared.namespace);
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
              ...(replacement && replacementChain
                ? {
                    rootTransactionId: replacementChain.root.transactionId,
                    replacesTransactionId: replacement.target.transactionId,
                    replacementType: replacement.type,
                  }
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
            params.publishChanged({
              type: "transactionsChanged",
              transactionIds: changedIds,
              chainRefs: [prepared.chainRef],
            });
            return { record, signed };
          }),
        replacement,
      );

      const broadcast = await adapter.broadcast(signed);
      let transaction: Transaction = record;
      if (broadcast.status === "accepted") {
        params.monitor.scheduleCheck?.();
      } else {
        const { transactionId } = record;
        transaction = await params.mutations.run(async (commit) => {
          const current = await params.readers.transactions.get(transactionId);
          if (!current) {
            if (replacementChain) {
              const root = await params.readers.transactions.get(replacementChain.root.transactionId);
              if (root && root.hash === signed.hash) return root;
            }
            return record;
          }
          if (broadcast.status !== "rejected" || current.state.status !== "pending") return current;

          if (replacement) {
            const pending = await params.readers.transactions.listPending();
            const relinkedChildren: PendingTransactionRecord[] = [];

            for (const candidate of pending) {
              if (candidate.replacesTransactionId !== transactionId) continue;
              const { replacesTransactionId: _removed, ...rest } = candidate;
              relinkedChildren.push({
                ...rest,
                ...(current.replacesTransactionId !== undefined
                  ? { replacesTransactionId: current.replacesTransactionId }
                  : {}),
              });
            }

            await commit([transactionWrites.remove(transactionId), ...relinkedChildren.map(transactionWrites.put)]);

            for (const relinked of relinkedChildren) {
              params.monitor.track(relinked);
            }
            params.monitor.untrack(transactionId);

            if (replacementChain) {
              params.publishChanged({
                type: "transactionsChanged",
                transactionIds: [replacementChain.root.transactionId],
                chainRefs: [prepared.chainRef],
              });
            }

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
          params.publishChanged({
            type: "transactionsChanged",
            transactionIds: [transactionId],
            chainRefs: [prepared.chainRef],
          });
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
      if (!tx || tx.replacesTransactionId !== undefined || tx.state.status !== "pending") return tx;

      const pending = (await params.readers.transactions.listPending()).map(transactionRecordToTransaction);
      return withPendingReplacement(tx, groupPendingByRoot(pending));
    },

    async list(query) {
      const page = await params.readers.transactions.list(query);
      if (!query.excludeReplacements || page.transactions.length === 0) return page;

      const hasPending = page.transactions.some((tx) => tx.state.status === "pending");
      if (!hasPending) return page;

      const pending = (await params.readers.transactions.listPending()).map(transactionRecordToTransaction);
      const pendingByRoot = groupPendingByRoot(pending);

      return {
        transactions: page.transactions.map((tx) => withPendingReplacement(tx, pendingByRoot)),
        ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
      };
    },

    async getReplacementStatus(transactionId) {
      const target = await params.readers.transactions.get(transactionId);
      if (target?.state.status !== "pending") return null;

      const rootId = getRootTransactionId(target);
      const pending = (await params.readers.transactions.listPending()).map(transactionRecordToTransaction);
      const chain = collectChainForRoot(rootId, pending);
      const latest = findChainTip(chain) ?? target;
      const state = getReplacementState(rootId, latest);

      return params.adapters[target.namespace].getReplacementCapabilities({
        target: latest,
        state,
        pending,
      });
    },
  };
};

const readTransaction = async (
  reader: Pick<TransactionsReader, "get">,
  transactionId: TransactionId,
): Promise<Transaction> => {
  const transaction = await reader.get(transactionId);
  if (!transaction) throw new TransactionNotFoundError(transactionId);
  return transaction;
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

  const rootId = getRootTransactionId(target);
  const root = rootId === target.transactionId ? target : ((await reader.get(rootId)) ?? target);
  const pending = (await reader.listPending()).map(transactionRecordToTransaction);
  const pendingGroup = collectChainForRoot(root.transactionId, pending);
  const latest = findChainTip(pendingGroup) ?? target;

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

const groupPendingByRoot = (pending: readonly Transaction[]): Map<TransactionId, Transaction[]> => {
  const grouped = new Map<TransactionId, Transaction[]>();
  for (const tx of pending) {
    const rootId = getRootTransactionId(tx);
    const list = grouped.get(rootId);
    if (list) list.push(tx);
    else grouped.set(rootId, [tx]);
  }
  return grouped;
};

const withPendingReplacement = (
  root: Transaction,
  pendingByRoot: ReadonlyMap<TransactionId, readonly Transaction[]>,
): Transaction => {
  if (root.state.status !== "pending") return root;

  const chain = pendingByRoot.get(root.transactionId);
  if (!chain || chain.length <= 1) return root;

  const latest = findChainTip(chain);
  if (!latest || latest.transactionId === root.transactionId) return root;

  const pendingReplacement = latest.replacementType === "cancel" ? "cancelling" : "speeding-up";
  return {
    ...root,
    hash: latest.hash,
    pendingReplacement,
  };
};
