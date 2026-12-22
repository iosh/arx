import type { AccountGroup, KeySourceId } from "@arx/core/wallet";
import { Link, useRouter } from "@tanstack/react-router";
import { CircleAlert, ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import browser from "webextension-polyfill";
import { RenameSheet } from "@/ui/components/RenameSheet";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { EmptyState } from "@/ui/layout/EmptyState";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { ListCard, ListRow, ListRowValue } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { useAccounts } from "@/ui/wallet/accounts/accountQueries";
import { getWalletAccounts } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicWallet } from "@/ui/wallet/keyring/keySourceQueries";
import { useKeySourceRemoval } from "./useKeySourceRemoval";

function getWalletRemovalInfo(accounts: readonly AccountGroup[], keySourceId: KeySourceId) {
  const walletAccounts = getWalletAccounts(accounts, keySourceId);
  const visibleCount = walletAccounts.filter((account) => !account.hidden).length;
  const remainingVisibleCount = accounts.filter((account) => !account.hidden).length - visibleCount;

  return {
    totalCount: walletAccounts.length,
    visibleCount,
    hiddenCount: walletAccounts.length - visibleCount,
    canRemove: remainingVisibleCount > 0,
  };
}

export function WalletDetailPage({ keySourceId }: Readonly<{ keySourceId: KeySourceId }>) {
  const router = useRouter();
  const { client: wallet } = useWallet();
  const { t } = useTranslation("accounts");
  const helpId = useId();
  const [activeSheet, setActiveSheet] = useState<"rename" | "remove" | null>(null);

  const { data: accounts } = useAccounts();
  const { data: mnemonicWallet } = useMnemonicWallet(keySourceId);
  const removal = useKeySourceRemoval();

  const name = mnemonicWallet?.name ?? t("walletDetails");
  const removalInfo = mnemonicWallet && accounts ? getWalletRemovalInfo(accounts, keySourceId) : undefined;
  const subtitle = removalInfo ? t("walletAccountCount", { count: removalInfo.visibleCount }) : t("recoveryPhrase");
  const removalDescription =
    removalInfo &&
    t(removalInfo.hiddenCount > 0 ? "removeWalletWithHiddenDescription" : "removeWalletDescription", {
      count: removalInfo.totalCount,
      hiddenCount: removalInfo.hiddenCount,
    });

  return (
    <PageLayout
      title={name}
      header={<PageHeader title={name} subtitle={mnemonicWallet ? subtitle : undefined} subtitleSpace />}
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
      ) : (
        <>
          <ListCard className="min-h-26">
            <ListRow
              disabled={!mnemonicWallet}
              onClick={() => {
                toast.dismiss();
                setActiveSheet("rename");
              }}
            >
              <span className="shrink-0">{t("walletNameLabel")}</span>
              <ListRowValue chevron className="min-w-0">
                <span className="truncate">{mnemonicWallet?.name}</span>
              </ListRowValue>
            </ListRow>

            {mnemonicWallet ? (
              <ListRow asChild>
                <a
                  href={`${browser.runtime.getURL("/onboarding.html")}#${
                    router.buildLocation({
                      to: "/onboarding/backup-mnemonic/$keySourceId",
                      params: { keySourceId },
                    }).href
                  }`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>
                    {t(mnemonicWallet.backupStatus === "confirmed" ? "viewRecoveryPhrase" : "backupRecoveryPhrase")}
                  </span>
                  <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-placeholder" />
                </a>
              </ListRow>
            ) : (
              <ListRow>{t("recoveryPhrase")}</ListRow>
            )}
          </ListCard>

          {mnemonicWallet && (
            <>
              <ListCard>
                <ListRow
                  destructive
                  disabled={removalInfo?.canRemove !== true || removal.isPending}
                  aria-describedby={removalInfo?.canRemove === false ? helpId : undefined}
                  onClick={() => {
                    toast.dismiss();
                    removal.clearError();
                    setActiveSheet("remove");
                  }}
                >
                  {t("removeWallet")}
                </ListRow>
              </ListCard>
              {removalInfo?.canRemove === false && (
                <p id={helpId} className="px-1 text-xs leading-relaxed text-muted-foreground">
                  {t("lastAccountRemoval")}
                </p>
              )}
            </>
          )}
        </>
      )}

      <RenameSheet
        open={activeSheet === "rename" && Boolean(mnemonicWallet)}
        onOpenChange={(open) => setActiveSheet(open ? "rename" : null)}
        label={t("walletNameLabel")}
        name={mnemonicWallet?.name}
        onRename={(nextName) => wallet.keySources.renameMnemonic({ keySourceId, name: nextName })}
      />

      {mnemonicWallet && (
        <ConfirmSheet
          open={activeSheet === "remove"}
          onOpenChange={(open) => {
            if (!open) removal.clearError();
            setActiveSheet(open ? "remove" : null);
          }}
          title={t("removeWalletTitle", { walletName: name })}
          description={removalDescription}
          checkboxLabel={t("confirmPhraseBackup")}
          confirmLabel={t("removeWallet")}
          confirmVariant="destructive"
          confirmDisabled={removalInfo?.canRemove !== true}
          pending={removal.isPending}
          error={removal.error}
          onConfirm={() => removal.removeKeySource(keySourceId, name)}
        >
          {removalInfo?.canRemove === false && <InlineStatus tone="warning">{t("lastAccountRemoval")}</InlineStatus>}
        </ConfirmSheet>
      )}
    </PageLayout>
  );
}
