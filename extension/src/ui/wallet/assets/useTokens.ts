import type { AssetId, ChainRef, Token, TokenInput } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type Query, type QueryClient, queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import { useWallet } from "../connection/WalletContext";

const tokensKey = ["tokens"] as const;

export function tokensQueryOptions(wallet: WalletClient) {
  return queryOptions({ queryKey: tokensKey, queryFn: () => wallet.assets.listTokens() });
}

export function refreshTokens(queryClient: QueryClient) {
  void queryClient.cancelQueries({ queryKey: tokensKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: tokensKey, exact: true });
}

export async function upsertTokenCache(queryClient: QueryClient, token: Token) {
  const filter = { queryKey: tokensKey, exact: true };

  await queryClient.cancelQueries(filter);
  queryClient.setQueryData<readonly Token[]>(tokensKey, (tokens) => {
    const next = tokens ? tokens.filter((current) => current.assetId !== token.assetId) : [];
    next.push(token);
    next.sort((left, right) => (left.assetId < right.assetId ? -1 : left.assetId > right.assetId ? 1 : 0));
    return next;
  });
  void queryClient.invalidateQueries(filter);
}

export async function removeTokenCache(queryClient: QueryClient, assetId: AssetId) {
  const filter = { queryKey: tokensKey, exact: true };

  await queryClient.cancelQueries(filter);
  queryClient.setQueryData<readonly Token[]>(tokensKey, (tokens) =>
    tokens?.filter((token) => token.assetId !== assetId),
  );
  void queryClient.invalidateQueries(filter);
}

export function tokenPreviewQueryOptions(wallet: WalletClient, target: TokenInput | undefined) {
  return queryOptions({
    queryKey: ["tokenPreview", target?.chainRef, target?.address],
    queryFn: target ? () => wallet.assets.previewToken(target) : skipToken,

    staleTime: 0,
    gcTime: 0,
  });
}

export function refreshTokenPreviews(queryClient: QueryClient, chainRefs: readonly ChainRef[]) {
  const filter = {
    predicate: (query: Query) =>
      query.queryKey[0] === "tokenPreview" && chainRefs.some((chainRef) => chainRef === query.queryKey[1]),
  };

  void queryClient.cancelQueries(filter);
  void queryClient.invalidateQueries(filter);
}

export function useTokens() {
  const { client: wallet } = useWallet();

  return useQuery(tokensQueryOptions(wallet));
}
