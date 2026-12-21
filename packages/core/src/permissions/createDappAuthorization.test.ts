import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { Approvals } from "../approvals/Approvals.js";
import { ApprovalCancelledError, ApprovalNotFoundError } from "../approvals/errors.js";
import {
  createDappConnections,
  EIP155_ACCOUNT_A,
  EIP155_ACCOUNT_B,
} from "../dappConnections/__tests__/DappConnections.testSupport.js";
import { ADDRESS } from "../namespaces/eip155/__tests__/fixtures.js";
import { systemTime } from "../time.js";
import { WalletLockedError } from "../wallet/errors.js";
import { createDappAuthorization } from "./createDappAuthorization.js";
import type { DappScope } from "./scope.js";

const site: DappScope = { origin: "https://dapp.example", namespace: "eip155" };
const other: DappScope = { origin: "https://other.example", namespace: "eip155" };
const grant = { ...site, accountIds: [EIP155_ACCOUNT_A] } as const;
const otherGrant = { ...other, accountIds: [EIP155_ACCOUNT_B] } as const;
const optimism = { ...site, chainRef: "eip155:10" } as const;
const baseNetworkRequest = {
  definition: {
    chainRef: "eip155:8453" as const,
    name: "Base",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  },
  defaultRpcEndpoints: ["https://mainnet.base.org"] as const,
};

const createHarness = (input: Parameters<typeof createDappConnections>[0] = {}) => {
  const fixture = createDappConnections(input);
  const { accounts, dappConnections, mutations, permissions, wallet } = fixture;
  const approvals = new Approvals({ time: systemTime, publishChanged: () => {} });
  const authorization = createDappAuthorization({
    time: systemTime,
    accounts,
    dappConnections,
    mutations,
    permissions,
    wallet,
    approvals,
    publishUnlockRequestsChanged: () => {},
  });
  dappConnections.openConnection(site);
  dappConnections.openConnection(other);
  const approveAccounts = () => {
    const approval = approvals.list().find((entry) => entry.type === "accountAccess");
    assert(approval?.origin === site.origin);
    approvals.approve({
      approvalId: approval.approvalId,
      type: approval.type,
      input: { accountIds: grant.accountIds },
    });
  };
  return { ...fixture, approvals, authorization, approveAccounts };
};

afterEach(() => {
  vi.useRealTimers();
});

describe("dapp account authorization", () => {
  it("cancels only the closed site's request and lets it request again on reopening", async () => {
    const { approvals, authorization, dappConnections, permissions, approveAccounts } = createHarness();
    const first = authorization.requestAccounts(site);
    const second = authorization.requestAccounts(other);
    authorization.closeConnection(site);
    const [approval] = approvals.list();
    assert(approval?.type === "accountAccess" && approval.origin === other.origin);
    dappConnections.openConnection(site);
    const retry = authorization.requestAccounts(site);
    await expect(first).rejects.toBeInstanceOf(ApprovalCancelledError);
    approvals.approve({
      approvalId: approval.approvalId,
      type: approval.type,
      input: { accountIds: otherGrant.accountIds },
    });
    await second;
    expect(permissions.get(other)).toEqual(otherGrant);
    expect(() =>
      approvals.approve({
        approvalId: approval.approvalId,
        type: approval.type,
        input: { accountIds: otherGrant.accountIds },
      }),
    ).toThrow(ApprovalNotFoundError);
    approveAccounts();
    await expect(retry).resolves.toEqual([ADDRESS]);
  });

  it("publishes a new grant once and preserves each site's network selection", async () => {
    for (const networkSelections of [[], [optimism]]) {
      const harness = createHarness({ networkSelections });
      await harness.authorization.permissions.setAccounts(grant);
      await harness.authorization.permissions.setAccounts(grant);
      expect(harness.commits).toEqual([[{ persistenceType: "permission", operation: "put", value: grant }]]);
      expect(harness.dappConnections.getNetworkSelection(site)).toEqual(networkSelections[0] ?? null);
      expect(harness.permissionEvents).toHaveLength(1);
      expect(harness.stateChanges.map(({ state }) => state)).toEqual([
        { chainRef: networkSelections[0]?.chainRef ?? "eip155:1", accounts: [ADDRESS] },
      ]);
    }
  });

  it("holds a site's request through the grant write and allows a retry after failure", async () => {
    const harness = createHarness({ walletStatus: "locked" });
    await expect(harness.authorization.permissions.setAccounts(grant)).rejects.toBeInstanceOf(WalletLockedError);
    harness.setWalletStatus("unlocked");
    const write = Promise.withResolvers<void>();
    harness.commit.mockReturnValueOnce(write.promise);
    const first = harness.authorization.requestAccounts(site);
    harness.approveAccounts();
    harness.authorization.closeConnection(site);
    harness.dappConnections.openConnection(site);
    await expect(harness.authorization.requestAccounts(site)).rejects.toMatchObject({
      code: "permission.request_pending",
    });
    const failure = new Error("Write failed");
    write.reject(failure);
    await expect(first).rejects.toBe(failure);
    expect(harness.permissions.get(site)).toBeNull();

    const retry = harness.authorization.requestAccounts(site);
    harness.approveAccounts();
    await expect(retry).resolves.toEqual([ADDRESS]);
  });

  it("keeps account selection and unlock requests pending until the user responds", async () => {
    vi.useFakeTimers();
    const harness = createHarness({ walletStatus: "locked", permissions: [otherGrant] });
    const selection = harness.authorization.requestAccounts(site);
    const unlock = harness.authorization.requestAccounts(other);
    await expect(harness.authorization.requestAccountPermission(other)).rejects.toMatchObject({
      code: "permission.request_pending",
    });
    vi.advanceTimersByTime(10 * 60_000);
    expect(harness.authorization.listUnlockRequests()).toEqual([
      expect.objectContaining({ ...other, createdAt: expect.any(Number) }),
    ]);
    harness.setWalletStatus("unlocked");
    harness.authorization.onWalletUnlocked();
    harness.approveAccounts();
    await expect(selection).resolves.toEqual([ADDRESS]);
    await expect(unlock).resolves.toEqual(["0x7e5f4552091a69125d5dfcb7b8c2659029395bdf"]);
    expect(harness.authorization.listUnlockRequests()).toEqual([]);
  });

  it("prevents a queued approval from restoring revoked access and retains an independent network request", async () => {
    const harness = createHarness({ permissions: [grant], networkSelections: [optimism] });
    const account = harness.accounts.getAddress({ accountId: EIP155_ACCOUNT_A, chainRef: optimism.chainRef });
    const signing = harness.approvals.request({
      ...site,
      type: "sign",
      accountId: account.accountId,
      request: { account, type: "personalMessage", message: { format: "utf8", value: "hello" } },
    });
    const adding = harness.approvals.request({
      ...site,
      type: "addNetwork",
      request: baseNetworkRequest,
    });
    const reauthorization = harness.authorization.requestAccountPermission(site);
    await expect(harness.authorization.requestAccounts(site)).resolves.toEqual([ADDRESS]);
    const revoke = harness.authorization.permissions.revoke(site);
    harness.approveAccounts();
    await revoke;
    await expect(reauthorization).rejects.toMatchObject({ code: "global.rpc.user_rejected_request" });
    await expect(signing).rejects.toBeInstanceOf(ApprovalCancelledError);
    expect(harness.dappConnections.getConnectionState(site)).toEqual({ chainRef: optimism.chainRef, accounts: [] });
    expect(harness.permissions.get(site)).toBeNull();
    const [approval] = harness.approvals.list();
    assert(approval?.type === "addNetwork");
    harness.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    await adding;
  });

  it("rejects unlock requests individually or with rejectAll and disconnects all origins while keeping network selections", async () => {
    const harness = createHarness({
      walletStatus: "locked",
      permissions: [grant, otherGrant],
      networkSelections: [optimism],
    });
    const unlockSite = harness.authorization.requestAccounts(site);
    const unlockOther = harness.authorization.requestAccounts(other);

    harness.authorization.rejectUnlockRequest(site);
    await expect(unlockSite).rejects.toMatchObject({ code: "global.rpc.user_rejected_request" });
    expect(harness.authorization.listUnlockRequests()).toHaveLength(1);

    const pendingApproval = harness.approvals.request({ ...other, type: "addNetwork", request: baseNetworkRequest });
    harness.authorization.rejectAll();
    await expect(unlockOther).rejects.toMatchObject({ code: "global.rpc.user_rejected_request" });
    await expect(pendingApproval).rejects.toMatchObject({ code: "approval.rejected" });
    expect(harness.authorization.listUnlockRequests()).toEqual([]);
    expect(harness.approvals.list()).toEqual([]);

    await harness.authorization.permissions.disconnectAll();
    expect(harness.permissions.list()).toEqual([]);
    expect(harness.dappConnections.getNetworkSelection(site)).toEqual(optimism);
  });

  it("cancels a pending first grant when the site is revoked", async () => {
    const harness = createHarness();
    const pending = harness.authorization.requestAccounts(site);
    await harness.authorization.permissions.revoke(site);
    await expect(pending).rejects.toBeInstanceOf(ApprovalCancelledError);
    expect(harness.commits).toEqual([]);
    expect(harness.approvals.list()).toEqual([]);
  });

  it("disconnects one origin and lets its still-open tab request access again", async () => {
    const harness = createHarness({ permissions: [grant, otherGrant], networkSelections: [optimism] });
    const old = harness.authorization.requestAccountPermission(site);
    await harness.authorization.permissions.disconnectOrigin(site.origin);
    await expect(old).rejects.toBeInstanceOf(ApprovalCancelledError);
    expect(harness.dappConnections.getConnectionState(site)).toEqual({ chainRef: optimism.chainRef, accounts: [] });
    expect(harness.permissions.get(other)).toEqual(otherGrant);
    const retry = harness.authorization.requestAccounts(site);
    harness.approveAccounts();
    await expect(retry).resolves.toEqual([ADDRESS]);
  });

  it("closing the site cancels its unlock wait and retains its grant", async () => {
    const harness = createHarness({ walletStatus: "locked", permissions: [grant] });
    const waiting = harness.authorization.requestAccounts(site);
    harness.authorization.closeConnection(site);
    await expect(waiting).rejects.toMatchObject({ code: "global.rpc.user_rejected_request" });
    expect(harness.authorization.listUnlockRequests()).toEqual([]);
    expect(harness.permissions.get(site)).toEqual(grant);
  });
});
