import type { AccountId } from "../accounts/accountId.js";
import type * as Eip155 from "../namespaces/eip155/transactions/types.js";
import type { ChainRef } from "../networks/chainRef.js";
import type { TransactionId, TransactionInitiator, TransactionReplacementType, TransactionTransfer } from "./types.js";

export type Eip155PrepareTransactionInput = Readonly<{
  namespace: "eip155";
  chainRef: ChainRef;
  accountId: AccountId;
  initiator: TransactionInitiator;
  transaction: Eip155.TransactionRequest;
}>;

export type PrepareTransactionInput = Eip155PrepareTransactionInput;

export type WalletPrepareTransactionInput = Omit<Eip155PrepareTransactionInput, "initiator">;

export type Eip155PreparedTransaction = Readonly<{
  namespace: "eip155";
  chainRef: ChainRef;
  accountId: AccountId;
  initiator: TransactionInitiator;
  transaction: Eip155.PreparedTransaction;
  transfer?: TransactionTransfer;
}> &
  (
    | Readonly<{ replacesTransactionId?: never; replacementType?: never }>
    | Readonly<{ replacesTransactionId: TransactionId; replacementType: TransactionReplacementType }>
  );

export type PreparedTransaction = Eip155PreparedTransaction;
