import type { Address } from "ox/Address";
import { fromNumber } from "ox/Hex";
import { ChainJsonRpcResponseError, ChainJsonRpcUnavailableError } from "../../../chainJsonRpc/errors.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import type { CoreMutationQueue } from "../../../persistence/mutationQueue.js";
import type { CoreTime } from "../../../time.js";
import {
  type Eip155PendingTransactionRecord,
  type TransactionRecord,
  transactionWrites,
} from "../../../transactions/persistence.js";
import type { TransactionsChanged } from "../../../transactions/Transactions.js";
import type { TransactionId } from "../../../transactions/types.js";
import type { Eip155Rpc, Eip155TransactionReceipt } from "../rpc.js";
import { calculateEip155ReceiptFeePaid } from "./fees.js";
import type { BroadcastOutcome, SignedTransaction, TerminalTransactionState } from "./types.js";

const INITIAL_CHECK_DELAY_MS = 3_000;
const BLOCK_HEIGHT_POLL_INTERVAL_MS = 20_000;
const DROP_AFTER_NONCE_CONSUMED_CHECKS = 4;

type TrackedTransaction = {
  readonly record: Eip155PendingTransactionRecord;
  lastInspectedBlock?: bigint;
  lastCountedBlock?: bigint;
  nonceConsumedChecks: number;
  needsStartupRecovery: boolean;
};

type PendingNonceGroup = [TrackedTransaction, ...TrackedTransaction[]];

type IncludedTerminalState = Extract<TerminalTransactionState, { status: "confirmed" | "failed" }>;

type NonceGroupInspection =
  | Readonly<{ transactionId: TransactionId; includedState: IncludedTerminalState }>
  | Readonly<{ nextNonce: bigint }>;

type TerminalGroupOutcome =
  | Readonly<{ type: "included"; winner: Eip155PendingTransactionRecord; state: IncludedTerminalState }>
  | Readonly<{ type: "dropped" }>;

type TransactionMonitorOptions = Readonly<{
  eip155Rpc: Eip155Rpc;
  broadcast(signed: SignedTransaction): Promise<BroadcastOutcome>;
  mutations: CoreMutationQueue;
  time: CoreTime;
  publishChanged(change: TransactionsChanged): void;
}>;

const isRpcReadFailure = (error: unknown): boolean =>
  error instanceof ChainJsonRpcResponseError || error instanceof ChainJsonRpcUnavailableError;

export class TransactionMonitor {
  readonly #eip155Rpc: Eip155Rpc;
  readonly #broadcast: TransactionMonitorOptions["broadcast"];
  readonly #mutations: CoreMutationQueue;
  readonly #time: CoreTime;
  readonly #publishChanged: (change: TransactionsChanged) => void;
  readonly #pending = new Map<TransactionId, TrackedTransaction>();
  readonly #checkingChains = new Set<ChainRef>();
  readonly #recoveringGroups = new Set<string>();

  #cancelTimer: (() => void) | undefined;
  #nextCheckAt: number | undefined;

  constructor(options: TransactionMonitorOptions) {
    this.#eip155Rpc = options.eip155Rpc;
    this.#broadcast = options.broadcast;
    this.#mutations = options.mutations;
    this.#time = options.time;
    this.#publishChanged = options.publishChanged;
  }

  restore(records: readonly Eip155PendingTransactionRecord[]): void {
    for (const record of records) {
      this.#pending.set(record.transactionId, { record, nonceConsumedChecks: 0, needsStartupRecovery: true });
    }

    this.#cancelScheduledInspection();
    this.#schedule(0);
  }

  reset(): void {
    this.#cancelScheduledInspection();
    this.#pending.clear();
  }

  track(record: Eip155PendingTransactionRecord): void {
    const existing = this.#pending.get(record.transactionId);
    this.#pending.set(record.transactionId, {
      record,
      nonceConsumedChecks: existing?.nonceConsumedChecks ?? 0,
      needsStartupRecovery: existing?.needsStartupRecovery ?? false,
    });
    this.#schedule(BLOCK_HEIGHT_POLL_INTERVAL_MS);
  }

  scheduleCheck(): void {
    if (this.#pending.size === 0) return;
    this.#scheduleSooner(INITIAL_CHECK_DELAY_MS);
  }

  untrack(transactionId: TransactionId): void {
    this.#pending.delete(transactionId);
    if (this.#pending.size === 0) this.#cancelScheduledInspection();
  }

  inspectChain(chainRef: ChainRef): void {
    if (!this.#checkingChains.has(chainRef)) void this.#inspectChain(chainRef);
  }

  #schedule(delayMs: number): void {
    if (this.#pending.size === 0 || this.#cancelTimer) return;

    this.#nextCheckAt = this.#time.now() + delayMs;
    this.#cancelTimer = this.#time.schedule(delayMs, () => {
      this.#cancelTimer = undefined;
      this.#nextCheckAt = undefined;
      this.#checkPendingChains();
      this.#schedule(BLOCK_HEIGHT_POLL_INTERVAL_MS);
    });
  }

  #scheduleSooner(delayMs: number): void {
    const targetAt = this.#time.now() + delayMs;
    if (this.#cancelTimer && this.#nextCheckAt !== undefined && this.#nextCheckAt <= targetAt) return;
    this.#cancelScheduledInspection();
    this.#schedule(delayMs);
  }

  #cancelScheduledInspection(): void {
    this.#cancelTimer?.();
    this.#cancelTimer = undefined;
    this.#nextCheckAt = undefined;
  }

  #checkPendingChains(): void {
    const chains = new Set<ChainRef>();
    for (const { record } of this.#pending.values()) chains.add(record.chainRef);
    for (const chainRef of chains) {
      if (!this.#checkingChains.has(chainRef)) void this.#inspectChain(chainRef);
    }
  }

  #pendingGroups(chainRef: ChainRef): Map<string, PendingNonceGroup> {
    const groups = new Map<string, PendingNonceGroup>();
    for (const tracked of this.#pending.values()) {
      if (tracked.record.chainRef !== chainRef) continue;

      const { from, nonce } = tracked.record.transaction;
      const key = `${chainRef}/${from}/${BigInt(nonce)}`;
      const group = groups.get(key);
      if (group) group.push(tracked);
      else groups.set(key, [tracked]);
    }
    return groups;
  }

  async #inspectChain(chainRef: ChainRef): Promise<void> {
    this.#checkingChains.add(chainRef);
    try {
      const blockNumber = await this.#eip155Rpc.getBlockNumber(chainRef);
      const recoveryGroups = new Map<string, PendingNonceGroup>();
      const nextNonceRequests = new Map<Address, Promise<bigint>>();

      for (const [key, group] of this.#pendingGroups(chainRef)) {
        const needsRecovery = group.some(({ needsStartupRecovery }) => needsStartupRecovery);
        const recoveryDue = needsRecovery && !this.#recoveringGroups.has(key);
        if (!recoveryDue && group.every(({ lastInspectedBlock }) => lastInspectedBlock === blockNumber)) continue;

        try {
          const inspection = await this.#inspectNonceGroup(chainRef, group, blockNumber, nextNonceRequests);
          if (!inspection) continue;
          const outcome = this.#applyInspection(group, blockNumber, inspection);
          // Commit this group's receipt before waiting on an unrelated transaction's RPC.
          if (outcome) await this.#commitTerminalRecords(key, group, outcome);
          else if (group.some(({ needsStartupRecovery }) => needsStartupRecovery)) recoveryGroups.set(key, group);
        } catch (error) {
          if (!isRpcReadFailure(error)) throw error;
        }
      }

      for (const [key, group] of recoveryGroups) {
        void this.#recoverNonceGroup(chainRef, key, group);
      }
    } catch (error) {
      if (!isRpcReadFailure(error)) {
        console.error("[arx:transactions] Failed to inspect pending transactions", chainRef, error);
      }
    } finally {
      this.#checkingChains.delete(chainRef);
    }
  }

  async #inspectNonceGroup(
    chainRef: ChainRef,
    group: PendingNonceGroup,
    blockNumber: bigint,
    nextNonceRequests: Map<Address, Promise<bigint>>,
  ): Promise<NonceGroupInspection | undefined> {
    let hasUnreadReceipt = false;
    for (const { record } of group) {
      const { hash } = record;

      try {
        const receipt = await this.#eip155Rpc.getTransactionReceipt({ chainRef, hash });
        if (receipt === undefined) continue;

        const includedState = stateFromReceipt(chainRef, receipt);
        if (includedState) return { transactionId: record.transactionId, includedState };
      } catch (error) {
        if (!isRpcReadFailure(error)) {
          console.error("[arx:transactions] Failed to read transaction receipt", chainRef, hash, error);
        }
      }
      hasUnreadReceipt = true;
    }
    // A consumed nonce can only count towards dropping this group after every receipt lookup returned null.
    if (hasUnreadReceipt) return;

    const { from } = group[0].record.transaction;
    let nextNonceRequest = nextNonceRequests.get(from);
    if (nextNonceRequest === undefined) {
      nextNonceRequest = this.#eip155Rpc.getTransactionCount({ chainRef, address: from, block: blockNumber });
      nextNonceRequests.set(from, nextNonceRequest);
    }
    return { nextNonce: await nextNonceRequest };
  }

  #applyInspection(
    group: PendingNonceGroup,
    blockNumber: bigint,
    inspection: NonceGroupInspection,
  ): TerminalGroupOutcome | undefined {
    if ("includedState" in inspection) {
      const { includedState, transactionId } = inspection;
      let winner: Eip155PendingTransactionRecord | undefined;
      for (const tracked of group) {
        if (tracked.needsStartupRecovery) {
          tracked.needsStartupRecovery = false;
          // Allow another inspection at this height if the receipt cannot be persisted.
          delete tracked.lastInspectedBlock;
        }
        if (tracked.record.transactionId === transactionId) winner = tracked.record;
      }
      return winner ? { type: "included", winner, state: includedState } : undefined;
    }

    const nonceConsumed = inspection.nextNonce > BigInt(group[0].record.transaction.nonce);
    let dropped = false;
    for (const tracked of group) {
      if (nonceConsumed) {
        tracked.needsStartupRecovery = false;
        if (
          tracked.nonceConsumedChecks < DROP_AFTER_NONCE_CONSUMED_CHECKS &&
          (tracked.lastCountedBlock === undefined || blockNumber > tracked.lastCountedBlock)
        ) {
          tracked.nonceConsumedChecks++;
          tracked.lastCountedBlock = blockNumber;
        }
        if (tracked.nonceConsumedChecks >= DROP_AFTER_NONCE_CONSUMED_CHECKS) {
          dropped = true;
          continue;
        }
      }
      tracked.lastInspectedBlock = blockNumber;
    }
    return dropped ? { type: "dropped" } : undefined;
  }

  async #recoverNonceGroup(chainRef: ChainRef, key: string, group: PendingNonceGroup): Promise<void> {
    if (this.#recoveringGroups.has(key)) return;

    this.#recoveringGroups.add(key);
    try {
      const candidate = this.#findRecoveryCandidate(group);
      if (!samePendingGroup(group, this.#pendingGroups(chainRef).get(key))) return;
      if (!candidate?.needsStartupRecovery) {
        for (const tracked of group) tracked.needsStartupRecovery = false;
        return;
      }

      const { record } = candidate;
      const { hash } = record;
      const transactionOnNode = await this.#eip155Rpc.getTransactionByHash({ chainRef, hash });
      if (!candidate.needsStartupRecovery || !samePendingGroup(group, this.#pendingGroups(chainRef).get(key))) return;

      for (const tracked of group) tracked.needsStartupRecovery = false;
      if (transactionOnNode !== undefined) return;

      const { namespace, transaction, recovery } = record;
      const outcome = await this.#broadcast({ namespace, chainRef, hash, transaction, recovery });
      if (outcome.status === "rejected") {
        console.warn("[arx:transactions] Startup broadcast rejected", {
          chainRef,
          transactionId: record.transactionId,
          code: outcome.failure.code,
          message: outcome.failure.message,
        });
      }
    } catch (error) {
      if (!isRpcReadFailure(error)) {
        console.error("[arx:transactions] Startup recovery failed", key, error);
      }
    } finally {
      this.#recoveringGroups.delete(key);
    }
  }

  #findRecoveryCandidate(group: PendingNonceGroup): TrackedTransaction | undefined {
    if (group.length === 1) return group[0];

    const replacedIds = new Set<TransactionId>();
    for (const { record } of group) {
      if (record.replacesTransactionId !== undefined) replacedIds.add(record.replacesTransactionId);
    }

    const candidates = group.filter(({ record }) => !replacedIds.has(record.transactionId));
    return candidates.length === 1 ? candidates[0] : undefined;
  }

  async #commitTerminalRecords(key: string, group: PendingNonceGroup, outcome: TerminalGroupOutcome): Promise<void> {
    return await this.#mutations.run(async (commit) => {
      const { chainRef } = group[0].record;
      const current = this.#pendingGroups(chainRef).get(key);
      if (!samePendingGroup(group, current)) return;

      const now = this.#time.now();
      const rootEntry = group.find(({ record }) => record.replacesTransactionId === undefined);
      const writes = [];
      const changedIds: TransactionId[] = [];

      if (rootEntry) {
        const { recovery: _recovery, ...rootTx } = rootEntry.record;
        const finalizedRoot = finalizeRootTransaction(rootTx, outcome, now);
        writes.push(transactionWrites.put(finalizedRoot));
        changedIds.push(finalizedRoot.transactionId);

        for (const { record } of group) {
          if (record.transactionId !== finalizedRoot.transactionId) {
            writes.push(transactionWrites.remove(record.transactionId));
          }
        }
      } else {
        for (const { record } of group) {
          const { recovery: _recovery, ...tx } = record;
          const state: TerminalTransactionState =
            outcome.type === "dropped"
              ? { status: "dropped" }
              : record.transactionId === outcome.winner.transactionId
                ? outcome.state
                : { status: "dropped" };
          writes.push(transactionWrites.put({ ...tx, state, updatedAt: now }));
          changedIds.push(record.transactionId);
        }
      }

      await commit(writes);

      for (const { record } of group) this.untrack(record.transactionId);
      this.#publishChanged({
        type: "transactionsChanged",
        transactionIds: changedIds,
        chainRefs: [chainRef],
      });
    });
  }
}

const samePendingGroup = (checked: PendingNonceGroup, current: PendingNonceGroup | undefined): boolean =>
  checked.length === current?.length && checked.every((tracked, index) => tracked === current[index]);

function finalizeRootTransaction(
  root: Omit<Eip155PendingTransactionRecord, "recovery">,
  outcome: TerminalGroupOutcome,
  now: number,
): TransactionRecord {
  if (outcome.type === "dropped") {
    return { ...root, state: { status: "dropped" }, updatedAt: now };
  }

  const { winner, state } = outcome;
  if (winner.replacementType === "cancel") {
    return {
      ...root,
      hash: winner.hash,
      state:
        state.status === "confirmed"
          ? { status: "cancelled", confirmation: state.confirmation }
          : { status: "dropped" },
      updatedAt: now,
    };
  }

  return {
    ...root,
    hash: winner.hash,
    transaction: winner.transaction,
    state,
    updatedAt: now,
  };
}

function stateFromReceipt(chainRef: ChainRef, receipt: Eip155TransactionReceipt): IncludedTerminalState | undefined {
  const { status, blockHash, blockNumber, transactionIndex, gasUsed, effectiveGasPrice, contractAddress } = receipt;
  if (status === undefined) return;

  const feePaid = calculateEip155ReceiptFeePaid(chainRef, receipt);
  const confirmation = {
    blockHash,
    blockNumber: fromNumber(blockNumber),
    transactionIndex: fromNumber(transactionIndex),
    gasUsed: fromNumber(gasUsed),
    ...(effectiveGasPrice === undefined ? {} : { effectiveGasPrice: fromNumber(effectiveGasPrice) }),
    ...(feePaid === undefined ? {} : { feePaid: feePaid.toString() }),
    ...(contractAddress === undefined ? {} : { contractAddress }),
  };
  return status === "success"
    ? { status: "confirmed", confirmation }
    : { status: "failed", failure: { type: "execution", inclusion: confirmation } };
}
