import type { AccountGroup, AccountGroupId } from "@arx/core/wallet";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Settings2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { SelectSheet, type SelectSheetOption } from "@/ui/layout/SelectSheet";
import { getNamespaceUi } from "@/ui/namespaces";
import { Badge } from "@/ui/primitives/badge";
import { Button } from "@/ui/primitives/button";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { groupAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";
import { useSelectAccount } from "@/ui/wallet/accounts/useSelectAccount";
import { useMnemonicSource, useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";

export function AccountSwitcher({ selectedGroup }: Readonly<{ selectedGroup: AccountGroup | undefined }>) {
  const { t } = useTranslation("accounts");
  const [open, setOpen] = useState(false);
  const { mutate: selectAccount, isPending: isSelectingAccount } = useSelectAccount();
  const { data: accountGroups } = useVisibleAccounts();
  const { data: wallets } = useMnemonicSources();
  const groups = accountGroups ? groupAccountsBySource(accountGroups, wallets) : [];

  function select(accountGroupId: AccountGroupId) {
    if (accountGroupId === selectedGroup?.accountGroupId) {
      setOpen(false);
      return;
    }
    selectAccount(accountGroupId, { onSuccess: () => setOpen(false) });
  }

  function buildOption(accountGroup: AccountGroup, groupName?: string): SelectSheetOption<AccountGroupId> {
    const addresses = accountGroup.accounts
      .map((account) => getNamespaceUi(account.namespace).shortAddress(account.defaultAddress))
      .join(" · ");

    return {
      value: accountGroup.accountGroupId,
      group: groupName,
      leading: <AccountIdenticon seed={accountGroup.accountGroupId} size={32} />,
      label: getAccountName(accountGroup, t),
      badge: accountGroup.source.type === "private-key" ? <Badge>{t("privateKey")}</Badge> : undefined,
      description: addresses,
    };
  }

  const options: SelectSheetOption<AccountGroupId>[] = groups.flatMap((group) =>
    group.type === "private-key"
      ? [buildOption(group.accountGroup)]
      : group.accountGroups.map((accountGroup) => buildOption(accountGroup, group.source.name)),
  );

  return (
    <>
      <AccountSwitchTrigger accountGroup={selectedGroup} open={open} onOpen={() => setOpen(true)} />

      <SelectSheet
        open={open}
        onOpenChange={setOpen}
        title={t("switchAccount")}
        value={selectedGroup?.accountGroupId}
        options={options}
        disabled={isSelectingAccount}
        onSelect={select}
        footer={
          <div className="border-t border-border pt-2">
            <Button asChild variant="ghost" className="h-11 w-full justify-start gap-3 px-2.5 text-sm font-semibold">
              <Link to="/wallet/accounts" onClick={() => setOpen(false)}>
                <span className="flex size-8 items-center justify-center">
                  <Settings2 aria-hidden="true" className="size-4" />
                </span>
                {t("manageAccounts")}
              </Link>
            </Button>
          </div>
        }
      />
    </>
  );
}

function AccountSwitchTrigger({
  accountGroup,
  open,
  onOpen,
}: Readonly<{ accountGroup: AccountGroup | undefined; open: boolean; onOpen: () => void }>) {
  const { t } = useTranslation("accounts");
  const { data: source } = useMnemonicSource(accountGroup);
  const name = accountGroup ? getAccountName(accountGroup, t) : null;
  const sourceName = accountGroup?.source.type === "private-key" ? t("privateKeyImport") : source?.name;

  return (
    <h1 className="min-w-0 flex-1 text-base font-semibold">
      <button
        type="button"
        aria-label={name ? `${t("switchAccount")} · ${name}` : t("switchAccount")}
        aria-expanded={open}
        onClick={onOpen}
        className="grid h-11 w-full cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {accountGroup && <AccountIdenticon seed={accountGroup.accountGroupId} />}
        <span className="col-start-2 flex h-11 min-w-0 flex-col justify-center px-1">
          <span className="truncate text-xs leading-4 font-medium text-muted-foreground">{sourceName}</span>
          <span className="flex h-6 min-w-0 items-center gap-1">
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <ChevronDown
              aria-hidden="true"
              className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            />
          </span>
        </span>
      </button>
    </h1>
  );
}
