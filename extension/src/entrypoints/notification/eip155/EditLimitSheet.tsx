import { UINT256_MAX } from "@arx/core/wallet";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { SheetHeader } from "@/ui/components/SheetHeader";
import { Button } from "@/ui/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/components/ui/input-group";
import { Sheet, SheetContent } from "@/ui/components/ui/sheet";
import { formatBaseUnits, isDecimalInput, parseDecimal } from "@/ui/utils/units";

export function EditLimitSheet({
  open,
  onOpenChange,
  symbol,
  decimals,
  currentAmount,
  isUnlimited,
  tokenBalance,
  onApply,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  symbol: string;
  decimals: number | null;
  currentAmount: string;
  isUnlimited: boolean;
  tokenBalance: string | null;
  onApply: (nextAmountBaseUnits: string) => void;
}>) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        {open && (
          <EditLimitForm
            symbol={symbol}
            decimals={decimals}
            currentAmount={currentAmount}
            isUnlimited={isUnlimited}
            tokenBalance={tokenBalance}
            onApply={(nextAmount) => {
              onApply(nextAmount);
              onOpenChange(false);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function EditLimitForm({
  symbol,
  decimals,
  currentAmount,
  isUnlimited,
  tokenBalance,
  onApply,
}: Readonly<{
  symbol: string;
  decimals: number | null;
  currentAmount: string;
  isUnlimited: boolean;
  tokenBalance: string | null;
  onApply: (nextAmountBaseUnits: string) => void;
}>) {
  const { t } = useTranslation(["wallet", "common"]);
  const errorId = useId();
  const effectiveDecimals = decimals ?? 0;

  const [unlimited, setUnlimited] = useState(isUnlimited);
  const [amountInput, setAmountInput] = useState(
    isUnlimited ? "" : decimals !== null ? formatBaseUnits(currentAmount, decimals) : currentAmount,
  );

  const parsedAmount = unlimited ? null : parseDecimal(amountInput, effectiveDecimals);
  const formattedBalance =
    tokenBalance !== null ? (decimals !== null ? formatBaseUnits(tokenBalance, decimals) : tokenBalance) : null;

  const errorMessage = parsedAmount !== null && parsedAmount > UINT256_MAX ? t("approvalLimitTooLarge") : null;
  const canApply = unlimited || (errorMessage === null && parsedAmount !== null);

  function handleSelectBalance() {
    if (formattedBalance === null) return;
    setUnlimited(false);
    setAmountInput(formattedBalance);
  }

  function handleSelectUnlimited() {
    setUnlimited(true);
    setAmountInput("");
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canApply) return;
        if (unlimited) {
          onApply(UINT256_MAX.toString());
          return;
        }
        if (parsedAmount !== null) {
          onApply(parsedAmount.toString());
        }
      }}
    >
      <SheetHeader title={t("approvalEditLimitTitle")} />

      <div className="flex flex-col gap-2">
        <InputGroup className="h-12 rounded-xl bg-background">
          <InputGroupInput
            type="text"
            dir="ltr"
            inputMode={effectiveDecimals === 0 ? "numeric" : "decimal"}
            placeholder={unlimited ? t("approvalEditLimitUnlimitedPreset") : "0"}
            aria-label={t("approvalEditLimitTitle")}
            aria-invalid={errorMessage !== null || undefined}
            aria-describedby={errorMessage ? errorId : undefined}
            className="text-sm font-semibold"
            value={amountInput}
            onChange={(event) => {
              const next = event.target.value;
              if (!isDecimalInput(next, effectiveDecimals)) return;
              if (unlimited) setUnlimited(false);
              setAmountInput(next);
            }}
          />
          <InputGroupAddon align="inline-end" className="text-xs font-medium text-muted-foreground">
            {symbol}
          </InputGroupAddon>
        </InputGroup>

        {errorMessage && (
          <p id={errorId} role="alert" className="px-1 text-xs text-destructive-foreground">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 px-1">
          {formattedBalance !== null && (
            <button
              type="button"
              onClick={handleSelectBalance}
              className="h-7 cursor-pointer rounded-full bg-secondary px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              {t("approvalEditLimitBalancePreset", { amount: formattedBalance })}
            </button>
          )}
          <button
            type="button"
            onClick={handleSelectUnlimited}
            className={`h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
              unlimited ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground hover:bg-accent"
            }`}
          >
            {t("approvalEditLimitUnlimitedPreset")}
          </button>
        </div>
      </div>

      <p className="px-1 text-xs leading-relaxed font-medium text-muted-foreground">{t("approvalEditLimitHint")}</p>

      <Button type="submit" className="h-11 w-full" disabled={!canApply}>
        {t("apply", { ns: "common" })}
      </Button>
    </form>
  );
}
