import type { Network } from "@arx/core/wallet";
import { chainIdFromChainRef } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/primitives/alert-dialog";
import { Button } from "@/ui/primitives/button";

export function NetworkDeleteDialog({
  network,
  description,
  open,
  onOpenChange,
  pending,
  onConfirm,
}: {
  network: Network;
  description: string;
  open: boolean;
  onOpenChange(open: boolean): void;
  pending: boolean;
  onConfirm(): void;
}) {
  const { t } = useTranslation(["networks", "common"]);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (pending) return;
        if (nextOpen) toast.dismiss();
        onOpenChange(nextOpen);
      }}
    >
      <div className="shrink-0 overflow-hidden rounded-2xl bg-card py-1 text-card-foreground">
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="w-full justify-start px-4 text-destructive-foreground"
            disabled={pending}
          >
            {t("deleteNetwork")}
          </Button>
        </AlertDialogTrigger>
      </div>
      <AlertDialogContent aria-busy={pending}>
        <AlertDialogTitle className="wrap-anywhere">{t("deleteNetworkTitle", { name: network.name })}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
        <p className="text-sm text-muted-foreground wrap-anywhere">
          {`Chain ID · ${chainIdFromChainRef(network.chainRef)}`}
        </p>
        <div className="flex gap-3">
          <AlertDialogCancel asChild>
            <Button type="button" variant="outline" className="h-11 flex-1" disabled={pending}>
              {t("common:cancel")}
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              type="button"
              variant="destructive"
              className="h-11 flex-1"
              disabled={pending}
              aria-busy={pending}
              onClick={(event) => {
                event.preventDefault();
                onConfirm();
              }}
            >
              {t("deleteNetwork")}
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
