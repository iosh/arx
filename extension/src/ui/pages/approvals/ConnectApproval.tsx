import type { AccountGroup, AccountGroupId, AccountId, Approval, Namespace } from "@arx/core/wallet";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountSelectList } from "@/ui/components/accounts/AccountSelectList";
import { Button } from "@/ui/primitives/button";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { orderAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { usePermissions } from "@/ui/wallet/dappConnections/dappConnectionQueries";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type AccountAccessApproval = Extract<Approval, { type: "accountAccess" }>;

const getNamespaceAccountId = (group: AccountGroup, namespace: Namespace): AccountId | undefined =>
  group.accounts.find((account) => account.namespace === namespace)?.accountId;

const getDefaultSelectedGroupIds = (
  groups: readonly AccountGroup[],
  namespace: Namespace,
  existingAccountIds: readonly AccountId[] | undefined,
): Set<AccountGroupId> => {
  if (existingAccountIds?.length) {
    const existing = new Set(existingAccountIds);
    const matched = groups
      .filter((group) => {
        const accountId = getNamespaceAccountId(group, namespace);
        return accountId !== undefined && existing.has(accountId);
      })
      .map((group) => group.accountGroupId);
    if (matched.length > 0) return new Set(matched);
  }

  const fallback = groups.find((group) => group.selected) ?? groups[0];
  return fallback ? new Set([fallback.accountGroupId]) : new Set();
};

export function ConnectApproval({
  approval,
  onReject,
  rejecting,
}: Readonly<{
  approval: AccountAccessApproval;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["connections", "approvals"]);
  const { data: visibleAccounts } = useVisibleAccounts();
  const { data: wallets } = useMnemonicSources();
  const { data: permissions } = usePermissions();

  const [selectedOverride, setSelectedOverride] = useState<ReadonlySet<AccountGroupId> | null>(null);

  const approveMutation = useWalletMutation({
    mutationFn: (accountIds: [AccountId, ...AccountId[]]) =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "accountAccess",
        input: { accountIds },
      }),
  });

  const eligibleGroups = orderAccountsBySource(visibleAccounts ?? [], wallets).filter((group) =>
    Boolean(getNamespaceAccountId(group, approval.namespace)),
  );
  const existingAccountIds = permissions?.find(
    (permission) => permission.origin === approval.origin && permission.namespace === approval.namespace,
  )?.accountIds;

  const selectedGroupIds =
    selectedOverride ?? getDefaultSelectedGroupIds(eligibleGroups, approval.namespace, existingAccountIds);

  const toggleGroup = (accountGroupId: AccountGroupId) => {
    const next = new Set(selectedGroupIds);
    if (next.has(accountGroupId)) {
      next.delete(accountGroupId);
    } else {
      next.add(accountGroupId);
    }
    setSelectedOverride(next);
  };

  const busy = rejecting || approveMutation.isPending;

  const handleApprove = () => {
    const selectedAccountIds = eligibleGroups
      .filter((group) => selectedGroupIds.has(group.accountGroupId))
      .map((group) => getNamespaceAccountId(group, approval.namespace))
      .filter((id): id is AccountId => id !== undefined);

    if (selectedAccountIds.length === 0) return;

    const selectedSet = new Set(selectedAccountIds);
    const preferredOrder = existingAccountIds?.length
      ? existingAccountIds
      : [eligibleGroups.find((group) => group.selected)].flatMap((group) => {
          const accountId = group ? getNamespaceAccountId(group, approval.namespace) : undefined;
          return accountId ? [accountId] : [];
        });

    const ordered = [...new Set([...preferredOrder.filter((id) => selectedSet.has(id)), ...selectedAccountIds])] as [
      AccountId,
      ...AccountId[],
    ];

    approveMutation.mutate(ordered);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
        <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("selectAccounts")}</h2>

        <AccountSelectList
          idPrefix="connect-account"
          accountGroups={eligibleGroups}
          wallets={wallets}
          namespaces={[approval.namespace]}
          selectedGroupIds={selectedGroupIds}
          disabled={busy}
          onToggle={toggleGroup}
        />

        <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("connectionPermissionNotice")}</p>
      </div>

      <footer className="flex shrink-0 gap-2.5 border-t border-border/60 px-4 py-3.5">
        <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
          {t("approvals:reject")}
        </Button>
        <Button
          type="button"
          onClick={handleApprove}
          disabled={busy || selectedGroupIds.size === 0}
          loading={approveMutation.isPending}
          className="flex-1"
        >
          {t("connectAccountsCount", { count: selectedGroupIds.size })}
        </Button>
      </footer>
    </div>
  );
}
