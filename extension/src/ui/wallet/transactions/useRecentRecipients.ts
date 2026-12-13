import { type AccountId, formatDisplayAddress, type Transaction } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";

import { useWallet } from "../connection/WalletContext";
import { allAccountTransactionsQueryOptions } from "./transactionQueries";

export type RecentRecipient = Readonly<{
  canonicalAddress: string;
  displayAddress: string;
  count: number;
  lastSentAt: number;
}>;

export function useRecentRecipients(accountId: AccountId): RecentRecipient[] {
  const { client: wallet } = useWallet();
  const { data } = useQuery(allAccountTransactionsQueryOptions(wallet, accountId));
  return data ? aggregateRecentRecipients(data) : [];
}

function aggregateRecentRecipients(transactions: readonly Transaction[]): RecentRecipient[] {
  const byAddress = new Map<string, { count: number; lastSentAt: number }>();

  for (const tx of transactions) {
    if (!tx.transfer) continue;
    // Ignore locally rejected broadcasts and cancelled transactions that never transferred assets.
    if (tx.state.status === "failed" && tx.state.failure.type === "broadcast") continue;
    if (tx.resolution?.status === "cancelled") continue;

    const canonical = tx.transfer.to.toLowerCase();
    const existing = byAddress.get(canonical);
    if (existing) {
      existing.count += 1;
      if (tx.createdAt > existing.lastSentAt) existing.lastSentAt = tx.createdAt;
    } else {
      byAddress.set(canonical, { count: 1, lastSentAt: tx.createdAt });
    }
  }

  return [...byAddress.entries()]
    .map(([canonicalAddress, info]) => ({
      canonicalAddress,
      displayAddress: formatDisplayAddress({ namespace: "eip155", address: canonicalAddress }),
      count: info.count,
      lastSentAt: info.lastSentAt,
    }))
    .sort((a, b) => b.lastSentAt - a.lastSentAt);
}
