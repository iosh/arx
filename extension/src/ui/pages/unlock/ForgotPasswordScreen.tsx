import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { Checkbox } from "@/ui/primitives/checkbox";
import { useAccounts } from "@/ui/wallet/accounts/accountQueries";
import { groupAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function ForgotPasswordScreen({ onBack }: Readonly<{ onBack: () => void }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("accounts");
  const checkboxId = useId();
  const [backedUp, setBackedUp] = useState(false);

  const { data: accounts } = useAccounts();
  const { data: wallets } = useMnemonicSources();
  const sections = accounts ? groupAccountsBySource(accounts, wallets) : [];

  const resetWallet = useWalletMutation({
    mutationFn: () => wallet.reset(),
  });

  return (
    <PageLayout
      title={t("forgotPassword")}
      header={<PageHeader title={t("forgotPassword")} onBack={onBack} backLabel={t("backToUnlock")} />}
      footerClassName="flex flex-col gap-3"
      footer={
        <>
          <label htmlFor={checkboxId} className="flex cursor-pointer items-start gap-2.5 text-sm font-medium">
            <Checkbox
              id={checkboxId}
              checked={backedUp}
              disabled={resetWallet.isPending}
              onCheckedChange={(checked) => setBackedUp(checked === true)}
              className="mt-0.5"
            />
            <span>{t("forgotPasswordBackupConfirm")}</span>
          </label>

          <Button
            type="button"
            variant="destructive"
            className="w-full"
            disabled={!backedUp || resetWallet.isPending}
            loading={resetWallet.isPending}
            onClick={() => resetWallet.mutate()}
          >
            {t("clearWalletData")}
          </Button>
        </>
      }
    >
      <p className="px-1 text-sm leading-relaxed text-muted-foreground">{t("forgotPasswordDescription")}</p>

      {sections.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("willBeCleared")}</h2>
          <ListCard className="py-0">
            <ul className="divide-y divide-border">
              {sections.map((section) => (
                <li key={section.id} className="flex flex-col gap-0.5 px-4 py-3">
                  <span className="truncate text-sm font-medium">
                    {section.type === "hd" ? section.source.name : getAccountName(section.accountGroup, t)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {section.type === "hd"
                      ? t("forgotPasswordMnemonicSummary", { count: section.accountGroups.length })
                      : t("importedPrivateKey")}
                  </span>
                </li>
              ))}
            </ul>
          </ListCard>
        </section>
      )}

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("forgotPasswordReimportNotice")}</p>
    </PageLayout>
  );
}
