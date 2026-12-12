import type { Eip155FeeLevel, Eip155TransferFeeInput, Eip155TransferFeeQuote } from "@arx/core/wallet";
import { ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/ui/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/ui/components/ui/sheet";
import { formatBaseUnits } from "@/ui/utils/units";

import { AdvancedFeeForm } from "./AdvancedFeeForm";
import { formatFeeLevelLabel } from "./ReviewPage";

export function FeeSheet({
  open,
  feeQuote,
  symbol,
  decimals,
  onOpenChange,
  onSelectFee,
}: Readonly<{
  open: boolean;
  feeQuote: Eip155TransferFeeQuote;
  symbol: string;
  decimals: number;
  onOpenChange(open: boolean): void;
  onSelectFee(fee: Eip155TransferFeeInput): void;
}>) {
  const [view, setView] = useState<"options" | "advanced">("options");

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) setView("options");
    onOpenChange(nextOpen);
  }

  function applyFee(fee: Eip155TransferFeeInput) {
    onSelectFee(fee);
    handleOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <div aria-hidden="true" className="mx-auto h-1 w-9 shrink-0 rounded-full bg-border" />

        {view === "options" ? (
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
            symbol={symbol}
            decimals={decimals}
            onBack={() => setView("options")}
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
  feeQuote: Eip155TransferFeeQuote;
  symbol: string;
  decimals: number;
  onSelectLevel(level: Eip155FeeLevel): void;
  onOpenAdvanced(): void;
}>) {
  const { t } = useTranslation(["wallet", "common"]);
  const selectedLevel = feeQuote.selected.type === "level" ? feeQuote.selected.level : null;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <SheetTitle>{t("networkFee")}</SheetTitle>
        <SheetClose asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t("close", { ns: "common" })}
            className="size-7 rounded-full text-muted-foreground"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </SheetClose>
      </div>

      <div className="flex flex-col gap-2">
        {feeQuote.options.map((option) => (
          <button
            key={option.level}
            type="button"
            onClick={() => onSelectLevel(option.level)}
            className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
              selectedLevel === option.level ? "border-brand bg-brand-subtle" : "border-border bg-card hover:bg-accent"
            }`}
          >
            <span className="text-sm font-semibold">{formatFeeLevelLabel(option.level, t)}</span>
            <span dir="ltr" className="text-sm font-semibold">
              {formatBaseUnits(option.estimatedFee, decimals)} {symbol}
            </span>
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onOpenAdvanced}
        className="flex min-h-11 w-full items-center justify-between rounded-xl px-2 text-sm font-medium text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span>{t("advancedFeeSettings")}</span>
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </>
  );
}
