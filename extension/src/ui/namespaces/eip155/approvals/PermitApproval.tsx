import type { Approval, Eip155Permit, Eip155PermitAllowance, Eip155TypedData, Token } from "@arx/core/wallet";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { RawDataSheet } from "@/ui/components/RawDataSheet";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { AllowanceSummaryRow, TokenApprovalCard } from "@/ui/namespaces/eip155/transactions/TokenApprovalCard";
import { Button } from "@/ui/primitives/button";
import { formatShortDate, formatShortDateTime, getRemainingDays } from "@/ui/utils/date";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { tokenPreviewQueryOptions, useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useAddressType, useNetwork } from "@/ui/wallet/networks/networkQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

import { getSpenderAlert, getSpenderStatus, TrustSpenderCheckbox } from "./spenderApproval";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;

function usePermitTokens(permit: Eip155Permit): ReadonlyMap<string, Token> {
  const { client: wallet } = useWallet();
  const { data: savedTokens } = useTokens();

  const knownTokens = new Map<string, Token>();
  if (permit.chainRef && savedTokens) {
    for (const token of savedTokens) {
      if (token.chainRef === permit.chainRef) {
        knownTokens.set(token.address, token);
      }
    }
  }

  const uncachedAddresses = [...new Set(permit.allowances.map((allowance) => allowance.tokenAddress))].filter(
    (address) => !knownTokens.has(address),
  );

  const previewQueries = useQueries({
    queries: uncachedAddresses.map((address) =>
      tokenPreviewQueryOptions(
        wallet,
        permit.chainRef ? { namespace: "eip155", chainRef: permit.chainRef, address } : undefined,
      ),
    ),
  });

  const tokensByAddress = new Map<string, Token>(knownTokens);
  uncachedAddresses.forEach((address, index) => {
    const token = previewQueries[index]?.data;
    if (token) tokensByAddress.set(address, token);
  });
  return tokensByAddress;
}

const formatAllowanceAmount = (allowance: Eip155PermitAllowance, token: Token | undefined): string =>
  token ? formatBaseUnits(allowance.amount, token.decimals) : allowance.amount;

export function PermitApproval({
  approval,
  typedData,
  permit,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155SignApprovalRecord;
  typedData: Eip155TypedData;
  permit: Eip155Permit;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t, i18n } = useTranslation(["approvals", "common"]);
  const { data: network } = useNetwork(permit.chainRef ?? "");
  const [rawOpen, setRawOpen] = useState(false);
  const [spenderTrusted, setSpenderTrusted] = useState(false);

  const tokensByAddress = usePermitTokens(permit);
  const addressTypeQuery = useAddressType(
    permit.chainRef ? { namespace: "eip155", chainRef: permit.chainRef, address: permit.spenderAddress } : undefined,
  );

  const approveMutation = useWalletMutation({
    mutationFn: () =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "sign",
      }),
  });

  const spenderStatus = getSpenderStatus(Boolean(permit.chainRef), addressTypeQuery);

  const transferScope = (() => {
    if (permit.allowances.length > 1) return t("approvalPermitBatchAmount");
    const singleAllowance = permit.allowances[0];
    const token = tokensByAddress.get(singleAllowance.tokenAddress);
    const symbol = token?.symbol ?? formatShortHex(singleAllowance.displayTokenAddress);
    return singleAllowance.isUnlimited
      ? t("approvalPermitAllAmount", { symbol })
      : t("approvalPermitUpToAmount", { amount: formatAllowanceAmount(singleAllowance, token), symbol });
  })();

  const spenderAlert = getSpenderAlert(spenderStatus, transferScope, "permit", t);

  const expirationLabel = (() => {
    if (permit.expiresAtSeconds === null) return t("approvalNoExpiration");
    const expiresAtMs = permit.expiresAtSeconds * 1000;
    const remainingDays = getRemainingDays(expiresAtMs);
    if (remainingDays >= 1) {
      return t("approvalExpiresInDays", {
        days: remainingDays,
        date: formatShortDate(expiresAtMs, i18n.language),
      });
    }
    return t("approvalExpiresAt", {
      date: formatShortDateTime(expiresAtMs, i18n.language),
    });
  })();

  const busy = rejecting || approveMutation.isPending;
  const approveDisabled =
    busy || spenderStatus === "checking" || (spenderStatus === "personalWallet" && !spenderTrusted);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
        <TokenApprovalCard spenderAddress={permit.displaySpender} spenderLabel={spenderAlert?.label}>
          <div className="flex flex-col gap-3">
            {permit.allowances.map((allowance, index) => {
              const token = tokensByAddress.get(allowance.tokenAddress);
              const symbol = token?.symbol ?? formatShortHex(allowance.displayTokenAddress);
              const headline = allowance.isUnlimited
                ? t("approvalPermitUnlimited", { symbol })
                : `${formatAllowanceAmount(allowance, token)} ${symbol}`;

              return (
                <AllowanceSummaryRow
                  // biome-ignore lint/suspicious/noArrayIndexKey: PermitBatch allowances can repeat the same token and amount
                  key={`${index}-${allowance.tokenAddress}-${allowance.amount}`}
                  avatarSymbol={token?.symbol ?? "?"}
                  headline={headline}
                  caption={t("approvalPermitLimitCaption")}
                />
              );
            })}
          </div>
        </TokenApprovalCard>

        {spenderAlert && <InlineStatus tone="warning">{spenderAlert.warning}</InlineStatus>}

        <DetailCard>
          <DetailRow label={t("approvalExpiration")}>
            <span className="tabular-nums">{expirationLabel}</span>
          </DetailRow>
          <DetailRow label={t("common:network")}>
            {permit.chainRef === undefined ? (
              <span>{t("approvalAnyNetwork")}</span>
            ) : (
              network && <NetworkLabel network={network} />
            )}
          </DetailRow>
          <AccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>

        {spenderStatus !== "personalWallet" && (
          <p className="px-1 text-xs leading-relaxed font-medium text-muted-foreground">
            {permit.expiresAtSeconds !== null
              ? t("approvalPermitNote", { scope: transferScope })
              : t("approvalPermitNoteNoExpiration", { scope: transferScope })}
          </p>
        )}

        <div className="px-1">
          <button
            type="button"
            onClick={() => setRawOpen(true)}
            className="cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t("approvalViewRawData")}
          </button>
        </div>
      </div>

      <footer className="flex shrink-0 flex-col gap-3 border-t border-border/60 px-4 py-3.5">
        {spenderStatus === "personalWallet" && (
          <TrustSpenderCheckbox checked={spenderTrusted} disabled={busy} onCheckedChange={setSpenderTrusted} />
        )}

        <div className="flex gap-2.5">
          <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
            {t("reject")}
          </Button>
          <Button
            type="button"
            onClick={() => approveMutation.mutate()}
            disabled={approveDisabled}
            loading={approveMutation.isPending}
            className="flex-1"
          >
            {t("approvalApproveAction")}
          </Button>
        </div>
      </footer>

      <RawDataSheet
        open={rawOpen}
        onOpenChange={setRawOpen}
        title={t("approvalRawDataTitle")}
        content={JSON.stringify(typedData, null, 2)}
      />
    </div>
  );
}
