import {
  type Account,
  type AccountGroupId,
  type Eip155FeeInput,
  formatDisplayAddress,
  type PreparedTransaction,
  type TransferAmountInput,
  type TransferQuote,
} from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { TransactionConfirmBody } from "@/ui/namespaces/eip155/transactions/TransactionConfirmBody";
import { TotalCostRow, TransferSummaryCard } from "@/ui/namespaces/eip155/transactions/TransferSummaryCard";
import { Button } from "@/ui/primitives/button";
import { formatBaseUnits } from "@/ui/utils/units";
import type { ResolvedAsset } from "@/ui/wallet/assets/findAsset";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { transferQuoteQueryOptions } from "@/ui/wallet/transactions/transactionQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function ReviewStep({
  accountGroupId,
  account,
  asset,
  to,
  amountInput,
  selectedFee,
  onBack,
  onSelectFee,
}: Readonly<{
  accountGroupId: AccountGroupId;
  account: Account;
  asset: ResolvedAsset;
  to: string;
  amountInput: TransferAmountInput;
  selectedFee: Eip155FeeInput | undefined;
  onBack: () => void;
  onSelectFee: (fee: Eip155FeeInput) => void;
}>) {
  const { t } = useTranslation(["transactions", "common"]);
  const navigate = useNavigate();
  const { client: wallet } = useWallet();
  const { assetId, network } = asset;
  const isToken = asset.token !== undefined;
  const { symbol: assetSymbol, decimals: assetDecimals } = asset.metadata;
  const { symbol: feeSymbol, decimals: feeDecimals } = network.nativeCurrency;

  const [rejectionMessage, setRejectionMessage] = useState<string | null>(null);
  const displayRecipient = formatDisplayAddress({ namespace: network.namespace, address: to });

  const quoteQuery = useQuery(
    transferQuoteQueryOptions(wallet, {
      namespace: network.namespace,
      accountId: account.accountId,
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
  const readyQuote = quote?.status === "ready" ? quote : null;

  const shortfallAlerts =
    quote?.status === "insufficient_balance" && !isQuoting ? getBalanceShortfallAlerts(quote, asset, t) : [];
  const sendAmount = resolveSendAmount(quote, amountInput, isToken);
  const sendAmountText = sendAmount !== null ? `${formatBaseUnits(sendAmount, assetDecimals)} ${assetSymbol}` : null;
  const nativeTotalCost =
    !isToken && readyQuote !== null
      ? (BigInt(readyQuote.sendAmount) + BigInt(readyQuote.fee.selected.estimatedFee)).toString()
      : undefined;

  function handleSelectFee(nextFee: Eip155FeeInput) {
    setRejectionMessage(null);
    onSelectFee(nextFee);
  }

  function handleConfirm() {
    if (!readyQuote || isQuoting || submitMutation.isPending) return;

    setRejectionMessage(null);
    submitMutation.mutate(readyQuote.prepared, {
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

  return (
    <>
      <title>{`${t("reviewSend")} · ARX`}</title>
      <PageHeader title={t("reviewSend")} onBack={onBack} />

      <div className="flex min-h-0 flex-1 flex-col">
        <TransactionConfirmBody
          namespace={network.namespace}
          network={network}
          accountId={account.accountId}
          account={{
            canonicalAddress: account.defaultAddress,
            displayAddress: formatDisplayAddress({ namespace: network.namespace, address: account.defaultAddress }),
          }}
          feeQuote={quote?.fee}
          isQuoting={isQuoting}
          feeDisabled={isQuoting || submitMutation.isPending}
          onSelectFee={handleSelectFee}
          topNotice={
            <>
              {rejectionMessage !== null && (
                <InlineStatus tone="destructive">
                  {rejectionMessage.trim()
                    ? t("transactionNotSentWithReason", { reason: rejectionMessage })
                    : t("transactionNotSent")}
                </InlineStatus>
              )}

              {quoteFailed && (
                <InlineStatus
                  tone="destructive"
                  action={
                    <button
                      type="button"
                      onClick={() => void quoteQuery.refetch()}
                      className="cursor-pointer font-semibold text-primary hover:underline"
                    >
                      {t("retry", { ns: "common" })}
                    </button>
                  }
                >
                  {t("feeEstimateFailed")}
                </InlineStatus>
              )}
            </>
          }
          summaryCard={
            <TransferSummaryCard
              namespace={network.namespace}
              amountText={sendAmountText}
              loading={isQuoting}
              displayRecipient={displayRecipient}
            />
          }
          extraDetails={
            readyQuote !== null && (
              <TotalCostRow
                assetAmountText={
                  nativeTotalCost === undefined
                    ? `${formatBaseUnits(readyQuote.sendAmount, assetDecimals)} ${assetSymbol}`
                    : undefined
                }
                nativeTotalAmount={nativeTotalCost}
                feeEstimated={readyQuote.fee.selected.estimatedFee}
                feeSymbol={feeSymbol}
                feeDecimals={feeDecimals}
              />
            )
          }
          bottomNotice={
            shortfallAlerts.length > 0 &&
            shortfallAlerts.map((alert) => (
              <InlineStatus
                key={alert.key}
                tone="destructive"
                action={
                  alert.showReceiveFeeLink ? (
                    <Link
                      to="/wallet/receive/$accountGroupId/$accountId"
                      params={{ accountGroupId, accountId: account.accountId }}
                      search={{ chainRef: network.chainRef }}
                      className="font-semibold text-primary hover:underline"
                    >
                      {t("receiveAsset", { symbol: feeSymbol })}
                    </Link>
                  ) : undefined
                }
              >
                {alert.message}
              </InlineStatus>
            ))
          }
        />

        <footer className="shrink-0 px-3.5 pt-2 pb-3.5">
          <Button
            type="button"
            className="h-11 w-full"
            loading={submitMutation.isPending || isQuoting}
            disabled={!readyQuote || isQuoting || submitMutation.isPending}
            onClick={handleConfirm}
          >
            {submitMutation.isPending ? t("sending") : t("confirmSend")}
          </Button>
        </footer>
      </div>
    </>
  );
}

type BalanceShortfallAlert = Readonly<{
  key: "asset" | "fee";
  message: string;
  showReceiveFeeLink?: boolean;
}>;

function getBalanceShortfallAlerts(
  quote: Extract<TransferQuote, { status: "insufficient_balance" }>,
  asset: ResolvedAsset,
  t: TFunction<readonly ["transactions", "common"]>,
): BalanceShortfallAlert[] {
  const { symbol: assetSymbol, decimals: assetDecimals } = asset.metadata;
  const { symbol: feeSymbol, decimals: feeDecimals } = asset.network.nativeCurrency;

  if (!asset.token) {
    if (quote.maxSendableAmount && BigInt(quote.maxSendableAmount) > 0n) {
      return [
        {
          key: "asset",
          message: t("exceedsBalanceWithMax", {
            amount: formatBaseUnits(quote.maxSendableAmount, assetDecimals),
            symbol: assetSymbol,
          }),
        },
      ];
    }

    return [
      {
        key: "asset",
        message: quote.maxSendableAmount === "0" ? t("insufficientBalanceForFee") : t("exceedsBalance"),
      },
    ];
  }

  const alerts: BalanceShortfallAlert[] = [];
  const assetShortfall = quote.shortfalls.find((item) => item.assetId === asset.assetId);
  const feeShortfall = quote.shortfalls.find((item) => item.assetId === quote.feeAssetId);

  if (assetShortfall) {
    alerts.push({
      key: "asset",
      message: quote.maxSendableAmount === "0" ? t("noAvailableBalance") : t("exceedsBalance"),
    });
  }

  if (feeShortfall) {
    alerts.push({
      key: "fee",
      message: t("insufficientNativeFeeBalanceWithRequired", {
        network: getNetworkLabel(asset.network),
        symbol: feeSymbol,
        amount: formatBaseUnits(feeShortfall.required, feeDecimals),
      }),
      showReceiveFeeLink: true,
    });
  }

  return alerts;
}

function resolveSendAmount(
  quote: TransferQuote | undefined,
  amountInput: TransferAmountInput,
  isToken: boolean,
): string | null {
  if (quote?.status === "ready") return quote.sendAmount;
  if (amountInput.type === "exact") return amountInput.value;
  if (isToken && quote?.status === "insufficient_balance") return quote.maxSendableAmount ?? null;
  return null;
}
