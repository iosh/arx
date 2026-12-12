import { Link, useRouter } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, MoreHorizontal, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import browser from "webextension-polyfill";

import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { useHomeNetworkFilter } from "@/ui/hooks/useHomeNetworkFilter";
import { useSelectedAccount } from "@/ui/wallet/accounts/useAccounts";
import { usePendingMnemonicSource } from "@/ui/wallet/keyring/useMnemonicSources";

import { AssetRow } from "./AssetRow";
import { BalanceStatus } from "./BalanceStatus";
import { HomeHeader } from "./HomeHeader";
import { HomeNetworkFilter } from "./HomeNetworkFilter";
import { useHomeAssets } from "./useHomeAssets";

export function HomePage() {
  const router = useRouter();
  const { t } = useTranslation("wallet");

  const { data: accountGroup } = useSelectedAccount();
  const { data: source } = usePendingMnemonicSource(accountGroup);
  const { chainRef, setChainRef } = useHomeNetworkFilter();

  const name = accountGroup ? getAccountName(accountGroup, t) : null;
  const accountId = accountGroup?.accounts[0].accountId;

  const { networks, selectedNetwork, rows, balanceStatus, refresh, catalog, networkQuery } = useHomeAssets(
    accountId,
    chainRef,
  );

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
                    {t("receive")}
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
                  {t("receive")}
                </Button>
                <Button type="button" variant="secondary" className="h-10" disabled>
                  <ArrowUpRight aria-hidden="true" />
                  {t("send")}
                </Button>
              </>
            )}
          </div>
        </div>

        {source && (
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
            <span className="min-w-0 flex-1 wrap-anywhere">{t("backupNotice", { walletName: source.name })}</span>
            <ChevronRight aria-hidden="true" className="size-3.75 shrink-0 text-warning" />
          </a>
        )}
      </section>

      <div className="flex h-9 shrink-0 items-center justify-between gap-3 px-4">
        <div className="flex h-full items-center gap-1.5">
          <h2 className="flex h-full items-center border-b-2 border-brand text-base font-semibold">{t("assets")}</h2>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-7 text-muted-foreground"
                aria-label={t("manageAssets")}
              >
                <MoreHorizontal aria-hidden="true" className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={8} className="rounded-xl bg-card p-1">
              <DropdownMenuItem asChild>
                <Link to="/wallet/tokens/add" search={{ chainRef: selectedNetwork?.chainRef }}>
                  {t("addToken")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/wallet/tokens">{t("manageTokens")}</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <HomeNetworkFilter networks={networks} selectedNetwork={selectedNetwork} onSelect={setChainRef} />
      </div>

      <section aria-label={t("assets")} className="flex min-h-0 flex-1 flex-col gap-2 pb-3.5">
        {rows.length > 0 && (
          <ul className="min-h-0 overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-[0_1px_3px_var(--shadow)]">
            {rows.map((row) => (
              <AssetRow key={row.assetId} row={row} />
            ))}
          </ul>
        )}

        {catalog.isError && (
          <p role="status" className="shrink-0 px-1 text-xs text-muted-foreground">
            {t("tokenCatalogUnavailable")}
          </p>
        )}

        {networkQuery.isError && (
          <p role="status" className="shrink-0 px-1 text-xs text-muted-foreground">
            {t("networkListUnavailable")}
          </p>
        )}
      </section>
    </main>
  );
}
