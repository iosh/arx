import type { Approval } from "@arx/core/wallet";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type AddTokenApprovalRequest = Extract<Approval, { type: "addToken" }>;

export function AddTokenApproval({
  approval,
  onReject,
  rejecting,
}: Readonly<{
  approval: AddTokenApprovalRequest;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["assets", "approvals", "networks", "common"]);
  const { data: networks } = useNetworks();
  const { data: tokens } = useTokens();
  const clipboard = useCopyToClipboard();

  const token = approval.request;
  const { GroupedAddress } = getNamespaceUi(token.namespace);
  const network = networks?.find((candidate) => candidate.chainRef === token.chainRef);

  const approveMutation = useWalletMutation({
    mutationFn: () =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "addToken",
      }),
  });

  const hasSymbolConflict =
    network?.nativeCurrency.symbol.toLowerCase() === token.symbol.toLowerCase() ||
    Boolean(
      tokens?.some(
        (existing) =>
          existing.chainRef === token.chainRef && existing.symbol.toLowerCase() === token.symbol.toLowerCase(),
      ),
    );

  const showTokenName = token.name.length > 0 && token.name.toLowerCase() !== token.symbol.toLowerCase();
  const busy = rejecting || approveMutation.isPending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        <section className="flex shrink-0 flex-col gap-3.5 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <div className="flex items-center gap-3">
            <AssetAvatar name={token.symbol} className="size-10 text-[15px] font-bold" />
            <div className="min-w-0 flex-1">
              <p dir="ltr" className="text-[17px] leading-snug font-semibold text-foreground wrap-anywhere">
                {token.symbol}
              </p>
              {showTokenName && (
                <p className="mt-0.5 text-xs font-medium text-muted-foreground wrap-anywhere">{token.name}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 border-t border-border pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{t("contractAddress")}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-6 shrink-0 rounded-md text-foreground"
                aria-label={t("copyTokenContract")}
                title={t(clipboard.copied ? "tokenContractCopied" : "copyTokenContract")}
                disabled={clipboard.isCopying}
                onClick={() => clipboard.copy(token.displayAddress)}
              >
                {clipboard.copied ? (
                  <Check aria-hidden="true" className="size-3.5" />
                ) : (
                  <Copy aria-hidden="true" className="size-3.5" />
                )}
              </Button>
            </div>
            <div dir="ltr">
              <GroupedAddress address={token.displayAddress} />
            </div>
            <p role="status" className={clipboard.copyFailed ? "text-xs text-destructive-foreground" : "sr-only"}>
              {clipboard.copied ? t("tokenContractCopied") : clipboard.copyFailed ? t("common:copyAddressFailed") : ""}
            </p>
          </div>
        </section>

        {hasSymbolConflict && (
          <InlineStatus tone="warning">
            {t("approvals:approvalAddTokenSymbolConflict", { symbol: token.symbol })}
          </InlineStatus>
        )}

        <DetailCard>
          <DetailRow label={t("common:network")}>{network && <NetworkLabel network={network} />}</DetailRow>
          <DetailRow label={t("networks:currencyDecimals")}>{token.decimals}</DetailRow>
        </DetailCard>

        <p className="px-1.5 text-xs leading-relaxed font-medium text-muted-foreground">
          {t("approvals:approvalAddTokenSharedNotice")}
        </p>
      </div>

      <footer className="flex shrink-0 gap-2.5 px-3.5 pt-2 pb-3.5">
        <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
          {t("approvals:reject")}
        </Button>
        <Button
          type="button"
          onClick={() => approveMutation.mutate()}
          disabled={busy}
          loading={approveMutation.isPending}
          className="flex-1"
        >
          {t("addToken")}
        </Button>
      </footer>
    </div>
  );
}
