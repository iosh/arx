import { type AccountId, type ChainRef, isNativeAssetId } from "@arx/core/wallet";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { type AccountAssetRow, useAccountAssets } from "@/ui/wallet/assets/useAccountAssets";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";

export type HomeAsset = AccountAssetRow;

export type HomeBalanceStatus = {
  updating: boolean;
  failedNetworkCount: number;
  updatedAt: number | undefined;
  canRefresh: boolean;
};

export function useHomeAssets(accountId: AccountId | undefined, chainRef: ChainRef | null) {
  const networkQuery = useNetworks();
  const catalog = useTokens();

  const networks = networkQuery.data ?? [];
  const selectedNetwork = networks.find((network) => network.chainRef === chainRef);
  const scopedNetworks = selectedNetwork ? [selectedNetwork] : networks;

  const { rows: allRows, balances } = useAccountAssets({
    accountId,
    networks: scopedNetworks,
    tokens: catalog.data ?? [],
  });

  async function refresh() {
    await Promise.all(balances.map((query) => query.refetch({ cancelRefetch: false })));
  }

  const rows = allRows.filter((row) => isNativeAssetId(row.assetId) || row.reading?.balance !== "0");

  const readTimes = balances.flatMap((query) => (query.data === undefined ? [] : [query.dataUpdatedAt]));
  const balanceStatus: HomeBalanceStatus = {
    updating: balances.some((query) => query.isFetching),
    failedNetworkCount: balances.filter((query) => query.isError && !query.isFetching).length,
    updatedAt: readTimes.length > 0 ? Math.min(...readTimes) : undefined,
    canRefresh: accountId !== undefined && scopedNetworks.length > 0,
  };

  return { networks, selectedNetwork, rows, balanceStatus, refresh, catalog, networkQuery };
}
