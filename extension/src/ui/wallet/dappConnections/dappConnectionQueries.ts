import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { readActiveTabOrigin } from "@/platform/activeTabOrigin";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export const permissionsQueryKey = ["wallet", "permissions"] as const;
export const dappNetworkSelectionsQueryKey = ["wallet", "dappNetworkSelections"] as const;
export const activeTabOriginQueryKey = ["activeTabOrigin"] as const;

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

export function usePermissions() {
  const { client: wallet } = useWallet();
  return useQuery(permissionsQueryOptions(wallet));
}

export function useDappNetworkSelections() {
  const { client: wallet } = useWallet();
  return useQuery(dappNetworkSelectionsQueryOptions(wallet));
}

export function useActiveTabOrigin() {
  return useQuery({
    queryKey: activeTabOriginQueryKey,
    queryFn: readActiveTabOrigin,
    staleTime: 0,
  });
}

export const refreshPermissions = (queryClient: QueryClient) => {
  void queryClient.cancelQueries({ queryKey: permissionsQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: permissionsQueryKey, exact: true });
};

export const refreshDappNetworkSelections = (queryClient: QueryClient) => {
  void queryClient.cancelQueries({ queryKey: dappNetworkSelectionsQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: dappNetworkSelectionsQueryKey, exact: true });
};
