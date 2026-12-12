import type {
  AccountId,
  ChainRef,
  PrepareTransferInput,
  Transaction,
  TransactionCursor,
  TransactionId,
} from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions } from "@tanstack/react-query";

const transactionKey = ["transaction"] as const;
const accountTransactionsKey = ["accountTransactions"] as const;
const PAGE_SIZE = 100;

export function transactionQueryOptions(wallet: WalletClient, transactionId: TransactionId) {
  return queryOptions({
    queryKey: [...transactionKey, transactionId] as const,
    queryFn: () => wallet.transactions.get(transactionId),
  });
}

export function allAccountTransactionsQueryOptions(wallet: WalletClient, accountId: AccountId) {
  return queryOptions({
    queryKey: [...accountTransactionsKey, accountId] as const,
    queryFn: async () => {
      const transactions: Transaction[] = [];
      let cursor: TransactionCursor | undefined;

      do {
        const page = await wallet.transactions.list({ accountId, cursor, limit: PAGE_SIZE });
        transactions.push(...page.transactions);
        cursor = page.nextCursor;
      } while (cursor !== undefined);

      return transactions;
    },
  });
}

export function transferQuoteQueryOptions(wallet: WalletClient, input: PrepareTransferInput) {
  return queryOptions({
    queryKey: ["transferQuote", input] as const,
    queryFn: () => wallet.transactions.prepareTransfer(input),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

export async function refreshTransactions(
  queryClient: QueryClient,
  wallet: WalletClient,
  transactionIds: readonly TransactionId[],
): Promise<ChainRef[]> {
  const affectedChainRefs = new Set<ChainRef>();
  const missingIds: TransactionId[] = [];

  for (const transactionId of transactionIds) {
    const cached = queryClient.getQueryData<Transaction | null>([...transactionKey, transactionId]);
    if (cached) affectedChainRefs.add(cached.chainRef);
    else missingIds.push(transactionId);

    void queryClient.invalidateQueries({ queryKey: [...transactionKey, transactionId], exact: true });
  }

  void queryClient.invalidateQueries({ queryKey: accountTransactionsKey });

  if (missingIds.length > 0) {
    const records = await Promise.all(missingIds.map((id) => wallet.transactions.get(id)));
    for (const record of records) {
      if (record) affectedChainRefs.add(record.chainRef);
    }
  }

  return [...affectedChainRefs];
}
