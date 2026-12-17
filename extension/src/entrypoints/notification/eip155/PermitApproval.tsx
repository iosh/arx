import type { Approval, Eip155Permit, Eip155PermitAllowance, Eip155TypedData, Token } from "@arx/core/wallet";
import { useQueries } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { DetailCard, DetailRow } from "@/ui/components/DetailCard";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { getNamespaceUi } from "@/ui/namespaces";
import { formatShortDate, formatShortDateTime, getRemainingDays } from "@/ui/utils/date";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { tokenPreviewQueryOptions, useTokens } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useAddressType } from "@/ui/wallet/networks/useAddressType";
import { useNetwork } from "@/ui/wallet/networks/useNetworks";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { ApprovalMessage } from "../ApprovalMessage";
import { RawDataSheet } from "../RawDataSheet";
import { SignerAccountRow } from "../SignerAccountRow";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;
type SpenderStatus = "checking" | "personalWallet" | "contract" | "unavailable";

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

const getSpenderStatus = (hasChainRef: boolean, query: ReturnType<typeof useAddressType>): SpenderStatus => {
  if (!hasChainRef || query.isError) return "unavailable";
  if (query.isPending) return "checking";
  return query.data.type === "contract" ? "contract" : "personalWallet";
};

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
  const { t, i18n } = useTranslation("wallet");
  const { data: network } = useNetwork(permit.chainRef ?? "");
  const [rawOpen, setRawOpen] = useState(false);
  const [spenderTrusted, setSpenderTrusted] = useState(false);
  const trustCheckboxId = useId();

  const { GroupedAddress } = getNamespaceUi(approval.namespace);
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

  const spenderAlert = (() => {
    switch (spenderStatus) {
      case "personalWallet":
        return {
          label: t("approvalSpenderPersonalWallet"),
          warning: t("approvalPermitPersonalWalletWarning", { scope: transferScope }),
        };
      case "contract":
        return {
          label: t("approvalSpenderUnknownContract"),
          warning: t("approvalPermitUnknownContractWarning", { scope: transferScope }),
        };
      case "unavailable":
        return {
          label: t("approvalSpenderUnknownAddress"),
          warning: t("approvalPermitInspectFailedWarning", { scope: transferScope }),
        };
      case "checking":
        return null;
    }
  })();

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
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        <section className="flex shrink-0 flex-col gap-4 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
          <div className="flex flex-col gap-3">
            {permit.allowances.map((allowance) => {
              const token = tokensByAddress.get(allowance.tokenAddress);
              const symbol = token?.symbol ?? formatShortHex(allowance.displayTokenAddress);
              const headline = allowance.isUnlimited
                ? t("approvalPermitUnlimited", { symbol })
                : `${formatAllowanceAmount(allowance, token)} ${symbol}`;

              return (
                <div key={`${allowance.tokenAddress}-${allowance.amount}`} className="flex items-center gap-3">
                  <AssetAvatar name={token?.symbol ?? "?"} className="size-10 text-[15px] font-bold" />
                  <div className="min-w-0 flex-1">
                    <p dir="ltr" className="text-[17px] leading-snug font-semibold text-foreground wrap-anywhere">
                      {headline}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                      {t("approvalPermitLimitCaption")}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-1.5 border-t border-border pt-3.5">
            <span className="text-xs font-medium text-muted-foreground">{t("approvalPermitSpender")}</span>
            {spenderAlert && <p className="text-[13px] font-semibold text-foreground">{spenderAlert.label}</p>}
            <div dir="ltr">
              <GroupedAddress address={permit.displaySpender} />
            </div>
          </div>
        </section>

        {spenderAlert && <ApprovalMessage tone="warning">{spenderAlert.warning}</ApprovalMessage>}

        <DetailCard>
          <DetailRow label={t("approvalExpiration")}>{expirationLabel}</DetailRow>
          <DetailRow label={t("network")}>
            {permit.chainRef === undefined ? (
              <span>{t("approvalAnyNetwork")}</span>
            ) : (
              network && <NetworkLabel network={network} />
            )}
          </DetailRow>
          <SignerAccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>

        {spenderStatus !== "personalWallet" && (
          <p className="px-1.5 text-xs leading-relaxed font-medium text-muted-foreground">
            {permit.expiresAtSeconds !== null
              ? t("approvalPermitNote", { scope: transferScope })
              : t("approvalPermitNoteNoExpiration", { scope: transferScope })}
          </p>
        )}

        <div className="px-1.5">
          <button
            type="button"
            onClick={() => setRawOpen(true)}
            className="cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t("approvalViewRawData")}
          </button>
        </div>
      </div>

      <footer className="flex shrink-0 flex-col gap-3 px-3.5 pt-2 pb-3.5">
        {spenderStatus === "personalWallet" && (
          <label
            htmlFor={trustCheckboxId}
            className="flex cursor-pointer items-center gap-2 px-1 text-[13px] font-medium text-foreground select-none"
          >
            <Checkbox
              id={trustCheckboxId}
              checked={spenderTrusted}
              disabled={busy}
              onCheckedChange={(checked) => setSpenderTrusted(checked === true)}
            />
            <span>{t("approvalTrustSpenderAcknowledge")}</span>
          </label>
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
            className="flex-1 aria-busy:opacity-70"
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
