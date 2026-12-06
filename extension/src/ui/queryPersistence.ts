import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";

export const queryPersistence = {
  persister: createAsyncStoragePersister({
    storage: window.localStorage,
    key: "arx.ui.queryCache",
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
