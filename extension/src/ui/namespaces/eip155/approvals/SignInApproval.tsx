import { type Approval, type Eip155SiweMessage, formatDisplayAddress } from "@arx/core/wallet";
import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { parseOriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { RawDataSheet } from "@/ui/components/RawDataSheet";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { formatShortDateTime } from "@/ui/utils/date";
import { formatShortHex } from "@/ui/utils/units";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetwork } from "@/ui/wallet/networks/networkQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;

export function SignInApproval({
  approval,
  siwe,
  domainMatches,
  addressMatches,
  rawMessage,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155SignApprovalRecord;
  siwe: Eip155SiweMessage;
  domainMatches: boolean;
  addressMatches: boolean;
  rawMessage: string;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t, i18n } = useTranslation(["approvals", "common"]);
  const { data: network } = useNetwork(siwe.chainRef);
  const [rawOpen, setRawOpen] = useState(false);

  const approveMutation = useWalletMutation({
    mutationFn: () =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "sign",
      }),
  });

  if (!domainMatches) {
    const { mutedPrefix, primary } = parseOriginDisplay(approval.origin);
    const targetDomain = siwe.scheme ? `${siwe.scheme}://${siwe.domain}` : siwe.domain;

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-1 pb-4">
          <Card role="alert" className="gap-3 p-5">
            <div className="flex size-11 items-center justify-center rounded-full bg-destructive-subtle">
              <ShieldAlert aria-hidden="true" className="size-5 text-destructive" />
            </div>
            <h2 className="text-lg leading-snug font-semibold text-foreground">{t("approvalSignInBlockedTitle")}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground wrap-anywhere">
              {t("approvalSignInBlockedDescription", {
                originHost: `${mutedPrefix}${primary}`,
                targetDomain,
              })}
            </p>
          </Card>
        </div>

        <footer className="flex shrink-0 gap-2.5 border-t border-border/60 px-4 py-3.5">
          <Button type="button" onClick={onReject} disabled={rejecting} className="flex-1">
            {t("common:close")}
          </Button>
        </footer>
      </div>
    );
  }

  const busy = rejecting || approveMutation.isPending;
  const mismatchedSiweAddress = !addressMatches
    ? formatShortHex(formatDisplayAddress({ namespace: "eip155", address: siwe.address }))
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
        <Card className="flex-row items-center gap-3 p-4">
          <SiteIcon
            origin={approval.origin}
            className="size-10 rounded-full border-0 bg-secondary text-base font-bold"
          />
          <div className="min-w-0 flex-1">
            <p className="text-lg leading-snug font-semibold text-foreground wrap-anywhere">
              {t("approvalSignInTitle", { domain: siwe.domain })}
            </p>
            {siwe.statement && (
              <p className="mt-0.5 text-xs leading-relaxed font-medium text-muted-foreground wrap-anywhere">
                {siwe.statement}
              </p>
            )}
          </div>
        </Card>

        {mismatchedSiweAddress && (
          <InlineStatus tone="warning">
            {t("approvalSignInAddressMismatchWarning", { address: mismatchedSiweAddress })}
          </InlineStatus>
        )}

        <DetailCard>
          {siwe.expirationTime && (
            <DetailRow label={t("approvalExpiration")}>
              <span className="tabular-nums">
                {t("approvalExpiresAt", {
                  date: formatShortDateTime(Date.parse(siwe.expirationTime), i18n.language),
                })}
              </span>
            </DetailRow>
          )}
          <DetailRow label={t("common:network")}>
            {network && <NetworkLabel network={network} />}
            {network === null && <span className="tabular-nums">{`Chain ID ${siwe.chainId}`}</span>}
          </DetailRow>
          <AccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>

        <div className="px-1">
          <button
            type="button"
            onClick={() => setRawOpen(true)}
            className="cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t("approvalViewRawMessage")}
          </button>
        </div>
      </div>

      <footer className="flex shrink-0 gap-2.5 border-t border-border/60 px-4 py-3.5">
        <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
          {t("reject")}
        </Button>
        <Button
          type="button"
          onClick={() => approveMutation.mutate()}
          disabled={busy}
          loading={approveMutation.isPending}
          className="flex-1"
        >
          {t("approvalSignInAction")}
        </Button>
      </footer>

      <RawDataSheet
        open={rawOpen}
        onOpenChange={setRawOpen}
        title={t("approvalRawMessageTitle")}
        content={rawMessage}
      />
    </div>
  );
}
