import {
  type AccountId,
  type AssetBalance,
  type AssetId,
  type ChainRef,
  formatNativeAssetId,
  type Network,
  type Token,
} from "@arx/core/wallet";
import { useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { formatDateTime } from "@/ui/utils/date";
import { getAssetBalanceDisplay } from "@/ui/wallet/assets/assetBalanceDisplay";
import { assetBalancesQueryOptions } from "@/ui/wallet/assets/assetBalanceQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export type AccountAssetRow = Readonly<{
  assetId: AssetId;
  name: string;
  symbol: string;
  network: Network;
  networkLabel: string;
  reading: AssetBalance | undefined;
  isFetching: boolean;
  warning?: string;
}>;

export function useAccountAssets({
  accountId,
  networks,
  tokens,
}: Readonly<{
  accountId: AccountId | undefined;
  networks: readonly Network[];
  tokens: readonly Token[];
}>) {
  const { t, i18n } = useTranslation("wallet");
  const { client: wallet } = useWallet();

  const balances = useQueries({
    queries: accountId
      ? networks.map((network) => assetBalancesQueryOptions(wallet, { accountId, chainRef: network.chainRef }))
      : [],
  });

  const tokensByNetwork = new Map<ChainRef, Token[]>();
  for (const token of tokens) {
    const list = tokensByNetwork.get(token.chainRef);
    if (list) list.push(token);
    else tokensByNetwork.set(token.chainRef, [token]);
  }

  const rows: AccountAssetRow[] = [];

  for (const [index, network] of networks.entries()) {
    if (!accountId) break;

    const query = balances[index] as (typeof balances)[number];
    const readings = new Map(query.data?.map((reading) => [reading.assetId, reading]));
    const networkLabel = getNetworkLabel(network);
    const assets = [
      { assetId: formatNativeAssetId(network.chainRef), ...network.nativeCurrency },
      ...(tokensByNetwork.get(network.chainRef) ?? []),
    ];

    for (const asset of assets) {
      const { name, reading } = getAssetBalanceDisplay(asset, readings.get(asset.assetId));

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
        symbol: asset.symbol,
        network,
        networkLabel,
        reading,
        isFetching: query.isFetching,
        ...(warning === undefined ? {} : { warning }),
      });
    }
  }

  return { rows, balances };
}
