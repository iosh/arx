import { Hash, Hex } from "ox";
import { assert, describe, expect, it, vi } from "vitest";
import { createChainJsonRpc } from "../chainJsonRpc/ChainJsonRpc.js";
import { ChainJsonRpcResponseError } from "../chainJsonRpc/errors.js";
import {
  ChainJsonRpcHttpTransportError,
  type JsonRpcHttpRequest,
  type JsonRpcHttpTransport,
} from "../chainJsonRpc/JsonRpcHttpTransport.js";
import {
  ACCOUNT_ID,
  ADDRESS,
  createAccounts,
  createNetworks,
  KEY_SOURCE_ID,
  PRIVATE_KEY,
} from "../namespaces/eip155/__tests__/fixtures.js";
import type { Eip155AccountSigning } from "../namespaces/eip155/accountSigning.js";
import { createEip155RawTransactionBroadcaster } from "../namespaces/eip155/broadcastRawTransaction.js";
import { signEip155Digest } from "../namespaces/eip155/keyring.js";
import { createEip155Rpc } from "../namespaces/eip155/rpc.js";
import { createEip155TransactionsAdapter } from "../namespaces/eip155/transactions/adapter.js";
import { TransactionMonitor } from "../namespaces/eip155/transactions/TransactionMonitor.js";
import type { PersistenceWriter } from "../persistence/corePersistence.js";
import { PersistenceCommitError } from "../persistence/errors.js";
import { createCoreMutationQueue } from "../persistence/mutationQueue.js";
import type { CoreTime } from "../time.js";
import { WalletLockedError } from "../wallet/errors.js";
import {
  isPendingTransactionRecord,
  type PendingTransactionRecord,
  type TransactionsReader,
  transactionRecordToTransaction,
} from "./persistence.js";
import type { PreparedTransaction } from "./preparedTransaction.js";
import { createTransactions, type TransactionsChanged } from "./Transactions.js";
import type { Transaction, TransactionId } from "./types.js";

const CHAIN_REF = "eip155:1";
const BLOCK_NUMBER = "0x10";
const TRANSACTION_HASH = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

const prepared = (replacesTransactionId?: TransactionId): PreparedTransaction => ({
  namespace: "eip155",
  chainRef: CHAIN_REF,
  accountId: ACCOUNT_ID,
  initiator: { type: "wallet" },
  ...(replacesTransactionId === undefined ? {} : { replacesTransactionId, replacementType: "speed-up" }),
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

const replacementTarget: Transaction = {
  ...prepared(),
  transactionId: "transaction-target",
  hash: TRANSACTION_HASH,
  transaction: {
    ...prepared().transaction,
    nonce: "0x1",
    to: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    value: "0x123",
    data: "0xabcd",
    gas: "0x10000",
  },
  state: { status: "pending" },
  createdAt: 1,
  updatedAt: 1,
};

const createFixture = (target: Transaction | null = null) => {
  const accounts = createAccounts();
  const networks = createNetworks();
  const broadcast = vi.fn(async (rawTransaction: Hex.Hex) => Hash.keccak256(rawTransaction));
  const receipt = vi.fn<(hash: Hex.Hex) => Promise<unknown>>(async () => null);
  const request = vi.fn(async ({ method, params }: JsonRpcHttpRequest): Promise<unknown> => {
    if (method === "eth_getBlockByNumber") return { gasLimit: "0x1c9c380" };
    if (method === "eth_feeHistory") return { baseFeePerGas: [], reward: [] };
    if (method === "eth_getBalance") return "0xde0b6b3a7640000";
    if (method === "eth_getTransactionCount") return "0x1";
    if (method === "eth_blockNumber") return BLOCK_NUMBER;
    if (method === "eth_getCode") return "0x";
    if (method === "eth_gasPrice") return "0x30";
    if (method === "eth_estimateGas") return "0x88b8";
    if (method === "eth_sendRawTransaction") {
      assert(Array.isArray(params) && Hex.validate(params[0]));
      return broadcast(params[0]);
    }
    if (method === "eth_getTransactionReceipt") {
      assert(Array.isArray(params) && Hex.validate(params[0]));
      return receipt(params[0]);
    }
    throw new Error(`Unexpected RPC method: ${method}`);
  });
  const rpcOptions = { endpoints: networks, transport: { request: request as JsonRpcHttpTransport["request"] } };
  const eip155Rpc = createEip155Rpc({ chainJsonRpc: createChainJsonRpc(rpcOptions) });
  const records = new Map<TransactionId, Transaction>();
  const pendingRecords = new Map<TransactionId, PendingTransactionRecord>();
  if (target) records.set(target.transactionId, target);
  const listPending = vi.fn<TransactionsReader["listPending"]>(async () => [...pendingRecords.values()]);
  const reader: TransactionsReader = {
    get: async (id) => records.get(id) ?? null,
    list: async () => ({ transactions: [] }),
    listPending,
  };
  const signDigest = vi.fn<Eip155AccountSigning["signDigest"]>(async (input) => {
    const privateKey = Hex.toBytes(`0x${PRIVATE_KEY}`);
    try {
      return signEip155Digest({ ...input, privateKey });
    } finally {
      privateKey.fill(0);
    }
  });
  const adapter = createEip155TransactionsAdapter({
    eip155Rpc,
    broadcastRawTransaction: createEip155RawTransactionBroadcaster(rpcOptions),
    pendingTransactionsReader: reader,
    signing: { signDigest },
  });
  const commit = vi.fn<PersistenceWriter["commit"]>(async (changes) => {
    for (const change of changes) {
      assert(change.persistenceType === "transaction");
      if (change.operation === "put") {
        records.set(change.value.transactionId, transactionRecordToTransaction(change.value));
        if (isPendingTransactionRecord(change.value)) {
          pendingRecords.set(change.value.transactionId, change.value);
        } else {
          pendingRecords.delete(change.value.transactionId);
        }
      } else {
        records.delete(change.key);
        pendingRecords.delete(change.key);
      }
    }
  });
  const publishChanged = vi.fn<(change: TransactionsChanged) => void>();
  const schedule = vi.fn<CoreTime["schedule"]>(() => () => {});
  const time = { now: () => 100, schedule };
  const mutations = createCoreMutationQueue({ commit });
  const adapters = { eip155: adapter };
  const monitor = new TransactionMonitor({
    eip155Rpc,
    broadcast: adapter.broadcast,
    mutations,
    time,
    publishChanged,
  });
  const transactions = createTransactions({
    readers: { transactions: reader },
    accounts,
    networks,
    mutations,
    time,
    adapters,
    monitor,
    publishChanged,
  });

  return {
    transactions,
    accounts,
    networks,
    records,
    commit,
    request,
    broadcast,
    receipt,
    signDigest,
    listPending,
    schedule,
    publishChanged,
  };
};

const committedRecord = (commit: ReturnType<typeof createFixture>["commit"], call = 0) => {
  const changes = commit.mock.calls[call]?.[0];
  assert(changes?.length === 1);
  const change = changes[0];
  assert(change?.persistenceType === "transaction" && change.operation === "put");
  return change.value;
};

describe("Transactions.submit", () => {
  it("commits the hash and signed bytes before broadcasting those exact bytes", async () => {
    const fixture = createFixture();
    const persistence = Promise.withResolvers<void>();
    const write = fixture.commit.getMockImplementation();
    assert(write);
    fixture.commit.mockImplementationOnce(async (changes) => {
      await persistence.promise;
      await write(changes);
    });

    const pending = fixture.transactions.submit(prepared());
    try {
      await vi.waitFor(() => expect(fixture.commit).toHaveBeenCalledOnce());
      const record = committedRecord(fixture.commit);
      assert(record.recovery);
      expect(record.hash).toBe(Hash.keccak256(record.recovery.rawTransaction));
      expect(fixture.broadcast).not.toHaveBeenCalled();
      expect(fixture.publishChanged).not.toHaveBeenCalled();
    } finally {
      persistence.resolve();
    }
    const submission = await pending;
    const record = committedRecord(fixture.commit);
    assert(record.recovery);

    expect(submission).toEqual({
      namespace: "eip155",
      transactionId: record.transactionId,
      status: "accepted",
      transactionHash: record.hash,
    });
    const transaction = await fixture.transactions.get(submission.transactionId);
    expect(transaction).toMatchObject({
      chainRef: CHAIN_REF,
      accountId: ACCOUNT_ID,
      hash: record.hash,
      state: { status: "pending" },
    });
    expect(transaction).not.toHaveProperty("recovery");
    expect(fixture.broadcast).toHaveBeenCalledWith(record.recovery.rawTransaction);
    expect(fixture.publishChanged).toHaveBeenCalledWith({
      type: "transactionsChanged",
      transactionIds: [submission.transactionId],
      chainRefs: [CHAIN_REF],
    });
  });

  it("does not broadcast or publish when the recovery commit fails", async () => {
    const fixture = createFixture();
    const failure = new PersistenceCommitError(new Error("IndexedDB transaction aborted"));
    fixture.commit.mockRejectedValueOnce(failure);

    await expect(fixture.transactions.submit(prepared())).rejects.toBe(failure);
    expect(fixture.broadcast).not.toHaveBeenCalled();
    expect(fixture.publishChanged).not.toHaveBeenCalled();
    expect(fixture.schedule).not.toHaveBeenCalled();
  });

  it.each([
    [
      "0x1",
      "confirmed",
      new ChainJsonRpcResponseError({ rpcCode: -32003, message: "insufficient funds for transfer" }),
    ],
    ["0x0", "failed", new ChainJsonRpcHttpTransportError("RPC connection lost.")],
  ] as const)("returns accepted for a %s receipt even when broadcast later errors", async (receiptStatus, status, error) => {
    const fixture = createFixture();
    const broadcast = Promise.withResolvers<Hex.Hex>();
    fixture.broadcast.mockReturnValueOnce(broadcast.promise);

    const submitting = fixture.transactions.submit(prepared());
    await vi.waitFor(() => expect(fixture.broadcast).toHaveBeenCalledOnce());
    const { transactionId, hash } = committedRecord(fixture.commit);
    try {
      fixture.receipt.mockImplementation(async (requestedHash) =>
        requestedHash === hash
          ? {
              transactionHash: hash,
              blockHash: TRANSACTION_HASH,
              blockNumber: "0x2",
              transactionIndex: "0x0",
              gasUsed: "0x5208",
              contractAddress: null,
              status: receiptStatus,
            }
          : null,
      );
      const inspect = fixture.schedule.mock.lastCall?.[1];
      assert(inspect);
      inspect();
      await vi.waitFor(async () => {
        await expect(fixture.transactions.get(transactionId)).resolves.toMatchObject({
          state: { status },
        });
      });
    } finally {
      broadcast.reject(error);
    }

    const submission = await submitting;
    expect(submission).toEqual({ namespace: "eip155", transactionId, status: "accepted", transactionHash: hash });
    await expect(fixture.transactions.get(transactionId)).resolves.toMatchObject({ hash, state: { status } });
  });

  it("removes a rejected cancellation record so the original transaction stays pending", async () => {
    const fixture = createFixture(replacementTarget);
    const replacement = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "cancel",
    });
    assert(replacement.status === "ready");
    expect(replacement.prepared.transaction).toMatchObject({
      to: ADDRESS,
      value: "0x0",
      data: "0x",
      gas: "0x88b8",
      gasPrice: "0x30",
    });
    expect(replacement.prepared.transaction).not.toHaveProperty("nonce");
    fixture.broadcast.mockRejectedValueOnce(
      new ChainJsonRpcResponseError({
        rpcCode: -32_000,
        message: "insufficient funds",
        data: { available: "0x0" },
      }),
    );

    const submission = await fixture.transactions.submit(replacement.prepared);
    const pending = committedRecord(fixture.commit);

    expect(pending.transactionId).not.toBe(replacementTarget.transactionId);
    const failure = { type: "broadcast", code: -32_000, message: "insufficient funds", data: { available: "0x0" } };
    expect(submission).toEqual({
      namespace: "eip155",
      transactionId: pending.transactionId,
      status: "rejected",
      failure,
    });
    expect(fixture.commit).toHaveBeenCalledTimes(2);
    expect(fixture.commit).toHaveBeenNthCalledWith(2, [
      { persistenceType: "transaction", operation: "remove", key: pending.transactionId },
    ]);
    await expect(fixture.transactions.get(submission.transactionId)).resolves.toBeNull();
    await expect(fixture.transactions.get(replacementTarget.transactionId)).resolves.toEqual(replacementTarget);
  });

  it.each([
    ["a lost connection", new ChainJsonRpcHttpTransportError("RPC connection lost.")],
    ["a nonce-too-low reply", new ChainJsonRpcResponseError({ rpcCode: -32003, message: "nonce too low" })],
  ])("keeps tracking the transaction after %s", async (_description, error) => {
    const fixture = createFixture();
    fixture.broadcast.mockRejectedValueOnce(error);
    const endpoints = fixture.networks.getRpcEndpoints(CHAIN_REF);
    expect(endpoints.length).toBeGreaterThan(1);

    const submission = await fixture.transactions.submit(prepared());

    const record = committedRecord(fixture.commit);
    expect(submission).toEqual({ namespace: "eip155", transactionId: record.transactionId, status: "unknown" });
    expect(record.recovery).toBeDefined();
    await expect(fixture.transactions.get(submission.transactionId)).resolves.toMatchObject({
      hash: record.hash,
      state: { status: "pending" },
    });
    expect(fixture.commit).toHaveBeenCalledOnce();
    const broadcastEndpoints = fixture.request.mock.calls
      .map(([request]) => request)
      .filter(({ method }) => method === "eth_sendRawTransaction")
      .map(({ endpoint }) => endpoint);
    expect(broadcastEndpoints).toEqual([endpoints[0]]);

    const inspect = fixture.schedule.mock.lastCall?.[1];
    assert(inspect);
    inspect();
    await vi.waitFor(() => expect(fixture.receipt).toHaveBeenCalledWith(record.hash));
  });

  it("rechecks the member after nonce RPC completes and before signing", async () => {
    const fixture = createFixture();
    const nonce = Promise.withResolvers<string>();
    fixture.request.mockReturnValueOnce(nonce.promise);

    const submission = fixture.transactions.submit(prepared());
    await vi.waitFor(() => expect(fixture.request).toHaveBeenCalled());
    const removal = fixture.accounts.prepareRemoveSourceGroups(KEY_SOURCE_ID);
    assert(removal.update);
    removal.update.activate();
    nonce.resolve("0x1");

    await expect(submission).rejects.toMatchObject({ code: "account.not_found" });
    expect(fixture.signDigest).not.toHaveBeenCalled();
    expect(fixture.commit).not.toHaveBeenCalled();
    expect(fixture.request).not.toHaveBeenCalledWith(expect.objectContaining({ method: "eth_sendRawTransaction" }));
  });

  it("does not create or broadcast a record when the wallet locks before signing", async () => {
    const fixture = createFixture();
    fixture.signDigest.mockRejectedValueOnce(new WalletLockedError());

    await expect(fixture.transactions.submit(prepared())).rejects.toMatchObject({
      code: "eip155.transaction.signing_unavailable",
    });
    expect(fixture.commit).not.toHaveBeenCalled();
    expect(fixture.broadcast).not.toHaveBeenCalled();
  });

  it("rejects a replacement whose target was removed", async () => {
    const fixture = createFixture();

    await expect(fixture.transactions.submit(prepared(replacementTarget.transactionId))).rejects.toMatchObject({
      code: "transaction.not_found",
    });
    expect(fixture.signDigest).not.toHaveBeenCalled();
    expect(fixture.commit).not.toHaveBeenCalled();
  });

  it("allows chained replacement when an earlier pending replacement already exists", async () => {
    const fixture = createFixture(replacementTarget);
    const first = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "speed-up",
    });
    assert(first.status === "ready");
    const firstSubmission = await fixture.transactions.submit(first.prepared);
    expect(firstSubmission.status).toBe("accepted");

    const firstRecord = committedRecord(fixture.commit);

    await expect(fixture.transactions.submit(first.prepared)).rejects.toMatchObject({
      code: "transaction.replacement_unavailable",
      details: { reason: "superseded" },
    });

    const second = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "speed-up",
    });
    assert(second.status === "ready");
    const secondSubmission = await fixture.transactions.submit(second.prepared);
    expect(secondSubmission.status).toBe("accepted");
    expect(committedRecord(fixture.commit, 1).replacesTransactionId).toBe(firstRecord.transactionId);
  });

  it("checks for delegated account code again before signing a cancellation", async () => {
    const fixture = createFixture(replacementTarget);
    const replacement = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "cancel",
    });
    assert(replacement.status === "ready");
    const respond = fixture.request.getMockImplementation();
    assert(respond);
    // A reorg replaced the transaction that used the preceding nonce with a delegation.
    fixture.request.mockClear();
    fixture.request.mockImplementation((input) =>
      input.method === "eth_getCode"
        ? Promise.resolve("0xef0100aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        : respond(input),
    );

    await expect(fixture.transactions.submit(replacement.prepared)).rejects.toMatchObject({
      code: "eip155.transaction.cancellation_unavailable",
      details: { reason: "account_has_code" },
    });
    expect(fixture.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "eth_getTransactionCount", params: [ADDRESS, BLOCK_NUMBER] }),
    );
    expect(fixture.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "eth_getCode", params: [ADDRESS, BLOCK_NUMBER] }),
    );
    expect(fixture.signDigest).not.toHaveBeenCalled();
    expect(fixture.commit).not.toHaveBeenCalled();
  });

  it("persists transfer snapshots on submit and speed-up, but omits them on cancel", async () => {
    const transfer = {
      assetId: "eip155:1/native",
      symbol: "ETH",
      decimals: 18,
      amount: "291",
      to: "0x52908400098527886e0f7030069857d2e4169ee7",
    } as const;

    const target: Transaction = { ...replacementTarget, transfer };
    const fixture = createFixture(target);

    const speedUp = await fixture.transactions.prepareReplacement({
      transactionId: target.transactionId,
      type: "speed-up",
    });
    assert(speedUp.status === "ready");
    expect(speedUp.prepared.transfer).toEqual(transfer);
    await fixture.transactions.submit(speedUp.prepared);
    expect(committedRecord(fixture.commit).transfer).toEqual(transfer);

    const cancel = await fixture.transactions.prepareReplacement({
      transactionId: target.transactionId,
      type: "cancel",
    });
    assert(cancel.status === "ready");
    expect(cancel.prepared.transfer).toBeUndefined();
  });

  it("recognizes a cancelled replacement settled before its broadcast error returns", async () => {
    const fixture = createFixture(replacementTarget);
    const cancel = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "cancel",
    });
    assert(cancel.status === "ready");

    fixture.broadcast.mockImplementationOnce(async () => {
      const cancelRecord = committedRecord(fixture.commit);
      fixture.records.delete(cancelRecord.transactionId);
      fixture.records.set(replacementTarget.transactionId, {
        ...replacementTarget,
        hash: cancelRecord.hash,
        state: {
          status: "cancelled",
          confirmation: {
            blockHash: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
            blockNumber: "0xa",
            transactionIndex: "0x0",
            gasUsed: "0x5208",
          },
        },
        updatedAt: 200,
      });
      throw new ChainJsonRpcResponseError({ rpcCode: -32000, message: "nonce too low" });
    });

    const submission = await fixture.transactions.submit(cancel.prepared);
    expect(submission).toMatchObject({
      namespace: "eip155",
      transactionId: replacementTarget.transactionId,
      status: "accepted",
    });
  });

  it("relinks child replacements and removes a rejected intermediate replacement node", async () => {
    const fixture = createFixture(replacementTarget);
    const first = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "speed-up",
    });
    assert(first.status === "ready");

    const firstBroadcastStarted = Promise.withResolvers<void>();
    const firstBroadcastResult = Promise.withResolvers<Hex.Hex>();
    fixture.broadcast.mockImplementationOnce(() => {
      firstBroadcastStarted.resolve();
      return firstBroadcastResult.promise;
    });

    const firstPromise = fixture.transactions.submit(first.prepared);
    await firstBroadcastStarted.promise;
    const firstRecord = committedRecord(fixture.commit);

    const second = await fixture.transactions.prepareReplacement({
      transactionId: replacementTarget.transactionId,
      type: "cancel",
    });
    assert(second.status === "ready");
    const secondSubmission = await fixture.transactions.submit(second.prepared);
    expect(secondSubmission.status).toBe("accepted");

    firstBroadcastResult.reject(
      new ChainJsonRpcResponseError({ rpcCode: -32000, message: "replacement transaction underpriced" }),
    );
    expect((await firstPromise).status).toBe("rejected");

    expect(fixture.records.get(firstRecord.transactionId)).toBeUndefined();
    expect(fixture.records.get(secondSubmission.transactionId)).toMatchObject({
      replacesTransactionId: replacementTarget.transactionId,
      rootTransactionId: replacementTarget.transactionId,
    });
  });
});
