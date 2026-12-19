import { describe, expect, it, vi } from "vitest";
import { Approvals } from "../../../approvals/Approvals.js";
import { createChainJsonRpc } from "../../../chainJsonRpc/ChainJsonRpc.js";
import { createJsonRpcHttpTransport } from "../../../chainJsonRpc/JsonRpcHttpTransport.js";
import type { JsonRpcParams } from "../../../chainJsonRpc/types.js";
import { createDappConnections } from "../../../dappConnections/__tests__/DappConnections.testSupport.js";
import { routeDappRequest } from "../../../dappConnections/routeDappRequest.js";
import type { Transactions } from "../../../transactions/Transactions.js";
import { ACCOUNT_ID, ADDRESS } from "../__tests__/fixtures.js";
import type * as Eip155 from "../transactions/types.js";
import { decodeSendTransactionParams } from "./transactionParams.js";
import { createEip155DappTransactionHandlers } from "./transactions.js";

const SCOPE = { origin: "https://dapp.example", namespace: "eip155" } as const;
const CHAIN_REF = "eip155:1";
const RECIPIENT = "0x0000000000000000000000000000000000000001";
const TRANSACTION_HASH: `0x${string}` = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

const PREPARED_LEGACY_TRANSACTION: Eip155.PreparedTransaction = {
  type: "legacy",
  from: ADDRESS,
  to: RECIPIENT,
  value: "0x1",
  data: "0x",
  gas: "0x5208",
  gasPrice: "0x2",
};

const createHarness = () => {
  const { accounts, permissions, dappConnections, networks } = createDappConnections({
    permissions: [{ ...SCOPE, accountIds: [ACCOUNT_ID] }],
  });
  dappConnections.openConnection(SCOPE);
  const approvals = new Approvals({
    time: { now: () => 1 },
    publishChanged: () => {},
  });
  const submit = vi.fn<Transactions["submit"]>(async () => ({
    namespace: "eip155",
    transactionId: "transaction-1",
    status: "accepted",
    transactionHash: TRANSACTION_HASH,
  }));
  const { sendTransaction } = createEip155DappTransactionHandlers({
    accounts,
    permissions,
    requestApproval: approvals.request.bind(approvals),
    transactions: { submit },
  });

  const chainJsonRpc = createChainJsonRpc({ endpoints: networks, transport: createJsonRpcHttpTransport() });
  const namespaceRequests = {
    namespaceMethods: new Map([["eth_sendTransaction", sendTransaction]]),
    nodeReadMethods: new Set<string>(),
  };
  const request = (params: JsonRpcParams) =>
    routeDappRequest({
      namespaceRequests,
      chainJsonRpc,
      request: {
        origin: SCOPE.origin,
        chainRef: CHAIN_REF,
        method: "eth_sendTransaction",
        params,
      },
    });
  const nextApproval = async () => {
    await vi.waitFor(() => expect(approvals.list()).toHaveLength(1));
    const approval = approvals.list()[0];
    if (approval?.type !== "sendTransaction") throw new Error("Expected a send transaction approval.");
    return approval;
  };
  const approve = async (input: Eip155.PreparedTransaction = PREPARED_LEGACY_TRANSACTION) => {
    const approval = await nextApproval();
    approvals.approve({ approvalId: approval.approvalId, type: approval.type, input });
    return approval;
  };

  return { approvals, dappConnections, submit, request, nextApproval, approve };
};

const legacyRequest = {
  from: ADDRESS,
  to: RECIPIENT,
  value: "0x1",
  gasPrice: "0x2",
  nonce: "0x9",
  chainId: "0x1",
  type: "0x0",
};

describe("EIP-155 dapp transactions", () => {
  it("decodes transaction types and ignores a dapp nonce", () => {
    const cases = [
      {
        request: { from: ADDRESS, to: RECIPIENT, gasLimit: "0x005208", extraField: "ignored" },
        expected: { type: "auto", to: RECIPIENT, gas: "0x5208" },
      },
      {
        request: { from: ADDRESS, to: "", data: "0x60806040" },
        expected: { type: "auto", to: null, data: "0x60806040" },
      },
      {
        request: { from: ADDRESS, to: RECIPIENT, accessList: [] },
        expected: { type: "eip2930", accessList: [] },
      },
      {
        request: legacyRequest,
        expected: { type: "legacy", gasPrice: "0x2" },
      },
      {
        request: { ...legacyRequest, type: "0x1", accessList: [] },
        expected: { type: "eip2930", gasPrice: "0x2", accessList: [] },
      },
      {
        request: {
          from: ADDRESS,
          to: RECIPIENT,
          value: "0x1",
          chainId: "0x1",
          type: "0x2",
          maxFeePerGas: "0x3",
          maxPriorityFeePerGas: "0x1",
          accessList: [],
        },
        expected: {
          type: "eip1559",
          maxFeePerGas: "0x3",
          maxPriorityFeePerGas: "0x1",
          accessList: [],
        },
      },
    ] as const;

    for (const testCase of cases) {
      expect(decodeSendTransactionParams([testCase.request], "eth_sendTransaction").transaction).toMatchObject(
        testCase.expected,
      );
    }

    expect(decodeSendTransactionParams([legacyRequest], "eth_sendTransaction").transaction).not.toHaveProperty("nonce");
  });

  it("approves the decoded transaction intent and submits with confirmed fees", async () => {
    const harness = createHarness();

    const pending = harness.request([legacyRequest]);
    const approval = await harness.approve();

    expect(approval.request).toEqual({
      chainRef: CHAIN_REF,
      from: ADDRESS,
      transaction: expect.objectContaining({
        type: "legacy",
        to: RECIPIENT,
        value: "0x1",
        gasPrice: "0x2",
      }),
    });
    await expect(pending).resolves.toBe(TRANSACTION_HASH);
    expect(harness.submit).toHaveBeenCalledWith({
      namespace: "eip155",
      chainRef: CHAIN_REF,
      accountId: ACCOUNT_ID,
      initiator: { type: "dapp", origin: SCOPE.origin },
      transaction: PREPARED_LEGACY_TRANSACTION,
    });
  });

  it("rejects invalid transaction parameters before requesting approval", async () => {
    const harness = createHarness();
    const invalidRequests = [
      { ...legacyRequest, chainId: "0x2" },
      { ...legacyRequest, gas: "0x0" },
      { ...legacyRequest, maxFeePerGas: "0x2" },
      { ...legacyRequest, type: "0x3" },
      { ...legacyRequest, from: ADDRESS.slice(2) },
      { from: ADDRESS },
      { from: ADDRESS, to: ADDRESS, data: "0x1234" },
    ];

    for (const request of invalidRequests) {
      await expect(harness.request([request])).rejects.toMatchObject({ code: "global.rpc.invalid_params" });
    }
    expect(harness.approvals.list()).toEqual([]);
  });

  it("does not submit a rejected approval", async () => {
    const harness = createHarness();

    const pending = harness.request([legacyRequest]);
    const approval = await harness.nextApproval();
    harness.approvals.reject(approval.approvalId);

    await expect(pending).rejects.toMatchObject({ code: "global.rpc.user_rejected_request" });
    expect(harness.submit).not.toHaveBeenCalled();
  });
});
