import type { TransactionId, TransactionReplacementState, TransactionReplacementType } from "./types.js";

type ReplacementNode = Readonly<{
  transactionId: TransactionId;
  rootTransactionId?: TransactionId;
  replacesTransactionId?: TransactionId;
  replacementType?: TransactionReplacementType;
}>;

export const getRootTransactionId = (tx: Pick<ReplacementNode, "transactionId" | "rootTransactionId">): TransactionId =>
  tx.rootTransactionId ?? tx.transactionId;

export const collectChainForRoot = <T extends Pick<ReplacementNode, "transactionId" | "rootTransactionId">>(
  rootId: TransactionId,
  candidates: readonly T[],
): T[] => candidates.filter((tx) => getRootTransactionId(tx) === rootId);

/** Locate the leaf transaction in a replacement chain by topology rather than timestamps. */
export const findChainTip = <T extends Pick<ReplacementNode, "transactionId" | "replacesTransactionId">>(
  chain: readonly T[],
): T | undefined => {
  if (chain.length <= 1) return chain[0];

  const replacedIds = new Set<TransactionId>();
  for (const tx of chain) {
    if (tx.replacesTransactionId !== undefined) replacedIds.add(tx.replacesTransactionId);
  }

  const tips = chain.filter((tx) => !replacedIds.has(tx.transactionId));
  return tips.at(-1) ?? chain.at(-1);
};

export const getReplacementState = (
  rootId: TransactionId,
  latest: Pick<ReplacementNode, "transactionId" | "replacementType">,
): TransactionReplacementState => {
  if (latest.transactionId === rootId) return "none";
  return latest.replacementType === "cancel" ? "cancelling" : "speeding-up";
};
