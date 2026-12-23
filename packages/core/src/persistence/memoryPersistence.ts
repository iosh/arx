import type { AccountGroupId } from "../accounts/accountGroupId.js";
import type { AccountGroupRecord, AccountSelectionRecord } from "../accounts/persistence.js";
import type { TokenRecord } from "../assets/persistence.js";
import type { DappNetworkSelectionRecord } from "../dappConnections/persistence.js";
import type { KeySource, KeySourceId } from "../keyring/types.js";
import type { ChainRef } from "../networks/chainRef.js";
import type { CustomNetworkRecord, NetworkRpcOverrideRecord } from "../networks/persistence.js";
import type { PermissionRecord } from "../permissions/persistence.js";
import type { DappScope } from "../permissions/scope.js";
import type { SettingKey, SettingRecord, SettingRecordFor } from "../settings/persistence.js";
import {
  isPendingTransactionRecord,
  type PendingTransactionRecord,
  type TransactionRecord,
  transactionRecordToTransaction,
} from "../transactions/persistence.js";
import type { TransactionCursor, TransactionId, TransactionQuery } from "../transactions/types.js";
import type { EncryptedVaultRecord } from "../vault/persistence.js";
import type { CorePersistence } from "./corePersistence.js";
import type { PersistenceChange } from "./persistenceTypes.js";

type MemoryStore = {
  encryptedVault: EncryptedVaultRecord | null;
  settings: Map<SettingKey, SettingRecord>;
  keySources: Map<KeySourceId, KeySource>;
  accountGroups: Map<AccountGroupId, AccountGroupRecord>;
  accountSelection: AccountSelectionRecord | null;
  permissions: Map<string, PermissionRecord>;
  customNetworks: Map<ChainRef, CustomNetworkRecord>;
  networkRpcOverrides: Map<ChainRef, NetworkRpcOverrideRecord>;
  tokens: Map<string, TokenRecord>;
  dappNetworkSelections: Map<string, DappNetworkSelectionRecord>;
  transactions: Map<TransactionId, TransactionRecord>;
};

const createEmptyStore = (): MemoryStore => ({
  encryptedVault: null,
  settings: new Map(),
  keySources: new Map(),
  accountGroups: new Map(),
  accountSelection: null,
  permissions: new Map(),
  customNetworks: new Map(),
  networkRpcOverrides: new Map(),
  tokens: new Map(),
  dappNetworkSelections: new Map(),
  transactions: new Map(),
});

const scopeKey = ({ origin, namespace }: DappScope): string => JSON.stringify([origin, namespace]);

const compareTransactionDesc = (left: TransactionRecord, right: TransactionRecord): number => {
  if (left.createdAt !== right.createdAt) {
    return right.createdAt - left.createdAt;
  }

  // Match IndexedDB's UTF-16 code-unit ordering for compound index [createdAt+transactionId].
  if (left.transactionId === right.transactionId) return 0;
  return left.transactionId < right.transactionId ? 1 : -1;
};

const isStrictlyBeforeCursor = (record: TransactionRecord, cursor: TransactionCursor): boolean =>
  record.createdAt < cursor.createdAt ||
  (record.createdAt === cursor.createdAt && record.transactionId < cursor.transactionId);

const matchesTransactionQuery = (
  record: TransactionRecord,
  query: TransactionQuery,
  statuses: ReadonlySet<string> | null,
): boolean => {
  if (query.cursor !== undefined && !isStrictlyBeforeCursor(record, query.cursor)) {
    return false;
  }
  if (query.assetId !== undefined && record.transfer?.assetId !== query.assetId) {
    return false;
  }
  if (query.chainRef !== undefined && record.chainRef !== query.chainRef) {
    return false;
  }
  if (query.accountId !== undefined && record.accountId !== query.accountId) {
    return false;
  }
  if (statuses !== null && !statuses.has(record.state.status)) {
    return false;
  }
  if (query.excludeReplacements && record.replacesTransactionId !== undefined) {
    return false;
  }
  return true;
};

const applyChange = (store: MemoryStore, change: PersistenceChange): void => {
  switch (change.persistenceType) {
    case "encryptedVault":
      store.encryptedVault = change.operation === "put" ? change.value : null;
      return;

    case "setting":
      if (change.operation === "put") {
        store.settings.set(change.value.key, change.value);
      } else {
        store.settings.delete(change.key);
      }
      return;

    case "keySource":
      if (change.operation === "put") {
        store.keySources.set(change.value.keySourceId, change.value);
      } else {
        store.keySources.delete(change.key);
      }
      return;

    case "accountGroup":
      if (change.operation === "put") {
        store.accountGroups.set(change.value.accountGroupId, change.value);
      } else {
        store.accountGroups.delete(change.key);
      }
      return;

    case "accountSelection":
      store.accountSelection = change.operation === "put" ? change.value : null;
      return;

    case "permission":
      if (change.operation === "put") {
        store.permissions.set(scopeKey(change.value), change.value);
      } else {
        store.permissions.delete(scopeKey(change.key));
      }
      return;

    case "customNetwork":
      if (change.operation === "put") {
        store.customNetworks.set(change.value.definition.chainRef, change.value);
      } else {
        store.customNetworks.delete(change.key);
      }
      return;

    case "networkRpcOverride":
      if (change.operation === "put") {
        store.networkRpcOverrides.set(change.value.chainRef, change.value);
      } else {
        store.networkRpcOverrides.delete(change.key);
      }
      return;

    case "token":
      if (change.operation === "put") {
        store.tokens.set(change.value.assetId, change.value);
      } else {
        store.tokens.delete(change.key);
      }
      return;

    case "dappNetworkSelection":
      if (change.operation === "put") {
        store.dappNetworkSelections.set(scopeKey(change.value), change.value);
      } else {
        store.dappNetworkSelections.delete(scopeKey(change.key));
      }
      return;

    case "transaction":
      if (change.operation === "put") {
        store.transactions.set(change.value.transactionId, change.value);
      } else {
        store.transactions.delete(change.key);
      }
      return;
  }

  change satisfies never;
};

/** Creates an isolated in-memory CorePersistence implementation for headless runtimes and tests. */
export const createMemoryPersistence = (): CorePersistence => {
  let store = createEmptyStore();

  return {
    readers: {
      encryptedVault: {
        async get() {
          return store.encryptedVault ? structuredClone(store.encryptedVault) : null;
        },
      },

      settings: {
        async get<TKey extends SettingKey>(key: TKey): Promise<SettingRecordFor<TKey> | null> {
          const record = store.settings.get(key);
          return record ? structuredClone(record as SettingRecordFor<TKey>) : null;
        },
      },

      keySources: {
        async listAll() {
          return structuredClone([...store.keySources.values()]);
        },
      },

      accounts: {
        async listGroups() {
          return structuredClone([...store.accountGroups.values()]);
        },
        async getSelection() {
          return store.accountSelection ? structuredClone(store.accountSelection) : null;
        },
      },

      permissions: {
        async listAll() {
          return structuredClone([...store.permissions.values()]);
        },
      },

      customNetworks: {
        async listAll() {
          return structuredClone([...store.customNetworks.values()]);
        },
      },

      networkRpcOverrides: {
        async listAll() {
          return structuredClone([...store.networkRpcOverrides.values()]);
        },
      },

      tokens: {
        async listAll() {
          return structuredClone([...store.tokens.values()]);
        },
      },

      dappNetworkSelections: {
        async listAll() {
          return structuredClone([...store.dappNetworkSelections.values()]);
        },
      },

      transactions: {
        async get(transactionId) {
          const record = store.transactions.get(transactionId);
          return record ? structuredClone(transactionRecordToTransaction(record)) : null;
        },

        async list(query) {
          if (query.limit <= 0) {
            return { transactions: [] };
          }

          const statuses = query.statuses !== undefined ? new Set<string>(query.statuses) : null;
          const matched: TransactionRecord[] = [];
          for (const record of store.transactions.values()) {
            if (matchesTransactionQuery(record, query, statuses)) {
              matched.push(record);
            }
          }

          matched.sort(compareTransactionDesc);

          const pageRecords = matched.slice(0, query.limit);
          const transactions = structuredClone(pageRecords.map(transactionRecordToTransaction));
          if (matched.length <= query.limit) {
            return { transactions };
          }

          const lastRecord = pageRecords.at(-1) as TransactionRecord;
          return {
            transactions,
            nextCursor: {
              createdAt: lastRecord.createdAt,
              transactionId: lastRecord.transactionId,
            },
          };
        },

        async listPending() {
          const pending: PendingTransactionRecord[] = [];
          for (const record of store.transactions.values()) {
            if (isPendingTransactionRecord(record)) {
              pending.push(record);
            }
          }
          return structuredClone(pending);
        },
      },
    },

    writer: {
      async commit(changes) {
        // Clone the entire batch upfront so a failure never leaves partial state applied.
        const clonedChanges = structuredClone(changes);

        for (const change of clonedChanges) {
          applyChange(store, change);
        }
      },

      async clear() {
        store = createEmptyStore();
      },
    },
  };
};
