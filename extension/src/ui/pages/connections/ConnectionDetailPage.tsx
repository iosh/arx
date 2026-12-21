import type { AccountGroup, AccountGroupId, AccountId, ChainRef, Namespace, Permission } from "@arx/core/wallet";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Globe, Plus, Unplug, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useDappNetworkSelections, usePermissions } from "@/ui/wallet/dappConnections/dappConnectionQueries";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { AddConnectedAccountsSheet } from "./AddConnectedAccountsSheet";
import {
  formatOriginHostname,
  showAccountRemovedFromSiteToast,
  showSiteDisconnectedToast,
} from "./connectionUndoToasts";
import { SiteNetworkSheet } from "./SiteNetworkSheet";

const getNamespaceAccount = (group: AccountGroup, namespace: Namespace) =>
  group.accounts.find((account) => account.namespace === namespace);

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
          {isPrimary && (
            <span className="shrink-0 rounded bg-brand-subtle px-1.5 py-px text-xs font-semibold text-brand">
              {t("accounts:currentAccount")}
            </span>
          )}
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
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-2 pl-4 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
        >
          {rowContent}
        </button>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        disabled={disabled}
        aria-label={t("removeAccountFromSite", { accountName })}
        className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
        onClick={() => onRemove(accountName)}
      >
        <X aria-hidden="true" className="size-4" />
      </Button>
    </li>
  );
}

export function ConnectionDetailPage({ origin }: Readonly<{ origin: string }>) {
  const { client: wallet } = useWallet();
  const navigate = useNavigate();
  const router = useRouter();
  const { t } = useTranslation(["connections", "accounts"]);
  const { t: tCommon } = useTranslation("common");

  const { data: permissions } = usePermissions();
  const { data: visibleAccounts } = useVisibleAccounts();
  const { data: wallets } = useMnemonicSources();
  const { data: networks } = useNetworks();
  const { data: networkSelections } = useDappNetworkSelections();

  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [networkSheetOpen, setNetworkSheetOpen] = useState(false);

  const permission = permissions?.find((entry) => entry.origin === origin);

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

  const namespace = permission?.namespace;
  const namespaceUi = namespace ? getNamespaceUi(namespace) : undefined;
  const accounts = visibleAccounts ?? [];

  const groupByAccountId = new Map<AccountId, AccountGroup>();
  if (namespace) {
    for (const group of accounts) {
      const member = getNamespaceAccount(group, namespace);
      if (member) groupByAccountId.set(member.accountId, group);
    }
  }

  const authorizedAccounts = permission
    ? permission.accountIds
        .map((accountId) => {
          const group = groupByAccountId.get(accountId);
          const member = group ? getNamespaceAccount(group, permission.namespace) : undefined;
          if (!group || !member || !namespaceUi) return null;
          return {
            accountId,
            group,
            address: namespaceUi.shortAddress(member.defaultAddress),
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    : [];

  const grantedIds = new Set(permission?.accountIds);
  const availableGroups = namespace
    ? accounts.filter((group) => {
        const member = getNamespaceAccount(group, namespace);
        return member !== undefined && !grantedIds.has(member.accountId);
      })
    : [];

  const canSwitchNetwork = Boolean(namespaceUi?.supportsSiteNetworkSwitch);
  const switchableNetworks =
    canSwitchNetwork && namespace ? (networks ?? []).filter((network) => network.namespace === namespace) : [];
  const savedChainRef =
    canSwitchNetwork && namespace
      ? networkSelections?.find((s) => s.origin === origin && s.namespace === namespace)?.chainRef
      : undefined;
  const targetChainRef = savedChainRef ?? namespaceUi?.defaultChainRef;
  const currentNetwork =
    switchableNetworks.find((network) => network.chainRef === targetChainRef) ?? switchableNetworks[0];

  const hostname = formatOriginHostname(origin);
  const busy = setAccountsMutation.isPending || disconnectMutation.isPending;

  const handleDisconnect = (snapshot: Permission) => {
    disconnectMutation.mutate(undefined, {
      onSuccess: () => {
        showSiteDisconnectedToast(origin, [snapshot], t);
        void navigate({ to: "/wallet/connections", replace: true });
      },
    });
  };

  const handleSetPrimary = (accountId: AccountId) => {
    if (!permission || permission.accountIds[0] === accountId) return;
    setAccountsMutation.mutate({
      ...permission,
      accountIds: [accountId, ...permission.accountIds.filter((id) => id !== accountId)],
    });
  };

  const handleRemoveAccount = (accountId: AccountId, accountName: string) => {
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
  };

  const handleAddAccounts = (addedGroupIds: readonly AccountGroupId[]) => {
    if (!permission) return;
    const groupsById = new Map(accounts.map((group) => [group.accountGroupId, group]));
    const additions = addedGroupIds
      .map((id) => {
        const group = groupsById.get(id);
        return group ? getNamespaceAccount(group, permission.namespace)?.accountId : undefined;
      })
      .filter((id): id is AccountId => id !== undefined && !grantedIds.has(id));

    if (additions.length === 0) return;

    setAccountsMutation.mutate(
      { ...permission, accountIds: [...permission.accountIds, ...additions] },
      {
        onSuccess: () => setAddAccountOpen(false),
      },
    );
  };

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${hostname} · ARX`}</title>

      <header className="flex h-14 shrink-0 items-center gap-2.5 px-1.5">
        <Button
          type="button"
          onClick={() => router.history.back()}
          aria-label={tCommon("back")}
          variant="ghost"
          size="icon-sm"
          className="size-7.5 rounded-md text-muted-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4.5" />
        </Button>
        <SiteIcon origin={origin} className="size-7 rounded-lg border-0 bg-card text-xs" />
        <h1 className="min-w-0 flex-1">
          <OriginDisplay origin={origin} className="block text-base font-semibold" />
        </h1>
      </header>

      {permissions && !permission ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-3.5 pt-1 pb-3.5">
          <section className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card px-6 py-12 text-center text-card-foreground">
            <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <Globe aria-hidden="true" className="size-5" />
            </span>
            <p className="mt-1 text-sm font-medium">{t("siteNotConnected")}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => void navigate({ to: "/wallet/connections", replace: true })}
            >
              {t("backToConnectedSites")}
            </Button>
          </section>
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
            {permission && (
              <>
                <section className="flex shrink-0 flex-col gap-1.5">
                  <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("viewableAccounts")}</h2>
                  <div className="overflow-hidden rounded-2xl bg-card py-1 text-card-foreground">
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
                        onClick={() => setAddAccountOpen(true)}
                        className="flex h-12 w-full cursor-pointer items-center gap-3 px-4 text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                          <Plus aria-hidden="true" className="size-4" />
                        </span>
                        {t("accounts:addAccount")}
                      </button>
                    )}
                  </div>
                </section>

                {canSwitchNetwork && (
                  <button
                    type="button"
                    disabled={busy || switchableNetworks.length === 0}
                    onClick={() => setNetworkSheetOpen(true)}
                    className="flex min-h-12 shrink-0 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-card px-4 py-2 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
                  >
                    <span className="shrink-0 font-medium text-foreground">{t("currentNetwork")}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                      <span className="truncate">{currentNetwork?.name}</span>
                      <ChevronRight aria-hidden="true" className="size-3.75 shrink-0 text-placeholder" />
                    </span>
                  </button>
                )}

                <p className="px-1 text-xs leading-relaxed text-muted-foreground">
                  {t("connectionDetailPermissionNotice")}
                </p>
              </>
            )}
          </div>

          {permission && (
            <footer className="shrink-0 px-3.5 pt-2 pb-3.5">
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
            </footer>
          )}
        </>
      )}

      {permission && (
        <AddConnectedAccountsSheet
          open={addAccountOpen}
          onOpenChange={setAddAccountOpen}
          availableGroups={availableGroups}
          wallets={wallets}
          namespaces={[permission.namespace]}
          submitting={setAccountsMutation.isPending}
          onConfirm={handleAddAccounts}
        />
      )}

      {canSwitchNetwork && namespace && (
        <SiteNetworkSheet
          open={networkSheetOpen}
          onOpenChange={setNetworkSheetOpen}
          hostname={hostname}
          networks={switchableNetworks}
          currentChainRef={currentNetwork?.chainRef}
          submitting={selectNetworkMutation.isPending}
          onSelect={(chainRef) => {
            if (chainRef === currentNetwork?.chainRef) {
              setNetworkSheetOpen(false);
              return;
            }
            selectNetworkMutation.mutate(
              { namespace, chainRef },
              {
                onSuccess: () => setNetworkSheetOpen(false),
              },
            );
          }}
        />
      )}
    </main>
  );
}
