import type { Eip155TransactionIntent, Eip155TransactionQuote, Network, Token } from "@arx/core/wallet";
import type { TFunction } from "i18next";
import type { ReactNode } from "react";

import {
  ContractInteractionCard,
  InteractingContractRow,
} from "@/ui/namespaces/eip155/transactions/ContractInteractionCard";
import { AllowanceSummaryRow, TokenApprovalCard } from "@/ui/namespaces/eip155/transactions/TokenApprovalCard";
import { TotalCostRow, TransferSummaryCard } from "@/ui/namespaces/eip155/transactions/TransferSummaryCard";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";

import { getSpenderAlert, type SpenderAlert, type SpenderStatus } from "./spenderApproval";

export type TransactionPresentation = Readonly<{
  summaryCard: ReactNode;
  extraDetails?: ReactNode;
  spenderAlert: SpenderAlert | null;
  note: string | null;
  attachedValue: bigint;
}>;

export function buildTransactionPresentation({
  intent,
  network,
  token,
  feeQuote,
  targetIsContract,
  spenderStatus,
  busy,
  onEditLimit,
  t,
}: Readonly<{
  intent: Eip155TransactionIntent;
  network: Network | undefined;
  token: Token | undefined;
  feeQuote: Extract<Eip155TransactionQuote, { status: "ready" | "insufficient_balance" }>["fee"] | undefined;
  targetIsContract: boolean;
  spenderStatus: SpenderStatus | null;
  busy: boolean;
  onEditLimit: () => void;
  t: TFunction<readonly ["approvals", "transactions", "common"]>;
}>): TransactionPresentation {
  const feeSymbol = network?.nativeCurrency.symbol ?? "";
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  switch (intent.type) {
    case "erc20Approve": {
      const symbol = token?.symbol ?? formatShortHex(intent.displayTokenAddress);
      const formattedAmount = token ? formatBaseUnits(intent.amount, token.decimals) : intent.amount;
      const isRevoke = intent.amount === "0";
      const scope = intent.isUnlimited
        ? t("approvalPermitAllAmount", { symbol })
        : t("approvalPermitUpToAmount", { amount: formattedAmount, symbol });
      const spenderAlert = isRevoke ? null : getSpenderAlert(spenderStatus, scope, "approve", t);

      return {
        summaryCard: (
          <TokenApprovalCard spenderAddress={intent.displaySpender} spenderLabel={spenderAlert?.label}>
            <AllowanceSummaryRow
              avatarSymbol={token?.symbol ?? "?"}
              headline={intent.isUnlimited ? t("approvalPermitUnlimited", { symbol }) : `${formattedAmount} ${symbol}`}
              caption={t("approvalPermitLimitCaption")}
              action={
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEditLimit}
                  className="shrink-0 cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline disabled:opacity-50"
                >
                  {t("edit", { ns: "common" })}
                </button>
              }
            />
          </TokenApprovalCard>
        ),
        spenderAlert,
        note: !isRevoke && spenderStatus !== "personalWallet" ? t("approvalTokenApproveNote", { scope }) : null,
        attachedValue: 0n,
      };
    }

    case "nftSetApprovalForAll": {
      const spenderAlert = getSpenderAlert(spenderStatus, t("approvalNftAllScope"), "approve", t);

      return {
        summaryCard: (
          <TokenApprovalCard
            contractAddress={intent.displayCollectionAddress}
            spenderAddress={intent.displayOperator}
            spenderLabel={spenderAlert?.label}
          >
            <div>
              <p className="text-[17px] leading-snug font-semibold text-foreground">
                {intent.approved ? t("approvalNftGrantAllTitle") : t("approvalNftRevokeAllTitle")}
              </p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {intent.approved ? t("approvalNftGrantAllCaption") : t("approvalNftRevokeAllCaption")}
              </p>
            </div>
          </TokenApprovalCard>
        ),
        spenderAlert,
        note: intent.approved && spenderStatus !== "personalWallet" ? t("approvalNftApproveNote") : null,
        attachedValue: 0n,
      };
    }

    case "erc20Transfer": {
      const symbol = token?.symbol ?? formatShortHex(intent.displayTokenAddress);
      const amountText = `${token ? formatBaseUnits(intent.amount, token.decimals) : intent.amount} ${symbol}`.trim();

      return {
        summaryCard: (
          <TransferSummaryCard namespace="eip155" amountText={amountText} displayRecipient={intent.displayTo} />
        ),
        extraDetails: feeQuote && (
          <TotalCostRow
            assetAmountText={amountText}
            feeEstimated={feeQuote.selected.estimatedFee}
            feeSymbol={feeSymbol}
            feeDecimals={feeDecimals}
          />
        ),
        spenderAlert: null,
        note: null,
        attachedValue: 0n,
      };
    }

    case "nativeTransfer":
      if (!targetIsContract) {
        const amountText = `${formatBaseUnits(intent.value, feeDecimals)} ${feeSymbol}`.trim();
        const nativeTotalAmount = feeQuote
          ? (BigInt(intent.value) + BigInt(feeQuote.selected.estimatedFee)).toString()
          : undefined;

        return {
          summaryCard: (
            <TransferSummaryCard namespace="eip155" amountText={amountText} displayRecipient={intent.displayTo} />
          ),
          extraDetails: feeQuote && (
            <TotalCostRow
              nativeTotalAmount={nativeTotalAmount}
              feeEstimated={feeQuote.selected.estimatedFee}
              feeSymbol={feeSymbol}
              feeDecimals={feeDecimals}
            />
          ),
          spenderAlert: null,
          note: null,
          attachedValue: BigInt(intent.value),
        };
      }
      return {
        summaryCard: (
          <ContractInteractionCard
            isDeployment={false}
            attachedValue={BigInt(intent.value)}
            feeSymbol={feeSymbol}
            feeDecimals={feeDecimals}
          />
        ),
        extraDetails: <InteractingContractRow displayAddress={intent.displayTo} />,
        spenderAlert: null,
        note: null,
        attachedValue: BigInt(intent.value),
      };

    case "contractCall":
    case "contractDeployment": {
      const attachedValue = BigInt(intent.value);
      const isDeployment = intent.type === "contractDeployment";

      return {
        summaryCard: (
          <ContractInteractionCard
            isDeployment={isDeployment}
            attachedValue={attachedValue}
            feeSymbol={feeSymbol}
            feeDecimals={feeDecimals}
            methodSelector={intent.type === "contractCall" ? (intent.selector ?? undefined) : undefined}
          />
        ),
        extraDetails: <InteractingContractRow displayAddress={isDeployment ? null : intent.displayTo} />,
        spenderAlert: null,
        note: null,
        attachedValue,
      };
    }
  }
}
