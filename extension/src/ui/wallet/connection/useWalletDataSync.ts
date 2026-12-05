import type { WalletClient } from "@arx/wallet-api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useHomeNetworkFilter } from "@/ui/hooks/useHomeNetworkFilter";

import { accountsQueryOptions, refreshAccounts } from "../accounts/useAccounts";
import { useAssetBalances } from "../assets/useAssetBalances";
import { refreshTokenPreviews, refreshTokens } from "../assets/useTokens";
import { refreshMnemonicSources } from "../keyring/useMnemonicSources";
import { refreshNetworkRpcConfigurations } from "../networks/useNetworkRpcConfiguration";
import { networksQueryOptions, refreshNetworks } from "../networks/useNetworks";
import { useWalletEvents } from "./useWalletEvents";

/** Synchronizes UI data once for the document's wallet connection. */
export function useWalletDataSync(wallet: WalletClient) {
  const queryClient = useQueryClient();
  const invalidateBalances = useAssetBalances((state) => state.invalidate);
  const removeBalances = useAssetBalances((state) => state.remove);

  const accounts = useQuery(accountsQueryOptions(wallet));
  const networks = useQuery(networksQueryOptions(wallet));

  useEffect(() => {
    if (!accounts.isSuccess) return;

    const accountIds = new Set(accounts.data.flatMap((group) => group.accounts.map((account) => account.accountId)));
    const removed = Object.values(useAssetBalances.getState().records)
      .filter(({ target }) => !accountIds.has(target.accountId))
      .map(({ target }) => target.accountId);

    removeBalances({ accountIds: removed });
  }, [accounts.data, accounts.isSuccess, removeBalances]);

  useEffect(() => {
    if (!networks.isSuccess) return;

    const chainRefs = new Set(networks.data.map((network) => network.chainRef));
    const filter = useHomeNetworkFilter.getState();

    if (filter.chainRef && !chainRefs.has(filter.chainRef)) filter.clear(filter.chainRef);

    const removed = Object.values(useAssetBalances.getState().records)
      .filter(({ target }) => !chainRefs.has(target.chainRef))
      .map(({ target }) => target.chainRef);

    removeBalances({ chainRefs: removed });
  }, [networks.data, networks.isSuccess, removeBalances]);

  useWalletEvents(wallet, ["accountsChanged", "keyringChanged", "networksChanged", "assetsChanged"], (event) => {
    switch (event.type) {
      case "accountsChanged":
        refreshAccounts(queryClient);
        break;

      case "keyringChanged":
        refreshMnemonicSources(queryClient);
        break;

      case "networksChanged":
        invalidateBalances({ chainRefs: event.chainRefs });
        refreshNetworks(queryClient);
        refreshNetworkRpcConfigurations(queryClient, event.chainRefs);
        refreshTokenPreviews(queryClient, event.chainRefs);
        break;

      case "assetsChanged":
        invalidateBalances({ chainRefs: event.chainRefs });
        refreshTokens(queryClient);
        break;
    }
  });
}
