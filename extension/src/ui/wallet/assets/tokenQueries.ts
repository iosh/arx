import { type ChainRef, splitChainRef, type Token, type TokenBalanceInput, type TokenInput } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type Query, type QueryClient, queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import { useWallet } from "../connection/WalletContext";

export const tokensQueryKey = ["wallet", "tokens"] as const;
const tokenPreviewQueryKey = ["rpc", "tokenPreview"] as const;
const tokenBalanceQueryKey = ["rpc", "tokenBalance"] as const;

export function tokensQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: tokensQueryKey,
    queryFn: () => wallet.assets.listTokens(),
  });
}

export async function refreshTokens(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: tokensQueryKey, exact: true });
  await queryClient.invalidateQueries({ queryKey: tokensQueryKey, exact: true });
}

export function tokenPreviewQueryOptions(wallet: WalletClient, target: TokenInput | undefined) {
  return queryOptions({
    queryKey: [...tokenPreviewQueryKey, target?.chainRef, target?.address] as const,
    queryFn: target ? () => wallet.assets.previewToken(target) : skipToken,
    staleTime: 0,
  });
}

export function refreshTokenPreviews(queryClient: QueryClient, chainRefs: readonly ChainRef[]) {
  const filter = {
    queryKey: tokenPreviewQueryKey,
    predicate: (query: Query) => chainRefs.some((chainRef) => chainRef === query.queryKey[2]),
  };

  void queryClient.cancelQueries(filter);
  void queryClient.invalidateQueries(filter);
}

export function tokenBalanceQueryOptions(wallet: WalletClient, target: TokenBalanceInput | undefined) {
  return queryOptions({
    queryKey: [...tokenBalanceQueryKey, target?.chainRef, target?.address, target?.accountId] as const,
    queryFn: target ? () => wallet.assets.getTokenBalance(target) : skipToken,
    staleTime: 0,
  });
}

export function useTokens() {
  const { client: wallet } = useWallet();

  return useQuery(tokensQueryOptions(wallet));
}

export function useResolvedToken(chainRef: ChainRef, address: string | undefined): Token | undefined {
  const { client: wallet } = useWallet();
  const { data: savedTokens } = useTokens();

  const savedToken = address
    ? savedTokens?.find((token) => token.chainRef === chainRef && token.address === address)
    : undefined;
  const previewQuery = useQuery(
    tokenPreviewQueryOptions(
      wallet,
      address && !savedToken ? { namespace: splitChainRef(chainRef).namespace, chainRef, address } : undefined,
    ),
  );

  return savedToken ?? previewQuery.data;
}
