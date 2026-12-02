import type { AccountId } from "../accounts/accountId.js";
import type { Eip155SignRequest } from "../namespaces/eip155/signingRequest.js";
import type { CustomNetworkInput, Network } from "../networks/types.js";
import type { AccountAccessRequest, AccountSelection } from "../permissions/Permissions.js";
import type { DappScope } from "../permissions/scope.js";
import type { PreparedTransaction } from "../transactions/preparedTransaction.js";

export type ApprovalId = string;

export type ApprovalRequestWithInput = DappScope & Readonly<{ type: "accountAccess"; request: AccountAccessRequest }>;
export type ApprovalInput = AccountSelection;

export type ConfirmationRequest = DappScope &
  (
    | Readonly<{ type: "sign"; namespace: "eip155"; accountId: AccountId; request: Eip155SignRequest }>
    | Readonly<{
        type: "sendTransaction";
        namespace: PreparedTransaction["namespace"];
        accountId: AccountId;
        request: PreparedTransaction;
      }>
    | Readonly<{ type: "switchNetwork"; request: Readonly<{ currentNetwork: Network; targetNetwork: Network }> }>
    /** Approval installs the network and selects it for the requesting origin. */
    | Readonly<{ type: "addNetwork"; request: CustomNetworkInput }>
  );

export type ApprovalRequest = ConfirmationRequest | ApprovalRequestWithInput;

export type Approval = ApprovalRequest & Readonly<{ approvalId: ApprovalId; createdAt: number }>;

export type ApproveInput = Readonly<{ approvalId: ApprovalId }> &
  (Readonly<{ type: ConfirmationRequest["type"] }> | Readonly<{ type: "accountAccess"; input: ApprovalInput }>);

export type ApprovalsChanged = Readonly<{
  type: "approvalsChanged";
  approvalIds: readonly ApprovalId[];
}>;
