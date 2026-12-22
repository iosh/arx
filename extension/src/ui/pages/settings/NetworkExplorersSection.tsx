import { type Network, NetworkConfigurationChangedError, type NetworkUrlUpdate } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { refreshNetworks } from "@/ui/wallet/networks/networkQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { NetworkUrlList, NetworkUrlRow } from "./NetworkUrlList";
import { NetworkUrlSheet, type NetworkUrlTarget } from "./NetworkUrlSheet";

export function NetworkExplorersSection({ network }: Readonly<{ network: Network }>) {
  const { t } = useTranslation(["networks", "common"]);
  const { client: wallet } = useWallet();
  const queryClient = useQueryClient();
  const formatError = useWalletErrorMessage();
  const trigger = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState<{ target: NetworkUrlTarget | null } | null>(null);
  const [deleting, setDeleting] = useState<NetworkUrlTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const saveUrl = async (update: NetworkUrlUpdate) => {
    await wallet.networks.updateBlockExplorers({ chainRef: network.chainRef, update });
    await refreshNetworks(queryClient);
    trigger.current = null;
  };
  const removal = useWalletMutation({
    mutationFn: (target: NetworkUrlTarget) => saveUrl({ type: "remove", index: target.index, expectedUrl: target.url }),
    gcTime: 0,
  });

  const editable = network.source === "custom";
  const items = network.blockExplorers ?? [];

  function restoreFocus(event: Event) {
    event.preventDefault();
    (trigger.current?.isConnected ? trigger.current : addButton.current)?.focus();
  }

  return (
    <section className="flex shrink-0 flex-col gap-2">
      <h2 className="flex min-h-8 items-center px-1 text-sm font-medium">{t("blockExplorer")}</h2>

      {items.length ? (
        <NetworkUrlList>
          {items.map((item, index) => (
            <NetworkUrlRow key={item.url} url={item.url} name={item.name} link>
              {editable && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="text-muted-foreground"
                    aria-label={t("editBlockExplorer", { number: index + 1 })}
                    onClick={(event) => {
                      trigger.current = event.currentTarget;
                      toast.dismiss();
                      setEditing({ target: { index, url: item.url } });
                    }}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="text-destructive-foreground"
                    disabled={removal.isPending}
                    aria-label={t("removeBlockExplorer", { number: index + 1 })}
                    onClick={(event) => {
                      trigger.current = event.currentTarget;
                      toast.dismiss();
                      setDeleteError(null);
                      setDeleting({ index, url: item.url });
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </>
              )}
            </NetworkUrlRow>
          ))}
        </NetworkUrlList>
      ) : (
        <Card className="px-4 py-3 text-sm text-muted-foreground">{t("noBlockExplorer")}</Card>
      )}

      {editable && (
        <Button
          ref={addButton}
          type="button"
          variant="secondary"
          className="h-10 w-full"
          onClick={(event) => {
            trigger.current = event.currentTarget;
            toast.dismiss();
            setEditing({ target: null });
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t("addBlockExplorer")}
        </Button>
      )}

      {editing && (
        <NetworkUrlSheet
          title={t("blockExplorer")}
          label={t("networkExplorerUrl")}
          networkName={network.name}
          requiredMessage={t("rpcUrlInvalid")}
          target={editing.target}
          onSave={saveUrl}
          onCloseAutoFocus={restoreFocus}
          onClose={() => setEditing(null)}
        />
      )}

      {deleting && (
        <ConfirmSheet
          open
          onOpenChange={(open) => {
            if (!open) {
              setDeleteError(null);
              setDeleting(null);
            }
          }}
          title={t("deleteBlockExplorer")}
          cancelLabel={t("common:cancel")}
          confirmLabel={t("common:delete")}
          confirmVariant="destructive"
          pending={removal.isPending}
          error={deleteError}
          onCloseAutoFocus={restoreFocus}
          onConfirm={() => {
            setDeleteError(null);
            removal.mutate(deleting, {
              onSuccess: () => setDeleting(null),
              onError: (error) => {
                if (isWalletApiError(error, NetworkConfigurationChangedError)) {
                  setDeleteError(t("networkConfigurationChanged"));
                  return;
                }
                const message = formatError(error);
                if (message) setDeleteError(message);
              },
            });
          }}
        >
          <p
            dir="ltr"
            className="rounded-xl bg-secondary px-3 py-2.5 font-mono text-xs break-all text-muted-foreground"
          >
            {deleting.url}
          </p>
        </ConfirmSheet>
      )}
    </section>
  );
}
