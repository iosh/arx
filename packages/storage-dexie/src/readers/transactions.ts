import {
  isPendingTransactionRecord,
  type TransactionCursor,
  type TransactionQuery,
  type TransactionRecord,
  type TransactionsReader,
  transactionRecordToTransaction,
} from "@arx/core/persistence";
import type { Collection } from "dexie";
import type { DexiePersistenceContext } from "../database.js";
import type { TransactionRow } from "../rows.js";

const GLOBAL_HISTORY_INDEX = "[createdAt+transactionId]";
const CHAIN_HISTORY_INDEX = "[chainRef+createdAt+transactionId]";
const ACCOUNT_HISTORY_INDEX = "[accountId+createdAt+transactionId]";
const ASSET_HISTORY_INDEX = "[transfer.assetId+createdAt+transactionId]";
const EARLIEST_TIMESTAMP = Number.MIN_SAFE_INTEGER;
const LATEST_TIMESTAMP = Number.MAX_SAFE_INTEGER;
const FIRST_TRANSACTION_ID = "";
const LAST_TRANSACTION_ID = "\uffff";

const queryByIndex = (
  context: DexiePersistenceContext,
  { index, key, cursor }: { index: string; key: string; cursor?: TransactionCursor | undefined },
): Collection<TransactionRow, string> => {
  const lower = [key, EARLIEST_TIMESTAMP, FIRST_TRANSACTION_ID];
  const upper = cursor ? [key, cursor.createdAt, cursor.transactionId] : [key, LATEST_TIMESTAMP, LAST_TRANSACTION_ID];
  return context.db.transactions.where(index).between(lower, upper, true, !cursor).reverse();
};

const historyCollection = (
  context: DexiePersistenceContext,
  query: TransactionQuery,
): Collection<TransactionRow, string> => {
  const cursor = query.cursor;

  if (query.assetId !== undefined) {
    return queryByIndex(context, { index: ASSET_HISTORY_INDEX, key: query.assetId, cursor });
  }

  if (query.chainRef !== undefined) {
    return queryByIndex(context, { index: CHAIN_HISTORY_INDEX, key: query.chainRef, cursor });
  }

  if (query.accountId !== undefined) {
    return queryByIndex(context, { index: ACCOUNT_HISTORY_INDEX, key: query.accountId, cursor });
  }

  if (cursor) {
    return context.db.transactions
      .where(GLOBAL_HISTORY_INDEX)
      .below([cursor.createdAt, cursor.transactionId])
      .reverse();
  }

  return context.db.transactions.orderBy(GLOBAL_HISTORY_INDEX).reverse();
};

const toCursor = (record: TransactionRecord): TransactionCursor => ({
  createdAt: record.createdAt,
  transactionId: record.transactionId,
});

export const createTransactionsReader = (context: DexiePersistenceContext): TransactionsReader => ({
  get(transactionId) {
    return context.read(async () => {
      await context.ready;
      const record = await context.db.transactions.get(transactionId);
      return record ? transactionRecordToTransaction(record) : null;
    });
  },

  list(query) {
    return context.read(async () => {
      await context.ready;
      if (query.limit <= 0) return { transactions: [] };

      let collection = historyCollection(context, query);

      if (query.assetId !== undefined && query.chainRef !== undefined) {
        collection = collection.filter((record) => record.chainRef === query.chainRef);
      }
      if ((query.assetId !== undefined || query.chainRef !== undefined) && query.accountId !== undefined) {
        collection = collection.filter((record) => record.accountId === query.accountId);
      }
      if (query.statuses !== undefined) {
        const statuses = new Set(query.statuses);
        collection = collection.filter((record) => statuses.has(record.state.status));
      }
      if (query.excludeReplacements) {
        collection = collection.filter((record) => record.replacesTransactionId === undefined);
      }

      const candidates = await collection.limit(query.limit + 1).toArray();
      const records = candidates.slice(0, query.limit);

      if (candidates.length <= query.limit) {
        return { transactions: records.map(transactionRecordToTransaction) };
      }

      return {
        transactions: records.map(transactionRecordToTransaction),
        nextCursor: toCursor(records.at(-1) as TransactionRecord),
      };
    });
  },

  listPending() {
    return context.read(async () => {
      await context.ready;
      const records = await context.db.transactions.where("state.status").equals("pending").toArray();
      return records.filter(isPendingTransactionRecord);
    });
  },
});
