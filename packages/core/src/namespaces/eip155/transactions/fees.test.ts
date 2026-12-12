import { AbiFunction } from "ox";
import { assert, describe, expect, it } from "vitest";
import { ChainJsonRpcResponseError } from "../../../chainJsonRpc/errors.js";
import type { Eip155Rpc, Eip155TransactionReceipt } from "../rpc.js";
import { calculateEip155ReceiptFeePaid, createEip155FeeEstimator, readEip155FeeMarket } from "./fees.js";

const FROM = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const TO = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const getL1Fee = AbiFunction.from("function getL1Fee(bytes) view returns (uint256)");
const getOperatorFee = AbiFunction.from("function getOperatorFee(uint256) view returns (uint256)");

const eip1559Rate = {
  feeMarket: "eip1559" as const,
  baseFeePerGas: 10n,
  maxFeePerGas: 20n,
  maxPriorityFeePerGas: 2n,
};

const baseReceipt: Eip155TransactionReceipt = {
  blockHash: "0xab",
  blockNumber: 1n,
  transactionIndex: 0n,
  gasUsed: 21_000n,
  effectiveGasPrice: 5n,
};

const unusedRpc = (): never => {
  throw new Error("Unexpected RPC call");
};

describe("readEip155FeeMarket", () => {
  it("computes 1.33x baseFee and separates tied percentiles with bigint precision", async () => {
    const tip = 2n ** 60n;
    const nextBaseFee = 9_007_199_254_740_993n;
    const market = await readEip155FeeMarket({
      chainRef: "eip155:1",
      eip155Rpc: {
        getBlockBaseFee: async () => 100n,
        getFeeHistory: async () => ({
          baseFeePerGas: [100n, nextBaseFee],
          reward: [
            [tip, tip + 1n, tip + 2n],
            [tip - 1n, tip, tip],
            [tip, tip, tip],
            [tip - 2n, tip - 1n, tip],
            [tip, tip, tip + 1n],
          ],
        }),
        getGasPrice: unusedRpc,
        getMaxPriorityFeePerGas: unusedRpc,
      },
    });

    assert(market.feeMarket === "eip1559");
    expect(market.baseFeePerGas).toBe(nextBaseFee);
    expect(market.options).toEqual([
      { level: "slow", maxPriorityFeePerGas: tip - 1n, maxFeePerGas: 11_979_575_008_805_521n + tip - 1n },
      { level: "standard", maxPriorityFeePerGas: tip, maxFeePerGas: 11_979_575_008_805_521n + tip },
      { level: "fast", maxPriorityFeePerGas: tip + 1n, maxFeePerGas: 11_979_575_008_805_521n + tip + 1n },
    ]);
  });

  it("falls back to eth_maxPriorityFeePerGas with Polygon's 25 Gwei floor when feeHistory is unsupported", async () => {
    const market = await readEip155FeeMarket({
      chainRef: "eip155:137",
      eip155Rpc: {
        getBlockBaseFee: async () => 101n,
        getFeeHistory: async () => {
          throw new ChainJsonRpcResponseError({ rpcCode: -32601, message: "Method not found" });
        },
        getGasPrice: unusedRpc,
        getMaxPriorityFeePerGas: async () => 5n,
      },
    });

    expect(market).toEqual({
      feeMarket: "eip1559",
      recommendedLevel: "standard",
      baseFeePerGas: 101n,
      options: [{ level: "standard", maxPriorityFeePerGas: 25_000_000_000n, maxFeePerGas: 25_000_000_135n }],
    });
  });

  it("falls back to legacy gasPrice when the latest block has no baseFeePerGas", async () => {
    const market = await readEip155FeeMarket({
      chainRef: "eip155:999",
      eip155Rpc: {
        getBlockBaseFee: async () => undefined,
        getFeeHistory: async () => {
          throw new ChainJsonRpcResponseError({ rpcCode: -32601, message: "Method not found" });
        },
        getGasPrice: async () => 20n,
        getMaxPriorityFeePerGas: unusedRpc,
      },
    });

    expect(market).toEqual({
      feeMarket: "legacy",
      recommendedLevel: "standard",
      options: [{ level: "standard", gasPrice: 20n }],
    });
  });
});

describe("EIP-155 fee pricing and receipt feePaid", () => {
  it("applies Conflux eSpace 3/4 charged-gas floor and reads receipt feePaid only from gasFee", async () => {
    const estimateFee = createEip155FeeEstimator({
      chainRef: "eip155:1030",
      from: FROM,
      eip155Rpc: { call: unusedRpc, getTransactionCount: unusedRpc },
    });

    await expect(
      estimateFee({ transaction: { to: TO, value: 1n }, estimatedGasLimit: 50n, gasLimit: 111n, rate: eip1559Rate }),
    ).resolves.toEqual({ estimatedFee: 1_008n, feeReserve: 2_220n });

    expect(calculateEip155ReceiptFeePaid("eip155:1030", { ...baseReceipt, gasFee: 1_008n })).toBe(1_008n);
    expect(calculateEip155ReceiptFeePaid("eip155:1030", baseReceipt)).toBeUndefined();
  });

  it("includes Optimism L1 data fee (1.25x reserve) and operator fee in estimate and receipt", async () => {
    const call: Eip155Rpc["call"] = async ({ transaction }) => {
      assert(transaction.data);
      if (transaction.data.startsWith(AbiFunction.getSelector(getL1Fee))) {
        return AbiFunction.encodeResult(getL1Fee, 101n);
      }
      const [gas] = AbiFunction.decodeData(getOperatorFee, transaction.data);
      return AbiFunction.encodeResult(getOperatorFee, gas / 1_000n);
    };

    const estimateFee = createEip155FeeEstimator({
      chainRef: "eip155:10",
      from: FROM,
      eip155Rpc: { getTransactionCount: async () => 17n, call },
    });

    await expect(
      estimateFee({
        transaction: { to: TO, value: 1n },
        estimatedGasLimit: 50_000n,
        gasLimit: 55_000n,
        rate: eip1559Rate,
      }),
    ).resolves.toEqual({ estimatedFee: 600_151n, feeReserve: 1_100_182n });

    expect(calculateEip155ReceiptFeePaid("eip155:10", baseReceipt)).toBeUndefined();
    expect(calculateEip155ReceiptFeePaid("eip155:10", { ...baseReceipt, l1Fee: 10n })).toBe(105_010n);
    expect(calculateEip155ReceiptFeePaid("eip155:10", { ...baseReceipt, l1Fee: 10n, operatorFee: 3n })).toBe(105_013n);
  });
});
