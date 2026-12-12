import {
  type AccountId,
  type AssetId,
  formatDisplayAddress,
  formatNativeAssetId,
  type Network,
} from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useNavigate } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { User, XCircle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { formatBaseUnits, formatShortHex, parseDecimalToBaseUnits } from "@/ui/utils/units";
import { useSelectedAccount } from "@/ui/wallet/accounts/useAccounts";
import { assetBalancesQueryOptions } from "@/ui/wallet/assets/assetBalanceQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSource } from "@/ui/wallet/keyring/useMnemonicSources";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";

export function AmountPage({
  assetId,
  to,
  initialAmount,
  initialMax = false,
}: Readonly<{
  assetId: AssetId;
  to: string;
  initialAmount?: string;
  initialMax?: boolean;
}>) {
  const { t } = useTranslation("wallet");
  const selectedAccount = useSelectedAccount();
  const networksQuery = useNetworks();

  const accountGroup = selectedAccount.data;
  const { data: mnemonicSource } = useMnemonicSource(accountGroup);
  const account = accountGroup?.accounts[0];

  if (selectedAccount.isSuccess && !account) return <Navigate to="/wallet" replace />;
  if (!accountGroup || !account || !networksQuery.isSuccess) {
    return (
      <main className="flex h-full flex-col font-sans">
        <title>{`${t("send")} · ARX`}</title>
        <PageHeader title={t("send")} />
      </main>
    );
  }

  const network = networksQuery.data.find((item) => formatNativeAssetId(item.chainRef) === assetId);
  if (!network) return <Navigate to="/wallet" replace />;

  const accountName = getAccountName(accountGroup, t);
  const accountContext = mnemonicSource ? `${mnemonicSource.name} · ${accountName}` : accountName;

  return (
    <main className="flex h-full flex-col font-sans">
      <AmountContent
        accountId={account.accountId}
        assetId={assetId}
        network={network}
        to={to}
        subtitle={`${getNetworkLabel(network)} · ${accountContext}`}
        initialAmount={initialAmount}
        initialMax={initialMax}
      />
    </main>
  );
}

function AmountContent({
  accountId,
  assetId,
  network,
  to,
  subtitle,
  initialAmount,
  initialMax,
}: Readonly<{
  accountId: AccountId;
  assetId: AssetId;
  network: Network;
  to: string;
  subtitle: string;
  initialAmount?: string;
  initialMax: boolean;
}>) {
  const { t } = useTranslation(["wallet", "common"]);
  const navigate = useNavigate();
  const { client: wallet } = useWallet();

  const { symbol, decimals } = network.nativeCurrency;
  const title = t("sendAssetTitle", { symbol });
  const displayRecipient = formatDisplayAddress({ namespace: network.namespace, address: to });

  const [mode, setMode] = useState<"exact" | "max">(initialMax ? "max" : "exact");
  const [rawInput, setRawInput] = useState(initialAmount ?? "");

  const balances = useQuery(assetBalancesQueryOptions(wallet, { accountId, chainRef: network.chainRef }));
  const availableBalance = balances.data?.find((item) => item.assetId === assetId)?.balance ?? null;
  const formattedAvailable = availableBalance !== null ? formatBaseUnits(availableBalance, decimals) : null;

  const { baseUnits, error } = validateAmount(mode, rawInput, decimals, availableBalance, t);
  const canContinue = mode === "max" ? error === null : baseUnits !== null && error === null;
  const displayValue = mode === "max" ? (formattedAvailable ?? rawInput) : rawInput;

  function handleContinue() {
    if (!canContinue) return;

    void navigate({
      to: "/wallet/send/review",
      search: mode === "max" ? { assetId, to, max: true } : { assetId, to, amount: baseUnits ?? undefined },
    });
  }

  return (
    <>
      <title>{`${title} · ARX`}</title>
      <PageHeader title={title} subtitle={subtitle} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3.5 pb-3.5">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <div className="flex shrink-0 items-center gap-3 rounded-2xl bg-card px-3.5 py-3 shadow-[0_1px_3px_var(--shadow)]">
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
              onClick={() => void navigate({ to: "/wallet/send/recipient", search: { assetId, to } })}
              className="shrink-0 rounded-md px-1.5 py-1 text-xs font-medium text-brand outline-none hover:text-brand-hover focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("edit", { ns: "common" })}
            </button>
          </div>

          <section
            aria-label={title}
            className={`flex shrink-0 flex-col gap-4 rounded-2xl border bg-card p-4 shadow-[0_1px_3px_var(--shadow)] ${
              mode === "max" && error === null ? "border-brand" : "border-transparent"
            }`}
          >
            <div className="flex items-baseline gap-2">
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={displayValue}
                onChange={(event) => {
                  setMode("exact");
                  setRawInput(event.target.value);
                }}
                placeholder="0"
                aria-label={title}
                aria-invalid={error !== null || undefined}
                className={`min-w-0 flex-1 bg-transparent text-3xl leading-10 font-semibold outline-none placeholder:text-placeholder ${
                  error !== null ? "text-destructive" : "text-foreground"
                }`}
              />
              <span className="shrink-0 text-lg font-medium text-muted-foreground">{symbol}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs text-muted-foreground">
                {formattedAvailable !== null ? t("availableBalance", { amount: formattedAvailable, symbol }) : "—"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode("max");
                  if (formattedAvailable !== null) setRawInput(formattedAvailable);
                }}
                aria-pressed={mode === "max"}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                  mode === "max"
                    ? "border border-brand bg-brand-subtle text-brand"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {t("max")}
              </button>
            </div>
          </section>

          {mode === "max" && error === null && (
            <p className="px-1 text-xs leading-4 text-muted-foreground">{t("maxAmountHint")}</p>
          )}

          {error !== null && (
            <p role="alert" className="flex items-start gap-1.5 px-1 text-xs leading-4 text-destructive-foreground">
              <XCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <span>{error}</span>
            </p>
          )}
        </div>

        <Button type="button" className="h-11 w-full shrink-0" disabled={!canContinue} onClick={handleContinue}>
          {t("continue", { ns: "common" })}
        </Button>
      </div>
    </>
  );
}

function validateAmount(
  mode: "exact" | "max",
  rawInput: string,
  decimals: number,
  availableBalance: string | null,
  t: TFunction<["wallet", "common"]>,
): { baseUnits: string | null; error: string | null } {
  if (mode === "max") {
    const error = availableBalance !== null && BigInt(availableBalance) === 0n ? t("insufficientBalanceForFee") : null;
    return { baseUnits: null, error };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) return { baseUnits: null, error: null };

  const baseUnits = parseDecimalToBaseUnits(trimmed, decimals);
  if (baseUnits === null) {
    const isTooManyDecimals = (trimmed.split(".")[1]?.length ?? 0) > decimals && /^\d*\.\d+$/.test(trimmed);
    return {
      baseUnits: null,
      error: isTooManyDecimals ? t("amountTooManyDecimals", { decimals }) : t("invalidAmount"),
    };
  }

  if (availableBalance !== null && BigInt(baseUnits) > BigInt(availableBalance)) {
    return { baseUnits, error: t("exceedsBalance") };
  }

  return { baseUnits, error: null };
}
