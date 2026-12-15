import type { Accounts } from "../accounts/Accounts.js";
import type { Approvals } from "../approvals/Approvals.js";
import type {
  Approval,
  ApprovalResult,
  ConfirmationRequest,
  SendTransactionApprovalRequest,
} from "../approvals/types.js";
import type { DappConnections } from "../dappConnections/DappConnections.js";
import { RpcUserRejectedRequestError } from "../dappConnections/errors.js";
import type { PersistenceWriter } from "../persistence/corePersistence.js";
import type { CoreMutationQueue } from "../persistence/mutationQueue.js";
import { commitUpdates } from "../persistence/preparedUpdate.js";
import type { CoreTime } from "../time.js";
import type { WalletStatusReader } from "../wallet/Wallet.js";
import { assertWalletUnlocked } from "../wallet/walletStatus.js";
import { PermissionAccountAccessUnavailableError, PermissionRequestPendingError } from "./errors.js";
import type { Permission, Permissions, PermissionsReader } from "./Permissions.js";
import { type DappScope, dappScopeKey } from "./scope.js";

export type PermissionsApi = PermissionsReader &
  Readonly<{
    setAccounts(permission: Permission): Promise<void>;
    revoke(scope: DappScope): Promise<void>;
    disconnectOrigin(input: Readonly<{ origin: string }>): Promise<void>;
    disconnectAll(): Promise<void>;
  }>;

export type UnlockRequest = DappScope & Readonly<{ createdAt: number }>;

export type UnlockRequestsChanged = Readonly<{ type: "unlockRequestsChanged" }>;

export type DappApprovalRequest = ConfirmationRequest | SendTransactionApprovalRequest;

export type DappAuthorization = Readonly<{
  permissions: PermissionsApi;
  requestApproval<TRequest extends DappApprovalRequest>(request: TRequest): Promise<ApprovalResult<TRequest>>;
  requestAccounts(scope: DappScope): Promise<readonly string[]>;
  requestAccountPermission(scope: DappScope): Promise<readonly string[]>;
  closeConnection(scope: DappScope): void;
  listUnlockRequests(): readonly UnlockRequest[];
  rejectUnlockRequest(scope: DappScope): void;
  rejectAll(): void;
  onWalletUnlocked(): void;
}>;

export type CreateDappAuthorizationOptions = Readonly<{
  time: Pick<CoreTime, "now">;
  publishUnlockRequestsChanged(change: UnlockRequestsChanged): void;
  mutations: CoreMutationQueue;
  wallet: WalletStatusReader;
  accounts: Pick<Accounts, "listSelectableAddresses">;
  permissions: Pick<
    Permissions,
    | "get"
    | "list"
    | "listByOrigin"
    | "prepareSetAccounts"
    | "prepareRevoke"
    | "prepareRevokeOrigin"
    | "prepareRevokeAll"
  >;
  dappConnections: Pick<
    DappConnections,
    "getConnectionState" | "requireOpenConnection" | "refreshAccountsForOpenConnections" | "closeConnection"
  >;
  approvals: Pick<Approvals, "request" | "list" | "cancel" | "rejectAll">;
}>;

type PendingAccountRequest = {
  scope: DappScope;
  waitingForUnlock: { createdAt: number; resume(): void; cancel(): void } | null;
};

export const createDappAuthorization = (options: CreateDappAuthorizationOptions): DappAuthorization => {
  const pendingAccountRequests = new Map<string, PendingAccountRequest>();

  const commitAccountPermission = async (
    commit: PersistenceWriter["commit"],
    permission: Permission,
  ): Promise<void> => {
    assertWalletUnlocked(options.wallet.getStatus());
    const update = options.permissions.prepareSetAccounts(permission);
    await commitUpdates(commit, [update]);
    if (update) options.dappConnections.refreshAccountsForOpenConnections();
  };

  const runAccountRequest = async (
    scope: DappScope,
    execute: (request: PendingAccountRequest) => Promise<void>,
  ): Promise<readonly string[]> => {
    if (options.wallet.getStatus() === "uninitialized") {
      throw new PermissionAccountAccessUnavailableError(scope.namespace);
    }
    options.dappConnections.requireOpenConnection(scope);

    const key = dappScopeKey(scope);
    if (pendingAccountRequests.has(key)) throw new PermissionRequestPendingError();

    const request: PendingAccountRequest = { scope, waitingForUnlock: null };
    pendingAccountRequests.set(key, request);
    try {
      await execute(request);
      return options.dappConnections.getConnectionState(scope).accounts;
    } finally {
      if (pendingAccountRequests.get(key) === request) pendingAccountRequests.delete(key);
    }
  };

  const requestAccountPermission = (scope: DappScope) =>
    runAccountRequest(scope, async (request) => {
      const { chainRef } = options.dappConnections.getConnectionState(scope);
      const [first, ...rest] = options.accounts.listSelectableAddresses(chainRef);
      if (!first) throw new PermissionAccountAccessUnavailableError(scope.namespace);
      const { accountIds } = await options.approvals.request({
        type: "accountAccess",
        ...scope,
        request: { selectableAccounts: [first, ...rest] },
      });
      await options.mutations.run((commit) => {
        // A revoke or disconnect may have committed while this grant was queued.
        if (pendingAccountRequests.get(dappScopeKey(scope)) !== request) throw new RpcUserRejectedRequestError();
        return commitAccountPermission(commit, { ...scope, accountIds });
      });
    });

  const waitForUnlock = (request: PendingAccountRequest) =>
    new Promise<void>((resolve, reject) => {
      request.waitingForUnlock = {
        createdAt: options.time.now(),
        resume: resolve,
        cancel: () => reject(new RpcUserRejectedRequestError({ message: "Account request cancelled." })),
      };
      options.publishUnlockRequestsChanged({ type: "unlockRequestsChanged" });
    });

  const requestAccounts = async (scope: DappScope) => {
    if (!options.permissions.get(scope)) return requestAccountPermission(scope);

    const { accounts } = options.dappConnections.getConnectionState(scope);
    if (accounts.length > 0) return accounts;
    return runAccountRequest(scope, waitForUnlock);
  };

  const approvalsForScope = (scope: DappScope) =>
    options.approvals
      .list()
      .filter((approval) => approval.origin === scope.origin && approval.namespace === scope.namespace);

  const cancelRequests = (approvals: readonly Approval[], accountRequests: readonly PendingAccountRequest[]): void => {
    for (const request of accountRequests) {
      pendingAccountRequests.delete(dappScopeKey(request.scope));
      request.waitingForUnlock?.cancel();
    }
    options.approvals.cancel(approvals.map(({ approvalId }) => approvalId));
    if (accountRequests.some((request) => request.waitingForUnlock)) {
      options.publishUnlockRequestsChanged({ type: "unlockRequestsChanged" });
    }
  };

  const revoke = async (scope: DappScope): Promise<void> => {
    await options.mutations.run(async (commit) => {
      const permissionUpdate = options.permissions.prepareRevoke(scope);
      await commitUpdates(commit, [permissionUpdate]);
      if (permissionUpdate) options.dappConnections.refreshAccountsForOpenConnections();

      const approvals = approvalsForScope(scope).filter(
        (approval) => approval.type === "accountAccess" || "accountId" in approval,
      );
      const request = pendingAccountRequests.get(dappScopeKey(scope));
      cancelRequests(approvals, request ? [request] : []);
    });
  };

  const disconnectOrigin = async ({ origin }: Readonly<{ origin: string }>): Promise<void> => {
    await options.mutations.run(async (commit) => {
      const permissionUpdate = options.permissions.prepareRevokeOrigin(origin);
      await commitUpdates(commit, [permissionUpdate]);
      if (permissionUpdate) options.dappConnections.refreshAccountsForOpenConnections();
      cancelRequests(
        options.approvals.list().filter((approval) => approval.origin === origin),
        [...pendingAccountRequests.values()].filter((request) => request.scope.origin === origin),
      );
    });
  };

  const disconnectAll = async (): Promise<void> => {
    await options.mutations.run(async (commit) => {
      const permissionUpdate = options.permissions.prepareRevokeAll();
      await commitUpdates(commit, [permissionUpdate]);
      if (permissionUpdate) options.dappConnections.refreshAccountsForOpenConnections();
      cancelRequests(options.approvals.list(), [...pendingAccountRequests.values()]);
    });
  };

  const requestApproval = <TRequest extends DappApprovalRequest>(
    request: TRequest,
  ): Promise<ApprovalResult<TRequest>> => {
    options.dappConnections.requireOpenConnection(request);
    return options.approvals.request(request);
  };

  const rejectUnlockRequest = (scope: DappScope): void => {
    const key = dappScopeKey(scope);
    const request = pendingAccountRequests.get(key);
    if (!request?.waitingForUnlock) return;
    pendingAccountRequests.delete(key);
    const { cancel } = request.waitingForUnlock;
    request.waitingForUnlock = null;
    cancel();
    options.publishUnlockRequestsChanged({ type: "unlockRequestsChanged" });
  };

  const rejectAll = (): void => {
    let rejectedUnlock = false;
    for (const [key, request] of [...pendingAccountRequests.entries()]) {
      if (!request.waitingForUnlock) continue;
      pendingAccountRequests.delete(key);
      const { cancel } = request.waitingForUnlock;
      request.waitingForUnlock = null;
      cancel();
      rejectedUnlock = true;
    }
    options.approvals.rejectAll();
    if (rejectedUnlock) options.publishUnlockRequestsChanged({ type: "unlockRequestsChanged" });
  };

  return {
    permissions: {
      get: (scope) => options.permissions.get(scope),
      list: () => options.permissions.list(),
      listByOrigin: (origin) => options.permissions.listByOrigin(origin),
      setAccounts(permission) {
        return options.mutations.run((commit) => commitAccountPermission(commit, permission));
      },
      revoke,
      disconnectOrigin,
      disconnectAll,
    },
    requestApproval,
    requestAccounts,
    requestAccountPermission,
    closeConnection(scope) {
      options.dappConnections.closeConnection(scope);
      const approvals = approvalsForScope(scope);
      const request = pendingAccountRequests.get(dappScopeKey(scope));
      // Once the user has approved, closing the site lets the grant finish saving.
      const waitingForSelection = approvals.some((approval) => approval.type === "accountAccess");
      cancelRequests(approvals, request && (request.waitingForUnlock || waitingForSelection) ? [request] : []);
    },
    listUnlockRequests: () =>
      [...pendingAccountRequests.values()]
        .filter(
          (
            request,
          ): request is PendingAccountRequest & {
            waitingForUnlock: NonNullable<PendingAccountRequest["waitingForUnlock"]>;
          } => request.waitingForUnlock !== null,
        )
        .map(({ scope, waitingForUnlock }) => ({ ...scope, createdAt: waitingForUnlock.createdAt }))
        .sort((left, right) => left.createdAt - right.createdAt),
    rejectUnlockRequest,
    rejectAll,
    onWalletUnlocked() {
      let resumed = false;
      for (const request of pendingAccountRequests.values()) {
        if (!request.waitingForUnlock) continue;
        request.waitingForUnlock.resume();
        request.waitingForUnlock = null;
        resumed = true;
      }
      if (resumed) options.publishUnlockRequestsChanged({ type: "unlockRequestsChanged" });
    },
  };
};
