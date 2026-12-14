import "fake-indexeddb/auto";

import type { ChainRef } from "@arx/core/persistence";
import {
  type AccountGroupRecord,
  type CustomNetworkRecord,
  type DappNetworkSelectionRecord,
  type KeySource,
  type NetworkRpcOverrideRecord,
  type PersistenceChange,
  PersistenceCommitError,
  type TransactionRecord,
} from "@arx/core/persistence";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { createDexiePersistence } from "./createDexiePersistence.js";
import { createDexiePersistenceContext } from "./database.js";
import { createAccountsReader } from "./readers/accounts.js";
import { createPersistenceWriter } from "./writer.js";

const ACCOUNT_A = "eip155:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ACCOUNT_B = "eip155:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const databaseConnections: Array<{ close(): void | Promise<void> }> = [];
let nextDatabaseId = 0;

const createDatabaseName = (): string => `arx-persistence-test-${nextDatabaseId++}`;

const createTestPersistence = () => {
  const persistence = createDexiePersistence({ databaseName: createDatabaseName() });
  databaseConnections.push(persistence);
  return persistence;
};

const transaction = (
  transactionId: string,
  createdAt: number,
  {
    chainRef = "eip155:1",
    accountId = ACCOUNT_A,
    status = "pending",
  }: {
    chainRef?: ChainRef;
    accountId?: typeof ACCOUNT_A | typeof ACCOUNT_B;
    status?: "pending" | "confirmed";
  } = {},
): TransactionRecord => {
  const base = {
    transactionId,
    namespace: "eip155" as const,
    chainRef,
    accountId,
    initiator: { type: "wallet" } as const,
    hash: "0xd4fd4e189132273036449fc9e11198c739161b4c0116a9a2dccdfa1c492006f1" as const,
    transaction: {
      from:
        accountId === ACCOUNT_A
          ? "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
          : "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      to: null,
      value: "0x0",
      data: "0x",
      gas: "0x5208",
      nonce: "0x1",
      type: "legacy",
      gasPrice: "0x1",
    } as const,
    createdAt,
    updatedAt: createdAt,
  };

  return status === "pending"
    ? { ...base, state: { status: "pending" }, recovery: { rawTransaction: "0xdeadbeef" } }
    : {
        ...base,
        state: {
          status: "confirmed",
          confirmation: {
            blockHash: "0xabababababababababababababababababababababababababababababababab",
            blockNumber: "0x1",
            transactionIndex: "0x0",
            gasUsed: "0x5208",
          },
        },
      };
};

afterEach(async () => {
  vi.restoreAllMocks();
  for (const connection of databaseConnections.splice(0)) {
    await connection.close();
  }
});

describe("Dexie persistence boundary", () => {
  it("rolls back the source when its grouped account write fails", async () => {
    const context = createDexiePersistenceContext(createDatabaseName());
    databaseConnections.push(context.db);
    await context.ready;
    const group: AccountGroupRecord = {
      accountGroupId: "95fe9605-6848-47b8-ae46-a842cf29dd7d",
      source: { type: "private-key", keySourceId: "source-1" },
      accounts: [{ accountId: ACCOUNT_A }],
      hidden: false,
      createdAt: 1,
    };
    const source: KeySource = {
      keySourceId: "source-1",
      type: "private-key",
      createdAt: 1,
    };
    vi.spyOn(context.db.accountGroups, "put").mockRejectedValueOnce(
      new DOMException("Quota exceeded", "QuotaExceededError"),
    );

    const writing = createPersistenceWriter(context).commit([
      { persistenceType: "keySource", operation: "put", value: source },
      { persistenceType: "accountGroup", operation: "put", value: group },
    ]);
    await expect(writing).rejects.toBeInstanceOf(PersistenceCommitError);
    const reader = createAccountsReader(context);
    expect(await reader.listGroups()).toEqual([]);
    expect(await context.db.keySources.toArray()).toEqual([]);
  });

  it("updates a custom network under its chain identity and preserves its RPC override", async () => {
    const persistence = createTestPersistence();
    const customNetwork: CustomNetworkRecord = {
      definition: {
        chainRef: "eip155:1337",
        name: "Local EVM",
        isTestnet: true,
        nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      },
      defaultRpcEndpoints: ["https://custom.example"],
    };
    const rpcOverride: NetworkRpcOverrideRecord = {
      chainRef: customNetwork.definition.chainRef,
      endpoints: ["https://override.example"],
    };

    await persistence.writer.commit([
      { persistenceType: "customNetwork", operation: "put", value: customNetwork },
      { persistenceType: "networkRpcOverride", operation: "put", value: rpcOverride },
    ]);
    const updated = { ...customNetwork, definition: { ...customNetwork.definition, name: "Renamed local EVM" } };
    await persistence.writer.commit([{ persistenceType: "customNetwork", operation: "put", value: updated }]);
    expect(await persistence.readers.customNetworks.listAll()).toEqual([updated]);
    expect(await persistence.readers.networkRpcOverrides.listAll()).toEqual([rpcOverride]);
  });

  it("removes one site's saved network without removing another site's choice", async () => {
    const persistence = createTestPersistence();
    const first: DappNetworkSelectionRecord = {
      origin: "https://first.example",
      namespace: "eip155",
      chainRef: "eip155:10",
    };
    const second = { ...first, origin: "https://second.example", chainRef: "eip155:1" } as const;

    await persistence.writer.commit(
      [first, second].map(
        (value): PersistenceChange => ({ persistenceType: "dappNetworkSelection", operation: "put", value }),
      ),
    );
    expect(await persistence.readers.dappNetworkSelections.listAll()).toEqual(expect.arrayContaining([first, second]));

    await persistence.writer.commit([
      {
        persistenceType: "dappNetworkSelection",
        operation: "remove",
        key: { origin: first.origin, namespace: first.namespace },
      },
    ]);
    expect(await persistence.readers.dappNetworkSelections.listAll()).toEqual([second]);
  });
});

describe("Dexie transaction history", () => {
  it("paginates equal-timestamp transactions without skipping or repeating a record", async () => {
    const persistence = createTestPersistence();
    const records = [
      transaction("a", 100, { status: "confirmed" }),
      transaction("b", 100, { status: "confirmed" }),
      transaction("c", 200, { status: "confirmed" }),
    ];
    await persistence.writer.commit(
      records.map((value): PersistenceChange => ({ persistenceType: "transaction", operation: "put", value })),
    );

    const firstPage = await persistence.readers.transactions.list({ limit: 2 });
    expect(firstPage.transactions.map((record) => record.transactionId)).toEqual(["c", "b"]);
    assert(firstPage.nextCursor);
    const secondPage = await persistence.readers.transactions.list({ limit: 2, cursor: firstPage.nextCursor });
    expect(secondPage.transactions.map((record) => record.transactionId)).toEqual(["a"]);
    expect(secondPage.nextCursor).toBeUndefined();
  });

  it("combines account, chain and status filters", async () => {
    const persistence = createTestPersistence();
    const records = [
      transaction("match", 100),
      transaction("other-chain", 100, { chainRef: "eip155:10" }),
      transaction("other-account", 100, { accountId: ACCOUNT_B }),
      transaction("confirmed", 100, { status: "confirmed" }),
    ];
    await persistence.writer.commit(
      records.map((value): PersistenceChange => ({ persistenceType: "transaction", operation: "put", value })),
    );

    const page = await persistence.readers.transactions.list({
      accountId: ACCOUNT_A,
      chainRef: "eip155:1",
      statuses: ["pending"],
      limit: 10,
    });
    expect(page.transactions.map((record) => record.transactionId)).toEqual(["match"]);
  });

  it("filters and paginates transaction history by transfer assetId", async () => {
    const persistence = createTestPersistence();
    const usdc = {
      assetId: "eip155:1/erc20:0xcccccccccccccccccccccccccccccccccccccccc",
      symbol: "USDC",
      decimals: 6,
      amount: "100",
      to: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    } as const;

    const records: TransactionRecord[] = [
      { ...transaction("older", 100), transfer: usdc },
      { ...transaction("newer", 200), transfer: usdc },
      { ...transaction("other-asset", 300), transfer: { ...usdc, assetId: "eip155:1/native" } },
      transaction("no-transfer", 400),
    ];
    await persistence.writer.commit(
      records.map((value): PersistenceChange => ({ persistenceType: "transaction", operation: "put", value })),
    );

    const first = await persistence.readers.transactions.list({ assetId: usdc.assetId, limit: 1 });
    expect(first.transactions.map((record) => record.transactionId)).toEqual(["newer"]);
    assert(first.nextCursor);

    const second = await persistence.readers.transactions.list({
      assetId: usdc.assetId,
      cursor: first.nextCursor,
      limit: 1,
    });
    expect(second.transactions.map((record) => record.transactionId)).toEqual(["older"]);
    expect(second.nextCursor).toBeUndefined();
  });

  it("returns hashes and replacement details in history without exposing recovery bytes", async () => {
    const persistence = createTestPersistence();
    const original = transaction("original", 100);
    const replacement = {
      ...original,
      transactionId: "replacement",
      replacesTransactionId: original.transactionId,
      replacementType: "speed-up",
      hash: "0x6fe2683bd1d27cbb7a05c570693bea39e0c082ed16722e5ecadcfb7cfdbd20db",
      transaction: { ...original.transaction, gasPrice: "0x2", type: "legacy" },
      state: { status: "pending" },
      recovery: { rawTransaction: "0xcafebabe" },
      createdAt: 101,
      updatedAt: 101,
    } satisfies TransactionRecord;
    await persistence.writer.commit(
      [original, replacement].map(
        (value): PersistenceChange => ({ persistenceType: "transaction", operation: "put", value }),
      ),
    );

    const { recovery: _originalRecovery, ...publicOriginal } = original;
    const { recovery: _replacementRecovery, ...publicReplacement } = replacement;
    expect(await persistence.readers.transactions.get(replacement.transactionId)).toEqual(publicReplacement);
    expect(await persistence.readers.transactions.list({ limit: 10 })).toEqual({
      transactions: [
        publicReplacement,
        { ...publicOriginal, hash: "0xd4fd4e189132273036449fc9e11198c739161b4c0116a9a2dccdfa1c492006f1" },
      ],
    });
    expect(await persistence.readers.transactions.listPending()).toEqual(
      expect.arrayContaining([original, replacement]),
    );
  });
});
