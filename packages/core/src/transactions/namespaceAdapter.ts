import type { Namespace } from "../namespaces/types.js";
import type { PreparedTransaction, PrepareTransactionInput, TransactionQuote } from "./preparedTransaction.js";
import type { TransferBalanceShortfall } from "./transfer.js";
import type {
  SignedTransaction,
  Transaction,
  TransactionBroadcastOutcome,
  TransactionReplacementState,
  TransactionReplacementType,
  TransactionSigningInput,
  TransactionSubmission,
} from "./types.js";

export type PreparedReplacementPayload =
  | Readonly<{
      status: "ready";
      prepared: Omit<PreparedTransaction, "initiator" | "replacesTransactionId" | "replacementType">;
      estimatedFee: string;
      feeReserve: string;
    }>
  | Readonly<{
      status: "insufficient_balance";
      estimatedFee: string;
      feeReserve: string;
      shortfall: TransferBalanceShortfall;
    }>;

export type ReplacementCapabilities = Readonly<{
  pendingAheadCount: number;
  canSpeedUp: boolean;
  canCancel: boolean;
}>;

export type TransactionsNamespaceAdapter = Readonly<{
  namespace: Namespace;
  prepare(input: { request: PrepareTransactionInput; from: string }): Promise<TransactionQuote>;
  /** Adapters without replacement support must reject explicitly instead of returning an unchanged transaction. */
  prepareReplacement(input: {
    target: Transaction;
    type: TransactionReplacementType;
    pendingGroup: readonly Transaction[];
  }): Promise<PreparedReplacementPayload>;
  getReplacementCapabilities(input: {
    target: Transaction;
    state: TransactionReplacementState;
    pending: readonly Transaction[];
  }): ReplacementCapabilities;
  withSigningInput<T>(
    prepared: PreparedTransaction,
    use: (input: TransactionSigningInput) => Promise<T>,
    replacement?: Readonly<{ target: Transaction; type: TransactionReplacementType }>,
  ): Promise<T>;
  sign(input: TransactionSigningInput): Promise<SignedTransaction>;
  broadcast(signed: SignedTransaction): Promise<TransactionBroadcastOutcome>;
  createSubmission(input: {
    transaction: Transaction;
    broadcast: TransactionBroadcastOutcome;
    signed: SignedTransaction;
  }): TransactionSubmission;
}>;

export type TransactionsNamespaceAdapters = Readonly<Record<Namespace, TransactionsNamespaceAdapter>>;
