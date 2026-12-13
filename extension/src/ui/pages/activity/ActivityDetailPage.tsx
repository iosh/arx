import {
  isNativeAssetId,
  type Network,
  type Transaction,
  type TransactionId,
  type TransactionReplacementStatus,
  type TransactionReplacementType,
} from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { ArrowUpRight, Ban, Check, CheckCircle2, Copy, HelpCircle, XCircle, Zap } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Spinner } from "@/ui/components/ui/spinner";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { getNamespaceUi } from "@/ui/namespaces";
import { ReplacementSheet } from "@/ui/pages/activity/ReplacementSheet";
import { formatDateTime } from "@/ui/utils/date";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { getExplorerTxLink } from "@/ui/utils/url";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import {
  formatOriginHost,
  getActivityAmount,
  getActivityRecipient,
  getActivityTitle,
  isDeductedStatus,
} from "@/ui/wallet/transactions/activityDisplay";
import { replacementStatusQueryOptions, transactionQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

type DetailDisplayStatus =
  | "pending"
  | "speeding-up"
  | "cancelling"
  | "confirmed"
  | "cancelled"
  | "failed"
  | "replaced"
  | "dropped";

type SheetDraft = Readonly<{
  type: TransactionReplacementType;
  isAcceleratingCancel: boolean;
}>;

export function ActivityDetailPage({
  transactionId,
  broadcastUnknown = false,
}: Readonly<{
  transactionId: TransactionId;
  broadcastUnknown?: boolean;
}>) {
  const { t } = useTranslation("wallet");
  const { client: wallet } = useWallet();
  const txQuery = useQuery(transactionQueryOptions(wallet, transactionId));
  const networksQuery = useNetworks();

  const tx = txQuery.data;
  const network = tx ? networksQuery.data?.find((item) => item.chainRef === tx.chainRef) : undefined;

  const replacementStatusQuery = useQuery(
    replacementStatusQueryOptions(wallet, tx?.state.status === "pending" ? tx.transactionId : undefined),
  );

  if (txQuery.isSuccess && !tx) {
    return (
      <main className="flex h-full flex-col font-sans">
        <title>{`${t("activityDetail")} · ARX`}</title>
        <PageHeader title={t("activityDetail")} />
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t("transactionNotFound")}</p>
      </main>
    );
  }

  if (!tx) {
    return (
      <main className="flex h-full flex-col font-sans">
        <title>{`${t("activityDetail")} · ARX`}</title>
        <PageHeader title={t("activityDetail")} />
      </main>
    );
  }

  return (
    <main className="flex h-full flex-col font-sans">
      <ActivityDetailContent
        tx={tx}
        replacementStatus={replacementStatusQuery.data ?? undefined}
        network={network}
        broadcastUnknown={broadcastUnknown}
      />
    </main>
  );
}

type ActivityView = Readonly<{
  title: string;
  displayStatus: DetailDisplayStatus;
  sourceSite: string | null;
  amountText: string | null;
  isDeducted: boolean;
  isActive: boolean;
  summaryNote: string | null;
  displayRecipient: string | null;
  failureReason: string | null;
  networkFeeText: string | null;
  totalCostText: string | null;
  timestamp: number;
  hash: string | null;
  explorerLink: Readonly<{ href: string; name: string }> | null;
}>;

function getDetailStatus(
  tx: Transaction,
  replacementStatus: TransactionReplacementStatus | undefined,
): DetailDisplayStatus {
  if (tx.state.status === "pending") {
    if (replacementStatus) {
      return replacementStatus.state === "none" ? "pending" : replacementStatus.state;
    }
    if (tx.resolution?.status === "speeding-up" || tx.resolution?.status === "cancelling") {
      return tx.resolution.status;
    }
    return "pending";
  }

  if (tx.resolution?.status === "cancelled") return "cancelled";

  return tx.state.status;
}

function buildActivityView(
  tx: Transaction,
  replacementStatus: TransactionReplacementStatus | undefined,
  network: Network | undefined,
  broadcastUnknown: boolean,
  t: TFunction<"wallet">,
): ActivityView {
  const displayStatus = getDetailStatus(tx, replacementStatus);
  const isActive = tx.state.status === "pending";
  const isDeducted = isDeductedStatus(tx.state.status);

  const isDapp = tx.initiator.type === "dapp";
  const sourceSite = isDapp ? formatOriginHost(tx.initiator.origin) : null;
  const symbol = tx.transfer?.symbol ?? network?.nativeCurrency.symbol ?? "";
  const decimals = tx.transfer?.decimals ?? network?.nativeCurrency.decimals ?? 18;
  const feeSymbol = network?.nativeCurrency.symbol ?? symbol;
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  const amountValue = tx.transfer ? tx.transfer.amount : BigInt(tx.transaction.value).toString();
  const base = {
    title: getActivityTitle(tx, network, t),
    displayStatus,
    sourceSite,
    amountText: getActivityAmount(tx, network),
    isDeducted,
    isActive,
    displayRecipient: getActivityRecipient(tx),
    failureReason: null,
    networkFeeText: null,
    totalCostText: null,
    timestamp: tx.updatedAt,
    hash: tx.hash ?? null,
    explorerLink: getExplorerTxLink(network, tx.hash),
  };

  switch (displayStatus) {
    case "pending":
    case "speeding-up":
    case "cancelling":
      return {
        ...base,
        summaryNote: broadcastUnknown && displayStatus === "pending" ? t("broadcastUnknownNotice") : null,
        networkFeeText: t("waitingConfirmation"),
        timestamp: tx.createdAt,
      };

    case "confirmed": {
      const feePaid = tx.state.status === "confirmed" ? tx.state.confirmation.feePaid : undefined;
      const isNativeTransfer = tx.transfer ? isNativeAssetId(tx.transfer.assetId) : !isDapp;
      return {
        ...base,
        summaryNote: null,
        networkFeeText: feePaid !== undefined ? `${formatBaseUnits(feePaid, feeDecimals)} ${feeSymbol}` : null,
        totalCostText:
          isNativeTransfer && feePaid !== undefined
            ? `${formatBaseUnits((BigInt(amountValue) + BigInt(feePaid)).toString(), decimals)} ${symbol}`
            : null,
      };
    }

    case "cancelled": {
      const feePaid = tx.resolution?.status === "cancelled" ? tx.resolution.confirmation.feePaid : undefined;
      return {
        ...base,
        summaryNote: t("cancelledSummary"),
        networkFeeText: feePaid !== undefined ? `${formatBaseUnits(feePaid, feeDecimals)} ${feeSymbol}` : null,
      };
    }

    case "failed":
      if (tx.state.status === "failed" && tx.state.failure.type === "broadcast") {
        return {
          ...base,
          summaryNote: t("broadcastRejectedSummary"),
          failureReason: tx.state.failure.message.trim() || null,
          hash: null,
          explorerLink: null,
        };
      }
      return {
        ...base,
        summaryNote: t("executionFailedSummary"),
        networkFeeText:
          tx.state.status === "failed" &&
          tx.state.failure.type === "execution" &&
          tx.state.failure.inclusion.feePaid !== undefined
            ? `${formatBaseUnits(tx.state.failure.inclusion.feePaid, feeDecimals)} ${feeSymbol}`
            : null,
      };

    case "replaced":
      return {
        ...base,
        summaryNote: t("replacedSummary"),
      };

    case "dropped":
      return {
        ...base,
        summaryNote: t("droppedSummary"),
      };
  }
}

function ActivityDetailContent({
  tx,
  replacementStatus,
  network,
  broadcastUnknown,
}: Readonly<{
  tx: Transaction;
  replacementStatus: TransactionReplacementStatus | undefined;
  network: Network | undefined;
  broadcastUnknown: boolean;
}>) {
  const { t, i18n } = useTranslation("wallet");
  const recipientClipboard = useCopyToClipboard();
  const hashClipboard = useCopyToClipboard();
  const [sheetDraft, setSheetDraft] = useState<SheetDraft | null>(null);

  const { GroupedAddress } = getNamespaceUi(tx.namespace);
  const view = buildActivityView(tx, replacementStatus, network, broadcastUnknown, t);
  const isCancelling = view.displayStatus === "cancelling";
  const pendingAheadCount = replacementStatus?.pendingAheadCount ?? 0;
  const canCancel = Boolean(replacementStatus?.canCancel);
  const canSpeedUp = Boolean(replacementStatus?.canSpeedUp);
  const showActions = view.isActive && (canCancel || canSpeedUp);

  return (
    <>
      <title>{`${view.title} · ARX`}</title>
      <PageHeader title={view.title} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 pb-4">
        <section className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <div className="flex flex-col gap-1.5">
            <StatusLine status={view.displayStatus} />

            {view.sourceSite && (
              <p className="text-sm font-medium text-foreground wrap-anywhere">
                <span className="text-muted-foreground">{t("sourceSite")}: </span>
                {view.sourceSite}
              </p>
            )}

            {view.amountText && (
              <p
                dir="ltr"
                className={`text-3xl leading-10 font-semibold wrap-anywhere ${
                  view.isDeducted ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {view.amountText}
              </p>
            )}

            {view.summaryNote && <p className="text-xs leading-4 text-muted-foreground">{view.summaryNote}</p>}
          </div>

          {view.displayRecipient && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{t("recipientAddress")}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-6 text-muted-foreground"
                  aria-label={t("copyRecipientAddress")}
                  title={t(recipientClipboard.copied ? "recipientAddressCopied" : "copyRecipientAddress")}
                  disabled={recipientClipboard.isCopying}
                  onClick={() => {
                    if (view.displayRecipient) void recipientClipboard.copy(view.displayRecipient);
                  }}
                >
                  {recipientClipboard.copied ? (
                    <Check aria-hidden="true" className="size-3.5 text-success" />
                  ) : (
                    <Copy aria-hidden="true" className="size-3.5" />
                  )}
                </Button>
              </div>
              <div dir="ltr">
                <GroupedAddress address={view.displayRecipient} />
              </div>
            </div>
          )}
        </section>

        <section className="flex shrink-0 flex-col rounded-2xl bg-card px-4 py-1 text-sm shadow-[0_1px_3px_var(--shadow)]">
          <dl className="divide-y divide-border">
            {view.failureReason && (
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="shrink-0 text-muted-foreground">{t("failureReason")}</dt>
                <dd className="min-w-0 text-right text-xs font-medium text-destructive-foreground wrap-anywhere">
                  {view.failureReason}
                </dd>
              </div>
            )}

            {view.networkFeeText && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="shrink-0 text-muted-foreground">{t("networkFee")}</dt>
                <dd
                  dir={view.isActive ? undefined : "ltr"}
                  className={`min-w-0 text-right font-medium wrap-anywhere ${
                    view.isActive ? "text-muted-foreground" : ""
                  }`}
                >
                  {view.networkFeeText}
                </dd>
              </div>
            )}

            {view.totalCostText && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="shrink-0 text-muted-foreground">{t("totalCost")}</dt>
                <dd dir="ltr" className="min-w-0 text-right font-semibold wrap-anywhere">
                  {view.totalCostText}
                </dd>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-muted-foreground">{t("network")}</dt>
              <dd className="flex min-w-0 items-center gap-1.5 text-right font-medium">
                <span className="truncate">{network ? getNetworkLabel(network) : tx.chainRef}</span>
                {network?.isTestnet && (
                  <span className="shrink-0 rounded bg-secondary px-1 text-xs font-normal text-muted-foreground">
                    {t("testnet")}
                  </span>
                )}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-muted-foreground">{t("time")}</dt>
              <dd className="min-w-0 text-right font-medium">{formatDateTime(view.timestamp, i18n.language)}</dd>
            </div>

            {view.hash && (
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="shrink-0 text-muted-foreground">{t("transactionId")}</dt>
                <dd className="flex min-w-0 items-center gap-1.5">
                  <span dir="ltr" className="font-mono text-xs font-medium">
                    {formatShortHex(view.hash)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-6 text-muted-foreground"
                    aria-label={t("copyTransactionId")}
                    title={t(hashClipboard.copied ? "transactionIdCopied" : "copyTransactionId")}
                    disabled={hashClipboard.isCopying}
                    onClick={() => {
                      if (view.hash) void hashClipboard.copy(view.hash);
                    }}
                  >
                    {hashClipboard.copied ? (
                      <Check aria-hidden="true" className="size-3.5 text-success" />
                    ) : (
                      <Copy aria-hidden="true" className="size-3.5" />
                    )}
                  </Button>
                </dd>
              </div>
            )}
          </dl>
        </section>

        {view.isActive && pendingAheadCount > 0 && (
          <p className="px-1 text-xs leading-4 text-muted-foreground">
            {t("pendingAheadNotice", { count: pendingAheadCount })}
          </p>
        )}

        {view.explorerLink && (
          <a
            href={view.explorerLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-fit items-center gap-1 px-1 text-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("viewInExplorerNamed", { name: view.explorerLink.name })}
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        )}
      </div>

      {showActions && (
        <div className="flex shrink-0 gap-2.5 px-3.5 pt-2 pb-4">
          {canCancel && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="flex-1"
              onClick={() => setSheetDraft({ type: "cancel", isAcceleratingCancel: false })}
            >
              <Ban aria-hidden="true" className="size-4" />
              {t("cancelTransactionAction")}
            </Button>
          )}
          {canSpeedUp && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="flex-1"
              onClick={() => setSheetDraft({ type: "speed-up", isAcceleratingCancel: isCancelling })}
            >
              <Zap aria-hidden="true" className="size-4" />
              {isCancelling ? t("speedUpCancelAction") : t("speedUpAction")}
            </Button>
          )}
        </div>
      )}

      {sheetDraft && view.isActive && (
        <ReplacementSheet
          transactionId={tx.transactionId}
          network={network}
          type={sheetDraft.type}
          isAcceleratingCancel={sheetDraft.isAcceleratingCancel}
          onClose={() => setSheetDraft(null)}
        />
      )}
    </>
  );
}

function StatusLine({ status }: Readonly<{ status: DetailDisplayStatus }>) {
  const { t } = useTranslation("wallet");

  switch (status) {
    case "pending":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Spinner aria-hidden="true" className="size-3.5" />
          <span>{t("statusPending")}</span>
        </p>
      );

    case "speeding-up":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Spinner aria-hidden="true" className="size-3.5" />
          <span>{t("statusSpeedingUp")}</span>
        </p>
      );

    case "cancelling":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Spinner aria-hidden="true" className="size-3.5" />
          <span>{t("statusCancelling")}</span>
        </p>
      );

    case "confirmed":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <CheckCircle2 aria-hidden="true" className="size-3.5 text-success" />
          <span>{t("statusConfirmed")}</span>
        </p>
      );

    case "cancelled":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Ban aria-hidden="true" className="size-3.5" />
          <span>{t("statusCancelled")}</span>
        </p>
      );

    case "failed":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
          <XCircle aria-hidden="true" className="size-3.5" />
          <span>{t("statusFailed")}</span>
        </p>
      );

    case "replaced":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Ban aria-hidden="true" className="size-3.5" />
          <span>{t("statusReplaced")}</span>
        </p>
      );

    case "dropped":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <HelpCircle aria-hidden="true" className="size-3.5" />
          <span>{t("statusDropped")}</span>
        </p>
      );
  }
}
