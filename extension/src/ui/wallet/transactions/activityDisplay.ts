import { formatDisplayAddress, type Network, type Transaction } from "@arx/core/wallet";
import type { TFunction } from "i18next";

import { formatBaseUnits } from "@/ui/utils/units";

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

export function getActivityTitle(tx: Transaction, network: Network | undefined, t: TFunction<"wallet">): string {
  if (tx.transfer) return t("sendAssetTitle", { symbol: tx.transfer.symbol });
  if (tx.initiator.type === "dapp") return t("dappTransaction");

  const symbol = network?.nativeCurrency.symbol;
  return symbol ? t("sendAssetTitle", { symbol }) : t("activityDetail");
}

export function getActivityAmount(tx: Transaction, network: Network | undefined): string | null {
  const prefix = isDeductedStatus(tx.state.status) ? "−" : "";

  if (tx.transfer) {
    return `${prefix}${formatBaseUnits(tx.transfer.amount, tx.transfer.decimals)} ${tx.transfer.symbol}`;
  }

  const value = BigInt(tx.transaction.value);
  if (tx.initiator.type === "dapp" && value === 0n) return null;

  const symbol = network?.nativeCurrency.symbol ?? "";
  const decimals = network?.nativeCurrency.decimals ?? 18;
  return `${prefix}${formatBaseUnits(value.toString(), decimals)}${symbol ? ` ${symbol}` : ""}`;
}

export function getActivityRecipient(tx: Transaction): string | null {
  const rawRecipient = tx.transfer?.to ?? tx.transaction.to;
  return rawRecipient ? formatDisplayAddress({ namespace: tx.namespace, address: rawRecipient }) : null;
}
