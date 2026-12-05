import { TriangleAlert } from "lucide-react";
import { Value } from "ox";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";

import type { HomeAsset } from "./useHomeAssets";

export function AssetRow({ row }: { row: HomeAsset }) {
  const { t } = useTranslation("wallet");
  const { name, network, amount, warning } = row;
  const networkLabel = getNetworkLabel(network);

  return (
    <li className="grid min-h-14 grid-cols-[2rem_minmax(5rem,1fr)_minmax(0,max-content)] items-center gap-3 border-b border-border px-3.5 py-2 last:border-b-0">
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

        {amount.kind === "value" ? (
          <span dir="ltr" className="min-w-0 wrap-anywhere">
            {Value.format(Value.from(amount.balance), amount.decimals)} {amount.symbol}
          </span>
        ) : amount.kind === "unreadable" ? (
          <span>{t("tokenBalanceUnavailable")}</span>
        ) : amount.kind === "loading" ? (
          <>
            <span aria-hidden="true" className="h-3 w-16 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <span className="sr-only">{t("updatingBalances")}</span>
          </>
        ) : (
          <span>—</span>
        )}
      </span>
    </li>
  );
}
