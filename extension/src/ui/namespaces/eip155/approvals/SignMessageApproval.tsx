import type { Approval } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";

import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { DetailCard } from "@/ui/layout/DetailCard";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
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
  const { t } = useTranslation("approvals");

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
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
        <p className="px-1 pt-1 text-xs font-medium text-muted-foreground">{t("approvalMessageSection")}</p>

        <Card className="p-4">
          {message.type === "textMessage" ? (
            <p className="max-h-64 overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap text-foreground wrap-anywhere">
              {message.text}
            </p>
          ) : (
            <p
              dir="ltr"
              className="max-h-64 overflow-y-auto font-mono text-xs leading-relaxed font-medium break-all text-foreground"
            >
              {message.hex}
            </p>
          )}
        </Card>

        {message.type === "binaryMessage" && (
          <InlineStatus tone="warning">{t("approvalNonReadableMessageWarning")}</InlineStatus>
        )}

        <DetailCard>
          <AccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>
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
          {t("approvalSignAction")}
        </Button>
      </footer>
    </div>
  );
}
