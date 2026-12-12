import {
  type AccountId,
  type AssetId,
  type Eip155FeeLevel,
  type Eip155TransferFeeInput,
  formatDisplayAddress,
  formatNativeAssetId,
  type Network,
  type PreparedTransaction,
  type TransferAmountInput,
} from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useNavigate } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { ChevronRight, XCircle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { Alert, AlertDescription } from "@/ui/components/ui/alert";
import { Button } from "@/ui/components/ui/button";
import { getNamespaceUi } from "@/ui/namespaces";
import { formatBaseUnits } from "@/ui/utils/units";
import { useSelectedAccount } from "@/ui/wallet/accounts/useAccounts";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSource } from "@/ui/wallet/keyring/useMnemonicSources";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { transferQuoteQueryOptions } from "@/ui/wallet/transactions/transactionQueries";
import { useRecentRecipients } from "@/ui/wallet/transactions/useRecentRecipients";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

import { FeeSheet } from "./FeeSheet";

export function ReviewPage({
  assetId,
  to,
  amount,
  max = false,
}: Readonly<{
  assetId: AssetId;
  to: string;
  amount?: string;
  max?: boolean;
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
        <title>{`${t("reviewSend")} · ARX`}</title>
        <PageHeader title={t("reviewSend")} />
      </main>
    );
  }

  const network = networksQuery.data.find((item) => formatNativeAssetId(item.chainRef) === assetId);
  if (!network) return <Navigate to="/wallet" replace />;

  const accountName = getAccountName(accountGroup, t);
  const accountContext = mnemonicSource ? `${mnemonicSource.name} · ${accountName}` : accountName;
  const amountInput: TransferAmountInput = max ? { type: "max" } : { type: "exact", value: amount ?? "0" };

  return (
    <main className="flex h-full flex-col font-sans">
      <ReviewContent
        accountId={account.accountId}
        accountName={accountName}
        assetId={assetId}
        network={network}
        to={to}
        amountInput={amountInput}
        subtitle={`${getNetworkLabel(network)} · ${accountContext}`}
      />
    </main>
  );
}

function ReviewContent({
  accountId,
  accountName,
  assetId,
  network,
  to,
  amountInput,
  subtitle,
}: Readonly<{
  accountId: AccountId;
  accountName: string;
  assetId: AssetId;
  network: Network;
  to: string;
  amountInput: TransferAmountInput;
  subtitle: string;
}>) {
  const { t } = useTranslation(["wallet", "common"]);
  const navigate = useNavigate();
  const { client: wallet } = useWallet();
  const { GroupedAddress } = getNamespaceUi(network.namespace);
  const { symbol, decimals } = network.nativeCurrency;

  const [selectedFee, setSelectedFee] = useState<Eip155TransferFeeInput | undefined>(undefined);
  const [feeSheetOpen, setFeeSheetOpen] = useState(false);
  const [rejectionMessage, setRejectionMessage] = useState<string | null>(null);

  const recentRecipients = useRecentRecipients(accountId);
  const sentCount = recentRecipients.find((item) => item.canonicalAddress === to.toLowerCase())?.count ?? 0;
  const displayRecipient = formatDisplayAddress({ namespace: network.namespace, address: to });

  const quoteQuery = useQuery(
    transferQuoteQueryOptions(wallet, {
      namespace: "eip155",
      accountId,
      assetId,
      to,
      amount: amountInput,
      fee: selectedFee,
    }),
  );

  const submitMutation = useWalletMutation({
    mutationFn: (prepared: PreparedTransaction) => wallet.transactions.submit(prepared),
  });

  const quote = quoteQuery.data;
  const isQuoting = quoteQuery.isFetching;
  const quoteFailed = quoteQuery.isError && !isQuoting;

  function handleSelectFee(nextFee: Eip155TransferFeeInput) {
    setRejectionMessage(null);
    setSelectedFee(nextFee);
  }

  function handleConfirm() {
    if (quote?.status !== "ready" || isQuoting || submitMutation.isPending) return;

    setRejectionMessage(null);
    submitMutation.mutate(quote.prepared, {
      onSuccess: (submission) => {
        if (submission.status === "rejected") {
          setRejectionMessage(submission.failure.message);
          void quoteQuery.refetch();
          return;
        }

        void navigate({
          to: "/wallet/activity/$transactionId",
          params: { transactionId: submission.transactionId },
          search: submission.status === "unknown" ? { broadcastUnknown: true } : {},
          replace: true,
        });
      },
    });
  }

  const readyQuote = quote?.status === "ready" ? quote : null;
  const insufficientQuote = quote?.status === "insufficient_balance" ? quote : null;
  const sendAmount = readyQuote?.sendAmount ?? (amountInput.type === "exact" ? amountInput.value : null);

  const feeSelected = quote?.fee.selected;
  const feeLabel = feeSelected
    ? feeSelected.type === "level"
      ? formatFeeLevelLabel(feeSelected.level, t)
      : t("feeCustom")
    : null;

  const totalCost =
    readyQuote !== null
      ? (BigInt(readyQuote.sendAmount) + BigInt(readyQuote.fee.selected.estimatedFee)).toString()
      : null;

  return (
    <>
      <title>{`${t("reviewSend")} · ARX`}</title>
      <PageHeader title={t("reviewSend")} subtitle={subtitle} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3.5 pb-3.5">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {rejectionMessage !== null && (
            <Alert variant="destructive" className="shrink-0 rounded-2xl border-0 bg-destructive-subtle px-3.5 py-3">
              <XCircle aria-hidden="true" />
              <AlertDescription className="text-xs leading-4 text-destructive-foreground wrap-anywhere">
                {rejectionMessage.trim()
                  ? t("transactionNotSentWithReason", { reason: rejectionMessage })
                  : t("transactionNotSent")}
              </AlertDescription>
            </Alert>
          )}

          {quoteFailed && (
            <Alert variant="destructive" className="shrink-0 rounded-2xl border-0 bg-destructive-subtle px-3.5 py-3">
              <XCircle aria-hidden="true" />
              <AlertDescription className="flex w-full items-center justify-between gap-2 text-xs text-destructive-foreground">
                <span>{t("feeEstimateFailed")}</span>
                <button
                  type="button"
                  onClick={() => void quoteQuery.refetch()}
                  className="shrink-0 font-medium text-brand hover:underline"
                >
                  {t("retry", { ns: "common" })}
                </button>
              </AlertDescription>
            </Alert>
          )}

          {insufficientQuote && !isQuoting && (
            <Alert variant="destructive" className="shrink-0 rounded-2xl border-0 bg-destructive-subtle px-3.5 py-3">
              <XCircle aria-hidden="true" />
              <AlertDescription className="text-xs leading-4 text-destructive-foreground">
                {insufficientQuote.maxSendableAmount && BigInt(insufficientQuote.maxSendableAmount) > 0n
                  ? t("exceedsBalanceWithMax", {
                      amount: formatBaseUnits(insufficientQuote.maxSendableAmount, decimals),
                      symbol,
                    })
                  : insufficientQuote.maxSendableAmount === "0"
                    ? t("insufficientBalanceForFee")
                    : t("exceedsBalance")}
              </AlertDescription>
            </Alert>
          )}

          <section
            aria-label={t("send")}
            className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]"
          >
            <div className="flex flex-col gap-1">
              <p className="text-xs text-muted-foreground">{t("send")}</p>
              {sendAmount !== null ? (
                <p dir="ltr" className="text-3xl leading-10 font-semibold wrap-anywhere">
                  {formatBaseUnits(sendAmount, decimals)} {symbol}
                </p>
              ) : isQuoting ? (
                <span
                  aria-hidden="true"
                  className="h-9 w-36 animate-pulse rounded bg-muted motion-reduce:animate-none"
                />
              ) : (
                <p className="text-3xl leading-10 font-semibold">—</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                {sentCount > 0
                  ? `${t("recipientAddress")} · ${t("sentTimes", { count: sentCount })}`
                  : t("recipientAddress")}
              </p>
              <div dir="ltr">
                <GroupedAddress address={displayRecipient} />
              </div>
            </div>
          </section>

          <section className="flex shrink-0 flex-col rounded-2xl bg-card px-4 py-1 text-sm shadow-[0_1px_3px_var(--shadow)]">
            <dl className="divide-y divide-border">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="shrink-0 text-muted-foreground">{t("network")}</dt>
                <dd className="flex min-w-0 items-center gap-1.5 text-right font-medium">
                  <span className="truncate">{getNetworkLabel(network)}</span>
                  {network.isTestnet && (
                    <span className="shrink-0 rounded bg-secondary px-1 text-xs font-normal text-muted-foreground">
                      {t("testnet")}
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="shrink-0 text-muted-foreground">{t("sendingAccount")}</dt>
                <dd className="min-w-0 truncate text-right font-medium">{accountName}</dd>
              </div>

              <div className="py-2">
                <button
                  type="button"
                  disabled={!quote || isQuoting || submitMutation.isPending}
                  onClick={() => setFeeSheetOpen(true)}
                  className="flex w-full items-center justify-between gap-4 rounded-xl py-1 text-left outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="shrink-0 text-muted-foreground">{t("networkFee")}</span>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 text-right">
                      {feeSelected ? (
                        <>
                          <span dir="ltr" className="block font-medium wrap-anywhere">
                            {formatBaseUnits(feeSelected.estimatedFee, decimals)} {symbol}
                          </span>
                          {feeLabel && <span className="block text-xs text-muted-foreground">{feeLabel}</span>}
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

              {totalCost !== null && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted-foreground">{t("totalCost")}</dt>
                  <dd dir="ltr" className="min-w-0 text-right font-semibold wrap-anywhere">
                    {formatBaseUnits(totalCost, decimals)} {symbol}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        <Button
          type="button"
          className="h-11 w-full shrink-0"
          loading={submitMutation.isPending || isQuoting}
          disabled={!readyQuote || isQuoting || submitMutation.isPending}
          onClick={handleConfirm}
        >
          {submitMutation.isPending ? t("sending") : t("confirmSend")}
        </Button>
      </div>

      {quote && (
        <FeeSheet
          open={feeSheetOpen}
          feeQuote={quote.fee}
          symbol={symbol}
          decimals={decimals}
          onOpenChange={setFeeSheetOpen}
          onSelectFee={handleSelectFee}
        />
      )}
    </>
  );
}

export function formatFeeLevelLabel(level: Eip155FeeLevel, t: TFunction<["wallet", "common"]>): string {
  switch (level) {
    case "slow":
      return t("feeLevelSlow");
    case "standard":
      return t("feeLevelStandard");
    case "fast":
      return t("feeLevelFast");
  }
}
