import type { Account, AccountGroup, AccountGroupId, AccountId } from "@arx/core/wallet";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CopyButton } from "@/ui/layout/CopyButton";
import { getNamespaceUi } from "@/ui/namespaces";
import { Card } from "@/ui/primitives/card";

export function AccountAddressCard({
  accountGroup,
  accountId,
  copyable = true,
  receivable = false,
}: Readonly<{
  accountGroup: AccountGroup | undefined;
  accountId?: AccountId;
  copyable?: boolean;
  receivable?: boolean;
}>) {
  const { t } = useTranslation("accounts");

  return (
    <Card aria-label={t("accountAddress")} className="min-h-16 py-1">
      {accountGroup?.accounts
        .filter((account) => accountId === undefined || account.accountId === accountId)
        .map((account) => (
          <AddressRow
            key={account.accountId}
            accountGroupId={accountGroup.accountGroupId}
            account={account}
            copyable={copyable}
            receivable={receivable}
          />
        ))}
    </Card>
  );
}

function AddressRow({
  accountGroupId,
  account,
  copyable,
  receivable,
}: Readonly<{
  accountGroupId: AccountGroupId;
  account: Account;
  copyable: boolean;
  receivable: boolean;
}>) {
  const { t } = useTranslation(["accounts", "common"]);
  const { Icon, labelKey } = getNamespaceUi(account.namespace);

  const details = (
    <>
      <Icon />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold">{t(labelKey)}</span>
        <p dir="ltr" className="min-h-4 font-mono text-xs leading-relaxed text-muted-foreground break-all">
          {account.defaultAddress}
        </p>
      </div>
    </>
  );

  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-2">
      {receivable ? (
        <Link
          to="/wallet/receive/$accountGroupId/$accountId"
          params={{ accountGroupId, accountId: account.accountId }}
          aria-label={t("showAddressQrCode")}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {details}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{details}</div>
      )}
      {copyable && (
        <CopyButton
          variant="secondary"
          value={account.defaultAddress}
          label={t("common:copyAddress")}
          copiedLabel={t("common:addressCopied")}
          failedLabel={t("common:copyAddressFailed")}
        />
      )}
    </div>
  );
}
