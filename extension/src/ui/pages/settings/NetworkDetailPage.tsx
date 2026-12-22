import { type ChainRef, chainIdFromChainRef, type Network, NetworkHasPendingTransactionsError } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RenameSheet } from "@/ui/components/RenameSheet";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { EmptyState } from "@/ui/layout/EmptyState";
import { ListCard, ListRow, ListRowValue } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { Switch } from "@/ui/primitives/switch";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { refreshNetworks, useNetwork, useNetworkRpcConfiguration } from "@/ui/wallet/networks/networkQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { NetworkCurrencySheet } from "./NetworkCurrencySheet";
import { NetworkExplorersSection } from "./NetworkExplorersSection";
import { NetworkRpcSection } from "./NetworkRpcSection";

export function NetworkDetailPage({ chainRef }: Readonly<{ chainRef: string }>) {
  const { t } = useTranslation(["networks", "common"]);
  const { client: wallet } = useWallet();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const formatError = useWalletErrorMessage();

  const [deletionOpen, setDeletionOpen] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);

  const { data: network } = useNetwork(chainRef);
  const { data: rpc } = useNetworkRpcConfiguration(network?.chainRef);
  const deletion = useWalletMutation({
    mutationFn: async (targetChainRef: ChainRef) => {
      await wallet.networks.removeCustom(targetChainRef);
      await refreshNetworks(queryClient);
    },
    gcTime: 0,
  });

  function deleteNetwork(target: Network) {
    setDeletionError(null);
    deletion.mutate(target.chainRef, {
      onSuccess: () => {
        toast.success(t("networkDeleted", { name: target.name }));
        void navigate({ to: "/wallet/settings/networks", replace: true });
      },
      onError: (error) => {
        if (isWalletApiError(error, NetworkHasPendingTransactionsError)) {
          setDeletionError(t("networkHasPendingTransactions"));
          return;
        }
        const message = formatError(error);
        if (message) setDeletionError(message);
      },
    });
  }

  return (
    <PageLayout
      title={network?.name ?? t("networkDetails")}
      header={
        <PageHeader
          title={network?.name ?? t("networkDetails")}
          subtitle={network?.isTestnet ? t("common:testnet") : undefined}
          subtitleSpace
        />
      }
    >
      {network === null ? (
        <EmptyState
          className="my-auto"
          icon={<CircleAlert aria-hidden="true" className="size-5" />}
          title={t("networkUnavailable")}
          action={
            <Button asChild variant="secondary">
              <Link to="/wallet/settings/networks">{t("networks")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ListCard className="min-h-14">
            {network?.source === "custom" ? (
              <CustomNetworkInformation network={network} />
            ) : (
              <NetworkChainIdRow chainRef={network?.chainRef} />
            )}
          </ListCard>

          {network && (
            <>
              <NetworkExplorersSection network={network} />
              <NetworkRpcSection network={network} configuration={rpc} />
              <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("rpcNodeOrder")}</p>
              <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("rpcPrivacyNotice")}</p>
              {network.source === "builtin" && (
                <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("builtinNetworkNote")}</p>
              )}
              {network.source === "custom" && (
                <>
                  <ListCard>
                    <ListRow
                      destructive
                      disabled={deletion.isPending}
                      onClick={() => {
                        toast.dismiss();
                        setDeletionError(null);
                        setDeletionOpen(true);
                      }}
                    >
                      {t("deleteNetwork")}
                    </ListRow>
                  </ListCard>

                  <ConfirmSheet
                    open={deletionOpen}
                    onOpenChange={(open) => {
                      if (!open) setDeletionError(null);
                      setDeletionOpen(open);
                    }}
                    title={t("deleteNetworkTitle", { name: network.name })}
                    description={t("deleteEvmNetworkDescription")}
                    cancelLabel={t("common:cancel")}
                    confirmLabel={t("deleteNetwork")}
                    confirmVariant="destructive"
                    pending={deletion.isPending}
                    error={deletionError}
                    onConfirm={() => deleteNetwork(network)}
                  >
                    <div className="rounded-xl bg-secondary px-3 py-2.5 text-xs font-medium text-muted-foreground tabular-nums">
                      {`Chain ID · ${chainIdFromChainRef(network.chainRef)}`}
                    </div>
                  </ConfirmSheet>
                </>
              )}
            </>
          )}
        </>
      )}
    </PageLayout>
  );
}

function CustomNetworkInformation({ network }: Readonly<{ network: Network }>) {
  const { t } = useTranslation("networks");
  const { client: wallet } = useWallet();
  const queryClient = useQueryClient();
  const testnetId = useId();
  const [activeSheet, setActiveSheet] = useState<"rename" | "currency" | null>(null);

  const marking = useWalletMutation({
    mutationFn: async (isTestnet: boolean) => {
      await wallet.networks.updateCustom({ chainRef: network.chainRef, changes: { isTestnet } });
      await refreshNetworks(queryClient);
    },
    gcTime: 0,
  });

  return (
    <>
      <ListRow
        onClick={() => {
          toast.dismiss();
          setActiveSheet("rename");
        }}
      >
        <span className="shrink-0">{t("networkName")}</span>
        <ListRowValue chevron className="min-w-0">
          <span className="truncate">{network.name}</span>
        </ListRowValue>
      </ListRow>

      <NetworkChainIdRow chainRef={network.chainRef} />

      <ListRow
        onClick={() => {
          toast.dismiss();
          setActiveSheet("currency");
        }}
      >
        <span className="shrink-0">{t("networkCurrency")}</span>
        <ListRowValue chevron className="min-w-0 tabular-nums">
          <span className="truncate">{t("networkCurrencyDetails", network.nativeCurrency)}</span>
        </ListRowValue>
      </ListRow>

      <label
        htmlFor={testnetId}
        className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-4 py-2 text-sm"
      >
        <span className="font-medium">{t("testNetwork")}</span>
        <Switch
          id={testnetId}
          checked={network.isTestnet ?? false}
          disabled={marking.isPending}
          aria-busy={marking.isPending || undefined}
          onCheckedChange={(checked) => marking.mutate(checked)}
        />
      </label>

      <RenameSheet
        open={activeSheet === "rename"}
        onOpenChange={(open) => setActiveSheet(open ? "rename" : null)}
        label={t("networkName")}
        name={network.name}
        onRename={async (name) => {
          await wallet.networks.updateCustom({ chainRef: network.chainRef, changes: { name } });
          await refreshNetworks(queryClient);
        }}
      />

      <NetworkCurrencySheet
        open={activeSheet === "currency"}
        onOpenChange={(open) => setActiveSheet(open ? "currency" : null)}
        network={network}
      />
    </>
  );
}

function NetworkChainIdRow({ chainRef }: Readonly<{ chainRef: ChainRef | undefined }>) {
  return (
    <ListRow>
      <span className="shrink-0">Chain ID</span>
      <ListRowValue className="tabular-nums">{chainRef && `${chainIdFromChainRef(chainRef)}`}</ListRowValue>
    </ListRow>
  );
}
