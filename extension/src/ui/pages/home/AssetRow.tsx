import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { Value } from "ox";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";

import type { HomeAsset } from "./useHomeAssets";

export function AssetRow({ row }: { row: HomeAsset }) {
  const { t } = useTranslation("wallet");
  const { name, network, reading, isFetching, warning } = row;
  const networkLabel = getNetworkLabel(network);

  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to="/wallet/assets/$assetId"
        params={{ assetId: row.assetId }}
        className="grid min-h-14 grid-cols-[2rem_minmax(5rem,1fr)_minmax(0,max-content)] items-center gap-3 px-3.5 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <AssetAvatar name={name} />

        <span className="min-w-0">
          <span className="block truncate text-sm leading-5 font-semibold" title={name}>
            {name}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground">
            <span className="min-w-0 truncate" title={networkLabel}>
              {networkLabel}
            </span>
            {network.isTestnet && <span className="shrink-0 rounded bg-secondary px-1 text-xs">{t("testnet")}</span>}
          </span>
        </span>

        <span className="flex min-w-0 items-center justify-end gap-1.5 text-right text-xs leading-4 text-muted-foreground">
          {warning && (
            <span role="img" aria-label={warning} title={warning} className="shrink-0 text-warning">
              <TriangleAlert aria-hidden="true" className="size-3.5" />
            </span>
          )}

          {reading && reading.balance !== null ? (
            <span dir="ltr" className="min-w-0 wrap-anywhere">
              {Value.format(Value.from(reading.balance), reading.decimals)} {reading.symbol}
            </span>
          ) : reading?.balance === null ? (
            <span>{t("tokenBalanceUnavailable")}</span>
          ) : !reading && isFetching ? (
            <>
              <span aria-hidden="true" className="h-3 w-16 animate-pulse rounded bg-muted motion-reduce:animate-none" />
              <span className="sr-only">{t("updatingBalances")}</span>
            </>
          ) : (
            <span>—</span>
          )}
        </span>
      </Link>
    </li>
  );
}
