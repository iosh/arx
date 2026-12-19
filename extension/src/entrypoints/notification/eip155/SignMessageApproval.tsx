import type { Approval } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";
import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { DetailCard } from "@/ui/components/DetailCard";
import { StatusMessage } from "@/ui/components/StatusMessage";
import { Button } from "@/ui/components/ui/button";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;

export function SignMessageApproval({
  approval,
  message,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155SignApprovalRecord;
  message: Readonly<{ type: "textMessage"; text: string }> | Readonly<{ type: "binaryMessage"; hex: string }>;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("wallet");

  const approveMutation = useWalletMutation({
    mutationFn: () =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "sign",
      }),
  });

  const busy = rejecting || approveMutation.isPending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        <p className="px-1.5 pt-2 text-xs font-medium text-muted-foreground">{t("approvalMessageSection")}</p>

        <section className="shrink-0 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          {message.type === "textMessage" ? (
            <p className="max-h-64 overflow-y-auto text-[13px] leading-relaxed whitespace-pre-wrap text-foreground wrap-anywhere">
              {message.text}
            </p>
          ) : (
            <p
              dir="ltr"
              className="max-h-64 overflow-y-auto font-mono text-[13px] leading-relaxed font-medium break-all text-foreground"
            >
              {message.hex}
            </p>
          )}
        </section>

        {message.type === "binaryMessage" && (
          <StatusMessage tone="warning">{t("approvalNonReadableMessageWarning")}</StatusMessage>
        )}

        <DetailCard>
          <AccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>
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
          {t("approvalSignAction")}
        </Button>
      </footer>
    </div>
  );
}
