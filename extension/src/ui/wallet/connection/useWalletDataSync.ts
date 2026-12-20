import type { WalletClient } from "@arx/wallet-api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useHomeView } from "@/ui/hooks/useHomeView";

import { accountsQueryOptions, refreshAccounts } from "../accounts/useAccounts";
import { refreshApprovals, refreshUnlockRequests } from "../approvals/approvalQueries";
import { invalidateAssetBalances, removeAssetBalances } from "../assets/assetBalanceQueries";
import { refreshTokenPreviews, refreshTokens } from "../assets/useTokens";
import { refreshDappNetworkSelections, refreshPermissions } from "../dappConnections/dappConnectionQueries";
import { refreshMnemonicSources } from "../keyring/useMnemonicSources";
import { refreshNetworkRpcConfigurations } from "../networks/useNetworkRpcConfiguration";
import { networksQueryOptions, refreshNetworks } from "../networks/useNetworks";
import { refreshAutoLockDuration } from "../settings/useAutoLockDuration";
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
    const filter = useHomeView.getState();

    if (filter.chainRef && !chainRefs.has(filter.chainRef)) filter.clearNetwork(filter.chainRef);

    removeAssetBalances(queryClient, (target) => !chainRefs.has(target.chainRef));
  }, [networks.data, networks.isSuccess, queryClient]);

  useWalletEvents(
    wallet,
    [
      "autoLockDurationChanged",
      "accountsChanged",
      "keyringChanged",
      "networksChanged",
      "assetsChanged",
      "permissionsChanged",
      "dappNetworkSelectionsChanged",
      "approvalsChanged",
      "unlockRequestsChanged",
      "transactionsChanged",
    ],
    (event) => {
      switch (event.type) {
        case "autoLockDurationChanged":
          refreshAutoLockDuration(queryClient);
          break;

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

        case "permissionsChanged":
          refreshPermissions(queryClient);
          break;

        case "dappNetworkSelectionsChanged":
          refreshDappNetworkSelections(queryClient);
          break;

        case "approvalsChanged":
          refreshApprovals(queryClient);
          break;

        case "unlockRequestsChanged":
          refreshUnlockRequests(queryClient);
          break;

        case "transactionsChanged":
          refreshTransactions(queryClient, event.transactionIds);
          if (event.chainRefs.length > 0) void invalidateAssetBalances(queryClient, event.chainRefs);
          break;
      }
    },
  );
}
