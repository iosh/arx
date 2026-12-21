import {
  Eip155CancellationUnavailableError,
  type Network,
  type PreparedTransaction,
  type TransactionId,
  type TransactionReplacementType,
  TransactionReplacementUnavailableError,
  WalletLockedError,
} from "@arx/core/wallet";
import { isWalletApiError, WalletChannelDisconnectedError } from "@arx/wallet-api/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { XCircle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SheetHeader } from "@/ui/components/SheetHeader";
import { Alert, AlertDescription } from "@/ui/components/ui/alert";
import { Button } from "@/ui/components/ui/button";
import { Sheet, SheetContent, SheetDescription } from "@/ui/components/ui/sheet";
import { Spinner } from "@/ui/components/ui/spinner";
import { formatBaseUnits } from "@/ui/utils/units";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { replacementQuoteQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

export function ReplacementSheet({
  transactionId,
  network,
  type,
  isAcceleratingCancel,
  onSubmittedUnknown,
  onClose,
}: Readonly<{
  transactionId: TransactionId;
  network: Network | undefined;
  type: TransactionReplacementType;
  isAcceleratingCancel: boolean;
  onSubmittedUnknown(): void;
  onClose(): void;
}>) {
  const { t } = useTranslation(["wallet", "common"]);
  const { client: wallet } = useWallet();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const feeSymbol = network?.nativeCurrency.symbol ?? "";
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  const quoteQuery = useQuery(replacementQuoteQueryOptions(wallet, { transactionId, type }));

  const submitMutation = useMutation({
    mutationFn: (prepared: PreparedTransaction) => wallet.transactions.submit(prepared),
    gcTime: 0,
  });

  const isSubmitting = submitMutation.isPending;
  const isRefreshingQuote = quoteQuery.isFetching;
  const quote = quoteQuery.data;

  const title = isAcceleratingCancel
    ? t("speedUpCancelTitle")
    : type === "speed-up"
      ? t("speedUpTitle")
      : t("cancelTransactionTitle");

  const description = isAcceleratingCancel
    ? t("speedUpCancelDescription")
    : type === "speed-up"
      ? t("speedUpDescription")
      : t("cancelTransactionDescription", { symbol: feeSymbol });

  const confirmLabel = isAcceleratingCancel
    ? t("speedUpCancelAction")
    : type === "speed-up"
      ? t("speedUpAction")
      : t("cancelTransactionAction");

  const feeLabel = type === "speed-up" || isAcceleratingCancel ? t("newNetworkFee") : t("networkFee");

  function isUnrecoverableError(error: unknown): boolean {
    if (isWalletApiError(error, Eip155CancellationUnavailableError)) return true;
    if (isWalletApiError(error, TransactionReplacementUnavailableError)) {
      const reason = error.details && typeof error.details === "object" ? error.details.reason : undefined;
      return reason !== "superseded";
    }
    return false;
  }

  function formatKnownError(error: unknown, fallback: string): string {
    if (isWalletApiError(error, WalletChannelDisconnectedError)) {
      return t("operationOutcomeUnknown");
    }
    if (isWalletApiError(error, Eip155CancellationUnavailableError)) {
      return t("cancelUnavailableAccountHasCode");
    }
    if (isWalletApiError(error, TransactionReplacementUnavailableError)) {
      return t("replacementUnavailable");
    }
    return fallback;
  }

  function handleConfirm() {
    if (quote?.status !== "ready" || isSubmitting || isRefreshingQuote) return;
    setSubmitError(null);

    submitMutation.mutate(quote.prepared, {
      onSuccess: (submission) => {
        if (submission.status === "rejected") {
          setSubmitError(submission.failure.message.trim() || t("replacementFailed"));
          void quoteQuery.refetch();
          return;
        }
        if (submission.status === "unknown") {
          onSubmittedUnknown();
        }
        onClose();
      },
      onError: (error) => {
        if (isWalletApiError(error, WalletLockedError)) return;
        setSubmitError(formatKnownError(error, t("replacementFailed")));
        if (!isWalletApiError(error, WalletChannelDisconnectedError) && !isUnrecoverableError(error)) {
          void quoteQuery.refetch();
        }
      },
    });
  }

  const quoteError = quoteQuery.isError ? formatKnownError(quoteQuery.error, t("feeEstimateFailed")) : null;
  const canRetryQuote = quoteQuery.isError && !isUnrecoverableError(quoteQuery.error);
  const shortfallMessage =
    quote?.status === "insufficient_balance"
      ? t("insufficientFeeForReplacement", {
          amount: formatBaseUnits(quote.shortfall.shortfall, feeDecimals),
          symbol: feeSymbol,
        })
      : null;
  const errorMessage = quoteError ?? shortfallMessage ?? submitError;

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <SheetContent className="gap-4 bg-background">
        <SheetHeader title={title} closeDisabled={isSubmitting} />

        <SheetDescription className="text-sm leading-relaxed text-muted-foreground">{description}</SheetDescription>

        <div className="flex items-center justify-between gap-4 py-1 text-sm">
          <span className="shrink-0 text-muted-foreground">{feeLabel}</span>
          <div className="min-w-0 text-right">
            {isRefreshingQuote && !quote ? (
              <Spinner aria-hidden="true" className="size-4 text-muted-foreground" />
            ) : quote ? (
              <span dir="ltr" className="font-semibold text-foreground wrap-anywhere">
                {`${formatBaseUnits(quote.estimatedFee, feeDecimals)} ${feeSymbol}`}
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        </div>

        {errorMessage && (
          <Alert variant="destructive" className="rounded-xl border-0 bg-destructive-subtle px-3 py-2.5">
            <XCircle aria-hidden="true" />
            <AlertDescription className="flex w-full items-center justify-between gap-2 text-xs text-destructive-foreground">
              <span className="min-w-0 flex-1 wrap-anywhere">{errorMessage}</span>
              {canRetryQuote && (
                <button
                  type="button"
                  onClick={() => void quoteQuery.refetch()}
                  className="shrink-0 font-medium underline"
                >
                  {t("retry", { ns: "common" })}
                </button>
              )}
            </AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={quote?.status !== "ready" || isSubmitting || isRefreshingQuote}
          onClick={handleConfirm}
        >
          {(isSubmitting || (isRefreshingQuote && submitError !== null)) && (
            <Spinner aria-hidden="true" className="size-4" />
          )}
          {confirmLabel}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
