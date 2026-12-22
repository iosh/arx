import {
  type Approval,
  type Eip155TransactionIntent,
  type Eip155TransactionQuote,
  encodeErc20ApproveData,
  formatDisplayAddress,
  type Network,
  parseEip155TransactionIntent,
} from "@arx/core/wallet";
import type { TFunction } from "i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { formatBaseUnits } from "@/ui/utils/units";

export type Eip155TransactionApprovalRecord = Extract<Approval, { type: "sendTransaction"; namespace: "eip155" }>;

export function applyApproveAmountOverride(
  requestTransaction: Eip155TransactionApprovalRecord["request"]["transaction"],
  amountOverride: string | null,
) {
  const initialIntent = parseEip155TransactionIntent(requestTransaction);
  const transaction =
    initialIntent.type === "erc20Approve" && amountOverride !== null
      ? {
          ...requestTransaction,
          data: encodeErc20ApproveData({ spender: initialIntent.spender, amount: amountOverride }),
          // Re-estimate gas when user edits the approve amount rather than trusting dapp's prior gas hint.
          gas: undefined,
        }
      : requestTransaction;

  return { transaction, intent: parseEip155TransactionIntent(transaction) };
}

export function isGrantTransactionApproval(intent: Eip155TransactionIntent): boolean {
  return (
    (intent.type === "erc20Approve" && intent.amount !== "0") ||
    (intent.type === "nftSetApprovalForAll" && intent.approved)
  );
}

export function getAddressToInspect(intent: Eip155TransactionIntent): string | undefined {
  switch (intent.type) {
    case "erc20Approve":
      return intent.spender;
    case "nftSetApprovalForAll":
      return intent.approved ? intent.operator : undefined;
    case "nativeTransfer":
      return intent.to;
    default:
      return undefined;
  }
}

export function getInsufficientBalanceMessage({
  quote,
  isQuoting,
  network,
  attachedValue,
  t,
}: Readonly<{
  quote: Eip155TransactionQuote | undefined;
  isQuoting: boolean;
  network: Network | undefined;
  attachedValue: bigint;
  t: TFunction<readonly ["approvals", "transactions", "common"]>;
}>): string | null {
  if (quote?.status !== "insufficient_balance" || isQuoting || !network) return null;

  const { symbol, decimals } = network.nativeCurrency;
  return attachedValue > 0n
    ? t("approvalInsufficientNativeBalance", {
        network: getNetworkLabel(network),
        symbol,
        amount: formatBaseUnits(quote.shortfall.required, decimals),
      })
    : t("transactions:insufficientNativeFeeBalanceWithRequired", {
        network: getNetworkLabel(network),
        symbol,
        amount: formatBaseUnits(quote.fee.selected.feeReserve, decimals),
      });
}

export function formatRawTransactionPayload(
  approval: Eip155TransactionApprovalRecord,
  transaction: Eip155TransactionApprovalRecord["request"]["transaction"],
): string {
  const data = transaction.data ?? "0x";
  const selector = data.length >= 10 ? data.slice(0, 10) : undefined;
  return JSON.stringify(
    {
      from: formatDisplayAddress({ namespace: approval.namespace, address: approval.request.from }),
      to: transaction.to ? formatDisplayAddress({ namespace: approval.namespace, address: transaction.to }) : null,
      value: transaction.value ?? "0x0",
      ...(selector ? { methodSelector: selector } : {}),
      data,
    },
    null,
    2,
  );
}
