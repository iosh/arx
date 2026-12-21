import type { UiLanguage } from "./languages";
import { type AccountsMessages, accounts as enAccounts } from "./locales/en/accounts";
import { type ApprovalsMessages, approvals as enApprovals } from "./locales/en/approvals";
import { type AssetsMessages, assets as enAssets } from "./locales/en/assets";
import { type CommonMessages, common as enCommon } from "./locales/en/common";
import { type ConnectionsMessages, connections as enConnections } from "./locales/en/connections";
import { networks as enNetworks, type NetworksMessages } from "./locales/en/networks";
import { onboarding as enOnboarding, type OnboardingMessages } from "./locales/en/onboarding";
import { settings as enSettings, type SettingsMessages } from "./locales/en/settings";
import { transactions as enTransactions, type TransactionsMessages } from "./locales/en/transactions";
import { accounts as zhCNAccounts } from "./locales/zh-CN/accounts";
import { approvals as zhCNApprovals } from "./locales/zh-CN/approvals";
import { assets as zhCNAssets } from "./locales/zh-CN/assets";
import { common as zhCNCommon } from "./locales/zh-CN/common";
import { connections as zhCNConnections } from "./locales/zh-CN/connections";
import { networks as zhCNNetworks } from "./locales/zh-CN/networks";
import { onboarding as zhCNOnboarding } from "./locales/zh-CN/onboarding";
import { settings as zhCNSettings } from "./locales/zh-CN/settings";
import { transactions as zhCNTransactions } from "./locales/zh-CN/transactions";

export const I18N_NAMESPACES = [
  "common",
  "onboarding",
  "accounts",
  "assets",
  "networks",
  "transactions",
  "connections",
  "approvals",
  "settings",
] as const;

export const resources = {
  en: {
    common: enCommon,
    onboarding: enOnboarding,
    accounts: enAccounts,
    assets: enAssets,
    networks: enNetworks,
    transactions: enTransactions,
    connections: enConnections,
    approvals: enApprovals,
    settings: enSettings,
  },
  "zh-CN": {
    common: zhCNCommon,
    onboarding: zhCNOnboarding,
    accounts: zhCNAccounts,
    assets: zhCNAssets,
    networks: zhCNNetworks,
    transactions: zhCNTransactions,
    connections: zhCNConnections,
    approvals: zhCNApprovals,
    settings: zhCNSettings,
  },
} as const satisfies Record<
  UiLanguage,
  {
    common: CommonMessages;
    onboarding: OnboardingMessages;
    accounts: AccountsMessages;
    assets: AssetsMessages;
    networks: NetworksMessages;
    transactions: TransactionsMessages;
    connections: ConnectionsMessages;
    approvals: ApprovalsMessages;
    settings: SettingsMessages;
  }
>;
