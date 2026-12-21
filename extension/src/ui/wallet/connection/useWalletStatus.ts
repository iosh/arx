import type { WalletClient } from "@arx/wallet-api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clearPersistedQueryCache } from "@/ui/queryPersistence";
import { useWalletEvents } from "./useWalletEvents";

export const walletStatusQueryKey = ["wallet", "status"] as const;

export function useWalletStatus(wallet: WalletClient) {
  const queryClient = useQueryClient();
  useWalletEvents(wallet, "walletStatusChanged", (event) => {
    // A committed status event takes precedence over an earlier query.
    void queryClient.cancelQueries({ queryKey: walletStatusQueryKey, exact: true });
    if (event.status === "uninitialized") clearPersistedQueryCache(queryClient, walletStatusQueryKey);
    queryClient.setQueryData(walletStatusQueryKey, event.status);
  });

  return useQuery({
    queryKey: walletStatusQueryKey,
    queryFn: async () => {
      const status = await wallet.getStatus();
      if (status === "uninitialized") clearPersistedQueryCache(queryClient, walletStatusQueryKey);
      return status;
    },
  });
}
