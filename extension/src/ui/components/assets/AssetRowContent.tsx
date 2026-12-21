import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { formatBaseUnits } from "@/ui/utils/units";
import type { AccountAssetRow } from "@/ui/wallet/assets/useAccountAssets";

export function AssetRowContent({ row }: Readonly<{ row: AccountAssetRow }>) {
  const { t } = useTranslation(["assets", "common"]);
  const { name, network, networkLabel, reading, isFetching, warning } = row;

  return (
    <>
      <AssetAvatar name={name} />

      <span className="min-w-0">
        <span className="block truncate text-sm leading-5 font-semibold" title={name}>
          {name}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground">
          <span className="min-w-0 truncate" title={networkLabel}>
            {networkLabel}
          </span>
          {network.isTestnet && (
            <span className="shrink-0 rounded bg-secondary px-1 text-xs">{t("common:testnet")}</span>
          )}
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
            {formatBaseUnits(reading.balance, reading.decimals)} {reading.symbol}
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
    </>
  );
}
