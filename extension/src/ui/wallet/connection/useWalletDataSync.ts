import type { WalletClient } from "@arx/wallet-api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useHomeNetworkFilter } from "@/ui/hooks/useHomeNetworkFilter";

import { accountsQueryOptions, refreshAccounts } from "../accounts/useAccounts";
import { invalidateAssetBalances, removeAssetBalances } from "../assets/assetBalanceQueries";
import { refreshTokenPreviews, refreshTokens } from "../assets/useTokens";
import { refreshMnemonicSources } from "../keyring/useMnemonicSources";
import { refreshNetworkRpcConfigurations } from "../networks/useNetworkRpcConfiguration";
import { networksQueryOptions, refreshNetworks } from "../networks/useNetworks";
import { refreshTransactions } from "../transactions/transactionQueries";
import { useWalletEvents } from "./useWalletEvents";

/** Synchronizes UI data once for the document's wallet connection. */
export function useWalletDataSync(wallet: WalletClient) {
  const queryClient = useQueryClient();

  const accounts = useQuery(accountsQueryOptions(wallet));
  const networks = useQuery(networksQueryOptions(wallet));

  useEffect(() => {
    if (!accounts.isSuccess) return;

    const accountIds = new Set(accounts.data.flatMap((group) => group.accounts.map((account) => account.accountId)));
    removeAssetBalances(queryClient, (target) => !accountIds.has(target.accountId));
  }, [accounts.data, accounts.isSuccess, queryClient]);

  useEffect(() => {
    if (!networks.isSuccess) return;

    const chainRefs = new Set(networks.data.map((network) => network.chainRef));
    const filter = useHomeNetworkFilter.getState();

    if (filter.chainRef && !chainRefs.has(filter.chainRef)) filter.clear(filter.chainRef);

    removeAssetBalances(queryClient, (target) => !chainRefs.has(target.chainRef));
  }, [networks.data, networks.isSuccess, queryClient]);

  useWalletEvents(
    wallet,
    ["accountsChanged", "keyringChanged", "networksChanged", "assetsChanged", "transactionsChanged"],
    (event) => {
      switch (event.type) {
        case "accountsChanged":
          refreshAccounts(queryClient);
          break;

        case "keyringChanged":
          refreshMnemonicSources(queryClient);
          break;

        case "networksChanged":
          void invalidateAssetBalances(queryClient, event.chainRefs);
          refreshNetworks(queryClient);
          refreshNetworkRpcConfigurations(queryClient, event.chainRefs);
          refreshTokenPreviews(queryClient, event.chainRefs);
          break;

        case "assetsChanged":
          void invalidateAssetBalances(queryClient, event.chainRefs);
          refreshTokens(queryClient);
          break;

        case "transactionsChanged":
          void refreshTransactions(queryClient, wallet, event.transactionIds).then((chainRefs) => {
            if (chainRefs.length > 0) void invalidateAssetBalances(queryClient, chainRefs);
          });
          break;
      }
    },
  );
}
