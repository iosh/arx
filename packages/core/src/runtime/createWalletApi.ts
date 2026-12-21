import type { Accounts } from "../accounts/Accounts.js";
import type { Approvals } from "../approvals/Approvals.js";
import type { Assets } from "../assets/Assets.js";
import type { DappConnections } from "../dappConnections/DappConnections.js";
import { generateBip39Mnemonic } from "../keyring/bip39.js";
import type { Keyring } from "../keyring/Keyring.js";
import type { GetAddressType } from "../networks/getAddressType.js";
import type { Networks } from "../networks/Networks.js";
import type { CustomNetworkRemoval } from "../networks/removeCustomNetwork.js";
import type { DappAuthorization } from "../permissions/createDappAuthorization.js";
import type { Transactions } from "../transactions/Transactions.js";
import type { TransferPreparer } from "../transactions/transfer.js";
import type { AutoLockController } from "../wallet/AutoLockController.js";
import type { WalletReset } from "../wallet/resetWallet.js";
import type { WalletCoordinator } from "../wallet/WalletCoordinator.js";
import { assertWalletUnlocked } from "../wallet/walletStatus.js";
import type { WalletApi } from "./WalletApi.js";

type CreateWalletApiOptions = Readonly<{
  subscribe: WalletApi["subscribe"];
  autoLock: Pick<AutoLockController, "getDuration">;
  coordinator: WalletCoordinator;
  walletReset: WalletReset;
  keyring: Keyring;
  accounts: Accounts;
  networks: Networks;
  getAddressType: GetAddressType;
  assets: Assets;
  customNetworkRemoval: CustomNetworkRemoval;
  dappConnections: Pick<DappConnections, "listNetworkSelections" | "selectNetwork">;
  dappAuthorization: Pick<
    DappAuthorization,
    "permissions" | "listUnlockRequests" | "rejectUnlockRequest" | "rejectAll"
  >;
  approvals: Pick<Approvals, "list" | "approve" | "reject">;
  transactions: Transactions;
  prepareTransfer: TransferPreparer;
}>;

export const createWalletApi = ({
  subscribe,
  autoLock,
  coordinator,
  walletReset,
  keyring,
  accounts,
  networks,
  getAddressType,
  assets,
  customNetworkRemoval,
  dappConnections,
  dappAuthorization: { permissions, listUnlockRequests, rejectUnlockRequest, rejectAll },
  approvals,
  transactions,
  prepareTransfer,
}: CreateWalletApiOptions): WalletApi => ({
  subscribe,

  getStatus: async () => coordinator.getStatus(),
  createFromMnemonic: async (input) => coordinator.createFromMnemonic(input),
  restoreFromMnemonic: async (input) => coordinator.restoreFromMnemonic(input),
  createFromPrivateKey: async (input) => coordinator.createFromPrivateKey(input),
  unlock: async (password) => coordinator.unlock(password),
  lock: async () => coordinator.lock(),
  changePassword: async (input) => coordinator.changePassword(input),
  reset: async () => walletReset.reset(),
  getAutoLockDuration: async () => autoLock.getDuration(),
  setAutoLockDuration: async (durationMs) => coordinator.setAutoLockDuration(durationMs),
  notifyUserActivity: async () => coordinator.notifyUserActivity(),

  keySources: {
    generateMnemonic: async () => generateBip39Mnemonic(),
    list: async () => keyring.listKeySources(),
    addMnemonic: async (input) => coordinator.addMnemonic(input),
    addMnemonicAndMoveAccount: async (input) => coordinator.addMnemonicAndMoveAccount(input),
    importPrivateKey: async (input) => coordinator.importPrivateKey(input),
    renameMnemonic: async (input) => keyring.renameMnemonicSource(input),
    confirmMnemonicBackup: async (keySourceId) => keyring.confirmMnemonicBackup(keySourceId),
    exportMnemonic: async (input) => coordinator.exportMnemonic(input),
    remove: async (keySourceId) => coordinator.removeKeySource(keySourceId),
  },

  accounts: {
    listGroups: async () => accounts.listGroups(),
    previewPrivateKeyAccount: async (input) => {
      const accountId = keyring.previewPrivateKeyAccount(input);
      return accountId === null ? null : accounts.getPublicIdentity(accountId);
    },
    create: async (keySourceId) => coordinator.createHdAccountGroup(keySourceId),
    move: async (input) => coordinator.movePrivateKeyAccount(input),
    exportPrivateKey: async (input) => coordinator.exportPrivateKey(input),
    rename: async (input) => accounts.rename(input),
    setHidden: async (input) => coordinator.setAccountGroupHidden(input),
    select: async (accountGroupId) => accounts.select(accountGroupId),
  },

  networks: {
    list: async () => networks.list(),
    getRpcConfiguration: async (chainRef) => networks.getRpcConfiguration(chainRef),
    queryChainRef: async (input) => networks.queryChainRef(input),
    getAddressType: async (input) => getAddressType(input),
    addCustom: async (input) => networks.addCustom(input),
    updateCustom: async (input) => networks.updateCustom(input),
    updateBlockExplorers: async (input) => networks.updateBlockExplorers(input),
    removeCustom: async (chainRef) => customNetworkRemoval.removeCustom(chainRef),
    updateRpcEndpoints: async (input) => networks.updateRpcEndpoints(input),
    clearRpcOverride: async (chainRef) => networks.clearRpcOverride(chainRef),
  },

  assets: {
    listTokens: async () => assets.listTokens(),

    previewToken: async (input) => assets.previewToken(input),

    addToken: async (input) => assets.addToken(input),

    removeToken: async (assetId) => assets.removeToken(assetId),

    getTokenBalance: async (input) => assets.getTokenBalance(input),

    getBalances: async (input) => assets.getBalances(input),
  },

  permissions: {
    list: async () => permissions.list(),
    setAccounts: async (input) => permissions.setAccounts(input),
    disconnectOrigin: async (origin) => permissions.disconnectOrigin(origin),
    disconnectAll: async () => permissions.disconnectAll(),
  },

  dappConnections: {
    listNetworkSelections: async () => dappConnections.listNetworkSelections(),
    selectNetwork: async (input) => dappConnections.selectNetwork(input),
  },

  approvals: {
    list: async () => approvals.list(),
    listUnlockRequests: async () => listUnlockRequests(),
    approve: async (input) => {
      assertWalletUnlocked(coordinator.getStatus());
      approvals.approve(input);
    },
    reject: async (approvalId) => {
      approvals.reject(approvalId);
    },
    rejectUnlockRequest: async (scope) => {
      rejectUnlockRequest(scope);
    },
    rejectAll: async () => {
      rejectAll();
    },
  },

  transactions: {
    prepare: async (input) => transactions.prepare(input),
    prepareTransfer,
    submit: (prepared) => transactions.submit(prepared),
    prepareReplacement: async (input) => transactions.prepareReplacement(input),
    getReplacementStatus: async (transactionId) => transactions.getReplacementStatus(transactionId),
    get: async (transactionId) => transactions.get(transactionId),
    list: async (query) => transactions.list(query),
  },
});
