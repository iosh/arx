import { type AccountGroupId, findAccountHideReplacement, LastVisibleAccountHiddenError } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { RenameSheet } from "@/ui/components/RenameSheet";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { EmptyState } from "@/ui/layout/EmptyState";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { ListCard, ListRow, ListRowValue } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSource } from "@/ui/wallet/keyring/keySourceQueries";
import { useWalletError } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { AccountAddressCard } from "./AccountAddressCard";
import { showAccountHiddenToast } from "./AccountHiddenToast";
import { useKeySourceRemoval } from "./useKeySourceRemoval";

export function AccountDetailPage({ accountGroupId }: Readonly<{ accountGroupId: AccountGroupId }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["accounts", "common"]);
  const navigate = useNavigate();
  const reportError = useWalletError();
  const helpId = useId();
  const [activeSheet, setActiveSheet] = useState<"rename" | "remove" | null>(null);

  const hiding = useWalletMutation({ mutationFn: wallet.accounts.setHidden, gcTime: 0 });
  const removal = useKeySourceRemoval();
  const { data: accountGroups } = useVisibleAccounts();
  const group = accountGroups?.find((candidate) => candidate.accountGroupId === accountGroupId);
  const { data: source } = useMnemonicSource(group);

  const name = group ? getAccountName(group, t) : t("accountDetails");
  const unavailable = Boolean(accountGroups && !group);
  const canHide = Boolean(group && accountGroups && findAccountHideReplacement(group, accountGroups));
  const privateKeySourceId = group?.source.type === "private-key" ? group.source.keySourceId : undefined;
  const canRemovePrivateKey = accountGroups?.some((candidate) => candidate.accountGroupId !== accountGroupId);

  const exportPrivateKeyLinks = group?.accounts.map((account) => (
    <ListRow key={account.accountId} asChild>
      <Link
        to="/wallet/accounts/$accountGroupId/export-private-key/$accountId"
        params={{ accountGroupId, accountId: account.accountId }}
        disabled={hiding.isPending || removal.isPending}
      >
        <span>{t("exportPrivateKey")}</span>
        <ListRowValue chevron />
      </Link>
    </ListRow>
  ));

  function hideAccount() {
    toast.dismiss();
    hiding.mutate(
      { accountGroupId, hidden: true },
      {
        onSuccess: (result) => {
          showAccountHiddenToast(result, t);
          void navigate({ to: "/wallet/accounts", replace: true });
        },
        onError: (error) => {
          if (isWalletApiError(error, LastVisibleAccountHiddenError)) {
            toast.error(t("lastVisibleAccount"), { duration: Infinity, closeButton: true });
            return;
          }
          reportError(error);
        },
      },
    );
  }

  return (
    <PageLayout
      title={name}
      header={
        <PageHeader
          title={name}
          icon={
            <span className="size-7 shrink-0">
              {group && <AccountIdenticon seed={group.accountGroupId} size={28} />}
            </span>
          }
        />
      }
    >
      {unavailable ? (
        <EmptyState
          className="my-auto"
          icon={<CircleAlert aria-hidden="true" className="size-5" />}
          title={t("accountUnavailable")}
          action={
            <Button asChild variant="secondary">
              <Link to="/wallet/accounts">{t("backToAccounts")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <AccountAddressCard accountGroup={group} receivable />

          <ListCard className="min-h-26">
            <ListRow
              disabled={!group}
              onClick={() => {
                toast.dismiss();
                setActiveSheet("rename");
              }}
            >
              <span className="shrink-0">{t("accountNameLabel")}</span>
              <ListRowValue chevron className="min-w-0">
                <span className="truncate">{group ? name : undefined}</span>
              </ListRowValue>
            </ListRow>

            {group?.source.type === "private-key" ? (
              <ListRow>
                <span>{t("accountSource")}</span>
                <ListRowValue>{t("privateKeyImport")}</ListRowValue>
              </ListRow>
            ) : source ? (
              <ListRow asChild>
                <Link to="/wallet/wallets/$keySourceId" params={{ keySourceId: source.keySourceId }}>
                  <span className="shrink-0">{t("parentWallet")}</span>
                  <ListRowValue chevron className="min-w-0">
                    <span className="truncate">{source.name}</span>
                  </ListRowValue>
                </Link>
              </ListRow>
            ) : (
              <ListRow>
                <span className="shrink-0">{t(group?.source.type === "bip39" ? "parentWallet" : "accountSource")}</span>
                <ListRowValue>{group && source === null && t("walletUnavailable")}</ListRowValue>
              </ListRow>
            )}
          </ListCard>

          {group && privateKeySourceId && (
            <>
              <ListCard>
                {exportPrivateKeyLinks}
                <ListRow
                  destructive
                  disabled={canRemovePrivateKey !== true || removal.isPending}
                  aria-describedby={canRemovePrivateKey === false ? helpId : undefined}
                  onClick={() => {
                    toast.dismiss();
                    removal.clearError();
                    setActiveSheet("remove");
                  }}
                >
                  {t("removeAccount")}
                </ListRow>
              </ListCard>
              {canRemovePrivateKey === false && (
                <p id={helpId} className="px-1 text-xs leading-relaxed text-muted-foreground">
                  {t("lastAccountRemoval")}
                </p>
              )}
            </>
          )}

          {group && group.source.type === "bip39" && (
            <>
              <ListCard>
                {exportPrivateKeyLinks}
                <ListRow
                  disabled={!canHide || hiding.isPending}
                  aria-busy={hiding.isPending || undefined}
                  aria-describedby={!canHide ? helpId : undefined}
                  onClick={hideAccount}
                >
                  {t("hideAccount")}
                </ListRow>
              </ListCard>
              {!canHide && (
                <p id={helpId} className="px-1 text-xs leading-relaxed text-muted-foreground">
                  {t("lastVisibleAccount")}
                </p>
              )}
            </>
          )}
        </>
      )}

      <RenameSheet
        open={activeSheet === "rename" && Boolean(group)}
        onOpenChange={(open) => setActiveSheet(open ? "rename" : null)}
        label={t("accountNameLabel")}
        name={group ? name : undefined}
        onRename={(alias) => wallet.accounts.rename({ accountGroupId, alias })}
      />

      {privateKeySourceId && (
        <ConfirmSheet
          open={activeSheet === "remove"}
          onOpenChange={(open) => {
            if (!open) removal.clearError();
            setActiveSheet(open ? "remove" : null);
          }}
          title={t("removeAccountTitle", { accountName: name })}
          description={t("removeAccountDescription")}
          checkboxLabel={t("confirmPrivateKeyBackup")}
          confirmLabel={t("removeAccount")}
          confirmVariant="destructive"
          confirmDisabled={canRemovePrivateKey !== true}
          pending={removal.isPending}
          error={removal.error}
          onConfirm={() => removal.removeKeySource(privateKeySourceId, name)}
        >
          {canRemovePrivateKey === false && <InlineStatus tone="warning">{t("lastAccountRemoval")}</InlineStatus>}
        </ConfirmSheet>
      )}
    </PageLayout>
  );
}
