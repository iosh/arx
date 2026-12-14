import type { Address } from "ox/Address";
import type { Hex } from "ox/Hex";
import { describe, expect, it, vi } from "vitest";
import type { ChainJsonRpc, ChainJsonRpcRequest } from "../../../chainJsonRpc/ChainJsonRpc.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import type { PendingTransactionRecord } from "../../../transactions/persistence.js";
import { createEip155Rpc } from "../rpc.js";
import { createEip155NonceCoordinator } from "./nonceCoordinator.js";
import type * as Eip155 from "./types.js";

const CHAIN_REF: ChainRef = "eip155:1";
const OTHER_CHAIN_REF: ChainRef = "eip155:137";
const FROM = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER_FROM = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const transaction = (from: Address): Eip155.PreparedTransaction => ({
  from,
  to: null,
  value: "0x0",
  data: "0x",
  gas: "0x5208",
  type: "legacy",
  gasPrice: "0x1",
});

const pendingRecord = (input: {
  transactionId: string;
  chainRef?: ChainRef;
  from?: Address;
  nonce: Hex;
  replacesTransactionId?: string;
}): PendingTransactionRecord => ({
  transactionId: input.transactionId,
  namespace: "eip155",
  chainRef: input.chainRef ?? CHAIN_REF,
  accountId: `eip155:${(input.from ?? FROM).slice(2)}`,
  initiator: { type: "wallet" },
  hash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  ...(input.replacesTransactionId === undefined ? {} : { replacesTransactionId: input.replacesTransactionId }),
  transaction: { ...transaction(input.from ?? FROM), nonce: input.nonce },
  state: { status: "pending" },
  recovery: { rawTransaction: "0xdeadbeef" },
  createdAt: 1,
  updatedAt: 1,
});

const createRpc = (nonce: Hex) => {
  const request = vi.fn(async (_input: ChainJsonRpcRequest) => nonce);
  const chainJsonRpc: ChainJsonRpc = {
    request: async <TResult>(input: ChainJsonRpcRequest) => (await request(input)) as TResult,
  };
  return createEip155Rpc({ chainJsonRpc });
};

describe("EIP-155 nonce coordination", () => {
  it("serializes one sender through commit while another sender remains independent", async () => {
    let pending: readonly PendingTransactionRecord[] = [
      pendingRecord({ transactionId: "pending-5", nonce: "0x5" }),
      pendingRecord({ transactionId: "replacement-5", nonce: "0x5", replacesTransactionId: "pending-5" }),
      pendingRecord({ transactionId: "pending-8", nonce: "0x8" }),
      pendingRecord({ transactionId: "other-chain-6", chainRef: OTHER_CHAIN_REF, nonce: "0x6" }),
      pendingRecord({ transactionId: "other-sender-6", from: OTHER_FROM, nonce: "0x6" }),
    ];
    const coordinator = createEip155NonceCoordinator({
      eip155Rpc: createRpc("0x5"),
      listPending: async () => pending,
    });
    let releaseFirst!: () => void;
    const firstPaused = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let notifyFirstStarted!: () => void;
    const firstStarted = new Promise<void>((resolve) => {
      notifyFirstStarted = resolve;
    });
    let secondStarted = false;

    const first = coordinator.withTransactionNonce(
      { chainRef: CHAIN_REF, transaction: transaction(FROM) },
      async (signable) => {
        expect(signable.nonce).toBe("0x6");
        pending = [...pending, pendingRecord({ transactionId: "pending-6", nonce: signable.nonce })];
        notifyFirstStarted();
        await firstPaused;
        return signable.nonce;
      },
    );
    await firstStarted;

    const second = coordinator.withTransactionNonce(
      { chainRef: CHAIN_REF, transaction: transaction(FROM) },
      async (signable) => {
        secondStarted = true;
        return signable.nonce;
      },
    );
    const otherSender = coordinator.withTransactionNonce(
      { chainRef: CHAIN_REF, transaction: transaction(OTHER_FROM) },
      async (signable) => signable.nonce,
    );

    await expect(otherSender).resolves.toBe("0x5");
    expect(secondStarted).toBe(false);

    releaseFirst();
    await expect(first).resolves.toBe("0x6");
    await expect(second).resolves.toBe("0x7");
  });
});
