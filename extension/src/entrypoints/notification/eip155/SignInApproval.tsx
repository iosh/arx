import type { Approval, Eip155SiweMessage } from "@arx/core/wallet";
import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { DetailCard, DetailRow } from "@/ui/components/DetailCard";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { parseOriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { Button } from "@/ui/components/ui/button";
import { formatShortDateTime } from "@/ui/utils/date";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetwork } from "@/ui/wallet/networks/useNetworks";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { RawDataSheet } from "../RawDataSheet";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;

export function SignInApproval({
  approval,
  siwe,
  domainMatches,
  rawMessage,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155SignApprovalRecord;
  siwe: Eip155SiweMessage;
  domainMatches: boolean;
  rawMessage: string;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t, i18n } = useTranslation(["wallet", "common"]);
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

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 pt-1 pb-3.5">
          <section
            role="alert"
            className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-5 shadow-[0_1px_3px_var(--shadow)]"
          >
            <div className="flex size-11 items-center justify-center rounded-full bg-destructive-subtle">
              <ShieldAlert aria-hidden="true" className="size-5.5 text-destructive" />
            </div>
            <h2 className="text-[17px] leading-snug font-semibold text-foreground">
              {t("approvalSignInBlockedTitle")}
            </h2>
            <p className="text-[13px] leading-relaxed font-medium text-muted-foreground wrap-anywhere">
              {t("approvalSignInBlockedDescription", {
                originHost: `${mutedPrefix}${primary}`,
                targetDomain: siwe.domain,
              })}
            </p>
          </section>
        </div>

        <footer className="flex shrink-0 gap-2.5 px-3.5 pt-2 pb-3.5">
          <Button type="button" onClick={onReject} disabled={rejecting} className="flex-1">
            {t("common:close")}
          </Button>
        </footer>
      </div>
    );
  }

  const busy = rejecting || approveMutation.isPending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        <section className="flex shrink-0 items-center gap-3 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <SiteIcon
            origin={approval.origin}
            className="size-10 rounded-full border-0 bg-secondary text-[15px] font-bold"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] leading-snug font-semibold text-foreground wrap-anywhere">
              {t("approvalSignInTitle", { domain: siwe.domain })}
            </p>
            {siwe.statement && (
              <p className="mt-0.5 text-xs leading-relaxed font-medium text-muted-foreground wrap-anywhere">
                {siwe.statement}
              </p>
            )}
          </div>
        </section>

        <DetailCard>
          {siwe.expirationTime && (
            <DetailRow label={t("approvalExpiration")}>
              {t("approvalExpiresAt", {
                date: formatShortDateTime(Date.parse(siwe.expirationTime), i18n.language),
              })}
            </DetailRow>
          )}
          <DetailRow label={t("network")}>
            {network && <NetworkLabel network={network} />}
            {network === null && <span>{`Chain ID ${siwe.chainId}`}</span>}
          </DetailRow>
          <AccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>

        <div className="px-1.5">
          <button
            type="button"
            onClick={() => setRawOpen(true)}
            className="cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t("approvalViewRawMessage")}
          </button>
        </div>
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
