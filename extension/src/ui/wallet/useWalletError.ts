import { WalletLockedError } from "@arx/core/wallet";
import { isWalletApiError, WalletChannelDisconnectedError } from "@arx/wallet-api/client";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

/** Format unexpected failures for inline display, returning null when the wallet locked. */
export function useWalletErrorMessage() {
  const { t } = useTranslation("common");
  return (error: unknown): string | null => {
    if (isWalletApiError(error, WalletLockedError)) return null;
    console.error("[arx:ui] Wallet operation failed", error);
    const key = isWalletApiError(error, WalletChannelDisconnectedError) ? "operationOutcomeUnknown" : "operationFailed";
    return t(key);
  };
}

/** Report unexpected failures from a flow that is still active. */
export function useWalletError() {
  const formatError = useWalletErrorMessage();
  return (error: unknown, toasterId?: string) => {
    const message = formatError(error);
    if (message) toast.error(message, { duration: Infinity, closeButton: true, toasterId });
  };
}
