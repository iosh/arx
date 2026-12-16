import type { Approval } from "@arx/core/wallet";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { DetailCard, DetailRow } from "@/ui/components/DetailCard";
import { Button } from "@/ui/components/ui/button";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { getNamespaceUi } from "@/ui/namespaces";
import { useTokens } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { ApprovalMessage } from "./ApprovalMessage";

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
  const { t } = useTranslation("wallet");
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
              {clipboard.copied ? t("tokenContractCopied") : clipboard.copyFailed ? t("copyAddressFailed") : ""}
            </p>
          </div>
        </section>

        {hasSymbolConflict && (
          <ApprovalMessage tone="warning">
            {t("approvalAddTokenSymbolConflict", { symbol: token.symbol })}
          </ApprovalMessage>
        )}

        <DetailCard>
          <DetailRow label={t("network")}>
            <span className="inline-flex items-center justify-end gap-1.5">
              <span className="wrap-anywhere">{network?.name ?? token.chainRef}</span>
              {network?.isTestnet && (
                <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {t("testnet")}
                </span>
              )}
            </span>
          </DetailRow>
          <DetailRow label={t("currencyDecimals")}>{token.decimals}</DetailRow>
        </DetailCard>

        <p className="px-1.5 text-xs leading-relaxed font-medium text-muted-foreground">
          {t("approvalAddTokenSharedNotice")}
        </p>
      </div>

      <footer className="flex shrink-0 gap-2.5 px-3.5 pt-2 pb-3.5">
        <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
          {t("reject")}
        </Button>
        <Button
          type="button"
          onClick={() => approveMutation.mutate()}
          disabled={busy}
          loading={approveMutation.isPending}
          className="flex-1 aria-busy:opacity-70"
        >
          {t("addToken")}
        </Button>
      </footer>
    </div>
  );
}
