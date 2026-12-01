import type { SoftwareKeyStatus } from "../keyring/Keyring.js";
import { WalletLockedError } from "./errors.js";
import type { WalletStatus } from "./Wallet.js";

export const getWalletStatus = (status: SoftwareKeyStatus, expired: boolean): WalletStatus =>
  status === "unlocked" && expired ? "locked" : status;

export const assertWalletUnlocked = (status: WalletStatus): void => {
  if (status !== "unlocked") throw new WalletLockedError();
};
