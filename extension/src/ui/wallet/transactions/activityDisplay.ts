import {
  formatDisplayAddress,
  type Network,
  parseEip155TransactionIntent,
  type Token,
  type Transaction,
} from "@arx/core/wallet";

import { formatBaseUnits } from "@/ui/utils/units";

type ActivityTitleT = (
  key:
    | "sendAssetTitle"
    | "dappTransaction"
    | "approveAssetTitle"
    | "approveTokenTitle"
    | "approveCollectionTitle"
    | "revokeCollectionTitle"
    | "activityDetail",
  options: { ns: "transactions"; symbol?: string },
) => string;

export function formatOriginHost(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

export function isDeductedStatus(status: Transaction["state"]["status"]): boolean {
  return status === "pending" || status === "confirmed";
}

export function findTransactionToken(tx: Transaction, tokens: readonly Token[] | undefined): Token | undefined {
  if (!tokens || tx.initiator.type !== "dapp") return undefined;
  const intent = parseEip155TransactionIntent(tx.transaction);
  if (intent.type !== "erc20Approve" && intent.type !== "erc20Transfer") return undefined;
  return tokens.find((token) => token.chainRef === tx.chainRef && token.address === intent.tokenAddress);
}

export function getActivityTitle(
  tx: Transaction,
  network: Network | undefined,
  t: ActivityTitleT,
  token?: Token,
): string {
  if (tx.transfer) return t("sendAssetTitle", { ns: "transactions", symbol: tx.transfer.symbol });
  if (tx.initiator.type === "dapp") {
    const intent = parseEip155TransactionIntent(tx.transaction);
    if (intent.type === "erc20Transfer") {
      return token
        ? t("sendAssetTitle", { ns: "transactions", symbol: token.symbol })
        : t("dappTransaction", { ns: "transactions" });
    }
    if (intent.type === "erc20Approve") {
      return token
        ? t("approveAssetTitle", { ns: "transactions", symbol: token.symbol })
        : t("approveTokenTitle", { ns: "transactions" });
    }
    if (intent.type === "nftSetApprovalForAll") {
      return intent.approved
        ? t("approveCollectionTitle", { ns: "transactions" })
        : t("revokeCollectionTitle", { ns: "transactions" });
    }
    return t("dappTransaction", { ns: "transactions" });
  }

  const symbol = network?.nativeCurrency.symbol;
  return symbol ? t("sendAssetTitle", { ns: "transactions", symbol }) : t("activityDetail", { ns: "transactions" });
}

export function getActivityAmount(tx: Transaction, network: Network | undefined, token?: Token): string | null {
  const prefix = isDeductedStatus(tx.state.status) ? "−" : "";

  if (tx.transfer) {
    return `${prefix}${formatBaseUnits(tx.transfer.amount, tx.transfer.decimals)} ${tx.transfer.symbol}`;
  }

  if (tx.initiator.type === "dapp") {
    const intent = parseEip155TransactionIntent(tx.transaction);
    if (intent.type === "erc20Transfer" && token) {
      return `${prefix}${formatBaseUnits(intent.amount, token.decimals)} ${token.symbol}`;
    }
  }

  const value = BigInt(tx.transaction.value);
  if (tx.initiator.type === "dapp" && value === 0n) return null;

  const symbol = network?.nativeCurrency.symbol ?? "";
  const decimals = network?.nativeCurrency.decimals ?? 18;
  return `${prefix}${formatBaseUnits(value.toString(), decimals)}${symbol ? ` ${symbol}` : ""}`;
}

export function getActivityRecipient(tx: Transaction): string | null {
  if (tx.transfer) return formatDisplayAddress({ namespace: tx.namespace, address: tx.transfer.to });
  if (tx.initiator.type === "dapp") {
    const intent = parseEip155TransactionIntent(tx.transaction);
    if (intent.type === "erc20Transfer") return intent.displayTo;
  }
  const rawRecipient = tx.transaction.to;
  return rawRecipient ? formatDisplayAddress({ namespace: tx.namespace, address: rawRecipient }) : null;
}
