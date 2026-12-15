import { describe, expect, it, vi } from "vitest";
import { createChainJsonRpc } from "../../../chainJsonRpc/ChainJsonRpc.js";
import type { JsonRpcHttpRequest, JsonRpcHttpTransport } from "../../../chainJsonRpc/JsonRpcHttpTransport.js";
import { ACCOUNT_ID, ADDRESS, createNetworks } from "../__tests__/fixtures.js";
import { createEip155Rpc } from "../rpc.js";
import { createEip155TransactionPreparer } from "./prepareTransaction.js";

const CHAIN_REF = "eip155:1";
const RECIPIENT = "0x0000000000000000000000000000000000000001";

const createPreparer = (handler: (request: JsonRpcHttpRequest) => Promise<unknown>) => {
  const request = vi.fn(handler);
  const rpc = createEip155Rpc({
    chainJsonRpc: createChainJsonRpc({
      endpoints: createNetworks(),
      transport: { request: request as JsonRpcHttpTransport["request"] },
    }),
  });
  return {
    prepare: createEip155TransactionPreparer({ eip155Rpc: rpc }),
    request,
  };
};

describe("createEip155TransactionPreparer", () => {
  it("quotes EIP-1559 fees and returns a ready prepared transaction", async () => {
    const { prepare } = createPreparer(async ({ method }) => {
      switch (method) {
        case "eth_getBalance":
          return "0xde0b6b3a7640000";
        case "eth_getBlockByNumber":
          return { baseFeePerGas: "0x3b9aca00" };
        case "eth_feeHistory":
          return {
            baseFeePerGas: ["0x3b9aca00", "0x3b9aca00"],
            reward: [["0x3b9aca00", "0x77359400", "0xb2d05e00"]],
          };
        case "eth_estimateGas":
          return "0xc350";
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const quote = await prepare({
      from: ADDRESS,
      request: {
        namespace: "eip155",
        chainRef: CHAIN_REF,
        accountId: ACCOUNT_ID,
        transaction: { type: "auto", to: RECIPIENT, data: "0x1234" },
      },
    });

    expect(quote).toMatchObject({
      namespace: "eip155",
      status: "ready",
      fee: {
        feeMarket: "eip1559",
        estimatedGasLimit: "50000",
        recommendedLevel: "standard",
      },
      transaction: {
        type: "eip1559",
        from: ADDRESS,
        to: RECIPIENT,
        value: "0x0",
        data: "0x1234",
        gas: "0xc350",
      },
    });
  });

  it("reports insufficient_balance when native balance cannot cover value plus fee reserve", async () => {
    const { prepare } = createPreparer(async ({ method }) => {
      switch (method) {
        case "eth_getBalance":
          return "0x1";
        case "eth_getBlockByNumber":
          return { gasLimit: "0x1c9c380" };
        case "eth_feeHistory":
          return { baseFeePerGas: [], reward: [] };
        case "eth_gasPrice":
          return "0x10";
        case "eth_estimateGas":
          return "0x5208";
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const quote = await prepare({
      from: ADDRESS,
      request: {
        namespace: "eip155",
        chainRef: CHAIN_REF,
        accountId: ACCOUNT_ID,
        transaction: { type: "auto", to: RECIPIENT, value: "0x1" },
      },
    });

    expect(quote.status).toBe("insufficient_balance");
    if (quote.status === "insufficient_balance") {
      expect(quote.shortfall.available).toBe("1");
    }
  });
});
