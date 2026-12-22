import type { AccountGroup } from "@arx/core/wallet";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, EyeOff, KeyRound, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { ConfirmAccountMoveSheet } from "@/ui/components/accounts/ConfirmAccountMoveSheet";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Badge } from "@/ui/primitives/badge";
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
    <PageLayout
      title={t("accounts")}
      header={
        <PageHeader
          title={t("accounts")}
          onBack={() => void navigate({ to: "/wallet", replace: true })}
          backLabel={t("common:backToWallet")}
          action={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="-mr-1.5 text-muted-foreground"
              aria-label={t("addAccount")}
              onClick={() => void navigate({ to: "/wallet/accounts/add" })}
            >
              <Plus aria-hidden="true" className="size-4" />
            </Button>
          }
        />
      }
    >
      {sections?.map((section) => {
        if (section.type === "private-key") {
          return (
            <ListCard key={section.id}>
              <AccountRows accountGroups={[section.accountGroup]} />
            </ListCard>
          );
        }

        const { id, source, accountGroups } = section;
        const visibleGroups = accountGroups.filter((group) => !group.hidden);
        const hiddenCount = accountGroups.length - visibleGroups.length;

        return (
          <ListCard key={id}>
            <h2>
              <Link
                to="/wallet/wallets/$keySourceId"
                params={{ keySourceId: id }}
                className="flex min-h-12 items-center gap-2 px-4 py-2 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <KeyRound aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate text-sm font-semibold">{source.name}</span>
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{`· ${t("recoveryPhrase")}`}</span>
                <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-placeholder" />
              </Link>
            </h2>

            <AccountRows accountGroups={visibleGroups} />

            <button
              type="button"
              disabled={creation.isPending}
              aria-label={`${t("createAccount")} · ${source.name}`}
              onClick={(event) => creation.create({ keySourceId: id, walletName: source.name }, event.currentTarget)}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                {creation.creatingSourceId === id ? (
                  <Spinner aria-label={t("creatingAccount")} />
                ) : (
                  <Plus aria-hidden="true" className="size-4" />
                )}
              </span>
              {t("createAccount")}
            </button>

            {hiddenCount > 0 && (
              <Link
                to="/wallet/wallets/$keySourceId/hidden-accounts"
                params={{ keySourceId: id }}
                className="flex min-h-12 items-center gap-2 border-t border-border px-4 py-2 text-muted-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <EyeOff aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate text-sm">{t("hiddenAccounts")}</span>
                <span className="shrink-0 text-xs tabular-nums">{t("hiddenAccountCount", { count: hiddenCount })}</span>
                <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-placeholder" />
              </Link>
            )}
          </ListCard>
        );
      })}

      {candidate && (
        <ConfirmAccountMoveSheet
          accountGroup={candidate.accountGroup}
          accountId={candidate.accountId}
          walletName={candidate.target.walletName}
          isPending={creation.isPending}
          error={creation.moveError}
          onCancel={creation.cancel}
          onConfirm={() => creation.move(candidate)}
          returnFocusRef={creation.returnFocusRef}
        />
      )}
    </PageLayout>
  );
}

function AccountRows({ accountGroups }: Readonly<{ accountGroups: readonly AccountGroup[] }>) {
  const { t } = useTranslation("accounts");

  return (
    <ul>
      {accountGroups.map((group) => (
        <li key={group.accountGroupId}>
          <Link
            to="/wallet/accounts/$accountGroupId"
            params={{ accountGroupId: group.accountGroupId }}
            className="flex min-h-14 items-center gap-3 px-4 py-2 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <AccountIdenticon seed={group.accountGroupId} size={32} />
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-sm font-semibold">{getAccountName(group, t)}</span>
              {group.source.type === "private-key" && <Badge>{t("privateKey")}</Badge>}
              {group.selected && <Badge variant="brand">{t("currentAccount")}</Badge>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
