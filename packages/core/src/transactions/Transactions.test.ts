import { describe, expect, it, vi } from "vitest";
import { createChainJsonRpc } from "../chainJsonRpc/ChainJsonRpc.js";
import type { JsonRpcHttpRequest, JsonRpcHttpTransport } from "../chainJsonRpc/JsonRpcHttpTransport.js";
import { ACCOUNT_ID, ADDRESS, createAccounts, createNetworks } from "../namespaces/eip155/__tests__/fixtures.js";
import { createEip155RawTransactionBroadcaster } from "../namespaces/eip155/broadcastRawTransaction.js";
import { createEip155Rpc } from "../namespaces/eip155/rpc.js";
import { createEip155TransactionsAdapter } from "../namespaces/eip155/transactions/adapter.js";
import { createCoreMutationQueue } from "../persistence/mutationQueue.js";
import type { PendingTransactionRecord, TransactionsReader } from "./persistence.js";
import type { PrepareTransactionInput } from "./preparedTransaction.js";
import { createTransactions } from "./Transactions.js";
import type { Transaction } from "./types.js";

const CHAIN_REF = "eip155:1";
const input: PrepareTransactionInput = {
  namespace: "eip155",
  chainRef: CHAIN_REF,
  accountId: ACCOUNT_ID,
  initiator: { type: "wallet" },
  transaction: { type: "auto", gas: "0x5208" },
};

const target: Transaction = {
  transactionId: "transaction-1",
  namespace: "eip155",
  chainRef: CHAIN_REF,
  accountId: ACCOUNT_ID,
  initiator: { type: "dapp", origin: "https://example.com" },
  transaction: {
    from: ADDRESS,
    to: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    value: "0x0",
    data: "0x",
    gas: "0x5208",
    nonce: "0x1",
    type: "legacy",
    gasPrice: "0x1",
  },
  state: { status: "pending" },
  createdAt: 1,
  updatedAt: 1,
};

const pendingReplacement: PendingTransactionRecord = {
  ...target,
  transactionId: "transaction-2",
  replacesTransactionId: target.transactionId,
  state: { status: "pending" },
  recovery: { rawTransaction: "0xcafebabe" },
};

const createFixture = (transaction: Transaction | null = null, pending: readonly PendingTransactionRecord[] = []) => {
  const request = vi.fn(async ({ method }: JsonRpcHttpRequest): Promise<unknown> => {
    if (method === "eth_getBlockByNumber") return { gasLimit: "0x1c9c380" };
    if (method === "eth_getTransactionCount") return "0x1";
    if (method === "eth_gasPrice") return "0x1";
    throw new Error(`Unexpected RPC method: ${method}`);
  });
  const networks = createNetworks();
  const rpcOptions = { endpoints: networks, transport: { request: request as JsonRpcHttpTransport["request"] } };
  const reader: TransactionsReader = {
    get: async () => transaction,
    list: async () => ({ transactions: [] }),
    listPending: async () => pending,
  };
  const adapter = createEip155TransactionsAdapter({
    eip155Rpc: createEip155Rpc({ chainJsonRpc: createChainJsonRpc(rpcOptions) }),
    broadcastRawTransaction: createEip155RawTransactionBroadcaster(rpcOptions),
    pendingTransactionsReader: reader,
    signing: {
      signDigest: async () => {
        throw new Error("Unexpected transaction signature.");
      },
    },
  });
  const transactions = createTransactions({
    readers: { transactions: reader },
    accounts: createAccounts(),
    networks,
    adapters: { eip155: adapter },
    mutations: createCoreMutationQueue({ commit: async () => {} }),
    time: { now: () => 1 },
    monitor: { track: () => {}, untrack: () => {} },
    publishChanged: () => {},
  });

  return { transactions, request };
};

describe("Transactions", () => {
  it("prepares the requested member independently of the selected wallet group", async () => {
    const { transactions } = createFixture();

    await expect(transactions.prepare(input)).resolves.toEqual({
      ...input,
      transaction: {
        from: ADDRESS,
        to: null,
        value: "0x0",
        data: "0x",
        gas: "0x5208",
        type: "legacy",
        gasPrice: "0x1",
      },
    });
  });

  it.each([
    {
      missing: "member",
      request: {
        ...input,
        accountId: "eip155:0000000000000000000000000000000000000004",
      } satisfies PrepareTransactionInput,
      code: "account.not_found",
    },
    {
      missing: "network",
      request: { ...input, chainRef: "eip155:999999" } satisfies PrepareTransactionInput,
      code: "network.not_found",
    },
  ])("rejects a removed $missing before requesting RPC", async (testCase) => {
    const { transactions, request } = createFixture();

    await expect(transactions.prepare(testCase.request)).rejects.toMatchObject({ code: testCase.code });
    expect(request).not.toHaveBeenCalled();
  });

  it("prepares a wallet replacement using the original transaction's member and chain", async () => {
    const { transactions } = createFixture(target);

    await expect(
      transactions.prepareReplacement({ transactionId: target.transactionId, type: "speed-up" }),
    ).resolves.toMatchObject({
      namespace: "eip155",
      chainRef: target.chainRef,
      accountId: target.accountId,
      initiator: { type: "wallet" },
      replacesTransactionId: target.transactionId,
      replacementType: "speed-up",
      transaction: {
        from: ADDRESS,
        to: target.transaction.to,
        gasPrice: "0x2",
      },
    });
  });

  it.each([
    { reason: "removed", target: null, pending: [], code: "transaction.not_found" },
    {
      reason: "terminal",
      target: {
        ...target,
        state: { status: "replaced", replacement: { type: "external" } },
      } satisfies Transaction,
      pending: [],
      code: "transaction.replacement_unavailable",
    },
    {
      reason: "already being replaced",
      target,
      pending: [pendingReplacement],
      code: "transaction.replacement_unavailable",
    },
  ])("rejects replacement preparation when the target is $reason", async (testCase) => {
    const { transactions, request } = createFixture(testCase.target, testCase.pending);

    await expect(
      transactions.prepareReplacement({ transactionId: target.transactionId, type: "cancel" }),
    ).rejects.toMatchObject({ code: testCase.code });
    expect(request).not.toHaveBeenCalled();
  });
});
