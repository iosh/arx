import type { Eip155FeeInput, Eip155FeeLevel, Eip155FeeQuote, Eip155SuggestedFeeMarket } from "@arx/core/wallet";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";
import { formatBaseUnits } from "@/ui/utils/units";

import { AdvancedFeeForm } from "./AdvancedFeeForm";
import { formatFeeLevelLabel } from "./formatFeeLevelLabel";

export function FeeSheet({
  open,
  feeQuote,
  feeMarket,
  hideEstimatedGas = false,
  symbol,
  decimals,
  onOpenChange,
  onSelectFee,
}: Readonly<{
  open: boolean;
  feeQuote?: Eip155FeeQuote;
  feeMarket?: Eip155SuggestedFeeMarket;
  hideEstimatedGas?: boolean;
  symbol: string;
  decimals: number;
  onOpenChange(open: boolean): void;
  onSelectFee(fee: Eip155FeeInput): void;
}>) {
  const [view, setView] = useState<"options" | "advanced">("options");

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) setView("options");
    onOpenChange(nextOpen);
  }

  function applyFee(fee: Eip155FeeInput) {
    onSelectFee(fee);
    handleOpenChange(false);
  }

  const showOptions = feeQuote !== undefined && view === "options";

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent aria-describedby={undefined}>
        {showOptions ? (
          <FeeOptionsView
            feeQuote={feeQuote}
            symbol={symbol}
            decimals={decimals}
            onSelectLevel={(level) => applyFee({ type: "level", level })}
            onOpenAdvanced={() => setView("advanced")}
          />
        ) : (
          <AdvancedFeeForm
            feeQuote={feeQuote}
            feeMarket={feeMarket}
            hideEstimatedGas={hideEstimatedGas}
            symbol={symbol}
            decimals={decimals}
            onBack={feeQuote ? () => setView("options") : undefined}
            onApply={applyFee}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function FeeOptionsView({
  feeQuote,
  symbol,
  decimals,
  onSelectLevel,
  onOpenAdvanced,
}: Readonly<{
  feeQuote: Eip155FeeQuote;
  symbol: string;
  decimals: number;
  onSelectLevel(level: Eip155FeeLevel): void;
  onOpenAdvanced(): void;
}>) {
  const { t } = useTranslation("transactions");
  const selectedLevel = feeQuote.selected.type === "level" ? feeQuote.selected.level : null;

  return (
    <>
      <SheetHeader title={t("networkFee")} />

      <div className="flex flex-col gap-2">
        {feeQuote.options.map((option) => (
          <button
            key={option.level}
            type="button"
            onClick={() => onSelectLevel(option.level)}
            className={`flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
              selectedLevel === option.level ? "border-brand bg-brand-subtle" : "border-border bg-card hover:bg-accent"
            }`}
          >
            <span className="text-sm font-semibold">{formatFeeLevelLabel(option.level, t)}</span>
            <span dir="ltr" className="text-sm font-semibold tabular-nums">
              {formatBaseUnits(option.estimatedFee, decimals)} {symbol}
            </span>
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onOpenAdvanced}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-2 text-sm font-medium text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span>{t("advancedFeeSettings")}</span>
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </>
  );
}
