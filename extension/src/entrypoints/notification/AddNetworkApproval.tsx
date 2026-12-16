import { type Approval, chainIdFromChainRef } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DetailCard, DetailRow } from "@/ui/components/DetailCard";
import { NetworkAvatar } from "@/ui/components/networks/NetworkAvatar";
import { Button } from "@/ui/components/ui/button";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { ApprovalMessage } from "./ApprovalMessage";

type AddNetworkApprovalRequest = Extract<Approval, { type: "addNetwork" }>;

export function AddNetworkApproval({
  approval,
  onReject,
  rejecting,
}: Readonly<{
  approval: AddNetworkApprovalRequest;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("wallet");
  const { data: networks } = useNetworks();

  const { definition, defaultRpcEndpoints } = approval.request;
  const rpcEndpoint = defaultRpcEndpoints[0];
  const explorerUrl = definition.blockExplorers?.[0]?.url;
  const requestedChainId = chainIdFromChainRef(definition.chainRef).toString();

  const chainRefQuery = useQuery({
    queryKey: ["approvalNetworkChainRef", approval.approvalId, rpcEndpoint],
    queryFn: () => wallet.networks.queryChainRef({ namespace: approval.namespace, endpoint: rpcEndpoint }),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });

  const approveMutation = useWalletMutation({
    mutationFn: () =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "addNetwork",
      }),
  });

  const conflictingNetwork = networks?.find(
    (network) =>
      network.namespace === approval.namespace && network.name.toLowerCase() === definition.name.toLowerCase(),
  );

  const rpcCheck =
    chainRefQuery.isFetching || chainRefQuery.isPending
      ? ({ status: "checking" } as const)
      : chainRefQuery.isError
        ? ({ status: "unreachable" } as const)
        : chainRefQuery.data === definition.chainRef
          ? ({ status: "verified" } as const)
          : ({ status: "mismatch", actualChainRef: chainRefQuery.data } as const);

  const busy = rejecting || approveMutation.isPending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        <section className="flex shrink-0 items-center gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <NetworkAvatar name={definition.name} className="size-10 text-[15px] font-bold" />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] leading-snug font-semibold text-foreground wrap-anywhere">{definition.name}</p>
            <p className="mt-0.5 text-xs font-medium text-muted-foreground">{`Chain ID ${requestedChainId}`}</p>
          </div>
        </section>

        {conflictingNetwork && (
          <ApprovalMessage tone="warning">
            {t("approvalAddNetworkNameConflict", { networkName: conflictingNetwork.name })}
          </ApprovalMessage>
        )}

        <DetailCard>
          <DetailRow label={t("rpcNodes")} align="start">
            <span dir="ltr" className="break-all">
              {rpcEndpoint}
            </span>
          </DetailRow>
          <DetailRow label={t("nativeCurrency")}>
            <span dir="ltr">{definition.nativeCurrency.symbol}</span>
          </DetailRow>
          {explorerUrl && (
            <DetailRow label={t("blockExplorer")} align="start">
              <span dir="ltr" className="break-all">
                {explorerUrl}
              </span>
            </DetailRow>
          )}
        </DetailCard>

        {rpcCheck.status === "checking" && <ApprovalMessage tone="loading">{t("approvalCheckingRpc")}</ApprovalMessage>}

        {rpcCheck.status === "unreachable" && (
          <ApprovalMessage
            tone="error"
            action={
              <button
                type="button"
                disabled={busy}
                onClick={() => void chainRefQuery.refetch()}
                className="cursor-pointer font-semibold text-primary underline-offset-2 hover:underline disabled:pointer-events-none disabled:opacity-50"
              >
                {t("retry")}
              </button>
            }
          >
            {t("approvalAddNetworkRpcUnreachable")}
          </ApprovalMessage>
        )}

        {rpcCheck.status === "mismatch" && (
          <ApprovalMessage tone="error">
            {t("approvalAddNetworkChainIdMismatch", {
              actualChainId: chainIdFromChainRef(rpcCheck.actualChainRef).toString(),
              expectedChainId: requestedChainId,
            })}
          </ApprovalMessage>
        )}

        {(rpcCheck.status === "checking" || rpcCheck.status === "verified") && (
          <p className="px-1.5 text-xs leading-relaxed font-medium text-muted-foreground">
            {t("approvalAddNetworkPrivacyNotice")}
          </p>
        )}
      </div>

      <footer className="flex shrink-0 gap-2.5 px-3.5 pt-2 pb-3.5">
        <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
          {t("reject")}
        </Button>
        <Button
          type="button"
          onClick={() => approveMutation.mutate()}
          disabled={busy || rpcCheck.status !== "verified"}
          loading={approveMutation.isPending}
          className="flex-1 aria-busy:opacity-70"
        >
          {t("addNetwork")}
        </Button>
      </footer>
    </div>
  );
}
