import { Hex, Secp256k1, Signature } from "ox";
import * as Hash from "ox/Hash";
import * as TxEnvelopeEip1559 from "ox/TxEnvelopeEip1559";
import * as TxEnvelopeEip2930 from "ox/TxEnvelopeEip2930";
import * as TxEnvelopeLegacy from "ox/TxEnvelopeLegacy";
import { assert, describe, expect, it, vi } from "vitest";
import { ChainJsonRpcResponseError } from "../../../chainJsonRpc/errors.js";
import { ACCOUNT_ID, ADDRESS as FROM, PRIVATE_KEY } from "../__tests__/fixtures.js";
import type { Eip155AccountSigning } from "../accountSigning.js";
import { createEip155RawTransactionBroadcaster } from "../broadcastRawTransaction.js";
import { chainRefFromChainId, MAX_EIP155_CHAIN_ID } from "../chainId.js";
import { Eip155InvalidChainIdError } from "../errors.js";
import { signEip155Digest } from "../keyring.js";
import { createEip155TransactionSubmitter } from "./submitTransaction.js";
import type * as Eip155 from "./types.js";

const CHAIN_REF = "eip155:1";
const RPC_ENDPOINT = "https://rpc.example";
const TO = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const ACCESS_LIST = [
  {
    address: TO,
    storageKeys: ["0x0000000000000000000000000000000000000000000000000000000000000000"],
  },
] as const;

const signedTransaction = (rawTransaction: `0x${string}` = "0xdeadbeef"): Eip155.SignedTransaction => ({
  namespace: "eip155",
  chainRef: CHAIN_REF,
  hash: Hash.keccak256(rawTransaction),
  transaction: {
    from: FROM,
    to: null,
    value: "0x0",
    data: "0x",
    gas: "0x5208",
    nonce: "0x1",
    type: "legacy",
    gasPrice: "0x1",
  },
  recovery: { rawTransaction },
});

const createRpc = () => {
  const request = vi.fn().mockRejectedValue(new Error("Unexpected RPC request."));
  const broadcastRawTransaction = createEip155RawTransactionBroadcaster({
    endpoints: { getRpcEndpoints: () => [RPC_ENDPOINT] },
    transport: { request },
  });
  return { broadcastRawTransaction, request };
};

const createSigning = () => {
  const signDigest = vi.fn<Eip155AccountSigning["signDigest"]>(async ({ digest }) => {
    const privateKey = Hex.toBytes(`0x${PRIVATE_KEY}`);
    try {
      return signEip155Digest({ digest, privateKey });
    } finally {
      privateKey.fill(0);
    }
  });
  const signing = { signDigest } satisfies Eip155AccountSigning;

  return { signing, signDigest };
};

describe("EIP-155 transaction submission", () => {
  it("signs a legacy transaction with the account signature", async () => {
    const { broadcastRawTransaction } = createRpc();
    const { signing } = createSigning();
    const submitter = createEip155TransactionSubmitter({ broadcastRawTransaction, signing });
    const chainRef = chainRefFromChainId(MAX_EIP155_CHAIN_ID);
    const transaction = {
      from: FROM,
      to: TO,
      value: "0x1",
      data: "0x",
      gas: "0x5208",
      nonce: "0x1",
      type: "legacy",
      gasPrice: "0x3b9aca00",
    } satisfies Eip155.SignableTransaction;

    const signed = await submitter.sign({
      chainRef,
      accountId: ACCOUNT_ID,
      transaction,
    });

    const transactionEnvelope = TxEnvelopeLegacy.deserialize(signed.recovery.rawTransaction);
    const signature = Signature.extract(transactionEnvelope);
    assert(signature);
    expect(Secp256k1.recoverAddress({ payload: TxEnvelopeLegacy.getSignPayload(transactionEnvelope), signature })).toBe(
      FROM,
    );
    expect(transactionEnvelope).toMatchObject({
      chainId: Number(MAX_EIP155_CHAIN_ID),
      yParity: 1,
      nonce: 1n,
      gasPrice: 1_000_000_000n,
      gas: 21_000n,
      to: TO,
      value: 1n,
    });
    expect(signed.chainRef).toBe(chainRef);
    expect(signed.transaction).toEqual({ ...transaction, nonce: "0x1" });

    await expect(
      submitter.sign({
        chainRef: `eip155:${MAX_EIP155_CHAIN_ID + 1n}`,
        accountId: ACCOUNT_ID,
        transaction,
      }),
    ).rejects.toBeInstanceOf(Eip155InvalidChainIdError);
  });

  it("signs an EIP-2930 transaction with its access list", async () => {
    const { broadcastRawTransaction } = createRpc();
    const { signing } = createSigning();
    const submitter = createEip155TransactionSubmitter({ broadcastRawTransaction, signing });
    const transaction = {
      from: FROM,
      to: TO,
      value: "0x1",
      data: "0x",
      gas: "0x10000",
      nonce: "0x1",
      type: "eip2930",
      gasPrice: "0x3b9aca00",
      accessList: ACCESS_LIST,
    } satisfies Eip155.SignableTransaction;

    const signed = await submitter.sign({
      chainRef: CHAIN_REF,
      accountId: ACCOUNT_ID,
      transaction,
    });

    expect(TxEnvelopeEip2930.deserialize(signed.recovery.rawTransaction as TxEnvelopeEip2930.Serialized)).toMatchObject(
      {
        chainId: 1,
        nonce: 1n,
        gasPrice: 1_000_000_000n,
        accessList: ACCESS_LIST,
      },
    );
  });

  it("signs and broadcasts an EIP-1559 transaction", async () => {
    const { broadcastRawTransaction, request } = createRpc();
    const { signing } = createSigning();
    const submitter = createEip155TransactionSubmitter({ broadcastRawTransaction, signing });
    const signed = await submitter.sign({
      chainRef: CHAIN_REF,
      accountId: ACCOUNT_ID,
      transaction: {
        from: FROM,
        to: TO,
        value: "0x1",
        data: "0x",
        gas: "0x10000",
        nonce: "0x9",
        type: "eip1559",
        maxFeePerGas: "0x77359400",
        maxPriorityFeePerGas: "0x59682f00",
        accessList: ACCESS_LIST,
      },
    });

    const hash = Hash.keccak256(signed.recovery.rawTransaction);
    request.mockResolvedValueOnce(`0x${hash.slice(2).toUpperCase()}`);
    await expect(submitter.broadcast(signed)).resolves.toEqual({
      status: "accepted",
      transactionHash: hash,
    });

    const transactionEnvelope = TxEnvelopeEip1559.deserialize(
      signed.recovery.rawTransaction as TxEnvelopeEip1559.Serialized,
    );
    const signature = Signature.extract(transactionEnvelope);
    assert(signature);
    expect(
      Secp256k1.recoverAddress({ payload: TxEnvelopeEip1559.getSignPayload(transactionEnvelope), signature }),
    ).toBe(FROM);
    expect(transactionEnvelope).toMatchObject({
      chainId: 1,
      nonce: 9n,
      maxFeePerGas: 2_000_000_000n,
      maxPriorityFeePerGas: 1_500_000_000n,
      gas: 65_536n,
      value: 1n,
      accessList: ACCESS_LIST,
    });
    expect(request).toHaveBeenCalledWith({
      endpoint: RPC_ENDPOINT,
      method: "eth_sendRawTransaction",
      params: [signed.recovery.rawTransaction],
    });
  });

  it.each([
    [-32000, "already known", "accepted"],
    [-32603, "already known", "accepted"],
    [1000, "Transaction already in the pool", "accepted"],
    [-32000, "exceeds block gas limit", "rejected"],
    [-32000, "oversized data: transaction size 131073, limit 131072", "rejected"],
    [-32003, "insufficient funds for transfer", "rejected"],
    [-32003, "insufficient funds for gas * price + value: have 10 want 20", "rejected"],
    [
      -32000,
      "insufficient funds for gas * price + value: balance 10, queued cost 2, tx cost 20, overshot 12",
      "rejected",
    ],
    [-32000, "insufficient funds for gas * price + value: balance check timed out", "unknown"],
    [-32000, "nonce too low: next nonce 2, tx nonce 1", "unknown"],
    [-32603, "invalid sender", "unknown"],
  ] as const)("classifies node error %i (%s) as %s", async (rpcCode, message, status) => {
    const { broadcastRawTransaction, request } = createRpc();
    request.mockRejectedValueOnce(new ChainJsonRpcResponseError({ rpcCode, message }));
    const { signing } = createSigning();
    const submitter = createEip155TransactionSubmitter({ broadcastRawTransaction, signing });
    const signed = signedTransaction();
    await expect(submitter.broadcast(signed)).resolves.toMatchObject(
      status === "accepted" ? { status, transactionHash: signed.hash } : { status },
    );
  });

  it("reports an unknown broadcast when the node returns a different hash or no hash", async () => {
    const { broadcastRawTransaction, request } = createRpc();
    const { signing } = createSigning();
    const submitter = createEip155TransactionSubmitter({ broadcastRawTransaction, signing });
    const signed = signedTransaction();
    for (const reply of [Hash.keccak256("0x00"), null]) {
      request.mockResolvedValueOnce(reply);
      await expect(submitter.broadcast(signed)).resolves.toEqual({ status: "unknown" });
    }
  });
});
