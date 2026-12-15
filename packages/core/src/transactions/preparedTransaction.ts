import type { AccountId } from "../accounts/accountId.js";
import type {
  Eip155PrepareTransactionInput,
  Eip155TransactionQuote,
} from "../namespaces/eip155/transactions/prepareTransaction.js";
import type * as Eip155 from "../namespaces/eip155/transactions/types.js";
import type { ChainRef } from "../networks/chainRef.js";
import type { TransactionId, TransactionInitiator, TransactionReplacementType, TransactionTransfer } from "./types.js";

export type PrepareTransactionInput = Eip155PrepareTransactionInput;

export type TransactionQuote = Eip155TransactionQuote;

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
