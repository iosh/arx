import type { AccountGroup, AccountGroupId, KeySource, Namespace } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";
import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { getNamespaceUi } from "@/ui/namespaces";
import { groupAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";

type MnemonicSource = Extract<KeySource, { type: "bip39" }>;

export function formatAccountGroupAddresses(group: AccountGroup, namespaces: readonly Namespace[]): string {
  const namespaceSet = new Set(namespaces);
  return group.accounts
    .filter((account) => namespaceSet.has(account.namespace))
    .map((account) => getNamespaceUi(account.namespace).shortAddress(account.defaultAddress))
    .join(" · ");
}

export function AccountSelectList({
  idPrefix,
  accountGroups,
  wallets,
  namespaces,
  selectedGroupIds,
  disabled = false,
  variant = "card",
  onToggle,
}: Readonly<{
  idPrefix: string;
  accountGroups: readonly AccountGroup[];
  wallets: readonly MnemonicSource[] | undefined;
  namespaces: readonly Namespace[];
  selectedGroupIds: ReadonlySet<AccountGroupId>;
  disabled?: boolean;
  variant?: "card" | "sheet";
  onToggle: (accountGroupId: AccountGroupId) => void;
}>) {
  const { t } = useTranslation("wallet");
  const sections = groupAccountsBySource(accountGroups, wallets);
  const isCard = variant === "card";

  return (
    <>
      {sections.map((section) => {
        const groups = section.type === "private-key" ? [section.accountGroup] : section.accountGroups;
        const showWalletHeader = section.type === "hd" && sections.length > 1;

        return (
          <section
            key={section.id}
            className={
              isCard
                ? "shrink-0 overflow-hidden rounded-2xl bg-card py-1 text-card-foreground"
                : "flex shrink-0 flex-col"
            }
          >
            {showWalletHeader && (
              <div
                className={
                  isCard
                    ? "flex h-7 items-center px-4 text-xs font-medium text-muted-foreground"
                    : "flex h-7 items-center px-1 text-xs font-medium text-muted-foreground"
                }
              >
                <span className="truncate">{section.source.name}</span>
              </div>
            )}
            <ul>
              {groups.map((group) => {
                const checked = selectedGroupIds.has(group.accountGroupId);
                const checkboxId = `${idPrefix}-${group.accountGroupId}`;
                const addressSummary = formatAccountGroupAddresses(group, namespaces);

                return (
                  <li key={group.accountGroupId}>
                    <label
                      htmlFor={checkboxId}
                      className={
                        isCard
                          ? "flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-accent"
                          : "flex min-h-13 cursor-pointer items-center gap-3 rounded-xl px-1 py-2 transition-colors hover:bg-accent"
                      }
                    >
                      <AccountIdenticon seed={group.accountGroupId} size={32} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-sm font-semibold">{getAccountName(group, t)}</span>
                          {group.source.type === "private-key" && (
                            <span className="shrink-0 rounded bg-secondary px-1.5 py-px text-xs font-medium text-muted-foreground">
                              {t("privateKey")}
                            </span>
                          )}
                        </span>
                        <span className="truncate font-mono text-xs text-muted-foreground" dir="ltr">
                          {addressSummary}
                        </span>
                      </span>
                      <Checkbox
                        id={checkboxId}
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={() => onToggle(group.accountGroupId)}
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
