import {
  formatDisplayAddress,
  isNativeAssetId,
  type Network,
  type Transaction,
  type TransactionId,
} from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { ArrowUpRight, Ban, Check, CheckCircle2, Copy, HelpCircle, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Spinner } from "@/ui/components/ui/spinner";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { getNamespaceUi } from "@/ui/namespaces";
import { formatDateTime } from "@/ui/utils/date";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { getExplorerTxLink } from "@/ui/utils/url";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { transactionQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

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
      <ActivityDetailContent tx={tx} network={network} broadcastUnknown={broadcastUnknown} />
    </main>
  );
}

type ActivityView = Readonly<{
  title: string;
  amountText: string;
  isDeducted: boolean;
  summaryNote: string | null;
  displayRecipient: string | null;
  failureReason: string | null;
  networkFeeText: string | null;
  totalCostText: string | null;
  timestamp: number;
  hash: string | null;
  explorerLink: Readonly<{ href: string; name: string }> | null;
}>;

function buildActivityView(
  tx: Transaction,
  network: Network | undefined,
  broadcastUnknown: boolean,
  t: TFunction<"wallet">,
): ActivityView {
  const symbol = tx.transfer?.symbol ?? network?.nativeCurrency.symbol ?? "";
  const decimals = tx.transfer?.decimals ?? network?.nativeCurrency.decimals ?? 18;
  const feeSymbol = network?.nativeCurrency.symbol ?? symbol;
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  const amountValue = tx.transfer ? tx.transfer.amount : BigInt(tx.transaction.value).toString();
  const formattedAmount = formatBaseUnits(amountValue, decimals);
  const rawRecipient = tx.transfer?.to ?? tx.transaction.to;
  const displayRecipient = rawRecipient
    ? formatDisplayAddress({ namespace: tx.namespace, address: rawRecipient })
    : null;

  const base = {
    title: symbol ? t("sendAssetTitle", { symbol }) : t("activityDetail"),
    displayRecipient,
    failureReason: null,
    networkFeeText: null,
    totalCostText: null,
    timestamp: tx.updatedAt,
    hash: tx.hash ?? null,
    explorerLink: getExplorerTxLink(network, tx.hash),
  };

  switch (tx.state.status) {
    case "pending":
      return {
        ...base,
        amountText: `−${formattedAmount} ${symbol}`,
        isDeducted: true,
        summaryNote: broadcastUnknown ? t("broadcastUnknownNotice") : null,
        networkFeeText: t("waitingConfirmation"),
        timestamp: tx.createdAt,
      };

    case "confirmed": {
      const { feePaid } = tx.state.confirmation;
      const isNativeTransfer = tx.transfer ? isNativeAssetId(tx.transfer.assetId) : true;
      return {
        ...base,
        amountText: `−${formattedAmount} ${symbol}`,
        isDeducted: true,
        summaryNote: null,
        networkFeeText: feePaid !== undefined ? `${formatBaseUnits(feePaid, feeDecimals)} ${feeSymbol}` : null,
        totalCostText:
          isNativeTransfer && feePaid !== undefined
            ? `${formatBaseUnits((BigInt(amountValue) + BigInt(feePaid)).toString(), decimals)} ${symbol}`
            : null,
      };
    }

    case "failed":
      if (tx.state.failure.type === "broadcast") {
        return {
          ...base,
          amountText: `${formattedAmount} ${symbol}`,
          isDeducted: false,
          summaryNote: t("broadcastRejectedSummary"),
          failureReason: tx.state.failure.message.trim() || null,
          hash: null,
          explorerLink: null,
        };
      }
      return {
        ...base,
        amountText: `${formattedAmount} ${symbol}`,
        isDeducted: false,
        summaryNote: t("executionFailedSummary"),
        networkFeeText:
          tx.state.failure.inclusion.feePaid !== undefined
            ? `${formatBaseUnits(tx.state.failure.inclusion.feePaid, feeDecimals)} ${feeSymbol}`
            : null,
      };

    case "replaced":
      return {
        ...base,
        amountText: `${formattedAmount} ${symbol}`,
        isDeducted: false,
        summaryNote: t("replacedSummary"),
      };

    case "dropped":
      return {
        ...base,
        amountText: `${formattedAmount} ${symbol}`,
        isDeducted: false,
        summaryNote: t("droppedSummary"),
      };
  }
}

function ActivityDetailContent({
  tx,
  network,
  broadcastUnknown,
}: Readonly<{
  tx: Transaction;
  network: Network | undefined;
  broadcastUnknown: boolean;
}>) {
  const { t, i18n } = useTranslation("wallet");
  const recipientClipboard = useCopyToClipboard();
  const hashClipboard = useCopyToClipboard();
  const { GroupedAddress } = getNamespaceUi(tx.namespace);
  const view = buildActivityView(tx, network, broadcastUnknown, t);

  return (
    <>
      <title>{`${view.title} · ARX`}</title>
      <PageHeader title={view.title} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 pb-4">
        <section className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <div className="flex flex-col gap-1.5">
            <StatusLine status={tx.state.status} />

            <p
              dir="ltr"
              className={`text-3xl leading-10 font-semibold wrap-anywhere ${
                view.isDeducted ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              {view.amountText}
            </p>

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
                  dir={tx.state.status === "pending" ? undefined : "ltr"}
                  className={`min-w-0 text-right font-medium wrap-anywhere ${
                    tx.state.status === "pending" ? "text-muted-foreground" : ""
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
    </>
  );
}

function StatusLine({ status }: Readonly<{ status: Transaction["state"]["status"] }>) {
  const { t } = useTranslation("wallet");

  switch (status) {
    case "pending":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Spinner aria-hidden="true" className="size-3.5" />
          <span>{t("statusPending")}</span>
        </p>
      );

    case "confirmed":
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <CheckCircle2 aria-hidden="true" className="size-3.5 text-success" />
          <span>{t("statusConfirmed")}</span>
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
