import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions } from "@tanstack/react-query";

export const permissionsQueryKey = ["wallet", "permissions"] as const;
export const dappNetworkSelectionsQueryKey = ["wallet", "dappNetworkSelections"] as const;

export const permissionsQueryOptions = (wallet: WalletClient) =>
  queryOptions({
    queryKey: permissionsQueryKey,
    queryFn: () => wallet.permissions.list(),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const dappNetworkSelectionsQueryOptions = (wallet: WalletClient) =>
  queryOptions({
    queryKey: dappNetworkSelectionsQueryKey,
    queryFn: () => wallet.dappConnections.listNetworkSelections(),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const refreshPermissions = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: permissionsQueryKey });
};

export const refreshDappNetworkSelections = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: dappNetworkSelectionsQueryKey });
};
