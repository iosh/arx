import type { Accounts } from "../accounts/Accounts.js";
import type { Assets } from "../assets/Assets.js";
import type { DappConnections } from "../dappConnections/DappConnections.js";
import type { Keyring } from "../keyring/Keyring.js";
import type { Networks } from "../networks/Networks.js";
import type { DappAuthorization } from "../permissions/createDappAuthorization.js";
import type { Permissions } from "../permissions/Permissions.js";
import type { PersistenceWriter } from "../persistence/corePersistence.js";
import type { CoreMutationQueue } from "../persistence/mutationQueue.js";
import type { AutoLockController } from "./AutoLockController.js";
import type { WalletStatusChanged } from "./Wallet.js";

export type WalletReset = Readonly<{
  reset(): Promise<void>;
}>;

type CreateWalletResetOptions = Readonly<{
  mutations: CoreMutationQueue;
  clearPersistence: PersistenceWriter["clear"];
  keyring: Pick<Keyring, "getSoftwareKeyStatus" | "reset">;
  accounts: Pick<Accounts, "reset">;
  networks: Pick<Networks, "reset">;
  assets: Pick<Assets, "reset">;
  permissions: Pick<Permissions, "reset">;
  dappConnections: Pick<DappConnections, "reset">;
  dappAuthorization: Pick<DappAuthorization, "rejectAll">;
  autoLock: Pick<AutoLockController, "reset">;
  transactionMonitor: Readonly<{ reset(): void }>;
  publishChanged(event: WalletStatusChanged): void;
}>;

export const createWalletReset = ({
  mutations,
  clearPersistence,
  keyring,
  accounts,
  networks,
  assets,
  permissions,
  dappConnections,
  dappAuthorization,
  autoLock,
  transactionMonitor,
  publishChanged,
}: CreateWalletResetOptions): WalletReset => ({
  async reset() {
    await mutations.run(async () => {
      if (keyring.getSoftwareKeyStatus() === "uninitialized") return;

      await clearPersistence();

      transactionMonitor.reset();
      autoLock.reset();
      keyring.reset();
      accounts.reset();
      networks.reset();
      assets.reset();
      permissions.reset();
      // Refresh open dapp connections after accounts, networks, and permissions are cleared.
      dappConnections.reset();

      dappAuthorization.rejectAll();
      publishChanged({ type: "walletStatusChanged", status: "uninitialized" });
    });
  },
});
