import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions } from "@tanstack/react-query";

export const approvalsQueryKey = ["wallet", "approvals"] as const;
export const unlockRequestsQueryKey = ["wallet", "unlockRequests"] as const;

export const approvalsQueryOptions = (wallet: WalletClient) =>
  queryOptions({
    queryKey: approvalsQueryKey,
    queryFn: () => wallet.approvals.list(),
  });

export const unlockRequestsQueryOptions = (wallet: WalletClient) =>
  queryOptions({
    queryKey: unlockRequestsQueryKey,
    queryFn: () => wallet.approvals.listUnlockRequests(),
  });

export const refreshApprovals = (queryClient: QueryClient) => {
  void queryClient.cancelQueries({ queryKey: approvalsQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: approvalsQueryKey, exact: true });
};

export const refreshUnlockRequests = (queryClient: QueryClient) => {
  void queryClient.cancelQueries({ queryKey: unlockRequestsQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: unlockRequestsQueryKey, exact: true });
};
