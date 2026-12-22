import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function ResetWalletSheet({
  open,
  onOpenChange,
}: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("settings");
  const formatError = useWalletErrorMessage();
  const [error, setError] = useState<string | null>(null);

  const resetWallet = useWalletMutation({
    mutationFn: () => wallet.reset(),
  });

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) setError(null);
    onOpenChange(nextOpen);
  }

  function handleConfirm() {
    setError(null);
    resetWallet.mutate(undefined, {
      onError: (cause) => {
        const message = formatError(cause);
        if (message) setError(message);
      },
    });
  }

  return (
    <ConfirmSheet
      open={open}
      onOpenChange={handleOpenChange}
      title={t("resetWalletTitle")}
      description={t("resetWalletDescription")}
      checkboxLabel={t("resetWalletBackupConfirm")}
      confirmLabel={t("resetWallet")}
      confirmVariant="destructive"
      pending={resetWallet.isPending}
      error={error}
      onConfirm={handleConfirm}
    />
  );
}
