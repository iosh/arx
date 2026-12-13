import type {
  AccountId,
  AssetId,
  ChainRef,
  PrepareTransferInput,
  Transaction,
  TransactionCursor,
  TransactionId,
  TransactionReplacementType,
} from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { infiniteQueryOptions, type QueryClient, queryOptions, skipToken } from "@tanstack/react-query";

const transactionsKey = ["transactions"] as const;
const detailKey = [...transactionsKey, "detail"] as const;
const listKey = [...transactionsKey, "list"] as const;
const pendingKey = [...transactionsKey, "pending"] as const;
const allKey = [...transactionsKey, "all"] as const;

const FULL_SCAN_PAGE_SIZE = 100;
const ACTIVITY_PAGE_SIZE = 20;

export function transactionQueryOptions(wallet: WalletClient, transactionId: TransactionId) {
  return queryOptions({
    queryKey: [...detailKey, transactionId] as const,
    queryFn: () => wallet.transactions.get(transactionId),
  });
}

export function replacementStatusQueryOptions(wallet: WalletClient, transactionId: TransactionId | undefined) {
  return queryOptions({
    queryKey: [...detailKey, "replacementStatus", transactionId] as const,
    queryFn: transactionId ? () => wallet.transactions.getReplacementStatus(transactionId) : skipToken,
  });
}

export function activityInfiniteQueryOptions(
  wallet: WalletClient,
  filter: Readonly<{ accountId: AccountId; chainRef?: ChainRef; assetId?: AssetId }>,
) {
  return infiniteQueryOptions({
    queryKey: [...listKey, filter] as const,
    initialPageParam: undefined as TransactionCursor | undefined,
    queryFn: ({ pageParam }) =>
      wallet.transactions.list({
        accountId: filter.accountId,
        ...(filter.chainRef !== undefined ? { chainRef: filter.chainRef } : {}),
        ...(filter.assetId !== undefined ? { assetId: filter.assetId } : {}),
        excludeReplacements: true,
        ...(pageParam !== undefined ? { cursor: pageParam } : {}),
        limit: ACTIVITY_PAGE_SIZE,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function pendingTransactionsQueryOptions(wallet: WalletClient, accountId: AccountId | undefined) {
  return queryOptions({
    queryKey: [...pendingKey, accountId] as const,
    queryFn: accountId
      ? async () => {
          const page = await wallet.transactions.list({
            accountId,
            statuses: ["pending"],
            excludeReplacements: true,
            limit: FULL_SCAN_PAGE_SIZE,
          });
          return page.transactions;
        }
      : skipToken,
  });
}

export function allAccountTransactionsQueryOptions(wallet: WalletClient, accountId: AccountId) {
  return queryOptions({
    queryKey: [...allKey, accountId] as const,
    queryFn: async () => {
      const transactions: Transaction[] = [];
      let cursor: TransactionCursor | undefined;

      do {
        const page = await wallet.transactions.list({
          accountId,
          excludeReplacements: true,
          cursor,
          limit: FULL_SCAN_PAGE_SIZE,
        });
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

export function replacementQuoteQueryOptions(
  wallet: WalletClient,
  input: Readonly<{ transactionId: TransactionId; type: TransactionReplacementType }>,
) {
  return queryOptions({
    queryKey: ["replacementQuote", input] as const,
    queryFn: () => wallet.transactions.prepareReplacement(input),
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
    const cached = queryClient.getQueryData<Transaction | null>([...detailKey, transactionId]);
    if (cached) affectedChainRefs.add(cached.chainRef);
    else missingIds.push(transactionId);

    void queryClient.invalidateQueries({ queryKey: [...detailKey, transactionId], exact: true });
  }
  void queryClient.invalidateQueries({ queryKey: [...detailKey, "replacementStatus"] });

  void queryClient.invalidateQueries({ queryKey: listKey });
  void queryClient.invalidateQueries({ queryKey: pendingKey });
  void queryClient.invalidateQueries({ queryKey: allKey });

  if (missingIds.length > 0) {
    const records = await Promise.all(missingIds.map((id) => wallet.transactions.get(id)));
    for (const record of records) {
      if (record) affectedChainRefs.add(record.chainRef);
    }
  }

  return [...affectedChainRefs];
}
