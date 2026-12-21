import type { AccountAddress, AccountId, Namespace } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";

import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { DetailRow } from "@/ui/layout/DetailCard";
import { getNamespaceUi } from "@/ui/namespaces";
import { useAccounts } from "@/ui/wallet/accounts/accountQueries";

export function AccountRow({
  accountId,
  account,
  namespace,
}: Readonly<{
  accountId: AccountId;
  account: Pick<AccountAddress, "canonicalAddress" | "displayAddress">;
  namespace: Namespace;
}>) {
  const { t } = useTranslation("accounts");
  const { data: accountGroups } = useAccounts();
  const { shortAddress } = getNamespaceUi(namespace);

  const group = accountGroups?.find((candidate) => candidate.accounts.some((member) => member.accountId === accountId));
  const accountName = group ? getAccountName(group, t) : undefined;

  return (
    <DetailRow label={t("account")}>
      <div className="inline-flex items-center gap-2 text-left">
        <AccountIdenticon seed={group?.accountGroupId ?? account.canonicalAddress} size={24} />
        <div className="min-w-0">
          {accountName && (
            <p className="truncate text-[13px] leading-tight font-semibold text-foreground">{accountName}</p>
          )}
          <p dir="ltr" className="text-xs leading-tight font-medium text-muted-foreground">
            {shortAddress(account.displayAddress)}
          </p>
        </div>
      </div>
    </DetailRow>
  );
}
