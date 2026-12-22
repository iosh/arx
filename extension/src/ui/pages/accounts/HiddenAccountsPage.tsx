import type { AccountGroupId, KeySourceId } from "@arx/core/wallet";
import { Link } from "@tanstack/react-router";
import { CircleAlert, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { EmptyState } from "@/ui/layout/EmptyState";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { useAccounts } from "@/ui/wallet/accounts/accountQueries";
import { getWalletAccounts } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicWallet } from "@/ui/wallet/keyring/keySourceQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function HiddenAccountsPage({ keySourceId }: Readonly<{ keySourceId: KeySourceId }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("accounts");
  const { data: accounts } = useAccounts();
  const { data: mnemonicWallet } = useMnemonicWallet(keySourceId);
  const restoring = useWalletMutation({ mutationFn: wallet.accounts.setHidden, gcTime: 0 });
  const hiddenAccounts = accounts && getWalletAccounts(accounts, keySourceId).filter((account) => account.hidden);

  function restoreAccount(accountGroupId: AccountGroupId) {
    toast.dismiss();
    restoring.mutate(
      { accountGroupId, hidden: false },
      {
        onSuccess: ({ accountGroup }) =>
          toast.success(t("accountRestored", { accountName: getAccountName(accountGroup, t) })),
      },
    );
  }

  return (
    <PageLayout
      title={t("hiddenAccounts")}
      header={<PageHeader title={t("hiddenAccounts")} subtitle={mnemonicWallet?.name} subtitleSpace />}
    >
      {mnemonicWallet === null ? (
        <EmptyState
          className="my-auto"
          icon={<CircleAlert aria-hidden="true" className="size-5" />}
          title={t("walletUnavailable")}
          action={
            <Button asChild variant="secondary">
              <Link to="/wallet/accounts">{t("backToAccounts")}</Link>
            </Button>
          }
        />
      ) : hiddenAccounts?.length === 0 ? (
        <EmptyState
          className="my-auto"
          icon={<EyeOff aria-hidden="true" className="size-5" />}
          title={t("noHiddenAccounts")}
          description={t("restoreAccountHelp")}
        />
      ) : (
        <>
          <ListCard className="min-h-16">
            <ul>
              {hiddenAccounts?.map((account) => {
                const pending = restoring.isPending && restoring.variables.accountGroupId === account.accountGroupId;
                return (
                  <li key={account.accountGroupId} className="flex min-h-14 items-center gap-3 px-4 py-2">
                    <AccountIdenticon seed={account.accountGroupId} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{getAccountName(account, t)}</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      className="rounded-full px-3"
                      disabled={restoring.isPending}
                      loading={pending}
                      onClick={() => restoreAccount(account.accountGroupId)}
                    >
                      {t("restoreAccount")}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </ListCard>

          {hiddenAccounts && (
            <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("restoreAccountHelp")}</p>
          )}
        </>
      )}
    </PageLayout>
  );
}
