import type { AccountGroup, AccountGroupId, AccountId, Permission } from "@arx/core/wallet";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Link2, Unplug } from "lucide-react";
import { useTranslation } from "react-i18next";
import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { PageHeader } from "@/ui/layout/PageHeader";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useActiveTabOrigin, usePermissions } from "@/ui/wallet/dappConnections/dappConnectionQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { formatOriginHostname, showAllSitesDisconnectedToast } from "./connectionUndoToasts";

type ConnectedSiteItem = Readonly<{
  origin: string;
  accountCount: number;
  isCurrentSite: boolean;
}>;

const buildConnectedSiteList = (
  permissions: readonly Permission[],
  visibleAccounts: readonly AccountGroup[] | undefined,
  activeTabOrigin: string | null | undefined,
): ConnectedSiteItem[] => {
  const groupIdByAccountId = new Map<AccountId, AccountGroupId>();
  for (const group of visibleAccounts ?? []) {
    for (const account of group.accounts) {
      groupIdByAccountId.set(account.accountId, group.accountGroupId);
    }
  }

  const byOrigin = new Map<string, Set<string>>();

  for (const permission of permissions) {
    let keys = byOrigin.get(permission.origin);
    if (!keys) {
      keys = new Set();
      byOrigin.set(permission.origin, keys);
    }
    for (const accountId of permission.accountIds) {
      keys.add(groupIdByAccountId.get(accountId) ?? accountId);
    }
  }

  return [...byOrigin.entries()]
    .map(([origin, keys]) => ({
      origin,
      accountCount: keys.size,
      isCurrentSite: Boolean(activeTabOrigin && origin === activeTabOrigin),
    }))
    .sort((left, right) => {
      if (left.isCurrentSite !== right.isCurrentSite) return left.isCurrentSite ? -1 : 1;
      return formatOriginHostname(left.origin).localeCompare(formatOriginHostname(right.origin));
    });
};

export function ConnectedSitesPage() {
  const { client: wallet } = useWallet();
  const navigate = useNavigate();
  const { t } = useTranslation(["connections", "common"]);
  const { data: permissions } = usePermissions();
  const { data: visibleAccounts } = useVisibleAccounts();
  const { data: activeTabOrigin } = useActiveTabOrigin();

  const disconnectAllMutation = useWalletMutation({
    mutationFn: () => wallet.permissions.disconnectAll(),
  });

  const sites = permissions ? buildConnectedSiteList(permissions, visibleAccounts, activeTabOrigin) : undefined;

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("connectedSites")} · ARX`}</title>
      <PageHeader
        title={t("connectedSites")}
        onBack={() => void navigate({ to: "/wallet", replace: true })}
        backLabel={t("common:backToWallet")}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        {sites && sites.length === 0 && (
          <section className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card px-6 py-12 text-center text-card-foreground">
            <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <Link2 aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-1 text-sm font-semibold">{t("noConnectedSitesTitle")}</h2>
            <p className="max-w-60 text-xs leading-relaxed text-muted-foreground">{t("noConnectedSitesDescription")}</p>
          </section>
        )}

        {sites && sites.length > 0 && (
          <>
            <ul className="shrink-0 overflow-hidden rounded-2xl bg-card py-1 text-card-foreground">
              {sites.map((site) => (
                <li key={site.origin}>
                  <Link
                    to="/wallet/connections/$origin"
                    params={{ origin: site.origin }}
                    className="flex min-h-14 items-center gap-3 px-4 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <SiteIcon origin={site.origin} className="size-8 rounded-lg border-0 bg-secondary text-xs" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <OriginDisplay origin={site.origin} className="min-w-0 text-sm font-semibold" />
                        {site.isCurrentSite && (
                          <span className="shrink-0 rounded bg-brand-subtle px-1.5 py-px text-xs font-semibold text-brand">
                            {t("currentSite")}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("connectedAccountCount", { count: site.accountCount })}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-3.75 shrink-0 text-placeholder" />
                  </Link>
                </li>
              ))}
            </ul>

            <div className="shrink-0 overflow-hidden rounded-2xl bg-card py-1 text-card-foreground">
              <button
                type="button"
                disabled={disconnectAllMutation.isPending}
                onClick={() => {
                  if (!permissions || permissions.length === 0) return;
                  const snapshot = permissions;
                  disconnectAllMutation.mutate(undefined, {
                    onSuccess: () => showAllSitesDisconnectedToast(snapshot, t),
                  });
                }}
                className="flex h-12 w-full cursor-pointer items-center gap-3 px-4 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                  <Unplug aria-hidden="true" className="size-4" />
                </span>
                <span>{t("disconnectAll")}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
