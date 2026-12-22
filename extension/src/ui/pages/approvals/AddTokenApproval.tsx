import type { Approval } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { CopyButton } from "@/ui/layout/CopyButton";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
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
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
        <Card className="gap-3.5 p-4">
          <div className="flex items-center gap-3">
            <AssetAvatar name={token.symbol} className="size-10 text-base font-bold" />
            <div className="min-w-0 flex-1">
              <p dir="ltr" className="text-lg leading-snug font-semibold text-foreground wrap-anywhere">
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
              <CopyButton
                value={token.displayAddress}
                size="icon-xs"
                className="text-muted-foreground"
                label={t("copyTokenContract")}
                copiedLabel={t("tokenContractCopied")}
                failedLabel={t("common:copyAddressFailed")}
              />
            </div>
            <div dir="ltr">
              <GroupedAddress address={token.displayAddress} />
            </div>
          </div>
        </Card>

        {hasSymbolConflict && (
          <InlineStatus tone="warning">
            {t("approvals:approvalAddTokenSymbolConflict", { symbol: token.symbol })}
          </InlineStatus>
        )}

        <DetailCard>
          <DetailRow label={t("common:network")}>{network && <NetworkLabel network={network} />}</DetailRow>
          <DetailRow label={t("networks:currencyDecimals")}>
            <span className="tabular-nums">{token.decimals}</span>
          </DetailRow>
        </DetailCard>

        <p className="px-1 text-xs leading-relaxed font-medium text-muted-foreground">
          {t("approvals:approvalAddTokenSharedNotice")}
        </p>
      </div>

      <footer className="flex shrink-0 gap-2.5 border-t border-border/60 px-4 py-3.5">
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
