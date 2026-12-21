import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export const accountsQueryKey = ["wallet", "accounts"] as const;

export function refreshAccounts(queryClient: QueryClient) {
  // An event can arrive while the initial read still contains the previous accounts.
  void queryClient.cancelQueries({ queryKey: accountsQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: accountsQueryKey, exact: true });
}

export function accountsQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: accountsQueryKey,
    queryFn: () => wallet.accounts.listGroups(),
  });
}

function useAccountsOptions() {
  const { client: wallet } = useWallet();
  return accountsQueryOptions(wallet);
}

export function useAccounts() {
  return useQuery(useAccountsOptions());
}

export function useSelectedAccount() {
  return useQuery({
    ...useAccountsOptions(),
    select: (accounts) => accounts.find((account) => account.selected),
  });
}

export function useVisibleAccounts() {
  return useQuery({
    ...useAccountsOptions(),
    select: (accounts) => accounts.filter((account) => !account.hidden),
  });
}
