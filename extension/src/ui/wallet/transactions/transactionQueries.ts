import type {
  AccountId,
  AssetId,
  ChainRef,
  PrepareTransactionInput,
  PrepareTransferInput,
  TransactionCursor,
  TransactionId,
  TransactionReplacementType,
} from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { infiniteQueryOptions, type QueryClient, queryOptions, skipToken } from "@tanstack/react-query";

const transactionsKey = ["transactions"] as const;
const detailKey = [...transactionsKey, "detail"] as const;
const replacementStatusKey = [...transactionsKey, "replacementStatus"] as const;
const listKey = [...transactionsKey, "list"] as const;
const pendingKey = [...transactionsKey, "pending"] as const;
const recentKey = [...transactionsKey, "recent"] as const;

const RECENT_RECIPIENTS_SCAN_LIMIT = 100;
const PENDING_TRANSACTIONS_LIMIT = 100;
const ACTIVITY_PAGE_SIZE = 20;

export function transactionQueryOptions(wallet: WalletClient, transactionId: TransactionId) {
  return queryOptions({
    queryKey: [...detailKey, transactionId] as const,
    queryFn: () => wallet.transactions.get(transactionId),
  });
}

export function replacementStatusQueryOptions(wallet: WalletClient, transactionId: TransactionId | undefined) {
  return queryOptions({
    queryKey: [...replacementStatusKey, transactionId] as const,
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
            limit: PENDING_TRANSACTIONS_LIMIT,
          });
          return page.transactions;
        }
      : skipToken,
  });
}

export function recentAccountTransactionsQueryOptions(wallet: WalletClient, accountId: AccountId) {
  return queryOptions({
    queryKey: [...recentKey, accountId] as const,
    queryFn: async () => {
      const page = await wallet.transactions.list({
        accountId,
        excludeReplacements: true,
        limit: RECENT_RECIPIENTS_SCAN_LIMIT,
      });
      return page.transactions;
    },
  });
}

export function transactionQuoteQueryOptions(wallet: WalletClient, input: PrepareTransactionInput) {
  return queryOptions({
    queryKey: ["transactionQuote", input] as const,
    queryFn: () => wallet.transactions.prepare(input),
    staleTime: 0,
    gcTime: 0,
    retry: false,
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

export function refreshTransactions(queryClient: QueryClient, transactionIds: readonly TransactionId[]) {
  for (const transactionId of transactionIds) {
    void queryClient.invalidateQueries({ queryKey: [...detailKey, transactionId] });
  }

  void queryClient.invalidateQueries({ queryKey: replacementStatusKey });
  void queryClient.invalidateQueries({ queryKey: listKey });
  void queryClient.invalidateQueries({ queryKey: pendingKey });
  void queryClient.invalidateQueries({ queryKey: recentKey });
}
