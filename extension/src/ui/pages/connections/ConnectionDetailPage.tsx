import type { AccountGroup, AccountGroupId, AccountId, ChainRef, Namespace, Permission } from "@arx/core/wallet";
import { useNavigate } from "@tanstack/react-router";
import { Globe, Plus, Unplug, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { EmptyState } from "@/ui/layout/EmptyState";
import { ListCard, ListRow, ListRowValue } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Badge } from "@/ui/primitives/badge";
import { Button } from "@/ui/primitives/button";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useDappNetworkSelections, usePermissions } from "@/ui/wallet/dappConnections/dappConnectionQueries";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { AddConnectedAccountsSheet } from "./AddConnectedAccountsSheet";
import { deriveConnectionDetail, resolveAddedAccountIds } from "./connectionDetail";
import {
  formatOriginHostname,
  showAccountRemovedFromSiteToast,
  showSiteDisconnectedToast,
} from "./connectionUndoToasts";
import { SiteNetworkSheet } from "./SiteNetworkSheet";

export function ConnectionDetailPage({ origin }: Readonly<{ origin: string }>) {
  const { client: wallet } = useWallet();
  const navigate = useNavigate();
  const { t } = useTranslation(["connections", "accounts"]);
  const formatError = useWalletErrorMessage();

  const { data: permissions } = usePermissions();
  const { data: visibleAccounts } = useVisibleAccounts();
  const { data: wallets } = useMnemonicSources();
  const { data: networks } = useNetworks();
  const { data: networkSelections } = useDappNetworkSelections();

  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountError, setAddAccountError] = useState<string | null>(null);
  const [networkSheetOpen, setNetworkSheetOpen] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);

  const permission = permissions?.find((entry) => entry.origin === origin);
  const accounts = visibleAccounts ?? [];
  const { namespace, authorizedAccounts, availableGroups, canSwitchNetwork, switchableNetworks, currentNetwork } =
    deriveConnectionDetail({ origin, permission, accounts, networks, networkSelections });

  const setAccountsMutation = useWalletMutation({
    mutationFn: (next: Permission) => wallet.permissions.setAccounts(next),
  });
  const disconnectMutation = useWalletMutation({
    mutationFn: () => wallet.permissions.disconnectOrigin(origin),
  });
  const selectNetworkMutation = useWalletMutation({
    mutationFn: (input: Readonly<{ namespace: Namespace; chainRef: ChainRef }>) =>
      wallet.dappConnections.selectNetwork({ origin, namespace: input.namespace, chainRef: input.chainRef }),
  });

  const hostname = formatOriginHostname(origin);
  const busy = setAccountsMutation.isPending || disconnectMutation.isPending;
  const notConnected = Boolean(permissions && !permission);

  function handleDisconnect(snapshot: Permission) {
    disconnectMutation.mutate(undefined, {
      onSuccess: () => {
        showSiteDisconnectedToast(origin, [snapshot], t);
        void navigate({ to: "/wallet/connections", replace: true });
      },
    });
  }

  function handleSetPrimary(accountId: AccountId) {
    if (!permission || permission.accountIds[0] === accountId) return;
    setAccountsMutation.mutate({
      ...permission,
      accountIds: [accountId, ...permission.accountIds.filter((id) => id !== accountId)],
    });
  }

  function handleRemoveAccount(accountId: AccountId, accountName: string) {
    if (!permission) return;
    const remaining = permission.accountIds.filter((id) => id !== accountId);
    if (remaining.length === 0) {
      handleDisconnect(permission);
      return;
    }

    const snapshot = permission;
    setAccountsMutation.mutate(
      { ...permission, accountIds: remaining as [AccountId, ...AccountId[]] },
      {
        onSuccess: () => showAccountRemovedFromSiteToast(origin, accountName, [snapshot], t),
      },
    );
  }

  function handleAddAccounts(addedGroupIds: readonly AccountGroupId[]) {
    if (!permission) return;
    const additions = resolveAddedAccountIds(permission, accounts, addedGroupIds);
    if (additions.length === 0) return;

    setAddAccountError(null);
    setAccountsMutation.mutate(
      { ...permission, accountIds: [...permission.accountIds, ...additions] },
      {
        onSuccess: () => {
          setAddAccountError(null);
          setAddAccountOpen(false);
        },
        onError: (cause) => {
          const message = formatError(cause);
          if (message) setAddAccountError(message);
        },
      },
    );
  }

  function handleSelectNetwork(chainRef: ChainRef) {
    if (!namespace) return;
    if (chainRef === currentNetwork?.chainRef) {
      setNetworkError(null);
      setNetworkSheetOpen(false);
      return;
    }
    setNetworkError(null);
    selectNetworkMutation.mutate(
      { namespace, chainRef },
      {
        onSuccess: () => {
          setNetworkError(null);
          setNetworkSheetOpen(false);
        },
        onError: (cause) => {
          const message = formatError(cause);
          if (message) setNetworkError(message);
        },
      },
    );
  }

  return (
    <PageLayout
      title={hostname}
      header={
        <PageHeader
          title={<OriginDisplay origin={origin} className="block" />}
          icon={<SiteIcon origin={origin} className="size-7 rounded-lg border-0 bg-card text-xs" />}
        />
      }
      footer={
        permission && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            loading={disconnectMutation.isPending}
            className="w-full"
            onClick={() => handleDisconnect(permission)}
          >
            <Unplug aria-hidden="true" className="size-4" />
            {t("disconnectSite")}
          </Button>
        )
      }
    >
      {notConnected ? (
        <EmptyState
          className="my-auto"
          icon={<Globe aria-hidden="true" className="size-5" />}
          title={t("siteNotConnected")}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => void navigate({ to: "/wallet/connections", replace: true })}
            >
              {t("backToConnectedSites")}
            </Button>
          }
        />
      ) : (
        permission && (
          <>
            <section className="flex shrink-0 flex-col gap-1.5">
              <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("viewableAccounts")}</h2>
              <ListCard>
                <ul>
                  {authorizedAccounts.map(({ accountId, group, address }, index) => (
                    <AuthorizedAccountRow
                      key={accountId}
                      group={group}
                      address={address}
                      isPrimary={index === 0}
                      disabled={busy}
                      onSetPrimary={() => handleSetPrimary(accountId)}
                      onRemove={(accountName) => handleRemoveAccount(accountId, accountName)}
                    />
                  ))}
                </ul>

                {availableGroups.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setAddAccountError(null);
                      setAddAccountOpen(true);
                    }}
                    className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2 text-sm font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                      <Plus aria-hidden="true" className="size-4" />
                    </span>
                    {t("accounts:addAccount")}
                  </button>
                )}
              </ListCard>
            </section>

            {canSwitchNetwork && (
              <ListCard>
                <ListRow
                  disabled={busy || switchableNetworks.length === 0}
                  onClick={() => {
                    setNetworkError(null);
                    setNetworkSheetOpen(true);
                  }}
                >
                  <span className="shrink-0">{t("currentNetwork")}</span>
                  <ListRowValue chevron className="min-w-0">
                    <span className="truncate">{currentNetwork?.name}</span>
                  </ListRowValue>
                </ListRow>
              </ListCard>
            )}

            <p className="px-1 text-xs leading-relaxed text-muted-foreground">
              {t("connectionDetailPermissionNotice")}
            </p>
          </>
        )
      )}

      {permission && (
        <AddConnectedAccountsSheet
          open={addAccountOpen}
          onOpenChange={(open) => {
            if (!open) setAddAccountError(null);
            setAddAccountOpen(open);
          }}
          availableGroups={availableGroups}
          wallets={wallets}
          namespaces={[permission.namespace]}
          submitting={setAccountsMutation.isPending}
          error={addAccountError}
          onConfirm={handleAddAccounts}
        />
      )}

      {canSwitchNetwork && namespace && (
        <SiteNetworkSheet
          open={networkSheetOpen}
          onOpenChange={(open) => {
            if (!open) setNetworkError(null);
            setNetworkSheetOpen(open);
          }}
          hostname={hostname}
          networks={switchableNetworks}
          currentChainRef={currentNetwork?.chainRef}
          submitting={selectNetworkMutation.isPending}
          error={networkError}
          onSelect={handleSelectNetwork}
        />
      )}
    </PageLayout>
  );
}

function AuthorizedAccountRow({
  group,
  address,
  isPrimary,
  disabled,
  onSetPrimary,
  onRemove,
}: Readonly<{
  group: AccountGroup;
  address: string;
  isPrimary: boolean;
  disabled: boolean;
  onSetPrimary: () => void;
  onRemove: (accountName: string) => void;
}>) {
  const { t } = useTranslation(["connections", "accounts"]);
  const accountName = getAccountName(group, t);

  const rowContent = (
    <>
      <AccountIdenticon seed={group.accountGroupId} size={32} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{accountName}</span>
          {isPrimary && <Badge variant="brand">{t("accounts:currentAccount")}</Badge>}
        </span>
        <span className="truncate font-mono text-xs text-muted-foreground" dir="ltr">
          {address}
        </span>
      </span>
    </>
  );

  return (
    <li className="flex min-h-14 items-center gap-1 pr-2">
      {isPrimary ? (
        <div className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-4">{rowContent}</div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          title={t("setAsCurrentAccount")}
          aria-label={`${accountName} · ${t("setAsCurrentAccount")}`}
          onClick={onSetPrimary}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-2 pl-4 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
        >
          {rowContent}
        </button>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={t("removeAccountFromSite", { accountName })}
        className="shrink-0 rounded-full text-muted-foreground hover:text-foreground"
        onClick={() => onRemove(accountName)}
      >
        <X aria-hidden="true" className="size-4" />
      </Button>
    </li>
  );
}
