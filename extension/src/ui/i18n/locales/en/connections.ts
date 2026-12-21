export const connections = {
  connected: "Connected",
  connectedSites: "Connected sites",
  backToConnectedSites: "Back to connected sites",
  currentSite: "Current site",
  connectedAccountCount_one: "{{count}} account",
  connectedAccountCount_other: "{{count}} accounts",
  noConnectedSitesTitle: "No connected sites",
  noConnectedSitesDescription: "Websites you approve to connect will appear here.",
  disconnectAll: "Disconnect all",
  allSitesDisconnected: "Disconnected all sites",
  disconnectSite: "Disconnect",
  siteDisconnected: "Disconnected {{site}}",
  siteConnectionRestored: "Connection restored",
  siteNotConnected: "This site is not connected.",
  viewableAccounts: "Viewable accounts",
  setAsCurrentAccount: "Set as current account",
  removeAccountFromSite: "Remove {{accountName}}",
  accountRemovedFromSite: "Removed {{accountName}}",
  currentNetwork: "Current network",
  siteNetworkSwitchNotice: "Only changes the network for {{site}}. Other sites are not affected.",
  selectAccounts: "Select accounts",
  connectAccountsCount_one: "Connect {{count}} account",
  connectAccountsCount_other: "Connect {{count}} accounts",
  connectionPermissionNotice:
    "The site can view addresses and balances of selected accounts. Signatures and transactions still require your approval.",
  connectionDetailPermissionNotice:
    "The site can view addresses and balances of these accounts. Signatures and transactions still require your approval.",
} as const;

export type ConnectionsMessages = Record<keyof typeof connections, string>;
