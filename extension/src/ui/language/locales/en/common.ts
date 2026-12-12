export const common = {
  language: "Language",

  back: "Back",
  close: "Close",
  undo: "Undo",
  clear: "Clear",
  edit: "Edit",
  paste: "Paste",
  continue: "Continue",
  retry: "Retry",
  apply: "Apply",
  loadMore: "Load more",
  notifications: "Notifications",
  evmNetworks: "EVM networks",
  reload: "Reload",

  showPassword: "Show {{field}}",
  hidePassword: "Hide {{field}}",

  starting: "Starting ARX",
  pageUnavailable: "Unable to display this page",
} as const;

export type CommonMessages = Record<keyof typeof common, string>;
