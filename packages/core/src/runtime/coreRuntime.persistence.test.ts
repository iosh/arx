import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { RpcUnsupportedMethodError } from "../dappConnections/errors.js";
import type { CorePersistence } from "../persistence/corePersistence.js";
import { createMemoryPersistence } from "../persistence/memoryPersistence.js";
import type { CoreRuntime } from "./coreRuntime.js";
import { createCoreRuntime } from "./createCoreRuntime.js";
import type { WalletApiEvent } from "./WalletApi.js";

const MNEMONIC = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
// Public BIP39 test material at m/44'/60'/0'/0/0.
const FIRST_PRIVATE_KEY = "0x1ab42cc412b618bdea3a599e3c9bae199ebf030895b039e9db1e30dafb12b727";

const opened: CoreRuntime[] = [];

const openRuntime = async (persistence: CorePersistence = createMemoryPersistence()) => {
  const runtime = await createCoreRuntime({ persistence });
  opened.push(runtime);
  return { runtime, persistence };
};

afterEach(async () => {
  vi.restoreAllMocks();
  for (const runtime of opened.splice(0)) {
    await runtime.wallet.lock();
  }
});

describe("CoreRuntime persistence", () => {
  it("persists tokens, restores them across reopen without RPC, and removes them cleanly", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_endpoint, input) => {
      const request = JSON.parse(input?.body as string) as { id: number; params: [{ data: string }] };
      const result =
        request.params[0].data === "0x313ce567"
          ? `0x${"6".padStart(64, "0")}`
          : `0x${"20".padStart(64, "0")}${"3".padStart(64, "0")}${"544b4e".padEnd(64, "0")}`;
      return Response.json({ jsonrpc: "2.0", id: request.id, result });
    });

    const first = await openRuntime();

    const token = await first.runtime.wallet.assets.addToken({
      namespace: "eip155",
      chainRef: "eip155:1",
      address: "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    });
    expect(await first.persistence.readers.tokens.listAll()).toEqual([
      { assetId: token.assetId, name: "TKN", symbol: "TKN", decimals: 6 },
    ]);

    fetch.mockClear();
    fetch.mockRejectedValue(new TypeError("Offline"));

    const reopened = await openRuntime(first.persistence);
    expect(await reopened.runtime.wallet.assets.listTokens()).toEqual([token]);
    expect(fetch).not.toHaveBeenCalled();

    await reopened.runtime.wallet.assets.removeToken(token.assetId);
    expect(await reopened.persistence.readers.tokens.listAll()).toEqual([]);
  });

  it("restores a moved group's identity, key and account grant after reopening", async () => {
    const { runtime, persistence } = await openRuntime();
    const wallet = runtime.wallet;
    const imported = await wallet.createFromPrivateKey({
      password: "password",
      privateKey: FIRST_PRIVATE_KEY,
      namespace: "eip155",
    });
    assert(imported.status === "initialized");
    await wallet.accounts.rename({ accountGroupId: imported.accountGroupId, alias: "Daily" });
    const before = (await wallet.accounts.listGroups()).find(
      (group) => group.accountGroupId === imported.accountGroupId,
    );
    assert(before);
    const accountId = before.accounts[0].accountId;
    const grant = { origin: "https://account-groups.example", namespace: "eip155", accountIds: [accountId] } as const;
    await wallet.permissions.setAccounts(grant);

    const moved = await wallet.keySources.addMnemonicAndMoveAccount({
      mnemonic: MNEMONIC,
      name: "Recovered",
      backupStatus: "confirmed",
      accountId,
    });
    await wallet.lock();

    const reopened = await openRuntime(persistence);
    expect(await reopened.runtime.wallet.getStatus()).toBe("locked");
    expect(
      (await reopened.runtime.wallet.accounts.listGroups()).find(
        (group) => group.accountGroupId === imported.accountGroupId,
      ),
    ).toMatchObject({
      accountGroupId: imported.accountGroupId,
      alias: "Daily",
      createdAt: before.createdAt,
      source: { type: "bip39", keySourceId: moved.keySourceId, accountIndex: 0 },
      accounts: [{ accountId, defaultAddress: before.accounts[0].defaultAddress }],
      selected: true,
    });
    expect(await reopened.runtime.wallet.permissions.list()).toEqual([grant]);
    await reopened.runtime.wallet.unlock("password");
    expect(await reopened.runtime.wallet.accounts.exportPrivateKey({ accountId, password: "password" })).toBe(
      FIRST_PRIVATE_KEY,
    );
  }, 15_000);

  it("restores hidden-group constraints, replacement selection and revoked grants", async () => {
    const { runtime, persistence } = await openRuntime();
    const wallet = runtime.wallet;
    const created = await wallet.createFromMnemonic({ password: "password", mnemonic: MNEMONIC, name: "Personal" });
    assert(created.status === "initialized");
    const first = (await wallet.accounts.listGroups()).find((group) => group.accountGroupId === created.accountGroupId);
    assert(first);
    const second = await wallet.accounts.create(created.keySourceId);
    assert(second.status === "created");
    const scope = { origin: "https://hidden-accounts.example", namespace: "eip155" } as const;
    await wallet.permissions.setAccounts({ ...scope, accountIds: [first.accounts[0].accountId] });

    await wallet.accounts.setHidden({ accountGroupId: first.accountGroupId, hidden: true });
    await wallet.lock();

    const reopened = await openRuntime(persistence);
    const restoredWallet = reopened.runtime.wallet;
    expect(
      (await restoredWallet.accounts.listGroups()).find((group) => group.accountGroupId === first.accountGroupId),
    ).toMatchObject({
      hidden: true,
      accounts: [{ accountId: first.accounts[0].accountId, hidden: true }],
    });
    expect((await restoredWallet.accounts.listGroups()).find((group) => group.selected)?.accountGroupId).toBe(
      second.accountGroup.accountGroupId,
    );
    expect(await restoredWallet.permissions.list()).toEqual([]);
    await expect(restoredWallet.accounts.select(first.accountGroupId)).rejects.toMatchObject({
      code: "account.hidden_not_selectable",
    });
    await expect(
      restoredWallet.accounts.setHidden({ accountGroupId: second.accountGroup.accountGroupId, hidden: true }),
    ).rejects.toMatchObject({ code: "account.last_visible_hide_unsupported" });

    await restoredWallet.accounts.setHidden({ accountGroupId: first.accountGroupId, hidden: false });
    expect(
      (await restoredWallet.accounts.listGroups()).find((group) => group.accountGroupId === first.accountGroupId)
        ?.hidden,
    ).toBe(false);
    expect((await restoredWallet.accounts.listGroups()).find((group) => group.selected)?.accountGroupId).toBe(
      second.accountGroup.accountGroupId,
    );
    expect(await restoredWallet.permissions.list()).toEqual([]);
  }, 15_000);

  it("restores a site's selected chain without restoring revoked account access", async () => {
    const { runtime, persistence } = await openRuntime();
    const scope = { origin: "https://network-context.example", namespace: "eip155" } as const;
    const created = await runtime.wallet.createFromMnemonic({
      password: "password",
      mnemonic: MNEMONIC,
      name: "Personal",
    });
    assert(created.status === "initialized");
    const group = (await runtime.wallet.accounts.listGroups()).find(
      (group) => group.accountGroupId === created.accountGroupId,
    );
    assert(group);
    await runtime.wallet.permissions.setAccounts({ ...scope, accountIds: [group.accounts[0].accountId] });
    expect(runtime.dappConnections.openConnection(scope)).toEqual({
      chainRef: "eip155:1",
      accounts: ["0x9858effd232b4033e47d90003d41ec34ecaeda94"],
    });

    await runtime.dappConnections.request({
      scope,
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xa" }],
    });
    await runtime.wallet.permissions.disconnectOrigin(scope.origin);
    await runtime.wallet.lock();

    const reopened = await openRuntime(persistence);
    expect(reopened.runtime.dappConnections.openConnection(scope)).toEqual({ chainRef: "eip155:10", accounts: [] });
    expect(await reopened.runtime.wallet.permissions.list()).toEqual([]);
  }, 15_000);
});

describe("CoreRuntime commands", () => {
  it("rejects a namespace without a registered implementation", async () => {
    const { runtime } = await openRuntime();
    expect(() =>
      runtime.dappConnections.openConnection({ origin: "https://dapp.example", namespace: "constructor" }),
    ).toThrow(RpcUnsupportedMethodError);
  });

  it("resets locked wallet data, settings, dapp state, and pending requests across restarts", async () => {
    const { runtime, persistence } = await openRuntime();
    const { wallet, dappConnections } = runtime;
    const scope = { origin: "https://reset.example", namespace: "eip155" } as const;

    const created = await wallet.createFromMnemonic({ password: "password", mnemonic: MNEMONIC, name: "Personal" });
    assert(created.status === "initialized");
    const group = (await wallet.accounts.listGroups())[0];
    assert(group);

    await wallet.setAutoLockDuration(5 * 60_000);
    await wallet.permissions.setAccounts({ ...scope, accountIds: [group.accounts[0].accountId] });
    dappConnections.openConnection(scope);
    await dappConnections.request({
      scope,
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xa" }],
    });

    await wallet.lock();
    const pendingUnlock = dappConnections.request({ scope, method: "eth_requestAccounts" });
    const dappChanges: { chainRef: string; accounts: readonly string[] }[] = [];
    dappConnections.subscribeStateChanged((change) => dappChanges.push(change.state));
    const events: WalletApiEvent[] = [];
    wallet.subscribe((event) => events.push(event));

    await wallet.reset();

    await expect(pendingUnlock).rejects.toMatchObject({ code: "global.rpc.user_rejected_request" });
    expect(await wallet.getStatus()).toBe("uninitialized");
    expect(await wallet.keySources.list()).toEqual([]);
    expect(await wallet.accounts.listGroups()).toEqual([]);
    expect(await wallet.permissions.list()).toEqual([]);
    expect(await wallet.dappConnections.listNetworkSelections()).toEqual([]);
    expect(await wallet.getAutoLockDuration()).toBe(15 * 60_000);
    expect(dappChanges).toEqual([{ chainRef: "eip155:1", accounts: [] }]);
    expect(events).toEqual([
      { type: "unlockRequestsChanged" },
      { type: "walletStatusChanged", status: "uninitialized" },
    ]);

    const reopened = await openRuntime(persistence);
    expect(await reopened.runtime.wallet.getStatus()).toBe("uninitialized");
    expect(await reopened.runtime.wallet.keySources.list()).toEqual([]);
    expect(await reopened.runtime.wallet.getAutoLockDuration()).toBe(15 * 60_000);
  }, 15_000);
});
