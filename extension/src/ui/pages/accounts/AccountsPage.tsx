import type { AccountGroup } from "@arx/core/wallet";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, EyeOff, KeyRound, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { ConfirmAccountMoveSheet } from "@/ui/components/accounts/ConfirmAccountMoveSheet";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { PageHeader } from "@/ui/layout/PageHeader";
import { Button } from "@/ui/primitives/button";
import { Spinner } from "@/ui/primitives/spinner";
import { useAccounts } from "@/ui/wallet/accounts/accountQueries";
import { groupAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useAccountCreation } from "./useAccountCreation";

export function AccountsPage() {
  const navigate = useNavigate();
  const { t } = useTranslation(["accounts", "common"]);
  const { data: accountGroups } = useAccounts();
  const { data: wallets } = useMnemonicSources();
  const creation = useAccountCreation();
  const { candidate } = creation;

  const sections = accountGroups && groupAccountsBySource(accountGroups, wallets);

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("accounts")} · ARX`}</title>
      <PageHeader
        title={t("accounts")}
        onBack={() => void navigate({ to: "/wallet", replace: true })}
        backLabel={t("common:backToWallet")}
        action={
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-7.5 rounded-md text-muted-foreground"
            aria-label={t("addAccount")}
            onClick={() => void navigate({ to: "/wallet/accounts/add" })}
          >
            <Plus aria-hidden="true" className="size-4.5" />
          </Button>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        {sections?.map((section) => {
          if (section.type === "private-key") {
            return (
              <section key={section.id} className="shrink-0 rounded-2xl bg-card py-1 text-card-foreground">
                <AccountRows accountGroups={[section.accountGroup]} />
              </section>
            );
          }
          const { id, source, accountGroups } = section;
          const visibleGroups = accountGroups.filter((group) => !group.hidden);
          const hiddenCount = accountGroups.length - visibleGroups.length;
          return (
            <section
              key={id}
              className="shrink-0 rounded-2xl bg-card py-1 text-card-foreground"
              aria-label={source.name}
            >
              <h2>
                <Link
                  to="/wallet/wallets/$keySourceId"
                  params={{ keySourceId: id }}
                  className="flex h-11 items-center gap-2 rounded-xl px-4 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <KeyRound aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate text-sm font-semibold">{source.name}</span>
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">{`· ${t("recoveryPhrase")}`}</span>
                  <ChevronRight aria-hidden="true" className="ml-auto size-3.75 shrink-0 text-placeholder" />
                </Link>
              </h2>
              <AccountRows accountGroups={visibleGroups} />
              <Button
                type="button"
                variant="ghost"
                size="lg"
                disabled={creation.isPending}
                aria-label={`${t("createAccount")} · ${source.name}`}
                className="w-full justify-start gap-3 px-4"
                onClick={(event) => creation.create({ keySourceId: id, walletName: source.name }, event.currentTarget)}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                  {creation.creatingSourceId === id ? (
                    <Spinner aria-label={t("creatingAccount")} />
                  ) : (
                    <Plus aria-hidden="true" className="size-4" />
                  )}
                </span>
                {t("createAccount")}
              </Button>
              {hiddenCount > 0 && (
                <Link
                  to="/wallet/wallets/$keySourceId/hidden-accounts"
                  params={{ keySourceId: id }}
                  className="flex h-11 items-center gap-2 border-t border-border px-4 text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <EyeOff aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate text-sm">{t("hiddenAccounts")}</span>
                  <span className="shrink-0 text-xs">{t("hiddenAccountCount", { count: hiddenCount })}</span>
                  <ChevronRight aria-hidden="true" className="ml-auto size-3.75 shrink-0 text-placeholder" />
                </Link>
              )}
            </section>
          );
        })}
      </div>
      {candidate && (
        <ConfirmAccountMoveSheet
          accountGroup={candidate.accountGroup}
          accountId={candidate.accountId}
          walletName={candidate.target.walletName}
          isPending={creation.isPending}
          onCancel={creation.cancel}
          onConfirm={() => creation.move(candidate)}
          returnFocusRef={creation.returnFocusRef}
        />
      )}
    </main>
  );
}

function AccountRows({ accountGroups }: { accountGroups: readonly AccountGroup[] }) {
  const { t } = useTranslation("accounts");

  return (
    <ul>
      {accountGroups.map((group) => (
        <li key={group.accountGroupId}>
          <Link
            to="/wallet/accounts/$accountGroupId"
            params={{ accountGroupId: group.accountGroupId }}
            className="flex h-14 items-center gap-3 rounded-xl px-4 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <AccountIdenticon seed={group.accountGroupId} size={32} />
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-sm font-semibold">{getAccountName(group, t)}</span>
              {group.source.type === "private-key" && (
                <span className="shrink-0 rounded bg-secondary px-1.5 py-px text-xs font-medium text-muted-foreground">
                  {t("privateKey")}
                </span>
              )}
              {group.selected && (
                <span className="shrink-0 rounded bg-brand-subtle px-1.5 py-px text-xs font-semibold text-brand">
                  {t("currentAccount")}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
