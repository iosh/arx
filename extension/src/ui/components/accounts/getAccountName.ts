import type { AccountGroup } from "@arx/core/wallet";

type AccountNameT = (key: "accountName", options: { ns: "accounts"; number: number }) => string;

export function getAccountName(group: AccountGroup, t: AccountNameT): string {
  return (
    group.alias ??
    t("accountName", { ns: "accounts", number: group.source.type === "bip39" ? group.source.accountIndex + 1 : 1 })
  );
}
