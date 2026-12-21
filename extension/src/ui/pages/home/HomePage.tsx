import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, MoreHorizontal, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import browser from "webextension-polyfill";

import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { ActivityList } from "@/ui/components/activity/ActivityList";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { NetworkFilter } from "@/ui/components/networks/NetworkFilter";
import { useHomeView } from "@/ui/hooks/useHomeView";
import { Button } from "@/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import { Spinner } from "@/ui/primitives/spinner";
import { useSelectedAccount } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { usePendingMnemonicSource } from "@/ui/wallet/keyring/keySourceQueries";
import { pendingTransactionsQueryOptions } from "@/ui/wallet/transactions/transactionQueries";

import { AssetRow } from "./AssetRow";
import { BalanceStatus } from "./BalanceStatus";
import { HomeHeader } from "./HomeHeader";
import { useHomeAssets } from "./useHomeAssets";

export function HomePage() {
  const router = useRouter();
  const { t } = useTranslation(["transactions", "accounts", "assets", "networks"]);
  const { client: wallet } = useWallet();

  const { data: accountGroup } = useSelectedAccount();
  const { data: source } = usePendingMnemonicSource(accountGroup);
  const { chainRef, setChainRef, tab, setTab } = useHomeView();

  const name = accountGroup ? getAccountName(accountGroup, t) : null;
  const accountId = accountGroup?.accounts[0].accountId;

  const { networks, selectedNetwork, rows, balanceStatus, refresh, catalog, networkQuery } = useHomeAssets(
    accountId,
    chainRef,
  );

  const pendingQuery = useQuery(pendingTransactionsQueryOptions(wallet, accountId));
  const pendingTransactions = pendingQuery.data ?? [];
  const pendingCount = pendingTransactions.length;

  function handleOpenPendingActivity() {
    if (selectedNetwork && !pendingTransactions.some((tx) => tx.chainRef === selectedNetwork.chainRef)) {
      setChainRef(null);
    }
    setTab("activity");
  }

  return (
    <main className="flex h-full flex-col gap-2.5 px-3.5 font-sans">
      <title>{name ? `${name} · ARX` : "ARX"}</title>
      <HomeHeader accountGroup={accountGroup} />

      <section className="shrink-0 overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_var(--shadow)]">
        <div className="px-4 pt-3 pb-4">
          <BalanceStatus
            status={balanceStatus}
            networkName={selectedNetwork ? getNetworkLabel(selectedNetwork) : undefined}
            onRefresh={refresh}
          />
          <div className="mt-3 grid w-full grid-cols-2 gap-2.5">
            {accountGroup ? (
              <>
                <Button asChild variant="secondary" className="h-10">
                  <Link
                    to="/wallet/receive/$accountGroupId/$accountId"
                    params={{
                      accountGroupId: accountGroup.accountGroupId,
                      accountId: accountGroup.accounts[0].accountId,
                    }}
                  >
                    <ArrowDownLeft aria-hidden="true" />
                    {t("accounts:receive")}
                  </Link>
                </Button>
                <Button asChild variant="secondary" className="h-10">
                  <Link to="/wallet/send" search={{ chainRef: selectedNetwork?.chainRef }}>
                    <ArrowUpRight aria-hidden="true" />
                    {t("send")}
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="secondary" className="h-10" disabled>
                  <ArrowDownLeft aria-hidden="true" />
                  {t("accounts:receive")}
                </Button>
                <Button type="button" variant="secondary" className="h-10" disabled>
                  <ArrowUpRight aria-hidden="true" />
                  {t("send")}
                </Button>
              </>
            )}
          </div>
        </div>

        {source ? (
          <a
            href={`${browser.runtime.getURL("/onboarding.html")}#${
              router.buildLocation({
                to: "/onboarding/backup-mnemonic/$keySourceId",
                params: { keySourceId: source.keySourceId },
              }).href
            }`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-10 items-center gap-2 bg-warning-subtle px-4 py-2.5 text-xs font-semibold text-warning-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <ShieldAlert aria-hidden="true" className="size-4 shrink-0 text-warning" />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {t("accounts:backupNotice", { walletName: source.name })}
            </span>
            <ChevronRight aria-hidden="true" className="size-3.75 shrink-0 text-warning" />
          </a>
        ) : pendingCount > 0 ? (
          <button
            type="button"
            onClick={handleOpenPendingActivity}
            className="flex min-h-10 w-full items-center gap-2 bg-secondary px-4 py-2.5 text-left text-xs font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <Spinner aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("pendingTransactionsNotice", { count: pendingCount })}</span>
            <ChevronRight aria-hidden="true" className="size-3.75 shrink-0 text-muted-foreground" />
          </button>
        ) : null}
      </section>

      <div className="flex h-9 shrink-0 items-center justify-between gap-2 px-4">
        <div role="tablist" aria-label={t("assets:assets")} className="flex h-full items-center gap-4">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "assets"}
            onClick={() => setTab("assets")}
            className={`flex h-full items-center border-b-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              tab === "assets"
                ? "border-brand font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("assets:assets")}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "activity"}
            onClick={() => setTab("activity")}
            className={`flex h-full items-center gap-1.5 border-b-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              tab === "activity"
                ? "border-brand font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>{t("activity")}</span>
            {pendingCount > 0 && <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <NetworkFilter networks={networks} selectedNetwork={selectedNetwork} onSelect={setChainRef} />

          {tab === "assets" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-7 text-muted-foreground"
                  aria-label={t("assets:manageAssets")}
                >
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className="rounded-xl bg-card p-1">
                <DropdownMenuItem asChild>
                  <Link to="/wallet/assets/add" search={{ chainRef: selectedNetwork?.chainRef }}>
                    {t("assets:addToken")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/wallet/assets/manage">{t("assets:manageTokens")}</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {tab === "assets" ? (
        <section aria-label={t("assets:assets")} className="flex min-h-0 flex-1 flex-col gap-2 pb-3.5">
          {rows.length > 0 && (
            <ul className="min-h-0 overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-[0_1px_3px_var(--shadow)]">
              {rows.map((row) => (
                <AssetRow key={row.assetId} row={row} />
              ))}
            </ul>
          )}

          {catalog.isError && (
            <p role="status" className="shrink-0 px-1 text-xs text-muted-foreground">
              {t("assets:tokenCatalogUnavailable")}
            </p>
          )}

          {networkQuery.isError && (
            <p role="status" className="shrink-0 px-1 text-xs text-muted-foreground">
              {t("networks:networkListUnavailable")}
            </p>
          )}
        </section>
      ) : (
        <section aria-label={t("activity")} className="min-h-0 flex-1 overflow-y-auto pb-3.5">
          {accountId && (
            <ActivityList
              accountId={accountId}
              chainRef={selectedNetwork?.chainRef}
              networks={networks}
              showNetworkName={selectedNetwork === undefined}
              emptyMessage={
                selectedNetwork
                  ? t("networkNoActivity", { network: getNetworkLabel(selectedNetwork) })
                  : t("noActivity")
              }
              emptyAction={
                selectedNetwork ? { label: t("viewAllNetworks"), onClick: () => setChainRef(null) } : undefined
              }
            />
          )}
        </section>
      )}
    </main>
  );
}
