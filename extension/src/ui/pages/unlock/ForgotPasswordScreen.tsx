import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { groupAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useAccounts } from "@/ui/wallet/accounts/useAccounts";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSources } from "@/ui/wallet/keyring/useMnemonicSources";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function ForgotPasswordScreen({ onBack }: Readonly<{ onBack: () => void }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("wallet");
  const checkboxId = useId();
  const [backedUp, setBackedUp] = useState(false);

  const { data: accounts } = useAccounts();
  const { data: wallets } = useMnemonicSources();
  const sections = accounts ? groupAccountsBySource(accounts, wallets) : [];

  const resetWallet = useWalletMutation({
    mutationFn: () => wallet.reset(),
  });

  return (
    <main className="flex h-full flex-col bg-background font-sans text-foreground">
      <title>{`${t("forgotPassword")} · ARX`}</title>
      <PageHeader title={t("forgotPassword")} onBack={onBack} backLabel={t("backToUnlock")} />

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-3.5 pt-1 pb-4">
        <p className="px-1 text-sm leading-relaxed text-muted-foreground">{t("forgotPasswordDescription")}</p>

        {sections.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("willBeCleared")}</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card text-card-foreground">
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
          </section>
        )}

        <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("forgotPasswordReimportNotice")}</p>
      </div>

      <footer className="flex shrink-0 flex-col gap-3 border-t border-border bg-background px-4 py-3.5">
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
      </footer>
    </main>
  );
}
