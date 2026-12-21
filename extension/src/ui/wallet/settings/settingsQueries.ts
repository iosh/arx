import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export const autoLockDurationQueryKey = ["wallet", "autoLockDuration"] as const;

export function refreshAutoLockDuration(queryClient: QueryClient) {
  void queryClient.cancelQueries({ queryKey: autoLockDurationQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: autoLockDurationQueryKey, exact: true });
}

export function autoLockDurationQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: autoLockDurationQueryKey,
    queryFn: () => wallet.getAutoLockDuration(),
  });
}

export function useAutoLockDuration() {
  const { client: wallet } = useWallet();
  return useQuery(autoLockDurationQueryOptions(wallet));
}
