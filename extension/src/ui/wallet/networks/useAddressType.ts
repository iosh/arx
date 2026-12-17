import type { GetAddressTypeInput } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export function addressTypeQueryOptions(wallet: WalletClient, target: GetAddressTypeInput | undefined) {
  return queryOptions({
    queryKey: ["addressType", target?.namespace, target?.chainRef, target?.address] as const,
    queryFn: target ? () => wallet.networks.getAddressType(target) : skipToken,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

export function useAddressType(target: GetAddressTypeInput | undefined) {
  const { client: wallet } = useWallet();
  return useQuery(addressTypeQueryOptions(wallet, target));
}
