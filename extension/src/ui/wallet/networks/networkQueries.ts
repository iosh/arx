import type { ChainRef, GetAddressTypeInput } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, type QueryFilters, queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export const networksQueryKey = ["wallet", "networks"] as const;
const networkRpcQueryKey = ["wallet", "networkRpc"] as const;
const addressTypeQueryKey = ["rpc", "addressType"] as const;

export async function refreshNetworks(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: networksQueryKey, exact: true });
  await queryClient.invalidateQueries({ queryKey: networksQueryKey, exact: true });
}

export function networksQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: networksQueryKey,
    queryFn: () => wallet.networks.list(),
  });
}

function useNetworksOptions() {
  const { client: wallet } = useWallet();
  return networksQueryOptions(wallet);
}

export function useNetworks() {
  return useQuery(useNetworksOptions());
}

export function useNetwork(chainRef: string) {
  return useQuery({
    ...useNetworksOptions(),
    select: (networks) => networks.find((network) => network.chainRef === chainRef) ?? null,
  });
}

export function networkRpcConfigurationQueryOptions(wallet: WalletClient, chainRef: ChainRef | undefined) {
  return queryOptions({
    queryKey: [...networkRpcQueryKey, chainRef] as const,
    queryFn: chainRef === undefined ? skipToken : () => wallet.networks.getRpcConfiguration(chainRef),
  });
}

export async function refreshNetworkRpcConfigurations(queryClient: QueryClient, chainRefs: readonly ChainRef[]) {
  const ids = new Set<unknown>(chainRefs);
  const filters: QueryFilters = {
    queryKey: networkRpcQueryKey,
    predicate: ({ queryKey }) => ids.has(queryKey[2]),
  };
  await queryClient.cancelQueries(filters);
  await queryClient.invalidateQueries(filters);
}

export function useNetworkRpcConfiguration(chainRef: ChainRef | undefined) {
  const { client: wallet } = useWallet();
  return useQuery(networkRpcConfigurationQueryOptions(wallet, chainRef));
}

export function addressTypeQueryOptions(wallet: WalletClient, target: GetAddressTypeInput | undefined) {
  return queryOptions({
    queryKey: [...addressTypeQueryKey, target?.namespace, target?.chainRef, target?.address] as const,
    queryFn: target ? () => wallet.networks.getAddressType(target) : skipToken,
  });
}

export function useAddressType(target: GetAddressTypeInput | undefined) {
  const { client: wallet } = useWallet();
  return useQuery(addressTypeQueryOptions(wallet, target));
}
