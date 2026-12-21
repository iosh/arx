import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { hashKey, type QueryClient, type QueryKey } from "@tanstack/react-query";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";

const QUERY_CACHE_STORAGE_KEY = "arx.ui.queryCache";

export const queryPersistence = {
  persister: createAsyncStoragePersister({
    storage: window.localStorage,
    key: QUERY_CACHE_STORAGE_KEY,
    throttleTime: 0,
  }),
  maxAge: Infinity,
  hydrateOptions: {
    defaultOptions: { queries: { gcTime: Infinity } },
  },
  dehydrateOptions: {
    // A failed refetch still contains the last successful data.
    shouldDehydrateQuery: (query) => query.meta?.persist === true && query.state.data !== undefined,
    shouldDehydrateMutation: () => false,
  },
} satisfies Omit<PersistQueryClientOptions, "queryClient">;

export function clearPersistedQueryCache(queryClient: QueryClient, keepQueryKey?: QueryKey) {
  const keepHash = keepQueryKey ? hashKey(keepQueryKey) : undefined;
  queryClient.removeQueries({
    predicate: (query) => query.queryHash !== keepHash,
  });
  localStorage.removeItem(QUERY_CACHE_STORAGE_KEY);
}
