import type { AccountId, AssetId, ChainRef, Network, Token, Transaction } from "@arx/core/wallet";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { isToday, isYesterday } from "date-fns";
import type { TFunction } from "i18next";
import { ArrowUpRight, Clock, CodeXml } from "lucide-react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { useInfiniteScroll } from "@/ui/hooks/useInfiniteScroll";
import { Button } from "@/ui/primitives/button";
import { Spinner } from "@/ui/primitives/spinner";
import { formatShortDate, formatTime } from "@/ui/utils/date";
import { formatShortHex } from "@/ui/utils/units";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import {
  findTransactionToken,
  formatOriginHost,
  getActivityAmount,
  getActivityRecipient,
  getActivityTitle,
} from "@/ui/wallet/transactions/activityDisplay";
import { activityInfiniteQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

type ActivityGroupKey = "pending" | "today" | "yesterday" | "earlier";

type ActivityGroup = Readonly<{
  key: ActivityGroupKey;
  label: string;
  items: readonly Transaction[];
}>;

export function ActivityList({
  accountId,
  chainRef,
  assetId,
  networks,
  showNetworkName,
  emptyMessage,
  emptyAction,
}: Readonly<{
  accountId: AccountId;
  chainRef?: ChainRef;
  assetId?: AssetId;
  networks: readonly Network[];
  showNetworkName: boolean;
  emptyMessage: string;
  emptyAction?: Readonly<{ label: string; onClick: () => void }>;
}>) {
  const { t, i18n } = useTranslation(["transactions", "common"]);
  const { client: wallet } = useWallet();
  const { data: savedTokens } = useTokens();

  const query = useInfiniteQuery(activityInfiniteQueryOptions(wallet, { accountId, chainRef, assetId }));
  const transactions = query.data?.pages.flatMap((page) => page.transactions) ?? [];

  const loadMoreRef = useInfiniteScroll({
    enabled: Boolean(query.hasNextPage) && !query.isFetchingNextPage && !query.isFetchNextPageError,
    onLoadMore: () => void query.fetchNextPage(),
  });

  if (query.isPending) return null;

  if (query.isError && transactions.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl bg-card px-4 py-8 text-center shadow-[0_1px_3px_var(--shadow)]">
        <p className="text-sm text-muted-foreground">{t("loadActivityFailed")}</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => void query.refetch()}>
          {t("retry", { ns: "common" })}
        </Button>
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-card px-4 py-8 text-center shadow-[0_1px_3px_var(--shadow)]">
        <Clock aria-hidden="true" className="size-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        {emptyAction && (
          <Button type="button" variant="secondary" size="sm" onClick={emptyAction.onClick}>
            {emptyAction.label}
          </Button>
        )}
      </div>
    );
  }

  const networkByChainRef = new Map(networks.map((network) => [network.chainRef, network]));
  const groups = groupTransactions(transactions, t);

  return (
    <div className="overflow-hidden rounded-2xl bg-card text-card-foreground shadow-[0_1px_3px_var(--shadow)]">
      {groups.map((group) => (
        <div key={group.key} className="border-b border-border last:border-b-0">
          <h3 className="border-b border-border px-3.5 py-2 text-xs font-medium text-muted-foreground">
            {group.label}
          </h3>
          <ul className="divide-y divide-border">
            {group.items.map((tx) => (
              <ActivityRow
                key={tx.transactionId}
                tx={tx}
                groupKey={group.key}
                network={networkByChainRef.get(tx.chainRef)}
                token={findTransactionToken(tx, savedTokens)}
                showNetworkName={showNetworkName}
                locale={i18n.language}
              />
            ))}
          </ul>
        </div>
      ))}

      {query.isFetchingNextPage && (
        <div className="flex items-center justify-center border-t border-border py-3">
          <Spinner aria-hidden="true" className="size-4 text-muted-foreground" />
        </div>
      )}

      {query.isFetchNextPageError && (
        <div className="flex items-center justify-between gap-2 border-t border-border px-3.5 py-2.5 text-xs text-muted-foreground">
          <span>{t("loadMoreActivityFailed")}</span>
          <button
            type="button"
            onClick={() => void query.fetchNextPage()}
            className="shrink-0 font-medium text-brand hover:underline"
          >
            {t("retry", { ns: "common" })}
          </button>
        </div>
      )}

      <div ref={loadMoreRef} aria-hidden="true" className="h-px" />
    </div>
  );
}

function ActivityRow({
  tx,
  groupKey,
  network,
  token,
  showNetworkName,
  locale,
}: Readonly<{
  tx: Transaction;
  groupKey: ActivityGroupKey;
  network: Network | undefined;
  token: Token | undefined;
  showNetworkName: boolean;
  locale: string;
}>) {
  const { t } = useTranslation("transactions");

  const isFailed = tx.state.status === "failed";
  const isDapp = tx.initiator.type === "dapp";

  const title = getActivityTitle(tx, network, t, token);
  const subtitle = getActivitySubtitle(tx, network, showNetworkName);
  const amountText = getActivityAmount(tx, network, token);
  const secondaryRight = getActivitySecondaryRight(tx, groupKey, locale, t);

  return (
    <li>
      <Link
        to="/wallet/activity/$transactionId"
        params={{ transactionId: tx.transactionId }}
        className="flex min-h-14 items-center gap-3 px-3.5 py-2.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
            isFailed ? "bg-destructive-subtle text-destructive" : "bg-secondary text-foreground"
          }`}
        >
          {isDapp && !tx.transfer ? <CodeXml className="size-4" /> : <ArrowUpRight className="size-4" />}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{title}</span>
          {subtitle && <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>}
        </span>

        <span className="flex shrink-0 flex-col items-end text-right">
          {amountText && (
            <span dir="ltr" className="text-sm font-medium text-foreground">
              {amountText}
            </span>
          )}
          <span
            className={`text-xs ${
              isFailed
                ? "font-medium text-destructive"
                : tx.state.status === "pending"
                  ? "text-foreground"
                  : "text-muted-foreground"
            }`}
          >
            {secondaryRight}
          </span>
        </span>
      </Link>
    </li>
  );
}

function groupTransactions(
  transactions: readonly Transaction[],
  t: TFunction<readonly ["transactions", "common"]>,
): ActivityGroup[] {
  const buckets: Record<ActivityGroupKey, Transaction[]> = {
    pending: [],
    today: [],
    yesterday: [],
    earlier: [],
  };

  for (const tx of transactions) {
    if (tx.state.status === "pending") {
      buckets.pending.push(tx);
      continue;
    }

    const timestamp = tx.createdAt;
    if (isToday(timestamp)) buckets.today.push(tx);
    else if (isYesterday(timestamp)) buckets.yesterday.push(tx);
    else buckets.earlier.push(tx);
  }

  const ordered: readonly { key: ActivityGroupKey; label: string }[] = [
    { key: "pending", label: t("activityGroupPending") },
    { key: "today", label: t("activityGroupToday") },
    { key: "yesterday", label: t("activityGroupYesterday") },
    { key: "earlier", label: t("activityGroupEarlier") },
  ];

  return ordered
    .filter((entry) => buckets[entry.key].length > 0)
    .map((entry) => ({ key: entry.key, label: entry.label, items: buckets[entry.key] }));
}

function getActivitySubtitle(tx: Transaction, network: Network | undefined, showNetworkName: boolean): string {
  const target =
    tx.initiator.type === "dapp" && !tx.transfer
      ? formatOriginHost(tx.initiator.origin)
      : (() => {
          const recipient = getActivityRecipient(tx);
          return recipient ? formatShortHex(recipient) : "";
        })();

  const networkLabel = showNetworkName ? (network ? getNetworkLabel(network) : tx.chainRef) : "";
  if (target && networkLabel) return `${target} · ${networkLabel}`;
  return target || networkLabel;
}

function getActivitySecondaryRight(
  tx: Transaction,
  groupKey: ActivityGroupKey,
  locale: string,
  t: TFunction<"transactions">,
): string {
  switch (tx.state.status) {
    case "pending":
      if (tx.pendingReplacement === "speeding-up") return t("statusSpeedingUp");
      if (tx.pendingReplacement === "cancelling") return t("statusCancelling");
      return t("statusPending");
    case "failed":
      return t("statusFailed");
    case "cancelled":
      return t("statusCancelled");
    case "dropped":
      return t("statusDropped");
    case "confirmed":
      return groupKey === "earlier" ? formatShortDate(tx.createdAt, locale) : formatTime(tx.createdAt, locale);
  }
}
