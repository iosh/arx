import type { AccountId } from "../accounts/accountId.js";
import type { AssetId } from "../assets/assetId.js";
import type * as Eip155 from "../namespaces/eip155/transactions/types.js";
import type { ChainRef } from "../networks/chainRef.js";

export type TransactionId = string;

export type TransactionInitiator = Readonly<{ type: "wallet" }> | Readonly<{ type: "dapp"; origin: string }>;

export type TransactionReplacementType = "speed-up" | "cancel";

export type Transaction = Eip155.Transaction;

export type TransactionTransfer = Readonly<{
  assetId: AssetId;
  symbol: string;
  decimals: number;
  /** Unsigned base-unit integer encoded in decimal. */
  amount: string;
  /** Canonical recipient address. */
  to: string;
}>;

export type TransactionSubmission = Eip155.Submission;

export type TransactionSigningInput = Eip155.SigningInput;

export type SignedTransaction = Eip155.SignedTransaction;

export type TransactionBroadcastOutcome = Eip155.BroadcastOutcome;

export type TransactionStatus = Transaction["state"]["status"];

export type TransactionCursor = Readonly<{
  createdAt: number;
  transactionId: TransactionId;
}>;

export type TransactionQuery = Readonly<{
  accountId?: AccountId;
  chainRef?: ChainRef;
  assetId?: AssetId;
  statuses?: readonly TransactionStatus[];
  cursor?: TransactionCursor;
  limit: number;
}>;

export type TransactionPage = Readonly<{
  transactions: readonly Transaction[];
  nextCursor?: TransactionCursor;
}>;
