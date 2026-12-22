import type { Network, Token, Transaction, TransactionId, TransactionReplacementStatus } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Ban, CheckCircle2, HelpCircle, XCircle, Zap } from "lucide-react";
import { type ComponentType, useState } from "react";
import { useTranslation } from "react-i18next";

import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { CopyButton } from "@/ui/layout/CopyButton";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { EmptyState } from "@/ui/layout/EmptyState";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { InteractingContractRow } from "@/ui/namespaces/eip155/transactions/ContractInteractionCard";
import { type ReplacementDraft, ReplacementSheet } from "@/ui/namespaces/eip155/transactions/ReplacementSheet";
import { AllowanceSummaryRow } from "@/ui/namespaces/eip155/transactions/TokenApprovalCard";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { Spinner } from "@/ui/primitives/spinner";
import { formatDateTime } from "@/ui/utils/date";
import { formatShortHex } from "@/ui/utils/units";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";
import { findTransactionToken } from "@/ui/wallet/transactions/activityDisplay";
import { replacementStatusQueryOptions, transactionQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

import { buildActivityView, type DetailDisplayStatus } from "./activityDetailView";

export function ActivityDetailPage({
  transactionId,
  broadcastUnknown = false,
}: Readonly<{
  transactionId: TransactionId;
  broadcastUnknown?: boolean;
}>) {
  const { t } = useTranslation("transactions");
  const { client: wallet } = useWallet();
  const txQuery = useQuery(transactionQueryOptions(wallet, transactionId));
  const networksQuery = useNetworks();
  const tokensQuery = useTokens();

  const tx = txQuery.data;
  const network = tx ? networksQuery.data?.find((item) => item.chainRef === tx.chainRef) : undefined;
  const token = tx ? findTransactionToken(tx, tokensQuery.data) : undefined;

  const replacementStatusQuery = useQuery(
    replacementStatusQueryOptions(wallet, tx?.state.status === "pending" ? tx.transactionId : undefined),
  );

  if (txQuery.isSuccess && !tx) {
    return (
      <PageLayout title={t("activityDetail")} header={<PageHeader title={t("activityDetail")} />}>
        <EmptyState className="my-auto" title={t("transactionNotFound")} />
      </PageLayout>
    );
  }

  if (!tx) {
    return (
      <PageLayout title={t("activityDetail")} header={<PageHeader title={t("activityDetail")} />}>
        {null}
      </PageLayout>
    );
  }

  return (
    <ActivityDetailContent
      tx={tx}
      replacementStatus={replacementStatusQuery.data ?? undefined}
      network={network}
      token={token}
      broadcastUnknown={broadcastUnknown}
    />
  );
}

function ActivityDetailContent({
  tx,
  replacementStatus,
  network,
  token,
  broadcastUnknown,
}: Readonly<{
  tx: Transaction;
  replacementStatus: TransactionReplacementStatus | undefined;
  network: Network | undefined;
  token: Token | undefined;
  broadcastUnknown: boolean;
}>) {
  const { t, i18n } = useTranslation(["transactions", "approvals", "common"]);
  const [sheetDraft, setSheetDraft] = useState<ReplacementDraft | null>(null);
  const [replacementUnknown, setReplacementUnknown] = useState(false);

  const { GroupedAddress } = getNamespaceUi(tx.namespace);
  const showBroadcastUnknown =
    replacementUnknown || (broadcastUnknown && tx.state.status === "pending" && tx.pendingReplacement === undefined);
  const view = buildActivityView(tx, network, token, showBroadcastUnknown, t);
  const isCancelling = view.displayStatus === "cancelling";
  const pendingAheadCount = replacementStatus?.pendingAheadCount ?? 0;
  const canCancel = Boolean(replacementStatus?.canCancel);
  const canSpeedUp = Boolean(replacementStatus?.canSpeedUp);
  const showActions = view.isActive && (canCancel || canSpeedUp);
  const cardAddress = view.approvalSummary?.spenderAddress ?? view.displayRecipient;

  return (
    <>
      <PageLayout
        title={view.title}
        header={<PageHeader title={view.title} />}
        footer={
          showActions ? (
            <div className="flex gap-2.5">
              {canCancel && (
                <Button
                  type="button"
                  variant="secondary"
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
                  className="flex-1"
                  onClick={() => setSheetDraft({ type: "speed-up", isAcceleratingCancel: isCancelling })}
                >
                  <Zap aria-hidden="true" className="size-4" />
                  {isCancelling ? t("speedUpCancelAction") : t("speedUpAction")}
                </Button>
              )}
            </div>
          ) : undefined
        }
      >
        <Card className="gap-3 p-4">
          <div className="flex flex-col gap-1.5">
            <StatusLine status={view.displayStatus} />

            {view.sourceOrigin && (
              <div className="flex items-center gap-2 py-1">
                <SiteIcon origin={view.sourceOrigin} className="size-6 rounded-lg border-0 bg-secondary text-xs" />
                <OriginDisplay
                  origin={view.sourceOrigin}
                  className="text-sm leading-tight font-semibold text-foreground"
                />
              </div>
            )}

            {view.approvalSummary && (
              <div className="pt-1">
                {view.approvalSummary.avatarSymbol ? (
                  <AllowanceSummaryRow
                    avatarSymbol={view.approvalSummary.avatarSymbol}
                    headline={view.approvalSummary.headline}
                    caption={view.approvalSummary.caption}
                  />
                ) : (
                  <div>
                    <p className="text-lg leading-snug font-semibold text-foreground">
                      {view.approvalSummary.headline}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground">{view.approvalSummary.caption}</p>
                  </div>
                )}
              </div>
            )}

            {view.amountText && (
              <p
                dir="ltr"
                className={`text-3xl leading-10 font-semibold tabular-nums wrap-anywhere ${
                  view.isDeducted ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {view.amountText}
              </p>
            )}

            {view.summaryNote && <p className="text-xs leading-relaxed text-muted-foreground">{view.summaryNote}</p>}
          </div>

          {cardAddress && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {view.approvalSummary ? t("approvals:approvalPermitSpender") : t("recipientAddress")}
                </p>
                <CopyButton
                  value={cardAddress}
                  size="icon-xs"
                  className="text-muted-foreground"
                  label={view.approvalSummary ? t("copySpenderAddress") : t("copyRecipientAddress")}
                  copiedLabel={view.approvalSummary ? t("spenderAddressCopied") : t("recipientAddressCopied")}
                />
              </div>
              <div dir="ltr">
                <GroupedAddress address={cardAddress} />
              </div>
            </div>
          )}
        </Card>

        <DetailCard>
          {view.failureReason && (
            <DetailRow label={t("failureReason")} align="start">
              <span className="text-xs text-destructive-foreground wrap-anywhere">{view.failureReason}</span>
            </DetailRow>
          )}

          {view.networkFeeText && (
            <DetailRow label={t("networkFee")}>
              <span
                dir={view.isActive ? undefined : "ltr"}
                className={`tabular-nums wrap-anywhere ${view.isActive ? "text-muted-foreground" : ""}`}
              >
                {view.networkFeeText}
              </span>
            </DetailRow>
          )}

          {view.totalCostText && (
            <DetailRow label={t("totalCost")}>
              <span dir="ltr" className="font-semibold tabular-nums wrap-anywhere">
                {view.totalCostText}
              </span>
            </DetailRow>
          )}

          {view.contractTarget && (
            <InteractingContractRow
              displayAddress={view.contractTarget.kind === "deployment" ? null : view.contractTarget.displayAddress}
            />
          )}

          <DetailRow label={t("common:network")}>
            {network ? <NetworkLabel network={network} /> : <span className="truncate">{tx.chainRef}</span>}
          </DetailRow>

          <DetailRow label={t("time")}>
            <span className="tabular-nums">{formatDateTime(view.timestamp, i18n.language)}</span>
          </DetailRow>

          {view.hash && (
            <DetailRow label={t("transactionId")}>
              <span className="flex items-center justify-end gap-1.5">
                <span dir="ltr" className="font-mono text-xs">
                  {formatShortHex(view.hash)}
                </span>
                <CopyButton
                  value={view.hash}
                  size="icon-xs"
                  className="text-muted-foreground"
                  label={t("copyTransactionId")}
                  copiedLabel={t("transactionIdCopied")}
                />
              </span>
            </DetailRow>
          )}
        </DetailCard>

        {view.isActive && pendingAheadCount > 0 && (
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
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
      </PageLayout>

      <ReplacementSheet
        open={sheetDraft !== null && view.isActive}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setSheetDraft(null);
        }}
        transactionId={tx.transactionId}
        network={network}
        draft={sheetDraft}
        onSubmittedUnknown={() => setReplacementUnknown(true)}
      />
    </>
  );
}

const STATUS_LINE_CONFIG = {
  pending: { labelKey: "statusPending", icon: Spinner, tone: "text-muted-foreground" },
  "speeding-up": { labelKey: "statusSpeedingUp", icon: Spinner, tone: "text-muted-foreground" },
  cancelling: { labelKey: "statusCancelling", icon: Spinner, tone: "text-muted-foreground" },
  confirmed: {
    labelKey: "statusConfirmed",
    icon: CheckCircle2,
    tone: "text-muted-foreground",
    iconClass: "text-success",
  },
  cancelled: { labelKey: "statusCancelled", icon: Ban, tone: "text-muted-foreground" },
  failed: { labelKey: "statusFailed", icon: XCircle, tone: "text-destructive" },
  dropped: { labelKey: "statusDropped", icon: HelpCircle, tone: "text-muted-foreground" },
} as const satisfies Record<
  DetailDisplayStatus,
  {
    labelKey:
      | "statusPending"
      | "statusSpeedingUp"
      | "statusCancelling"
      | "statusConfirmed"
      | "statusCancelled"
      | "statusFailed"
      | "statusDropped";
    icon: ComponentType<{ className?: string }>;
    tone: string;
    iconClass?: string;
  }
>;

function StatusLine({ status }: Readonly<{ status: DetailDisplayStatus }>) {
  const { t } = useTranslation("transactions");
  const config = STATUS_LINE_CONFIG[status];
  const Icon = config.icon;

  return (
    <p className={`flex items-center gap-1.5 text-xs font-medium ${config.tone}`}>
      <Icon aria-hidden="true" className={`size-3.5 ${"iconClass" in config ? config.iconClass : ""}`} />
      <span>{t(config.labelKey)}</span>
    </p>
  );
}
