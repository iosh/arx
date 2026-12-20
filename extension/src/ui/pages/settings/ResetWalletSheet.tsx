import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { SheetHeader } from "@/ui/components/SheetHeader";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Sheet, SheetContent, SheetDescription } from "@/ui/components/ui/sheet";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function ResetWalletSheet({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("wallet");
  const checkboxId = useId();
  const [backedUp, setBackedUp] = useState(false);

  const resetWallet = useWalletMutation({
    mutationFn: () => wallet.reset(),
  });

  function handleOpenChange(nextOpen: boolean) {
    if (resetWallet.isPending) return;
    if (!nextOpen) {
      setBackedUp(false);
      onClose();
    }
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="gap-4" aria-busy={resetWallet.isPending}>
        <SheetHeader title={t("resetWalletTitle")} closeDisabled={resetWallet.isPending} />

        <SheetDescription className="px-1 leading-relaxed">{t("resetWalletDescription")}</SheetDescription>

        <label htmlFor={checkboxId} className="flex cursor-pointer items-start gap-2.5 px-1 text-sm font-medium">
          <Checkbox
            id={checkboxId}
            checked={backedUp}
            disabled={resetWallet.isPending}
            onCheckedChange={(checked) => setBackedUp(checked === true)}
            className="mt-0.5"
          />
          <span>{t("resetWalletBackupConfirm")}</span>
        </label>

        <Button
          type="button"
          variant="destructive"
          className="w-full"
          disabled={!backedUp || resetWallet.isPending}
          loading={resetWallet.isPending}
          onClick={() => resetWallet.mutate()}
        >
          {t("resetWallet")}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
