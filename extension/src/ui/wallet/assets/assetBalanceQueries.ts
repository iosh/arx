import type { ChainRef } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type Query, type QueryClient, queryOptions, skipToken } from "@tanstack/react-query";

type AssetBalanceTarget = Parameters<WalletClient["assets"]["getBalances"]>[0];

const balancesKey = ["assetBalances"] as const;

export function assetBalancesQueryOptions(wallet: WalletClient, target: AssetBalanceTarget | undefined) {
  return queryOptions({
    queryKey: [...balancesKey, target] as const,
    queryFn: target ? () => wallet.assets.getBalances(target) : skipToken,
    meta: { persist: true },
    enabled: () => target !== undefined && document.visibilityState === "visible",
    gcTime: Infinity,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

export async function invalidateAssetBalances(queryClient: QueryClient, chainRefs: readonly ChainRef[]) {
  // Cancel first so an initial read without cached data cannot be reused after a catalog or network change.
  await Promise.all(
    chainRefs.map(async (chainRef) => {
      const filter = { queryKey: [...balancesKey, { chainRef }] };

      await queryClient.cancelQueries(filter);
      await queryClient.invalidateQueries(filter, { cancelRefetch: false });
    }),
  );
}

export function removeAssetBalances(queryClient: QueryClient, matches: (target: AssetBalanceTarget) => boolean) {
  queryClient.removeQueries({
    queryKey: balancesKey,
    predicate: (query: Query) => {
      const target = query.queryKey[1] as AssetBalanceTarget | undefined;
      return target !== undefined && matches(target);
    },
  });
}
