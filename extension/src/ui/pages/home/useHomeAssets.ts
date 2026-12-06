import {
  type AccountId,
  type AssetBalance,
  type AssetId,
  type ChainRef,
  formatNativeAssetId,
  isNativeAssetId,
  type Network,
  type Token,
} from "@arx/core/wallet";
import { useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { formatDateTime } from "@/ui/utils/date";
import { getAssetBalanceDisplay } from "@/ui/wallet/assets/assetBalanceDisplay";
import { assetBalancesQueryOptions } from "@/ui/wallet/assets/assetBalanceQueries";
import { useTokens } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";

export type HomeAsset = {
  assetId: AssetId;
  name: string;
  network: Network;
  reading: AssetBalance | undefined;
  isFetching: boolean;
  warning?: string;
};

export type HomeBalanceStatus = {
  updating: boolean;
  failedNetworkCount: number;
  updatedAt: number | undefined;
  canRefresh: boolean;
};

export function useHomeAssets(accountId: AccountId | undefined, chainRef: ChainRef | null) {
  const { t, i18n } = useTranslation("wallet");
  const { client: wallet } = useWallet();
  const networkQuery = useNetworks();
  const catalog = useTokens();

  const networks = networkQuery.data ?? [];
  const selectedNetwork = networks.find((network) => network.chainRef === chainRef);
  const scopedNetworks = selectedNetwork ? [selectedNetwork] : networks;

  const balances = useQueries({
    queries: accountId
      ? scopedNetworks.map((network) => assetBalancesQueryOptions(wallet, { accountId, chainRef: network.chainRef }))
      : [],
  });

  async function refresh() {
    await Promise.all(balances.map((query) => query.refetch({ cancelRefetch: false })));
  }

  const tokensByNetwork = new Map<ChainRef, Token[]>();

  for (const token of catalog.data ?? []) {
    const tokens = tokensByNetwork.get(token.chainRef);

    if (tokens) tokens.push(token);
    else tokensByNetwork.set(token.chainRef, [token]);
  }

  const rows: HomeAsset[] = [];

  for (const [index, network] of scopedNetworks.entries()) {
    if (!accountId) break;

    // useQueries returns one result per scoped network, in the same order.
    const query = balances[index] as (typeof balances)[number];
    const readings = new Map(query.data?.map((reading) => [reading.assetId, reading]));
    const assets = [
      { assetId: formatNativeAssetId(network.chainRef), ...network.nativeCurrency },
      ...(tokensByNetwork.get(network.chainRef) ?? []),
    ];

    const networkLabel = getNetworkLabel(network);

    for (const asset of assets) {
      const { name, reading } = getAssetBalanceDisplay(asset, readings.get(asset.assetId));

      if (!isNativeAssetId(asset.assetId) && reading?.balance === "0") continue;

      let warning: string | undefined;
      if (query.isError && !query.isFetching) {
        warning =
          reading && reading.balance !== null
            ? t("networkBalanceCached", {
                network: networkLabel,
                time: formatDateTime(query.dataUpdatedAt, i18n.language),
              })
            : t("networkBalanceUnavailable", { network: networkLabel });
      }

      rows.push({
        assetId: asset.assetId,
        name,
        network,
        reading,
        isFetching: query.isFetching,
        warning,
      });
    }
  }

  const readTimes = balances.flatMap((query) => (query.data === undefined ? [] : [query.dataUpdatedAt]));
  const balanceStatus: HomeBalanceStatus = {
    updating: balances.some((query) => query.isFetching),
    failedNetworkCount: balances.filter((query) => query.isError && !query.isFetching).length,
    updatedAt: readTimes.length > 0 ? Math.min(...readTimes) : undefined,
    canRefresh: accountId !== undefined && scopedNetworks.length > 0,
  };

  return { networks, selectedNetwork, rows, balanceStatus, refresh, catalog, networkQuery };
}
