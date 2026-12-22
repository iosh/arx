import {
  type Network,
  NetworkConfigurationChangedError,
  type NetworkRpcConfiguration,
  NetworkRpcEndpointRequiredError,
  type NetworkUrlUpdate,
} from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { Button } from "@/ui/primitives/button";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { refreshNetworkRpcConfigurations } from "@/ui/wallet/networks/networkQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { NetworkUrlList, NetworkUrlRow } from "./NetworkUrlList";
import { NetworkUrlSheet, type NetworkUrlTarget } from "./NetworkUrlSheet";

export function NetworkRpcSection({
  network,
  configuration,
}: Readonly<{
  network: Network;
  configuration: NetworkRpcConfiguration | undefined;
}>) {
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
    await wallet.networks.updateRpcEndpoints({ chainRef: network.chainRef, update });
    await refreshNetworkRpcConfigurations(queryClient, [network.chainRef]);
    trigger.current = null;
  };
  const removal = useWalletMutation({
    mutationFn: (target: NetworkUrlTarget) => saveUrl({ type: "remove", index: target.index, expectedUrl: target.url }),
    gcTime: 0,
  });
  const restoring = useWalletMutation({
    mutationFn: async () => {
      await wallet.networks.clearRpcOverride(network.chainRef);
      await refreshNetworkRpcConfigurations(queryClient, [network.chainRef]);
    },
    gcTime: 0,
  });

  const occurrences = new Map<string, number>();

  function restoreFocus(event: Event) {
    event.preventDefault();
    (trigger.current?.isConnected ? trigger.current : addButton.current)?.focus();
  }

  return (
    <section className="flex shrink-0 flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-medium">{t("rpcNodes")}</h2>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{configuration && t(configuration.source === "override" ? "customRpc" : "defaultRpc")}</span>
          {configuration?.source === "override" && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-8 px-0 text-xs"
              disabled={restoring.isPending}
              loading={restoring.isPending}
              onClick={() => restoring.mutate(undefined, { onSuccess: () => addButton.current?.focus() })}
            >
              {t("restoreDefaultRpc")}
            </Button>
          )}
        </div>
      </div>

      <NetworkUrlList className="min-h-14">
        {configuration?.endpoints.map((url, index) => {
          const occurrence = occurrences.get(url) ?? 0;
          occurrences.set(url, occurrence + 1);
          // Equal RPC URLs have no distinct domain ID; retain other URLs' nodes when a preceding row is removed.
          return (
            <NetworkUrlRow key={JSON.stringify([url, occurrence])} url={url}>
              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label={t("editRpcNode", { number: index + 1 })}
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  toast.dismiss();
                  setEditing({ target: { index, url } });
                }}
              >
                <Pencil aria-hidden="true" className="size-4" />
              </Button>
              {configuration.endpoints.length > 1 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  className="text-destructive-foreground"
                  disabled={removal.isPending}
                  aria-label={t("removeRpcNode", { number: index + 1 })}
                  onClick={(event) => {
                    trigger.current = event.currentTarget;
                    toast.dismiss();
                    setDeleteError(null);
                    setDeleting({ index, url });
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              )}
            </NetworkUrlRow>
          );
        })}
      </NetworkUrlList>

      <Button
        ref={addButton}
        type="button"
        variant="secondary"
        className="h-10 w-full"
        disabled={!configuration}
        onClick={(event) => {
          trigger.current = event.currentTarget;
          toast.dismiss();
          setEditing({ target: null });
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        {t("addRpcNode")}
      </Button>

      {editing && (
        <NetworkUrlSheet
          title={t("rpcNodes")}
          label={t("networkRpcUrl")}
          networkName={network.name}
          requiredMessage={t("rpcUrlRequired")}
          target={editing.target}
          onSave={saveUrl}
          loading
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
          title={t("deleteRpcNode")}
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
                const domainMessage = isWalletApiError(error, NetworkConfigurationChangedError)
                  ? t("networkConfigurationChanged")
                  : isWalletApiError(error, NetworkRpcEndpointRequiredError)
                    ? t("rpcNodeRequired")
                    : undefined;
                if (domainMessage) {
                  setDeleteError(domainMessage);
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
