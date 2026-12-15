import * as AbiFunction from "ox/AbiFunction";
import { describe, expect, it } from "vitest";

import { createAssets } from "../assets/Assets.js";
import type { TokenRecord } from "../assets/persistence.js";
import type { AssetsChanged } from "../assets/types.js";
import { createChainJsonRpc } from "../chainJsonRpc/ChainJsonRpc.js";
import { createJsonRpcHttpTransport } from "../chainJsonRpc/JsonRpcHttpTransport.js";
import { type DappConnectionStateChanged, DappConnections } from "../dappConnections/DappConnections.js";
import type { DappNetworkSelectionRecord } from "../dappConnections/persistence.js";
import { ACCOUNT_ID, ADDRESS, createAccounts } from "../namespaces/eip155/__tests__/fixtures.js";
import { createEip155AssetsAdapter } from "../namespaces/eip155/assets.js";
import { createEip155NetworksAdapter } from "../namespaces/eip155/networks.js";
import { createEip155Rpc } from "../namespaces/eip155/rpc.js";
import { Permissions } from "../permissions/Permissions.js";
import { PersistenceCommitError } from "../persistence/errors.js";
import { createCoreMutationQueue } from "../persistence/mutationQueue.js";
import type { PersistenceChange } from "../persistence/persistenceTypes.js";
import type { PendingTransactionRecord } from "../transactions/persistence.js";

import type { ChainRef } from "./chainRef.js";
import { NetworkHasPendingTransactionsError, NetworkNotFoundError } from "./errors.js";
import { Networks } from "./Networks.js";
import type { CustomNetworkRecord } from "./persistence.js";
import { createCustomNetworkRemoval } from "./removeCustomNetwork.js";
import type { NetworksChanged } from "./types.js";

const CUSTOM_CHAIN_REF = "eip155:8453";
const ETHEREUM_CHAIN_REF = "eip155:1";

const selectedScope = { origin: "https://selected.example", namespace: "eip155" } as const;
const closedScope = { origin: "https://closed.example", namespace: "eip155" } as const;
const otherScope = { origin: "https://other.example", namespace: "eip155" } as const;

const customNetwork: CustomNetworkRecord = {
  definition: {
    chainRef: CUSTOM_CHAIN_REF,
    name: "Base",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  },
  defaultRpcEndpoints: ["https://base.example"],
};

const dappSelection: DappNetworkSelectionRecord = { ...selectedScope, chainRef: CUSTOM_CHAIN_REF };
const closedSelection: DappNetworkSelectionRecord = { ...closedScope, chainRef: CUSTOM_CHAIN_REF };
const otherSelection: DappNetworkSelectionRecord = { ...otherScope, chainRef: "eip155:10" };

const customToken: TokenRecord = {
  assetId: `${CUSTOM_CHAIN_REF}/erc20:0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`,
  name: "USD Coin",
  symbol: "USDC",
  decimals: 6,
};

const secondCustomToken: TokenRecord = {
  ...customToken,
  assetId: `${CUSTOM_CHAIN_REF}/erc20:0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`,
};

const ethereumToken: TokenRecord = {
  ...customToken,
  assetId: `${ETHEREUM_CHAIN_REF}/erc20:0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`,
};

const tokenRecords = [customToken, secondCustomToken, ethereumToken];

const pendingTransaction = (chainRef: ChainRef = CUSTOM_CHAIN_REF): PendingTransactionRecord => ({
  transactionId: "pending-transaction",
  namespace: "eip155",
  chainRef,
  accountId: ACCOUNT_ID,
  initiator: { type: "wallet" },
  hash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  transaction: {
    from: ADDRESS,
    to: null,
    value: "0x0",
    data: "0x",
    gas: "0x5208",
    nonce: "0x1",
    type: "legacy",
    gasPrice: "0x1",
  },
  state: { status: "pending" },
  recovery: { rawTransaction: "0xdeadbeef" },
  createdAt: 1,
  updatedAt: 1,
});

const createFixture = (
  input: Readonly<{
    pendingTransactions?: readonly PendingTransactionRecord[];
    commitFailure?: Error;
    tokens?: readonly TokenRecord[];
    fetch?: typeof globalThis.fetch;
  }> = {},
) => {
  const commits: PersistenceChange[][] = [];
  const changes: NetworksChanged[] = [];
  const connectionChanges: DappConnectionStateChanged[] = [];
  const assetChanges: AssetsChanged[] = [];
  const publishedTokenIds: string[][] = [];

  const transport = createJsonRpcHttpTransport({
    fetch:
      input.fetch ??
      (async () => {
        throw new Error("Unexpected RPC request during network removal.");
      }),
  });

  const mutations = createCoreMutationQueue({
    commit: async (persistenceChanges) => {
      if (input.commitFailure) throw input.commitFailure;

      commits.push([...persistenceChanges]);
    },
  });

  const networks = new Networks({
    adapters: {
      eip155: createEip155NetworksAdapter({ transport }),
    },
    bootstrap: {
      customNetworks: [customNetwork],
      networkRpcOverrides: [{ chainRef: CUSTOM_CHAIN_REF, endpoints: ["https://base-override.example"] }],
    },
    mutations,
    publishChanged: (change) => {
      changes.push(change);
      publishedTokenIds.push(assets.listTokens().map((token) => token.assetId));
    },
  });

  const accounts = createAccounts();
  const eip155Rpc = createEip155Rpc({ chainJsonRpc: createChainJsonRpc({ endpoints: networks, transport }) });

  const assets = createAssets({
    accounts,
    networks,
    adapters: {
      eip155: createEip155AssetsAdapter({ eip155Rpc }),
    },
    tokens: input.tokens ?? tokenRecords,
    mutations,
    publishChanged: (change) => assetChanges.push(change),
  });

  const permissions = new Permissions({
    bootstrap: {
      records: [
        { ...selectedScope, accountIds: [ACCOUNT_ID] },
        { ...otherScope, accountIds: ["eip155:7e5f4552091a69125d5dfcb7b8c2659029395bdf"] },
      ],
    },
    accounts,
    publishChanged: () => undefined,
  });

  const dappConnections = new DappConnections({
    bootstrap: { networkSelections: [dappSelection, closedSelection, otherSelection] },
    defaultChainRefs: { eip155: ETHEREUM_CHAIN_REF },
    accounts,
    networks,
    permissions,
    wallet: { getStatus: () => "unlocked" },
    mutations,
    publishStateChanged: (change) => connectionChanges.push(change),
    publishNetworkSelectionsChanged: () => {},
  });

  const removal = createCustomNetworkRemoval({
    mutations,
    networks,
    assets,
    transactions: { listPending: async () => input.pendingTransactions ?? [] },
    dappConnections,
  });

  return {
    removal,
    networks,
    assets,
    dappConnections,
    commits,
    changes,
    assetChanges,
    connectionChanges,
    publishedTokenIds,
  };
};

describe("custom network removal", () => {
  it("clears the network's tokens and site references atomically while preserving other chains", async () => {
    const fixture = createFixture({ pendingTransactions: [pendingTransaction("eip155:1")] });
    fixture.dappConnections.openConnection(otherScope);
    fixture.dappConnections.openConnection(selectedScope);

    await fixture.removal.removeCustom(CUSTOM_CHAIN_REF);

    expect(fixture.commits).toHaveLength(1);
    expect(fixture.commits[0]).toHaveLength(6);
    expect(fixture.commits[0]).toEqual(
      expect.arrayContaining([
        { persistenceType: "customNetwork", operation: "remove", key: CUSTOM_CHAIN_REF },
        { persistenceType: "networkRpcOverride", operation: "remove", key: CUSTOM_CHAIN_REF },
        { persistenceType: "dappNetworkSelection", operation: "remove", key: expect.objectContaining(selectedScope) },
        { persistenceType: "dappNetworkSelection", operation: "remove", key: expect.objectContaining(closedScope) },
        { persistenceType: "token", operation: "remove", key: customToken.assetId },
        { persistenceType: "token", operation: "remove", key: secondCustomToken.assetId },
      ]),
    );

    expect(fixture.networks.get(CUSTOM_CHAIN_REF)).toBeNull();
    expect(fixture.assets.listTokens().map((token) => token.assetId)).toEqual([ethereumToken.assetId]);
    expect(fixture.publishedTokenIds).toEqual([[ethereumToken.assetId]]);
    expect(fixture.assetChanges).toEqual([{ type: "assetsChanged", chainRefs: [CUSTOM_CHAIN_REF] }]);

    expect(fixture.dappConnections.getNetworkSelection(selectedScope)).toBeNull();
    expect(fixture.dappConnections.getNetworkSelection(closedScope)).toBeNull();
    expect(fixture.dappConnections.getConnectionState(selectedScope)).toEqual({
      chainRef: ETHEREUM_CHAIN_REF,
      accounts: [ADDRESS],
    });

    expect(fixture.dappConnections.getNetworkSelection(otherScope)).toEqual(otherSelection);
    expect(fixture.dappConnections.getConnectionState(otherScope)).toEqual({
      chainRef: "eip155:10",
      accounts: ["0x7e5f4552091a69125d5dfcb7b8c2659029395bdf"],
    });

    expect(fixture.dappConnections.openConnection(closedScope)).toEqual({
      chainRef: ETHEREUM_CHAIN_REF,
      accounts: [],
    });

    expect(fixture.changes).toEqual([{ type: "networksChanged", chainRefs: [CUSTOM_CHAIN_REF] }]);
    expect(fixture.connectionChanges).toEqual([
      {
        scope: selectedScope,
        state: { chainRef: ETHEREUM_CHAIN_REF, accounts: [ADDRESS] },
      },
    ]);
  });

  it("keeps the network and site state when a pending transaction blocks removal", async () => {
    const fixture = createFixture({ pendingTransactions: [pendingTransaction()] });
    fixture.dappConnections.openConnection(selectedScope);

    const initialTokens = fixture.assets.listTokens();

    await expect(fixture.removal.removeCustom(CUSTOM_CHAIN_REF)).rejects.toBeInstanceOf(
      NetworkHasPendingTransactionsError,
    );

    expect(fixture.commits).toEqual([]);
    expect(fixture.networks.get(CUSTOM_CHAIN_REF)).toMatchObject({ source: "custom" });
    expect(fixture.dappConnections.getNetworkSelection(selectedScope)).toEqual(dappSelection);
    expect(fixture.dappConnections.getConnectionState(selectedScope)).toEqual({
      chainRef: CUSTOM_CHAIN_REF,
      accounts: [ADDRESS],
    });
    expect(fixture.changes).toEqual([]);

    expect(fixture.assets.listTokens()).toEqual(initialTokens);
    expect(fixture.assetChanges).toEqual([]);
    expect(fixture.connectionChanges).toEqual([]);
  });

  it("does not activate removal when persistence fails", async () => {
    const failure = new PersistenceCommitError(new DOMException("Transaction aborted", "AbortError"));
    const fixture = createFixture({ commitFailure: failure });
    fixture.dappConnections.openConnection(selectedScope);
    const initialTokens = fixture.assets.listTokens();

    await expect(fixture.removal.removeCustom(CUSTOM_CHAIN_REF)).rejects.toBe(failure);

    expect(fixture.commits).toEqual([]);
    expect(fixture.networks.get(CUSTOM_CHAIN_REF)).toMatchObject({ source: "custom" });
    expect(fixture.dappConnections.getNetworkSelection(selectedScope)).toEqual(dappSelection);
    expect(fixture.dappConnections.getConnectionState(selectedScope)).toEqual({
      chainRef: CUSTOM_CHAIN_REF,
      accounts: [ADDRESS],
    });
    expect(fixture.changes).toEqual([]);

    expect(fixture.assets.listTokens()).toEqual(initialTokens);
    expect(fixture.assetChanges).toEqual([]);
    expect(fixture.connectionChanges).toEqual([]);
  });

  it("allows removal while token metadata is in flight and rejects the later add", async () => {
    const reading = Promise.withResolvers<void>();
    const response = Promise.withResolvers<void>();

    const fixture = createFixture({
      tokens: [ethereumToken],
      fetch: async (_endpoint, input) => {
        const request = JSON.parse(input?.body as string) as { id: number; params: [{ data: string }] };

        reading.resolve();
        await response.promise;

        const result =
          request.params[0].data === "0x313ce567"
            ? AbiFunction.encodeResult(AbiFunction.from("function decimals() view returns (uint8)"), 6)
            : AbiFunction.encodeResult(AbiFunction.from("function symbol() view returns (string)"), "USDC");

        return Response.json({ jsonrpc: "2.0", id: request.id, result });
      },
    });

    const adding = fixture.assets.addToken({
      namespace: "eip155",
      chainRef: CUSTOM_CHAIN_REF,
      address: "0xcccccccccccccccccccccccccccccccccccccccc",
    });
    const rejected = expect(adding).rejects.toBeInstanceOf(NetworkNotFoundError);
    await reading.promise;

    await fixture.removal.removeCustom(CUSTOM_CHAIN_REF);

    response.resolve();
    await rejected;

    expect(fixture.networks.get(CUSTOM_CHAIN_REF)).toBeNull();
    expect(fixture.assets.listTokens().map((token) => token.assetId)).toEqual([ethereumToken.assetId]);
    expect(fixture.commits).toHaveLength(1);
    expect(fixture.assetChanges).toEqual([]);
  });
});
