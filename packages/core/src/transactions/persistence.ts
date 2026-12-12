import { pendingTransactionHash } from "../namespaces/eip155/transactions/transactionHash.js";
import type * as Eip155 from "../namespaces/eip155/transactions/types.js";
import { defineKeyedPersistenceType, type KeyedPersistenceType } from "../persistence/definition.js";
import type { Transaction, TransactionId, TransactionPage, TransactionQuery } from "./types.js";

export type {
  Transaction,
  TransactionCursor,
  TransactionId,
  TransactionPage,
  TransactionQuery,
  TransactionStatus,
} from "./types.js";

export type Eip155PendingTransactionRecord = Omit<Eip155.Transaction, "state"> &
  Readonly<{
    state: Extract<Eip155.TransactionState, Readonly<{ status: "pending" }>>;
    recovery: Eip155.TransactionRecovery;
  }>;

type Eip155TerminalTransactionRecord = Omit<Eip155.Transaction, "state"> &
  Readonly<{
    state: Exclude<Eip155.TransactionState, Readonly<{ status: "pending" }>>;
    recovery?: never;
  }>;

export type TransactionRecord = Eip155PendingTransactionRecord | Eip155TerminalTransactionRecord;

export type PendingTransactionRecord = Eip155PendingTransactionRecord;

export const isPendingTransactionRecord = (record: TransactionRecord): record is PendingTransactionRecord =>
  record.state.status === "pending";

export const transactionRecordToTransaction = (record: TransactionRecord): Transaction => {
  const hash = isPendingTransactionRecord(record) ? pendingTransactionHash(record) : record.hash;
  return {
    transactionId: record.transactionId,
    namespace: record.namespace,
    chainRef: record.chainRef,
    accountId: record.accountId,
    initiator: record.initiator,
    ...(record.replacesTransactionId === undefined ? {} : { replacesTransactionId: record.replacesTransactionId }),
    ...(record.replacementType === undefined ? {} : { replacementType: record.replacementType }),
    ...(hash === undefined ? {} : { hash }),
    transaction: record.transaction,
    ...(record.transfer === undefined ? {} : { transfer: record.transfer }),
    state: record.state,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
};

export interface TransactionsReader {
  get(transactionId: TransactionId): Promise<Transaction | null>;
  list(query: TransactionQuery): Promise<TransactionPage>;
  listPending(): Promise<readonly PendingTransactionRecord[]>;
}

export const transactionWrites: KeyedPersistenceType<"transaction", TransactionRecord, TransactionId> =
  defineKeyedPersistenceType<"transaction", TransactionRecord, TransactionId>("transaction");
