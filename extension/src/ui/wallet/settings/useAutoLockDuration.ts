import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

const autoLockDurationKey = ["autoLockDuration"] as const;

export function refreshAutoLockDuration(queryClient: QueryClient) {
  void queryClient.cancelQueries({ queryKey: autoLockDurationKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: autoLockDurationKey, exact: true });
}

export function autoLockDurationQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: autoLockDurationKey,
    queryFn: () => wallet.getAutoLockDuration(),
  });
}

export function useAutoLockDuration() {
  const { client: wallet } = useWallet();
  return useQuery(autoLockDurationQueryOptions(wallet));
}
