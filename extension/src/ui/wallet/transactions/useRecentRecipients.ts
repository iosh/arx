import { type AccountId, formatDisplayAddress, type Namespace, type Transaction } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";

import { useWallet } from "../connection/WalletContext";
import { recentAccountTransactionsQueryOptions } from "./transactionQueries";

export type RecentRecipient = Readonly<{
  canonicalAddress: string;
  displayAddress: string;
  lastSentAt: number;
}>;

export function useRecentRecipients(accountId: AccountId): RecentRecipient[] {
  const { client: wallet } = useWallet();
  const { data } = useQuery(recentAccountTransactionsQueryOptions(wallet, accountId));
  return data ? aggregateRecentRecipients(data) : [];
}

function aggregateRecentRecipients(transactions: readonly Transaction[]): RecentRecipient[] {
  const byAddress = new Map<string, { namespace: Namespace; lastSentAt: number }>();

  for (const tx of transactions) {
    if (!tx.transfer) continue;
    // Ignore locally rejected broadcasts and cancelled transactions that never transferred assets.
    if (tx.state.status === "failed" && tx.state.failure.type === "broadcast") continue;
    if (tx.state.status === "cancelled") continue;

    const canonical = tx.transfer.to;
    const existing = byAddress.get(canonical);
    if (existing) {
      if (tx.createdAt > existing.lastSentAt) existing.lastSentAt = tx.createdAt;
    } else {
      byAddress.set(canonical, { namespace: tx.namespace, lastSentAt: tx.createdAt });
    }
  }

  return [...byAddress.entries()]
    .map(([canonicalAddress, info]) => ({
      canonicalAddress,
      displayAddress: formatDisplayAddress({ namespace: info.namespace, address: canonicalAddress }),
      lastSentAt: info.lastSentAt,
    }))
    .sort((a, b) => b.lastSentAt - a.lastSentAt);
}
