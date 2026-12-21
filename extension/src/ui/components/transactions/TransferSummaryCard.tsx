import type { Namespace } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";

import { DetailRow } from "@/ui/layout/DetailCard";
import { getNamespaceUi } from "@/ui/namespaces";
import { formatBaseUnits } from "@/ui/utils/units";

export function TransferSummaryCard({
  namespace,
  amountText,
  loading = false,
  displayRecipient,
}: Readonly<{
  namespace: Namespace;
  amountText: string | null;
  loading?: boolean;
  displayRecipient: string;
}>) {
  const { t } = useTranslation("transactions");
  const { GroupedAddress } = getNamespaceUi(namespace);

  return (
    <section
      aria-label={t("send")}
      className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]"
    >
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium text-muted-foreground">{t("send")}</p>
        {amountText !== null ? (
          <p dir="ltr" className="text-3xl leading-10 font-semibold text-foreground wrap-anywhere">
            {amountText}
          </p>
        ) : loading ? (
          <span aria-hidden="true" className="h-9 w-36 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        ) : (
          <p className="text-3xl leading-10 font-semibold text-foreground">—</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5 border-t border-border pt-3">
        <p className="text-xs font-medium text-muted-foreground">{t("recipientAddress")}</p>
        <div dir="ltr">
          <GroupedAddress address={displayRecipient} />
        </div>
      </div>
    </section>
  );
}

export function TotalCostRow({
  assetAmountText,
  nativeTotalAmount,
  feeEstimated,
  feeSymbol,
  feeDecimals,
}: Readonly<{
  /** Set when transferring a token (separate asset from fee). Omit for native transfers. */
  assetAmountText?: string;
  /** Combined native amount + fee (unsigned base units) for native transfers. */
  nativeTotalAmount?: string;
  feeEstimated: string;
  feeSymbol: string;
  feeDecimals: number;
}>) {
  const { t } = useTranslation("transactions");

  return (
    <DetailRow label={t("totalCost")} align="start">
      {nativeTotalAmount !== undefined ? (
        <span dir="ltr" className="font-semibold wrap-anywhere">
          {formatBaseUnits(nativeTotalAmount, feeDecimals)} {feeSymbol}
        </span>
      ) : (
        <span dir="ltr" className="block wrap-anywhere">
          <span className="block font-semibold">{assetAmountText}</span>
          <span className="block text-xs font-normal text-muted-foreground">
            + {formatBaseUnits(feeEstimated, feeDecimals)} {feeSymbol}
          </span>
        </span>
      )}
    </DetailRow>
  );
}
