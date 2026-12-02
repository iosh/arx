import type { ChainRef, Network } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

const networksKey = ["networks"] as const;

export function refreshNetworks(queryClient: QueryClient) {
  void queryClient.cancelQueries({ queryKey: networksKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: networksKey, exact: true });
}

export async function updateNetworkCache(queryClient: QueryClient, network: Network) {
  await queryClient.cancelQueries({ queryKey: networksKey, exact: true });
  queryClient.setQueryData<readonly Network[]>(networksKey, (networks) =>
    networks?.map((current) => (current.chainRef === network.chainRef ? network : current)),
  );
  void queryClient.invalidateQueries({ queryKey: networksKey, exact: true });
}

export async function removeNetworkCache(queryClient: QueryClient, chainRef: ChainRef) {
  await queryClient.cancelQueries({ queryKey: networksKey, exact: true });
  queryClient.setQueryData<readonly Network[]>(networksKey, (networks) =>
    networks?.filter((network) => network.chainRef !== chainRef),
  );
  void queryClient.invalidateQueries({ queryKey: networksKey, exact: true });
}

export function networksQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: networksKey,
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
