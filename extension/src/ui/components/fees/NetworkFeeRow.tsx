import type { Eip155FeeQuote } from "@arx/core/wallet";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatFeeLevelLabel } from "@/ui/components/fees/formatFeeLevelLabel";
import { formatBaseUnits } from "@/ui/utils/units";

export function NetworkFeeRow({
  feeQuote,
  hasFeeMarket = false,
  isQuoting,
  feeSymbol,
  feeDecimals,
  disabled,
  onClick,
}: Readonly<{
  feeQuote: Eip155FeeQuote | undefined;
  hasFeeMarket?: boolean;
  isQuoting: boolean;
  feeSymbol: string;
  feeDecimals: number;
  disabled: boolean;
  onClick: () => void;
}>) {
  const { t } = useTranslation(["transactions", "approvals"]);
  const selected = feeQuote?.selected;
  const levelLabel = selected
    ? selected.type === "level"
      ? formatFeeLevelLabel(selected.level, t)
      : t("feeCustom")
    : null;

  return (
    <div className="py-2">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl py-1 text-left outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
      >
        <span className="shrink-0 text-muted-foreground">{t("networkFee")}</span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 text-right">
            {selected ? (
              <>
                <span dir="ltr" className="block font-semibold wrap-anywhere">
                  {formatBaseUnits(selected.estimatedFee, feeDecimals)} {feeSymbol}
                </span>
                {levelLabel && <span className="block text-xs text-muted-foreground">{levelLabel}</span>}
              </>
            ) : hasFeeMarket ? (
              <>
                <span className="block font-semibold text-muted-foreground">{t("approvals:approvalFeeNotSet")}</span>
                <span className="block text-xs text-muted-foreground">
                  {t("approvals:approvalSetGasLimitManually")}
                </span>
              </>
            ) : isQuoting ? (
              <span className="block text-xs text-muted-foreground">{t("calculatingFee")}</span>
            ) : (
              <span className="block">—</span>
            )}
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </span>
      </button>
    </div>
  );
}
