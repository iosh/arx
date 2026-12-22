import type { AccountGroup, AccountId } from "@arx/core/wallet";
import { KeyRound } from "lucide-react";
import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { getNamespaceUi } from "@/ui/namespaces";

export function ConfirmAccountMoveSheet({
  accountGroup,
  accountId,
  walletName,
  description,
  className,
  isPending,
  error,
  onCancel,
  onConfirm,
  returnFocusRef,
}: Readonly<{
  accountGroup: AccountGroup;
  accountId: AccountId;
  walletName: string;
  description?: string;
  className?: string;
  isPending: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}>) {
  const { t } = useTranslation(["accounts", "common"]);
  const accountName = getAccountName(accountGroup, t);
  const namespaceLabel = accountGroup.accounts
    .map((account) => t(getNamespaceUi(account.namespace).labelKey))
    .join(" · ");

  return (
    <ConfirmSheet
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title={t("accountAlreadyExists")}
      description={description ?? t("accountMoveDescription", { accountName, walletName })}
      cancelLabel={t("common:cancel")}
      confirmLabel={t("moveAccount")}
      pending={isPending}
      error={error}
      contentClassName={className}
      onConfirm={onConfirm}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        returnFocusRef.current?.focus();
      }}
    >
      <div className="flex flex-col gap-2.5 rounded-xl bg-secondary p-3">
        <div className="flex items-center gap-2.5">
          <AccountIdenticon seed={accountGroup.accountGroupId} size={32} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold wrap-anywhere">{accountName}</span>
            <span className="text-xs font-medium text-muted-foreground">{`${namespaceLabel} · ${t("privateKeyImport")}`}</span>
          </div>
        </div>
        {accountGroup.accounts
          .filter((account) => account.accountId === accountId)
          .map((account) => (
            <p key={account.accountId} dir="ltr" className="font-mono text-xs leading-relaxed break-all">
              {account.defaultAddress}
            </p>
          ))}
      </div>

      <div className="flex items-start gap-2 px-1 text-sm">
        <span className="shrink-0 font-medium text-muted-foreground">{t("moveTargetWallet")}</span>
        <KeyRound aria-hidden="true" className="mt-0.5 ml-auto size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 text-right font-semibold wrap-anywhere">{walletName}</span>
      </div>

      <p className="px-1 text-xs leading-relaxed text-muted-foreground wrap-anywhere">
        {t("accountMoveScope", { walletName })}
      </p>
    </ConfirmSheet>
  );
}
