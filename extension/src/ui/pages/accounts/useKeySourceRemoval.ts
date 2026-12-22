import { type KeySourceId, KeySourceNotFoundError, WalletLastKeySourceRemovalError } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletError, useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function useKeySourceRemoval() {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("accounts");
  const navigate = useNavigate();
  const reportError = useWalletError();
  const formatError = useWalletErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const removal = useWalletMutation({
    mutationFn: (keySourceId: KeySourceId) => wallet.keySources.remove(keySourceId),
    gcTime: 0,
  });

  function removeKeySource(keySourceId: KeySourceId, name: string) {
    setError(null);
    toast.dismiss();
    removal.mutate(keySourceId, {
      onSuccess: () => {
        toast.success(t("keySourceRemoved", { name }));
        void navigate({ to: "/wallet/accounts", replace: true });
      },
      onError: (cause) => {
        if (isWalletApiError(cause, WalletLastKeySourceRemovalError)) {
          setError(t("lastAccountRemoval"));
          return;
        }
        // A removed or moved source also removes its confirmation sheet.
        if (isWalletApiError(cause, KeySourceNotFoundError)) {
          reportError(cause);
          return;
        }
        const message = formatError(cause);
        if (message) setError(message);
      },
    });
  }

  return {
    isPending: removal.isPending,
    error,
    clearError: () => setError(null),
    removeKeySource,
  };
}
