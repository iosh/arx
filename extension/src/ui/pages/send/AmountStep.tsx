import { type AccountGroupId, type AccountId, formatDisplayAddress, formatNativeAssetId } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { User } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { formatBaseUnits, formatShortHex, isDecimalInput, parseDecimal } from "@/ui/utils/units";
import { assetBalancesQueryOptions } from "@/ui/wallet/assets/assetBalanceQueries";
import type { ResolvedAsset } from "@/ui/wallet/assets/findAsset";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export function AmountStep({
  accountGroupId,
  accountId,
  asset,
  to,
  subtitle,
  initialMode,
  initialAmount,
  onBack,
  onEditRecipient,
  onContinue,
}: Readonly<{
  accountGroupId: AccountGroupId;
  accountId: AccountId;
  asset: ResolvedAsset;
  to: string;
  subtitle: string;
  initialMode: "exact" | "max";
  initialAmount: string;
  onBack: () => void;
  onEditRecipient: () => void;
  onContinue: (value: { mode: "exact" | "max"; rawAmount: string; baseUnits: string | null }) => void;
}>) {
  const { t } = useTranslation(["transactions", "common"]);
  const { client: wallet } = useWallet();
  const formId = useId();

  const { assetId, network } = asset;
  const isToken = asset.token !== undefined;
  const { symbol, decimals } = asset.metadata;
  const nativeSymbol = network.nativeCurrency.symbol;
  const title = t("sendAssetTitle", { symbol });
  const displayRecipient = formatDisplayAddress({ namespace: network.namespace, address: to });

  const [mode, setMode] = useState<"exact" | "max">(initialMode);
  const [amountInput, setAmountInput] = useState(initialAmount);

  const balances = useQuery(assetBalancesQueryOptions(wallet, { accountId, chainRef: network.chainRef }));
  const availableBalance = balances.data?.find((item) => item.assetId === assetId)?.balance ?? null;
  const nativeBalance =
    balances.data?.find((item) => item.assetId === formatNativeAssetId(network.chainRef))?.balance ?? null;
  const formattedAvailable = availableBalance !== null ? formatBaseUnits(availableBalance, decimals) : null;

  const parsedAmount = mode === "exact" ? parseDecimal(amountInput, decimals) : null;

  let errorMessage: string | null = null;
  if (mode === "max") {
    if (availableBalance !== null && BigInt(availableBalance) === 0n) {
      errorMessage = isToken ? t("noAvailableBalance") : t("insufficientBalanceForFee");
    }
  } else if (parsedAmount !== null && availableBalance !== null && parsedAmount > BigInt(availableBalance)) {
    errorMessage = t("exceedsBalance");
  }

  const insufficientNativeFee = isToken && nativeBalance !== null && BigInt(nativeBalance) === 0n;
  const canContinue = !insufficientNativeFee && errorMessage === null && (mode === "max" || parsedAmount !== null);
  const displayValue = mode === "max" ? (formattedAvailable ?? amountInput) : amountInput;

  return (
    <PageLayout
      title={title}
      header={<PageHeader title={title} subtitle={subtitle} onBack={onBack} />}
      footer={
        <Button type="submit" form={formId} className="w-full" disabled={!canContinue}>
          {t("continue", { ns: "common" })}
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canContinue) return;
          if (mode === "max") {
            onContinue({ mode: "max", rawAmount: formattedAvailable ?? amountInput, baseUnits: null });
            return;
          }
          if (parsedAmount !== null) {
            onContinue({ mode: "exact", rawAmount: amountInput, baseUnits: parsedAmount.toString() });
          }
        }}
      >
        <Card className="flex-row items-center gap-3 px-4 py-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"
          >
            <User className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{t("recipientAddress")}</p>
            <p dir="ltr" className="truncate font-mono text-sm font-semibold">
              {formatShortHex(displayRecipient)}
            </p>
          </div>
          <button
            type="button"
            onClick={onEditRecipient}
            className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-brand outline-none hover:text-brand-hover focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("edit", { ns: "common" })}
          </button>
        </Card>

        <Card
          aria-label={title}
          className={`gap-4 border p-4 ${
            mode === "max" && errorMessage === null ? "border-brand dark:border-brand" : "border-transparent"
          }`}
        >
          <div className="flex items-baseline gap-2">
            <input
              type="text"
              inputMode={decimals === 0 ? "numeric" : "decimal"}
              dir="ltr"
              placeholder="0"
              aria-label={title}
              aria-invalid={errorMessage !== null || undefined}
              className={`min-w-0 flex-1 bg-transparent text-3xl leading-10 font-semibold tabular-nums outline-none placeholder:text-placeholder ${
                errorMessage !== null ? "text-destructive" : "text-foreground"
              }`}
              value={displayValue}
              onChange={(event) => {
                const next = event.target.value;
                if (!isDecimalInput(next, decimals)) return;
                if (mode === "max") setMode("exact");
                setAmountInput(next);
              }}
            />
            <span className="shrink-0 text-lg font-medium text-muted-foreground">{symbol}</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs tabular-nums text-muted-foreground">
              {formattedAvailable !== null ? t("availableBalance", { amount: formattedAvailable, symbol }) : "—"}
            </p>
            <button
              type="button"
              onClick={() => {
                setMode("max");
                if (formattedAvailable !== null) setAmountInput(formattedAvailable);
              }}
              aria-pressed={mode === "max"}
              className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                mode === "max"
                  ? "border border-brand bg-brand-subtle text-brand"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {t("max")}
            </button>
          </div>
        </Card>

        {mode === "max" && !isToken && errorMessage === null && (
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("maxAmountHint")}</p>
        )}

        {errorMessage !== null && <InlineStatus tone="destructive">{errorMessage}</InlineStatus>}

        {insufficientNativeFee && (
          <InlineStatus
            tone="destructive"
            action={
              <Link
                to="/wallet/receive/$accountGroupId/$accountId"
                params={{ accountGroupId, accountId }}
                search={{ chainRef: network.chainRef }}
                className="font-semibold text-primary hover:underline"
              >
                {t("receiveAsset", { symbol: nativeSymbol })}
              </Link>
            }
          >
            {t("insufficientNativeFeeBalance", {
              network: getNetworkLabel(network),
              symbol: nativeSymbol,
            })}
          </InlineStatus>
        )}
      </form>
    </PageLayout>
  );
}
