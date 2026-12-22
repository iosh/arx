import {
  type Eip155TransactionIntent,
  isNativeAssetId,
  type Network,
  parseEip155TransactionIntent,
  type Token,
  type Transaction,
} from "@arx/core/wallet";
import type { TFunction } from "i18next";

import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { getExplorerTxLink } from "@/ui/utils/url";
import {
  getActivityAmount,
  getActivityRecipient,
  getActivityTitle,
  isDeductedStatus,
} from "@/ui/wallet/transactions/activityDisplay";

export type DetailDisplayStatus =
  | "pending"
  | "speeding-up"
  | "cancelling"
  | "confirmed"
  | "cancelled"
  | "failed"
  | "dropped";

export type ActivityApprovalSummary = Readonly<{
  avatarSymbol?: string;
  headline: string;
  caption: string;
  spenderAddress: string;
}>;

export type ActivityContractTarget =
  | Readonly<{ kind: "deployment" }>
  | Readonly<{ kind: "contract"; displayAddress: string }>;

export type ActivityView = Readonly<{
  title: string;
  displayStatus: DetailDisplayStatus;
  sourceOrigin: string | null;
  approvalSummary: ActivityApprovalSummary | null;
  contractTarget: ActivityContractTarget | null;
  amountText: string | null;
  isDeducted: boolean;
  isActive: boolean;
  summaryNote: string | null;
  displayRecipient: string | null;
  failureReason: string | null;
  networkFeeText: string | null;
  totalCostText: string | null;
  timestamp: number;
  hash: string | null;
  explorerLink: Readonly<{ href: string; name: string }> | null;
}>;

function getDetailStatus(tx: Transaction): DetailDisplayStatus {
  if (tx.state.status === "pending") {
    return tx.pendingReplacement ?? "pending";
  }

  return tx.state.status;
}

function buildDappIntentDisplay(
  intent: Eip155TransactionIntent,
  token: Token | undefined,
  t: TFunction<readonly ["transactions", "approvals", "common"]>,
): Readonly<{
  approvalSummary: ActivityApprovalSummary | null;
  contractTarget: ActivityContractTarget | null;
  showRecipientAddress: boolean;
}> {
  switch (intent.type) {
    case "erc20Approve": {
      const symbol = token?.symbol ?? formatShortHex(intent.displayTokenAddress);
      const formattedAmount = token ? formatBaseUnits(intent.amount, token.decimals) : intent.amount;
      return {
        approvalSummary: {
          avatarSymbol: token?.symbol ?? "?",
          headline: intent.isUnlimited
            ? t("approvals:approvalPermitUnlimited", { symbol })
            : `${formattedAmount} ${symbol}`,
          caption: t("approvals:approvalPermitLimitCaption"),
          spenderAddress: intent.displaySpender,
        },
        contractTarget: null,
        showRecipientAddress: false,
      };
    }

    case "nftSetApprovalForAll":
      return {
        approvalSummary: {
          headline: intent.approved
            ? t("approvals:approvalNftGrantAllTitle")
            : t("approvals:approvalNftRevokeAllTitle"),
          caption: intent.approved
            ? t("approvals:approvalNftGrantAllCaption")
            : t("approvals:approvalNftRevokeAllCaption"),
          spenderAddress: intent.displayOperator,
        },
        contractTarget: { kind: "contract", displayAddress: intent.displayCollectionAddress },
        showRecipientAddress: false,
      };

    case "contractDeployment":
      return {
        approvalSummary: null,
        contractTarget: { kind: "deployment" },
        showRecipientAddress: false,
      };

    case "contractCall":
      return {
        approvalSummary: null,
        contractTarget: { kind: "contract", displayAddress: intent.displayTo },
        showRecipientAddress: false,
      };

    case "erc20Transfer":
    case "nativeTransfer":
      return {
        approvalSummary: null,
        contractTarget: null,
        showRecipientAddress: true,
      };
  }
}

export function buildActivityView(
  tx: Transaction,
  network: Network | undefined,
  token: Token | undefined,
  broadcastUnknown: boolean,
  t: TFunction<readonly ["transactions", "approvals", "common"]>,
): ActivityView {
  const displayStatus = getDetailStatus(tx);
  const isActive = tx.state.status === "pending";
  const isDeducted = isDeductedStatus(tx.state.status);

  const isDapp = tx.initiator.type === "dapp";
  const sourceOrigin = isDapp ? tx.initiator.origin : null;
  const dappDisplay =
    isDapp && !tx.transfer
      ? buildDappIntentDisplay(parseEip155TransactionIntent(tx.transaction), token, t)
      : { approvalSummary: null, contractTarget: null, showRecipientAddress: true };

  const symbol = tx.transfer?.symbol ?? network?.nativeCurrency.symbol ?? "";
  const decimals = tx.transfer?.decimals ?? network?.nativeCurrency.decimals ?? 18;
  const feeSymbol = network?.nativeCurrency.symbol ?? symbol;
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;

  const amountValue = tx.transfer ? tx.transfer.amount : BigInt(tx.transaction.value).toString();
  const base = {
    title: getActivityTitle(tx, network, t, token),
    displayStatus,
    sourceOrigin,
    approvalSummary: dappDisplay.approvalSummary,
    contractTarget: dappDisplay.contractTarget,
    amountText: dappDisplay.approvalSummary ? null : getActivityAmount(tx, network, token),
    isDeducted,
    isActive,
    displayRecipient: dappDisplay.showRecipientAddress ? getActivityRecipient(tx) : null,
    failureReason: null,
    networkFeeText: null,
    totalCostText: null,
    timestamp: tx.createdAt,
    hash: tx.hash,
    explorerLink: getExplorerTxLink(network, tx.hash),
  };

  switch (displayStatus) {
    case "pending":
    case "speeding-up":
    case "cancelling":
      return {
        ...base,
        summaryNote: broadcastUnknown ? t("broadcastUnknownNotice") : null,
        networkFeeText: t("waitingConfirmation"),
      };

    case "confirmed": {
      const feePaid = tx.state.status === "confirmed" ? tx.state.confirmation.feePaid : undefined;
      const isNativeTransfer = tx.transfer ? isNativeAssetId(tx.transfer.assetId) : !isDapp;
      return {
        ...base,
        summaryNote: null,
        networkFeeText: feePaid !== undefined ? `${formatBaseUnits(feePaid, feeDecimals)} ${feeSymbol}` : null,
        totalCostText:
          isNativeTransfer && feePaid !== undefined
            ? `${formatBaseUnits((BigInt(amountValue) + BigInt(feePaid)).toString(), decimals)} ${symbol}`
            : null,
      };
    }

    case "cancelled": {
      const feePaid = tx.state.status === "cancelled" ? tx.state.confirmation.feePaid : undefined;
      return {
        ...base,
        summaryNote: t("cancelledSummary"),
        networkFeeText: feePaid !== undefined ? `${formatBaseUnits(feePaid, feeDecimals)} ${feeSymbol}` : null,
      };
    }

    case "failed":
      if (tx.state.status === "failed" && tx.state.failure.type === "broadcast") {
        return {
          ...base,
          summaryNote: t("broadcastRejectedSummary"),
          failureReason: tx.state.failure.message.trim() || null,
          hash: null,
          explorerLink: null,
        };
      }
      return {
        ...base,
        summaryNote: t("executionFailedSummary"),
        networkFeeText:
          tx.state.status === "failed" &&
          tx.state.failure.type === "execution" &&
          tx.state.failure.inclusion.feePaid !== undefined
            ? `${formatBaseUnits(tx.state.failure.inclusion.feePaid, feeDecimals)} ${feeSymbol}`
            : null,
      };

    case "dropped":
      return {
        ...base,
        summaryNote: t("droppedSummary"),
      };
  }
}
