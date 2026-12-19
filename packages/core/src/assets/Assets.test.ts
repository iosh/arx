import * as AbiFunction from "ox/AbiFunction";
import type { Hex } from "ox/Hex";
import { describe, expect, it, vi } from "vitest";

import type { ChainJsonRpc, ChainJsonRpcRequest } from "../chainJsonRpc/ChainJsonRpc.js";
import { ChainJsonRpcResponseError, ChainJsonRpcUnavailableError } from "../chainJsonRpc/errors.js";
import { ACCOUNT_ID, createAccounts, createNetworks } from "../namespaces/eip155/__tests__/fixtures.js";
import { Eip155TokenMetadataUnavailableError } from "../namespaces/eip155/assetErrors.js";
import { createEip155AssetsAdapter } from "../namespaces/eip155/assets.js";
import { createEip155Rpc } from "../namespaces/eip155/rpc.js";
import { PersistenceCommitError } from "../persistence/errors.js";
import { createCoreMutationQueue } from "../persistence/mutationQueue.js";
import type { PersistenceChange } from "../persistence/persistenceTypes.js";
import { createAssets } from "./Assets.js";
import { TokenAlreadyAddedError } from "./errors.js";
import type { TokenRecord } from "./persistence.js";
import type { AssetsChanged } from "./types.js";

const TOKEN_ADDRESS = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER_ADDRESS = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const TOKEN_ID = `eip155:1/erc20:${TOKEN_ADDRESS}` as const;
const tokenInput = { namespace: "eip155", chainRef: "eip155:1", address: TOKEN_ADDRESS } as const;
const tokenRecord: TokenRecord = { assetId: TOKEN_ID, name: "Token", symbol: "TKN", decimals: 6 };

const stringFunction = AbiFunction.from("function symbol() view returns (string)");
const contractReplies: Record<string, Hex> = {
  "0x06fdde03": AbiFunction.encodeResult(stringFunction, "Token"),
  "0x95d89b41": AbiFunction.encodeResult(stringFunction, "TKN"),
  "0x313ce567": AbiFunction.encodeResult(AbiFunction.from("function decimals() view returns (uint8)"), 6),
  "0x70a08231": AbiFunction.encodeResult(
    AbiFunction.from("function balanceOf(address) view returns (uint256)"),
    9007199254740993n,
  ),
};

const createFixture = (
  options: { tokens?: readonly TokenRecord[]; onRpc?: (request: ChainJsonRpcRequest) => unknown } = {},
) => {
  const events: AssetsChanged[] = [];
  const commit = vi.fn<(changes: readonly PersistenceChange[]) => Promise<void>>(async () => {});
  const request = vi.fn(async (input: ChainJsonRpcRequest) => {
    if (options.onRpc) return options.onRpc(input);
    if (input.method === "eth_getBalance") return "0x20000000000001";
    const [{ data }] = input.params as [{ data: Hex }, string];
    return contractReplies[data.slice(0, 10)];
  });
  const eip155Rpc = createEip155Rpc({ chainJsonRpc: { request: request as ChainJsonRpc["request"] } });

  const assets = createAssets({
    accounts: createAccounts(),
    networks: createNetworks(),
    adapters: { eip155: createEip155AssetsAdapter({ eip155Rpc }) },
    tokens: options.tokens ?? [],
    mutations: createCoreMutationQueue({ commit }),
    publishChanged: (event) => events.push(event),
  });

  return { assets, request, commit, events };
};

describe("assets", () => {
  it("preserves large balances and isolates unreadable tokens while excluding other chains", async () => {
    const brokenAddress = "0xcccccccccccccccccccccccccccccccccccccccc";
    const { assets } = createFixture({
      tokens: [
        tokenRecord,
        { ...tokenRecord, assetId: `eip155:1/erc20:${OTHER_ADDRESS}`, decimals: 18 },
        { ...tokenRecord, assetId: `eip155:1/erc20:${brokenAddress}`, decimals: 0 },
        { ...tokenRecord, assetId: `eip155:10/erc20:${TOKEN_ADDRESS}` },
      ],
      onRpc: (input) => {
        if (input.method === "eth_getBalance") return "0x20000000000001";
        const [{ to, data }, block] = input.params as [{ to: string; data: Hex }, string];
        expect(block).toBe("latest");
        if (to === OTHER_ADDRESS) throw new ChainJsonRpcResponseError({ rpcCode: 3, message: "execution reverted" });
        return to === brokenAddress ? "0x" : contractReplies[data.slice(0, 10)];
      },
    });

    const balances = await assets.getBalances({ accountId: ACCOUNT_ID, chainRef: "eip155:1" });
    expect(balances.map(({ assetId, decimals, balance }) => ({ assetId, decimals, balance }))).toEqual([
      { assetId: "eip155:1/native", decimals: 18, balance: "9007199254740993" },
      { assetId: TOKEN_ID, decimals: 6, balance: "9007199254740993" },
      { assetId: `eip155:1/erc20:${OTHER_ADDRESS}`, decimals: 18, balance: null },
      { assetId: `eip155:1/erc20:${brokenAddress}`, decimals: 0, balance: null },
    ]);
  });

  it("propagates network-level failures instead of treating them as unreadable token balances", async () => {
    const failures = [
      new ChainJsonRpcUnavailableError(),
      new ChainJsonRpcResponseError({ rpcCode: -32005, message: "Request limit exceeded" }),
    ];
    for (const failure of failures) {
      const { assets } = createFixture({
        tokens: [tokenRecord],
        onRpc: (input) => {
          if (input.method === "eth_getBalance") return "0x1";
          throw failure;
        },
      });
      await expect(assets.getBalances({ accountId: ACCOUNT_ID, chainRef: "eip155:1" })).rejects.toBe(failure);
    }
  });

  it("propagates a malformed node reply for an ERC-20 balance", async () => {
    const { assets } = createFixture({
      tokens: [tokenRecord],
      onRpc: ({ method }) => (method === "eth_getBalance" ? "0x1" : "0x123"),
    });

    await expect(assets.getBalances({ accountId: ACCOUNT_ID, chainRef: "eip155:1" })).rejects.toThrow();
  });

  it("does not save a token whose required unit metadata is unavailable", async () => {
    const { assets, commit, events } = createFixture({
      onRpc: (input) => {
        const [{ data }] = input.params as [{ data: Hex }, string];
        return data === "0x313ce567" ? "0x" : contractReplies[data.slice(0, 10)];
      },
    });
    await expect(assets.addToken(tokenInput)).rejects.toBeInstanceOf(Eip155TokenMetadataUnavailableError);
    expect(assets.listTokens()).toEqual([]);
    expect(commit).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it("commits concurrent additions once and rejects an existing token while RPC is offline", async () => {
    const { assets, request, commit, events } = createFixture();
    const results = await Promise.allSettled([
      assets.addToken(tokenInput),
      assets.addToken({ ...tokenInput, address: TOKEN_ADDRESS.toUpperCase() }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")?.reason).toBeInstanceOf(TokenAlreadyAddedError);
    expect(assets.listTokens()).toHaveLength(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ type: "assetsChanged", chainRefs: ["eip155:1"] }]);

    request.mockRejectedValue(new ChainJsonRpcUnavailableError());
    await expect(assets.addToken(tokenInput)).rejects.toBeInstanceOf(TokenAlreadyAddedError);
  });

  it("keeps the catalog and events unchanged when an add or remove commit fails", async () => {
    const { assets, commit, events } = createFixture();
    const failure = new PersistenceCommitError(new DOMException("Transaction aborted", "AbortError"));
    commit.mockRejectedValueOnce(failure);
    await expect(assets.addToken(tokenInput)).rejects.toBe(failure);
    expect(assets.listTokens()).toEqual([]);
    expect(events).toEqual([]);

    await assets.addToken(tokenInput);
    const saved = assets.listTokens();
    events.length = 0;
    commit.mockRejectedValueOnce(failure);
    await expect(assets.removeToken({ assetId: TOKEN_ID })).rejects.toBe(failure);
    expect(assets.listTokens()).toEqual(saved);
    expect(events).toEqual([]);
  });

  it("reads an arbitrary token contract balance regardless of catalog membership", async () => {
    const { assets } = createFixture({
      onRpc: (input) => {
        const [{ to, data }] = input.params as [{ to: string; data: Hex }, string];
        if (to === OTHER_ADDRESS) throw new ChainJsonRpcResponseError({ rpcCode: 3, message: "execution reverted" });
        return contractReplies[data.slice(0, 10)];
      },
    });

    await expect(assets.getTokenBalance({ ...tokenInput, accountId: ACCOUNT_ID })).resolves.toBe("9007199254740993");
    await expect(
      assets.getTokenBalance({ ...tokenInput, address: OTHER_ADDRESS, accountId: ACCOUNT_ID }),
    ).resolves.toBeNull();
  });
});
