import "fake-indexeddb/auto";

import { type CoreRuntime, createCoreRuntime } from "@arx/core/runtime";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { createDexiePersistence, type DexiePersistence } from "./createDexiePersistence.js";

const opened: { runtime: CoreRuntime; persistence: DexiePersistence }[] = [];
let databaseId = 0;
const open = async (databaseName = `arx-rpc-runtime-${databaseId++}`) => {
  const persistence = createDexiePersistence({ databaseName });
  const runtime = await createCoreRuntime({ persistence });
  opened.push({ runtime, persistence });
  return { runtime, persistence };
};

const initializeWallet = (wallet: CoreRuntime["wallet"]) =>
  wallet.createFromPrivateKey({
    password: "password",
    namespace: "eip155",
    privateKey: "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  });

afterEach(async () => {
  for (const { runtime, persistence } of opened.splice(0)) {
    await runtime.wallet.lock();
    await persistence.close();
  }
  vi.unstubAllGlobals();
});

describe("CoreRuntime EIP-155 RPC", () => {
  it("rejects an unregistered method locally without forwarding it to a node", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_url, init) => {
      const { id } = JSON.parse(String(init?.body)) as { id: number };
      return Response.json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found." } });
    });
    vi.stubGlobal("fetch", fetch);
    const { runtime } = await open();
    const scope = { origin: "https://capabilities.example", namespace: "eip155" } as const;
    runtime.dappConnections.openConnection(scope);

    await expect(
      runtime.dappConnections.request({ scope, method: "wallet_sendCalls", params: [] }),
    ).rejects.toMatchObject({
      code: "global.rpc.unsupported_method",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects malformed raw transactions and reports an uncertain broadcast without replaying it", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetch);
    const { runtime } = await open();
    const scope = { origin: "https://rpc.example", namespace: "eip155" } as const;
    runtime.dappConnections.openConnection(scope);
    const sendRawTransaction = (rawTransaction: string) =>
      runtime.dappConnections.request({ scope, method: "eth_sendRawTransaction", params: [rawTransaction] });

    for (const rawTransaction of ["0x", "0x1"]) {
      await expect(sendRawTransaction(rawTransaction)).rejects.toMatchObject({ code: "global.rpc.invalid_params" });
    }
    expect(fetch).not.toHaveBeenCalled();
    await expect(sendRawTransaction("0x01")).rejects.toMatchObject({ code: "global.rpc.outcome_unknown" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([
    "accepted",
    "unknown",
    "rejected",
  ] as const)("reports %s to the site after approval and persists the transaction state", async (status) => {
    const address = "0xfcad0b19bb29d4674531d6f115237e16afce377c";
    const recipient = "0x0000000000000000000000000000000000000001";
    // Legacy transaction for the public private-key fixture, chain 1 and nonce 0.
    const transactionHash = "0x80a35ff618fb6d388577701c8809956990349c6446ce2d40f7179908e80d165e";
    const broadcasts: string[] = [];
    const mined = Promise.withResolvers<void>();
    const rejection = { code: 809, message: "Insufficient funds", data: { balance: "0x0" } };
    const receipt = {
      transactionHash,
      transactionIndex: "0x0",
      blockHash: `0x${"11".repeat(32)}`,
      blockNumber: "0x1",
      from: address,
      to: recipient,
      cumulativeGasUsed: "0x5208",
      gasUsed: "0x05208",
      effectiveGasPrice: "0x2",
      contractAddress: null,
      logs: [],
      logsBloom: `0x${"00".repeat(256)}`,
      status: "0x1",
      type: "0x0",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof globalThis.fetch>(async (_endpoint, init) => {
        const { id, method, params } = JSON.parse(String(init?.body)) as {
          id: number;
          method: string;
          params?: string[];
        };
        let result: unknown;
        switch (method) {
          case "eth_getTransactionCount":
            result = "0x0";
            break;
          case "eth_sendRawTransaction":
            assert(params?.[0]);
            broadcasts.push(params[0]);
            if (status === "unknown") throw new TypeError("Connection lost after broadcast");
            if (status === "rejected") return Response.json({ jsonrpc: "2.0", id, error: rejection });
            result = transactionHash;
            break;
          case "eth_blockNumber":
            result = "0x01";
            break;
          case "eth_getTransactionReceipt":
            await mined.promise;
            result = status !== "rejected" && broadcasts.length > 0 && params?.[0] === transactionHash ? receipt : null;
            break;
          default:
            throw new Error(`Unexpected RPC method ${method}`);
        }
        return Response.json({ jsonrpc: "2.0", id, result });
      }),
    );
    const { runtime } = await open();
    const created = await initializeWallet(runtime.wallet);
    assert(created.status === "initialized");
    const group = (await runtime.wallet.accounts.listGroups()).find(
      (group) => group.accountGroupId === created.accountGroupId,
    );
    assert(group);
    const [account] = group.accounts;
    const scope = { origin: "https://sending.example", namespace: "eip155" } as const;
    runtime.dappConnections.openConnection(scope);
    await runtime.wallet.permissions.setAccounts({ ...scope, accountIds: [account.accountId] });

    const sending = runtime.dappConnections.request({
      scope,
      method: "eth_sendTransaction",
      params: [
        { from: address, to: recipient, value: "0x1", gas: "0x5208", gasPrice: "0x2", nonce: "0x99", type: "0x0" },
      ],
    });
    await vi.waitFor(async () => expect(await runtime.wallet.approvals.list()).toHaveLength(1));
    const [approval] = await runtime.wallet.approvals.list();
    assert(approval?.type === "sendTransaction");
    expect(broadcasts).toEqual([]);
    expect((await runtime.wallet.transactions.list({ limit: 10 })).transactions).toEqual([]);

    const siteError =
      status === "rejected"
        ? {
            code: "global.rpc.json_rpc_response",
            rpcCode: rejection.code,
            message: rejection.message,
            rpcData: rejection.data,
          }
        : { code: "global.rpc.outcome_unknown" };
    const feedback =
      status === "accepted"
        ? expect(sending).resolves.toBe(transactionHash)
        : expect(sending).rejects.toMatchObject(siteError);
    try {
      await runtime.wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: approval.type,
        input: {
          type: "legacy",
          from: address,
          to: recipient,
          value: "0x1",
          data: "0x",
          gas: "0x5208",
          gasPrice: "0x2",
        },
      });
      await feedback;
    } finally {
      mined.resolve();
    }
    expect(broadcasts).toHaveLength(1);
    await vi.waitFor(
      async () => {
        const { transactions } = await runtime.wallet.transactions.list({ limit: 10 });
        expect(transactions).toHaveLength(1);
        expect(transactions[0]).toMatchObject({
          hash: transactionHash,
          chainRef: "eip155:1",
          accountId: account.accountId,
          initiator: { type: "dapp", origin: scope.origin },
          transaction: { from: address, to: recipient, nonce: "0x0" },
          state:
            status === "rejected"
              ? { status: "failed", failure: { type: "broadcast", ...rejection } }
              : {
                  status: "confirmed",
                  confirmation: {
                    blockHash: receipt.blockHash,
                    blockNumber: receipt.blockNumber,
                    transactionIndex: receipt.transactionIndex,
                    gasUsed: "0x5208",
                    effectiveGasPrice: receipt.effectiveGasPrice,
                  },
                },
        });
      },
      { timeout: 5_000 },
    );
  });

  it("adds an approved dapp network, restores its RPC override, and removes its saved references", async () => {
    const chainRef = "eip155:8453";
    const defaultEndpoint = "https://base.example";
    const overrideEndpoint = "https://base-active.example";
    const fetch = vi.fn<typeof globalThis.fetch>(async (_endpoint, init) => {
      const { id, method } = JSON.parse(String(init?.body)) as { id: number; method: string };
      if (method !== "eth_chainId" && method !== "eth_blockNumber") throw new Error(`Unexpected RPC method ${method}`);
      const result = method === "eth_chainId" ? "0x2105" : "0x1234";
      return new Response(JSON.stringify({ jsonrpc: "2.0", id, result }));
    });
    vi.stubGlobal("fetch", fetch);
    const databaseName = `arx-rpc-runtime-${databaseId++}`;
    const { runtime, persistence } = await open(databaseName);
    const scope = { origin: "https://base-site.example", namespace: "eip155" } as const;
    const otherScope = { origin: "https://other-site.example", namespace: "eip155" } as const;
    runtime.dappConnections.openConnection(scope);
    await initializeWallet(runtime.wallet);
    const request = runtime.dappConnections.request({
      scope,
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: "0x2105",
          chainName: "Base",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: [defaultEndpoint],
        },
      ],
    });
    const [approval] = await runtime.wallet.approvals.list();
    assert(approval?.type === "addNetwork");
    expect(fetch).not.toHaveBeenCalled();

    await runtime.wallet.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    await expect(request).resolves.toBeNull();
    await expect(runtime.dappConnections.request({ scope, method: "eth_chainId" })).resolves.toBe("0x2105");
    expect(runtime.dappConnections.openConnection(otherScope).chainRef).toBe("eip155:1");
    expect(fetch.mock.calls.map(([endpoint]) => endpoint)).toEqual([defaultEndpoint]);
    const [network] = await persistence.readers.customNetworks.listAll();
    expect(network).toEqual(approval.request);

    await runtime.wallet.networks.updateRpcEndpoints({
      chainRef,
      update: { type: "replace", index: 0, expectedUrl: defaultEndpoint, url: overrideEndpoint },
    });
    await runtime.wallet.networks.updateCustom({ chainRef, changes: { name: "Base Mainnet" } });
    await runtime.wallet.lock();
    await persistence.close();

    fetch.mockClear();
    const { runtime: restored, persistence: restoredPersistence } = await open(databaseName);
    expect(fetch).not.toHaveBeenCalled();
    expect((await restored.wallet.networks.list()).find((network) => network.chainRef === chainRef)).toMatchObject({
      name: "Base Mainnet",
    });
    await expect(restored.wallet.networks.getRpcConfiguration(chainRef)).resolves.toEqual({
      source: "override",
      endpoints: [overrideEndpoint],
      defaultEndpoints: [defaultEndpoint],
    });
    expect(restored.dappConnections.openConnection(scope).chainRef).toBe(chainRef);
    await expect(restored.dappConnections.request({ scope, method: "eth_blockNumber" })).resolves.toBe("0x1234");
    expect(fetch.mock.calls.map(([endpoint]) => endpoint)).toEqual([overrideEndpoint]);

    await restored.wallet.networks.removeCustom({ chainRef });
    const { customNetworks, networkRpcOverrides, dappNetworkSelections } = restoredPersistence.readers;
    await expect(customNetworks.listAll()).resolves.toEqual([]);
    await expect(networkRpcOverrides.listAll()).resolves.toEqual([]);
    await expect(dappNetworkSelections.listAll()).resolves.toEqual([]);
  });

  it("resumes an authorized site's account request on unlock and revokes its signing access", async () => {
    const { wallet, dappConnections } = (await open()).runtime;
    const created = await initializeWallet(wallet);
    assert(created.status === "initialized");
    const group = (await wallet.accounts.listGroups()).find((group) => group.accountGroupId === created.accountGroupId);
    assert(group);
    const [account] = group.accounts;
    const address = "0xfcad0b19bb29d4674531d6f115237e16afce377c";
    const scope = { origin: "https://signing.example", namespace: "eip155" } as const;
    dappConnections.openConnection(scope);
    const sign = (message: string) =>
      dappConnections.request({ scope, method: "personal_sign", params: [message, address] });
    await expect(sign("0x")).rejects.toMatchObject({ code: "global.rpc.unauthorized" });

    await wallet.permissions.setAccounts({ ...scope, accountIds: [account.accountId] });
    const reauthorization = dappConnections.request({
      scope,
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }],
    });
    const [selection] = await wallet.approvals.list();
    assert(selection?.type === "accountAccess");
    await wallet.approvals.approve({
      approvalId: selection.approvalId,
      type: selection.type,
      input: { accountIds: [account.accountId] },
    });
    await expect(reauthorization).resolves.toMatchObject([{ parentCapability: "eth_accounts" }]);
    await expect(dappConnections.request({ scope, method: "eth_accounts" })).resolves.toEqual([address]);
    await expect(dappConnections.request({ scope, method: "wallet_getPermissions" })).resolves.toEqual([
      {
        invoker: scope.origin,
        parentCapability: "eth_accounts",
        caveats: [{ type: "restrictReturnedAccounts", value: [address] }],
      },
    ]);
    const otherScope = { origin: "https://unconnected.example", namespace: "eip155" } as const;
    dappConnections.openConnection(otherScope);
    await expect(dappConnections.request({ scope: otherScope, method: "eth_accounts" })).resolves.toEqual([]);
    await expect(dappConnections.request({ scope: otherScope, method: "wallet_getPermissions" })).resolves.toEqual([]);

    await expect(sign("0xa")).rejects.toMatchObject({ code: "global.rpc.invalid_params" });
    const dappSignature = sign("0x");
    const [approval] = await wallet.approvals.list();
    assert(approval?.type === "sign" && approval.request.type === "personalMessage");
    expect(approval.request.message).toEqual({ format: "hex", value: "0x" });

    await wallet.lock();
    const accounts = dappConnections.request({ scope, method: "eth_requestAccounts" });
    await expect(wallet.getStatus()).resolves.toBe("locked");
    await expect(wallet.approvals.listUnlockRequests()).resolves.toEqual([
      expect.objectContaining({ ...scope, createdAt: expect.any(Number) }),
    ]);
    await expect(wallet.approvals.list()).resolves.toEqual([approval]);
    await expect(
      wallet.approvals.approve({ approvalId: approval.approvalId, type: approval.type }),
    ).rejects.toMatchObject({ code: "wallet.locked" });

    await expect(wallet.unlock({ password: "password" })).resolves.toBe(true);
    await expect(accounts).resolves.toEqual([address]);
    await wallet.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    // EIP-191 empty-byte signature for the public private-key fixture.
    await expect(dappSignature).resolves.toBe(
      "0xe69e62383070377b9c305f0a39dc0c6ed003afe3cded630af4b144ed3899147768106a3b2a064099d98a59d1e0ed06ec4bb6fb2d6c3306daa0db0cd9255cfc0d1b",
    );
    await expect(
      dappConnections.request({
        scope,
        method: "wallet_revokePermissions",
        params: [{ eth_accounts: {} }],
      }),
    ).resolves.toBeNull();
    await expect(wallet.permissions.get(scope)).resolves.toBeNull();
    await expect(dappConnections.request({ scope, method: "eth_accounts" })).resolves.toEqual([]);
    await expect(dappConnections.request({ scope, method: "wallet_getPermissions" })).resolves.toEqual([]);
    await expect(sign("0x")).rejects.toMatchObject({ code: "global.rpc.unauthorized" });
  }, 15_000);
});
