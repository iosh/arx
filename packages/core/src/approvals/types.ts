import type { AccountId } from "../accounts/accountId.js";
import type { Token } from "../assets/types.js";
import type { Eip155SignRequest } from "../namespaces/eip155/signingRequest.js";
import type { Eip155TransactionApprovalRequest } from "../namespaces/eip155/transactionApproval.js";
import type * as Eip155 from "../namespaces/eip155/transactions/types.js";
import type { CustomNetworkInput } from "../networks/types.js";
import type { AccountAccessRequest, AccountSelection } from "../permissions/Permissions.js";
import type { DappScope } from "../permissions/scope.js";

export type ApprovalId = string;

export type AccountAccessApprovalRequest = DappScope &
  Readonly<{ type: "accountAccess"; request: AccountAccessRequest }>;

export type SendTransactionApprovalRequest = DappScope &
  Readonly<{
    type: "sendTransaction";
    namespace: "eip155";
    accountId: AccountId;
    request: Eip155TransactionApprovalRequest;
  }>;

export type ApprovalRequestWithInput = AccountAccessApprovalRequest | SendTransactionApprovalRequest;
export type ApprovalInput = AccountSelection | Eip155.PreparedTransaction;

export type ConfirmationRequest = DappScope &
  (
    | Readonly<{ type: "sign"; namespace: "eip155"; accountId: AccountId; request: Eip155SignRequest }>
    /** Approval installs the network and selects it for the requesting origin. */
    | Readonly<{ type: "addNetwork"; request: CustomNetworkInput }>
    | Readonly<{ type: "addToken"; request: Token }>
  );

export type ApprovalRequest = ConfirmationRequest | ApprovalRequestWithInput;

export type ApprovalResult<TRequest extends ApprovalRequest> = TRequest extends AccountAccessApprovalRequest
  ? AccountSelection
  : TRequest extends SendTransactionApprovalRequest
    ? Eip155.PreparedTransaction
    : undefined;

export type Approval = ApprovalRequest & Readonly<{ approvalId: ApprovalId; createdAt: number }>;

export type ApproveInput = Readonly<{ approvalId: ApprovalId }> &
  (
    | Readonly<{ type: ConfirmationRequest["type"] }>
    | Readonly<{ type: "accountAccess"; input: AccountSelection }>
    | Readonly<{ type: "sendTransaction"; input: Eip155.PreparedTransaction }>
  );

export type ApprovalsChanged = Readonly<{
  type: "approvalsChanged";
  approvalIds: readonly ApprovalId[];
}>;
