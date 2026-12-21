import type { AccountGroup, KeySource, KeySourceId } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export const keySourcesQueryKey = ["wallet", "keySources"] as const;

type MnemonicSource = Extract<KeySource, { type: "bip39" }>;

export function refreshKeySources(queryClient: QueryClient) {
  void queryClient.cancelQueries({ queryKey: keySourcesQueryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: keySourcesQueryKey, exact: true });
}

export function keySourcesQueryOptions(wallet: WalletClient) {
  return queryOptions({
    queryKey: keySourcesQueryKey,
    queryFn: () => wallet.keySources.list(),
  });
}

function useKeySourcesOptions() {
  const { client: wallet } = useWallet();
  return keySourcesQueryOptions(wallet);
}

function selectMnemonicSources(sources: readonly KeySource[]): MnemonicSource[] {
  return sources.filter((source): source is MnemonicSource => source.type === "bip39");
}

function findAccountSource(sources: readonly MnemonicSource[], account: AccountGroup | undefined) {
  if (account?.source.type !== "bip39") return null;
  return sources.find((source) => source.keySourceId === account.source.keySourceId) ?? null;
}

export function useMnemonicSources() {
  return useQuery({
    ...useKeySourcesOptions(),
    select: selectMnemonicSources,
  });
}

export function useMnemonicSource(account: AccountGroup | undefined) {
  return useQuery({
    ...useKeySourcesOptions(),
    enabled: account?.source.type === "bip39",
    select: (sources) => findAccountSource(selectMnemonicSources(sources), account),
  });
}

export function usePendingMnemonicSource(account: AccountGroup | undefined) {
  return useQuery({
    ...useKeySourcesOptions(),
    select: (sources) => {
      const mnemonicSources = selectMnemonicSources(sources);
      const currentSource = findAccountSource(mnemonicSources, account);
      const pending = mnemonicSources.filter((source) => source.backupStatus === "pending");
      return pending.find((source) => source.keySourceId === currentSource?.keySourceId) ?? pending[0] ?? null;
    },
  });
}

export function useMnemonicWallet(keySourceId: KeySourceId) {
  return useQuery({
    ...useKeySourcesOptions(),
    select: (sources) => selectMnemonicSources(sources).find((source) => source.keySourceId === keySourceId) ?? null,
  });
}
