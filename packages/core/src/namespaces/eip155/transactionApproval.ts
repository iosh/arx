import type { Address } from "ox/Address";
import type { ChainRef } from "../../networks/chainRef.js";
import type * as Eip155 from "./transactions/types.js";

export type Eip155TransactionApprovalRequest = Readonly<{
  chainRef: ChainRef;
  from: Address;
  transaction: Eip155.TransactionRequest;
}>;
