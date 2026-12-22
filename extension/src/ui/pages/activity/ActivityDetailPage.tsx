import {
  type Eip155TransactionIntent,
  isNativeAssetId,
  type Network,
  parseEip155TransactionIntent,
  type Token,
  type Transaction,
  type TransactionId,
  type TransactionReplacementStatus,
  type TransactionReplacementType,
} from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { ArrowUpRight, Ban, Check, CheckCircle2, Copy, HelpCircle, XCircle, Zap } from "lucide-react";
import { type ComponentType, useState } from "react";
import { useTranslation } from "react-i18next";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { getNamespaceUi } from "@/ui/namespaces";
import { InteractingContractRow } from "@/ui/namespaces/eip155/transactions/ContractInteractionCard";
import { AllowanceSummaryRow } from "@/ui/namespaces/eip155/transactions/TokenApprovalCard";
import { ReplacementSheet } from "@/ui/pages/activity/ReplacementSheet";
import { Button } from "@/ui/primitives/button";
import { Spinner } from "@/ui/primitives/spinner";
import { formatDateTime } from "@/ui/utils/date";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { getExplorerTxLink } from "@/ui/utils/url";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";
import {
  findTransactionToken,
  getActivityAmount,
  getActivityRecipient,
  getActivityTitle,
  isDeductedStatus,
} from "@/ui/wallet/transactions/activityDisplay";
import { replacementStatusQueryOptions, transactionQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

type DetailDisplayStatus = "pending" | "speeding-up" | "cancelling" | "confirmed" | "cancelled" | "failed" | "dropped";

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
        token={token}
        broadcastUnknown={broadcastUnknown}
      />
    </main>
  );
}

type ActivityApprovalSummary = Readonly<{
  avatarSymbol?: string;
  headline: string;
  caption: string;
  spenderAddress: string;
}>;

type ActivityContractTarget = Readonly<{ kind: "deployment" }> | Readonly<{ kind: "contract"; displayAddress: string }>;

type ActivityView = Readonly<{
  title: string;
  displayStatus: DetailDisplayStatus;
  sourceOrigin: string | null;
  approvalSummary: ActivityApprovalSummary | null;
  contractTarget: ActivityContractTarget | null;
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

function getDetailStatus(tx: Transaction): DetailDisplayStatus {
  if (tx.state.status === "pending") {
    return tx.pendingReplacement ?? "pending";
  }

  return tx.state.status;
}

function buildDappIntentDisplay(
  intent: Eip155TransactionIntent,
  token: Token | undefined,
  t: TFunction<readonly ["transactions", "approvals", "common"]>,
): Readonly<{
  approvalSummary: ActivityApprovalSummary | null;
  contractTarget: ActivityContractTarget | null;
  showRecipientAddress: boolean;
}> {
  switch (intent.type) {
    case "erc20Approve": {
      const symbol = token?.symbol ?? formatShortHex(intent.displayTokenAddress);
      const formattedAmount = token ? formatBaseUnits(intent.amount, token.decimals) : intent.amount;
      return {
        approvalSummary: {
          avatarSymbol: token?.symbol ?? "?",
          headline: intent.isUnlimited
            ? t("approvals:approvalPermitUnlimited", { symbol })
            : `${formattedAmount} ${symbol}`,
          caption: t("approvals:approvalPermitLimitCaption"),
          spenderAddress: intent.displaySpender,
        },
        contractTarget: null,
        showRecipientAddress: false,
      };
    }

    case "nftSetApprovalForAll":
      return {
        approvalSummary: {
          headline: intent.approved
            ? t("approvals:approvalNftGrantAllTitle")
            : t("approvals:approvalNftRevokeAllTitle"),
          caption: intent.approved
            ? t("approvals:approvalNftGrantAllCaption")
            : t("approvals:approvalNftRevokeAllCaption"),
          spenderAddress: intent.displayOperator,
        },
        contractTarget: { kind: "contract", displayAddress: intent.displayCollectionAddress },
        showRecipientAddress: false,
      };

    case "contractDeployment":
      return {
        approvalSummary: null,
        contractTarget: { kind: "deployment" },
        showRecipientAddress: false,
      };

    case "contractCall":
      return {
        approvalSummary: null,
        contractTarget: { kind: "contract", displayAddress: intent.displayTo },
        showRecipientAddress: false,
      };

    case "erc20Transfer":
    case "nativeTransfer":
      return {
        approvalSummary: null,
        contractTarget: null,
        showRecipientAddress: true,
      };
  }
}

function buildActivityView(
  tx: Transaction,
  network: Network | undefined,
  token: Token | undefined,
  broadcastUnknown: boolean,
  t: TFunction<readonly ["transactions", "approvals", "common"]>,
): ActivityView {
  const displayStatus = getDetailStatus(tx);
  const isActive = tx.state.status === "pending";
  const isDeducted = isDeductedStatus(tx.state.status);

  const isDapp = tx.initiator.type === "dapp";
  const sourceOrigin = isDapp ? tx.initiator.origin : null;
  const dappDisplay =
    isDapp && !tx.transfer
      ? buildDappIntentDisplay(parseEip155TransactionIntent(tx.transaction), token, t)
      : { approvalSummary: null, contractTarget: null, showRecipientAddress: true };

  const symbol = tx.transfer?.symbol ?? network?.nativeCurrency.symbol ?? "";
  const decimals = tx.transfer?.decimals ?? network?.nativeCurrency.decimals ?? 18;
  const feeSymbol = network?.nativeCurrency.symbol ?? symbol;
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  const amountValue = tx.transfer ? tx.transfer.amount : BigInt(tx.transaction.value).toString();
  const base = {
    title: getActivityTitle(tx, network, t, token),
    displayStatus,
    sourceOrigin,
    approvalSummary: dappDisplay.approvalSummary,
    contractTarget: dappDisplay.contractTarget,
    amountText: dappDisplay.approvalSummary ? null : getActivityAmount(tx, network, token),
    isDeducted,
    isActive,
    displayRecipient: dappDisplay.showRecipientAddress ? getActivityRecipient(tx) : null,
    failureReason: null,
    networkFeeText: null,
    totalCostText: null,
    timestamp: tx.createdAt,
    hash: tx.hash,
    explorerLink: getExplorerTxLink(network, tx.hash),
  };

  switch (displayStatus) {
    case "pending":
    case "speeding-up":
    case "cancelling":
      return {
        ...base,
        summaryNote: broadcastUnknown ? t("broadcastUnknownNotice") : null,
        networkFeeText: t("waitingConfirmation"),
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
      const feePaid = tx.state.status === "cancelled" ? tx.state.confirmation.feePaid : undefined;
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
  const recipientClipboard = useCopyToClipboard();
  const hashClipboard = useCopyToClipboard();
  const [sheetDraft, setSheetDraft] = useState<SheetDraft | null>(null);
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
      <title>{`${view.title} · ARX`}</title>
      <PageHeader title={view.title} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 pb-4">
        <section className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <div className="flex flex-col gap-1.5">
            <StatusLine status={view.displayStatus} />

            {view.sourceOrigin && (
              <div className="flex items-center gap-2 pt-1 pb-1">
                <SiteIcon origin={view.sourceOrigin} className="size-6 rounded-md border-0 bg-secondary text-xs" />
                <OriginDisplay
                  origin={view.sourceOrigin}
                  className="text-[15px] leading-tight font-semibold text-foreground"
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
                    <p className="text-[17px] leading-snug font-semibold text-foreground">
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
                className={`text-3xl leading-10 font-semibold wrap-anywhere ${
                  view.isDeducted ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {view.amountText}
              </p>
            )}

            {view.summaryNote && <p className="text-xs leading-4 text-muted-foreground">{view.summaryNote}</p>}
          </div>

          {cardAddress && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {view.approvalSummary ? t("approvals:approvalPermitSpender") : t("recipientAddress")}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-6 text-muted-foreground"
                  aria-label={view.approvalSummary ? t("copySpenderAddress") : t("copyRecipientAddress")}
                  title={
                    view.approvalSummary
                      ? t(recipientClipboard.copied ? "spenderAddressCopied" : "copySpenderAddress")
                      : t(recipientClipboard.copied ? "recipientAddressCopied" : "copyRecipientAddress")
                  }
                  disabled={recipientClipboard.isCopying}
                  onClick={() => void recipientClipboard.copy(cardAddress)}
                >
                  {recipientClipboard.copied ? (
                    <Check aria-hidden="true" className="size-3.5 text-success" />
                  ) : (
                    <Copy aria-hidden="true" className="size-3.5" />
                  )}
                </Button>
              </div>
              <div dir="ltr">
                <GroupedAddress address={cardAddress} />
              </div>
            </div>
          )}
        </section>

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
                className={`wrap-anywhere ${view.isActive ? "text-muted-foreground" : ""}`}
              >
                {view.networkFeeText}
              </span>
            </DetailRow>
          )}

          {view.totalCostText && (
            <DetailRow label={t("totalCost")}>
              <span dir="ltr" className="font-semibold wrap-anywhere">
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
            <span className="flex items-center justify-end gap-1.5">
              <span className="truncate">{network ? getNetworkLabel(network) : tx.chainRef}</span>
              {network?.isTestnet && (
                <span className="shrink-0 rounded bg-secondary px-1 text-xs font-normal text-muted-foreground">
                  {t("common:testnet")}
                </span>
              )}
            </span>
          </DetailRow>

          <DetailRow label={t("time")}>{formatDateTime(view.timestamp, i18n.language)}</DetailRow>

          {view.hash && (
            <DetailRow label={t("transactionId")}>
              <span className="flex items-center justify-end gap-1.5">
                <span dir="ltr" className="font-mono text-xs">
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
              </span>
            </DetailRow>
          )}
        </DetailCard>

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
          onSubmittedUnknown={() => setReplacementUnknown(true)}
          onClose={() => setSheetDraft(null)}
        />
      )}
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
