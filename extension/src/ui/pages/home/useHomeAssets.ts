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
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { assetBalanceKey, useAssetBalances } from "@/ui/wallet/assets/useAssetBalances";
import { useBalanceRefresh } from "@/ui/wallet/assets/useBalanceRefresh";
import { useTokens } from "@/ui/wallet/assets/useTokens";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";

export type HomeAsset = {
  assetId: AssetId;
  name: string;
  network: Network;
  amount:
    | { kind: "value"; balance: string; decimals: number; symbol: string }
    | { kind: "loading" | "unreadable" | "missing" };
  warning?: string;
};

export type HomeBalanceStatus = {
  updating: boolean;
  failedNetworkCount: number;
  updatedAt: number | undefined;
  canRefresh: boolean;
};

function getAmount(reading: AssetBalance | undefined, pending: boolean): HomeAsset["amount"] {
  if (!reading) return { kind: pending ? "loading" : "missing" };
  if (reading.balance === null) return { kind: "unreadable" };

  return { kind: "value", balance: reading.balance, decimals: reading.decimals, symbol: reading.symbol };
}

export function useHomeAssets(accountId: AccountId | undefined, chainRef: ChainRef | null) {
  const { t, i18n } = useTranslation("wallet");
  const networkQuery = useNetworks();
  const catalog = useTokens();

  const networks = networkQuery.data ?? [];
  const selectedNetwork = networks.find((network) => network.chainRef === chainRef);
  const scopedNetworks = selectedNetwork ? [selectedNetwork] : networks;

  const records = useAssetBalances(
    useShallow((state) =>
      accountId
        ? scopedNetworks.map((network) => state.records[assetBalanceKey({ accountId, chainRef: network.chainRef })])
        : [],
    ),
  );
  const refresh = useBalanceRefresh(accountId, networkQuery.data, selectedNetwork?.chainRef);

  const tokensByNetwork = new Map<ChainRef, Token[]>();

  for (const token of catalog.data ?? []) {
    const tokens = tokensByNetwork.get(token.chainRef);

    if (tokens) tokens.push(token);
    else tokensByNetwork.set(token.chainRef, [token]);
  }

  const rows: HomeAsset[] = [];

  for (const [index, network] of scopedNetworks.entries()) {
    if (!accountId) break;

    const record = records[index];
    const snapshot = record?.snapshot;
    const readings = new Map(snapshot?.balances.map((reading) => [reading.assetId, reading]));
    const assets = [
      { assetId: formatNativeAssetId(network.chainRef), ...network.nativeCurrency },
      ...(tokensByNetwork.get(network.chainRef) ?? []),
    ];

    const networkLabel = getNetworkLabel(network);

    for (const asset of assets) {
      const cached = readings.get(asset.assetId);
      const reading = cached?.decimals === asset.decimals ? cached : undefined;

      if (!isNativeAssetId(asset.assetId) && reading?.balance === "0") continue;

      let warning: string | undefined;
      if (record?.failed) {
        warning =
          reading && snapshot
            ? t("networkBalanceCached", {
                network: networkLabel,
                time: new Date(snapshot.updatedAt).toLocaleString(i18n.language, {
                  dateStyle: "short",
                  timeStyle: "short",
                }),
              })
            : t("networkBalanceUnavailable", { network: networkLabel });
      }

      const metadata = reading ?? asset;

      rows.push({
        assetId: asset.assetId,
        name: metadata.name.trim() || metadata.symbol,
        network,
        amount: getAmount(reading, record?.pending !== undefined),
        warning,
      });
    }
  }

  const readTimes = records.flatMap((record) => (record?.snapshot ? [record.snapshot.updatedAt] : []));
  const balanceStatus: HomeBalanceStatus = {
    updating: records.some((record) => record?.pending !== undefined),
    failedNetworkCount: records.filter((record) => record?.failed).length,
    updatedAt: readTimes.length > 0 ? Math.min(...readTimes) : undefined,
    canRefresh: accountId !== undefined && scopedNetworks.length > 0,
  };

  return { networks, selectedNetwork, rows, balanceStatus, refresh, catalog, networkQuery };
}
