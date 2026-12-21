export const settings = {
  settings: "Settings",
  backToSettings: "Back to settings",
  autoLock: "Auto-lock",
  autoLockNotice: "Starts counting from your last action in ARX.",
  autoLockMinutes_one: "{{count}} minute",
  autoLockMinutes_other: "{{count}} minutes",
  autoLockHours_one: "{{count}} hour",
  autoLockHours_other: "{{count}} hours",
  changeUnlockPassword: "Change unlock password",
  currentPassword: "Current password",
  newPassword: "New password",
  confirmNewPassword: "Confirm new password",
  passwordChanged: "Unlock password updated",
  appearance: "Appearance",
  themeSystem: "System",
  themeLight: "Light",
  themeDark: "Dark",
  version: "Version",
  resetWallet: "Reset wallet",
  resetWalletTitle: "Reset wallet?",
  resetWalletDescription:
    "All wallets, accounts, and settings on this device will be cleared. Without your recovery phrases and private keys, your assets cannot be recovered.",
  resetWalletBackupConfirm: "I have backed up all recovery phrases and private keys",
} as const;

export type SettingsMessages = Record<keyof typeof settings, string>;
