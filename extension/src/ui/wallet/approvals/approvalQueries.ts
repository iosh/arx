import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions } from "@tanstack/react-query";

export const approvalsQueryKey = ["wallet", "approvals"] as const;
export const unlockRequestsQueryKey = ["wallet", "unlockRequests"] as const;

export const approvalsQueryOptions = (wallet: WalletClient) =>
  queryOptions({
    queryKey: approvalsQueryKey,
    queryFn: () => wallet.approvals.list(),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const unlockRequestsQueryOptions = (wallet: WalletClient) =>
  queryOptions({
    queryKey: unlockRequestsQueryKey,
    queryFn: () => wallet.approvals.listUnlockRequests(),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const refreshApprovals = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: approvalsQueryKey });
};

export const refreshUnlockRequests = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: unlockRequestsQueryKey });
};
