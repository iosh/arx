import {
  Eip155CancellationUnavailableError,
  type Network,
  type PreparedTransaction,
  type TransactionId,
  type TransactionReplacementType,
  TransactionReplacementUnavailableError,
  type TransactionSubmission,
  WalletLockedError,
} from "@arx/core/wallet";
import { isWalletApiError, WalletChannelDisconnectedError } from "@arx/wallet-api/client";
import { type UseMutateFunction, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Callout } from "@/ui/layout/Callout";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { Sheet, SheetContent, SheetDescription } from "@/ui/primitives/sheet";
import { Spinner } from "@/ui/primitives/spinner";
import { formatBaseUnits } from "@/ui/utils/units";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { replacementQuoteQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

export type ReplacementDraft = Readonly<{
  type: TransactionReplacementType;
  isAcceleratingCancel: boolean;
}>;

export function ReplacementSheet({
  open,
  onOpenChange,
  transactionId,
  network,
  draft,
  onSubmittedUnknown,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transactionId: TransactionId;
  network: Network | undefined;
  draft: ReplacementDraft | null;
  onSubmittedUnknown(): void;
}>) {
  const { client: wallet } = useWallet();
  const submitMutation = useMutation({
    mutationFn: (prepared: PreparedTransaction) => wallet.transactions.submit(prepared),
    gcTime: 0,
  });
  const isSubmitting = submitMutation.isPending;

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isSubmitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <SheetContent>
        {open && draft && (
          <ReplacementSheetBody
            key={`${transactionId}:${draft.type}:${draft.isAcceleratingCancel}`}
            transactionId={transactionId}
            network={network}
            type={draft.type}
            isAcceleratingCancel={draft.isAcceleratingCancel}
            isSubmitting={isSubmitting}
            onSubmit={submitMutation.mutate}
            onSubmittedUnknown={onSubmittedUnknown}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function ReplacementSheetBody({
  transactionId,
  network,
  type,
  isAcceleratingCancel,
  isSubmitting,
  onSubmit,
  onSubmittedUnknown,
  onClose,
}: Readonly<{
  transactionId: TransactionId;
  network: Network | undefined;
  type: TransactionReplacementType;
  isAcceleratingCancel: boolean;
  isSubmitting: boolean;
  onSubmit: UseMutateFunction<TransactionSubmission, Error, PreparedTransaction>;
  onSubmittedUnknown(): void;
  onClose(): void;
}>) {
  const { t } = useTranslation(["transactions", "common"]);
  const { client: wallet } = useWallet();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const feeSymbol = network?.nativeCurrency.symbol ?? "";
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  const quoteQuery = useQuery(replacementQuoteQueryOptions(wallet, { transactionId, type }));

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
      return t("common:operationOutcomeUnknown");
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

    onSubmit(quote.prepared, {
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
    <>
      <SheetHeader title={title} closeDisabled={isSubmitting} />

      <SheetDescription className="text-sm leading-relaxed text-muted-foreground">{description}</SheetDescription>

      <div className="flex items-center justify-between gap-4 rounded-xl bg-secondary px-3.5 py-3 text-sm">
        <span className="shrink-0 text-muted-foreground">{feeLabel}</span>
        <div className="min-w-0 text-right">
          {isRefreshingQuote && !quote ? (
            <Spinner aria-hidden="true" className="size-4 text-muted-foreground" />
          ) : quote ? (
            <span dir="ltr" className="font-semibold tabular-nums text-foreground wrap-anywhere">
              {`${formatBaseUnits(quote.estimatedFee, feeDecimals)} ${feeSymbol}`}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </div>
      </div>

      {errorMessage && (
        <Callout
          tone="destructive"
          action={
            canRetryQuote ? (
              <button
                type="button"
                onClick={() => void quoteQuery.refetch()}
                className="shrink-0 cursor-pointer font-medium underline"
              >
                {t("retry", { ns: "common" })}
              </button>
            ) : undefined
          }
        >
          {errorMessage}
        </Callout>
      )}

      <Button
        type="button"
        className="w-full"
        loading={isSubmitting || (isRefreshingQuote && submitError !== null)}
        disabled={quote?.status !== "ready" || isSubmitting || isRefreshingQuote}
        onClick={handleConfirm}
      >
        {confirmLabel}
      </Button>
    </>
  );
}
