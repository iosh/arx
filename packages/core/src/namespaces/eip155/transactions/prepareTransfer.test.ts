import { AbiFunction, Hex } from "ox";
import { deserialize } from "ox/TxEnvelope";
import { assert, describe, expect, it, vi } from "vitest";
import { createAssets } from "../../../assets/Assets.js";
import type { AssetId } from "../../../assets/assetId.js";
import type { ChainJsonRpc, ChainJsonRpcRequest } from "../../../chainJsonRpc/ChainJsonRpc.js";
import { createCoreMutationQueue } from "../../../persistence/mutationQueue.js";
import { createTransferPreparer, type TransferAmountInput } from "../../../transactions/transfer.js";
import { ACCOUNT_ID, ADDRESS, createAccounts, createNetworks } from "../__tests__/fixtures.js";
import { createEip155AssetsAdapter } from "../assets.js";
import { createEip155Rpc } from "../rpc.js";
import { Eip155FeeModelUnsupportedError, Eip155PriorityFeeExceedsMaxFeeError } from "./errors.js";
import type { Eip155FeeInput } from "./feeQuote.js";
import { createEip155TransferPreparer } from "./prepareTransfer.js";

const RECIPIENT = "0x52908400098527886e0f7030069857d2e4169ee7";
const TOKEN = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const NATIVE_ASSET = "eip155:1/native";
const TOKEN_ASSET = "eip155:1/erc20:0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const erc20BalanceOf = AbiFunction.from("function balanceOf(address) view returns (uint256)");
const erc20Transfer = AbiFunction.from("function transfer(address,uint256) returns (bool)");
const l1FeeFunction = AbiFunction.from("function getL1Fee(bytes) view returns (uint256)");
const operatorFeeFunction = AbiFunction.from("function getOperatorFee(uint256) view returns (uint256)");

const createFixture = ({
  nativeBalance = 100n,
  estimateGas = () => 10n,
  estimateL1Fee = () => 0n,
}: {
  nativeBalance?: bigint;
  estimateGas?: (value: bigint) => bigint;
  estimateL1Fee?: (value: bigint) => bigint;
} = {}) => {
  const request = vi.fn(async ({ method, params }: ChainJsonRpcRequest): Promise<unknown> => {
    switch (method) {
      case "eth_getBalance":
        return Hex.fromNumber(nativeBalance);
      case "eth_getBlockByNumber":
        return { baseFeePerGas: "0x0" };
      case "eth_feeHistory":
        return { baseFeePerGas: ["0x0"], reward: [["0x0", "0x1", "0x3"]] };
      case "eth_getTransactionCount":
        return "0x1";
      case "eth_estimateGas": {
        assert(Array.isArray(params));
        assert(typeof params[0]?.value === "string");
        return Hex.fromNumber(estimateGas(BigInt(params[0].value)));
      }
      case "eth_call": {
        assert(Array.isArray(params));
        const [transaction] = params;
        assert(Hex.validate(transaction?.data));
        const { data, to } = transaction;
        if (to === TOKEN) return AbiFunction.encodeResult(erc20BalanceOf, 80n);
        if (data.startsWith(AbiFunction.getSelector(l1FeeFunction))) {
          const [serialized] = AbiFunction.decodeData(l1FeeFunction, data);
          const envelope = deserialize(serialized);
          assert(envelope.type === "eip1559");
          return AbiFunction.encodeResult(l1FeeFunction, estimateL1Fee(envelope.value ?? 0n));
        }
        assert(data.startsWith(AbiFunction.getSelector(operatorFeeFunction)));
        return AbiFunction.encodeResult(operatorFeeFunction, 0n);
      }
    }
    throw new Error(`Unexpected RPC method: ${method}`);
  });

  const eip155Rpc = createEip155Rpc({ chainJsonRpc: { request: request as ChainJsonRpc["request"] } });
  const accounts = createAccounts();
  const networks = createNetworks();
  const assets = createAssets({
    accounts,
    networks,
    adapters: { eip155: createEip155AssetsAdapter({ eip155Rpc }) },
    mutations: createCoreMutationQueue({ commit: async () => {} }),
    publishChanged: () => {},
    tokens: [{ assetId: TOKEN_ASSET, name: "Test Token", symbol: "TEST", decimals: 6 }],
  });
  const prepareTransfer = createTransferPreparer({
    accounts,
    networks,
    assets,
    adapters: { eip155: createEip155TransferPreparer({ eip155Rpc }) },
  });

  return {
    prepare: ({
      amount,
      assetId = NATIVE_ASSET,
      fee,
    }: {
      amount: TransferAmountInput;
      assetId?: AssetId;
      fee?: Eip155FeeInput;
    }) =>
      prepareTransfer({
        namespace: "eip155",
        accountId: ACCOUNT_ID,
        assetId,
        to: RECIPIENT,
        amount,
        ...(fee === undefined ? {} : { fee }),
      }),
    gasRequests: () =>
      request.mock.calls.flatMap(([input]) => (input.method === "eth_estimateGas" ? [input.params] : [])),
  };
};

const nativeCall = (value: bigint) => ({ from: ADDRESS, to: RECIPIENT, value: Hex.fromNumber(value), data: "0x" });

const tokenCall = (amount: bigint) => ({
  from: ADDRESS,
  to: TOKEN,
  value: "0x0",
  data: AbiFunction.encodeData(erc20Transfer, [RECIPIENT, amount]),
});

describe("prepareTransfer", () => {
  it("allows an exact zero transfer with a fee-only balance and reports a positive shortfall for max", async () => {
    const { prepare } = createFixture({ nativeBalance: 10n });

    await expect(prepare({ amount: { type: "exact", value: "0" } })).resolves.toMatchObject({
      status: "ready",
      sendAmount: "0",
      fee: { selected: { type: "level", level: "standard" } },
      prepared: { transaction: { value: "0x0" } },
    });

    await expect(prepare({ amount: { type: "max" } })).resolves.toMatchObject({
      status: "insufficient_balance",
      maxSendableAmount: "0",
      shortfalls: [{ assetId: NATIVE_ASSET, available: "10", required: "11", shortfall: "1" }],
    });
  });

  it("probes an over-balance exact amount and omits maxSendableAmount when candidate re-estimation stays unaffordable", async () => {
    const { prepare, gasRequests } = createFixture({ estimateGas: (value) => (value === 90n ? 20n : 10n) });
    const quote = await prepare({ amount: { type: "exact", value: "200" } });

    expect(quote).toMatchObject({
      status: "insufficient_balance",
      shortfalls: [{ assetId: NATIVE_ASSET, available: "100", required: "210", shortfall: "110" }],
    });
    expect(quote).not.toHaveProperty("maxSendableAmount");
    expect(quote).not.toHaveProperty("prepared");
    expect(gasRequests()).toEqual([[nativeCall(1n)], [nativeCall(90n)]]);
  });

  it("converges an Optimism max transfer downward when repricing its sendAmount raises the L1 reserve", async () => {
    const { prepare, gasRequests } = createFixture({
      estimateL1Fee: (value) => {
        if (value === 1n) return 4n;
        if (value === 85n) return 8n;
        return 9n;
      },
    });
    const quote = await prepare({ assetId: "eip155:10/native", amount: { type: "max" } });

    expect(quote).toMatchObject({
      status: "ready",
      sendAmount: "78",
      maxSendableAmount: "78",
      fee: { selected: { feeReserve: "22" } },
      prepared: {
        transaction: { value: Hex.fromNumber(78n) },
        transfer: { assetId: "eip155:10/native", amount: "78", to: RECIPIENT },
      },
    });
    expect(gasRequests()).toEqual([[nativeCall(1n)], [nativeCall(85n)]]);
  });

  it("prepares ERC-20 max with the full token balance and preserves the recipient in transfer snapshot", async () => {
    const { prepare, gasRequests } = createFixture();
    const quote = await prepare({ assetId: TOKEN_ASSET, amount: { type: "max" } });

    expect(quote).toMatchObject({
      status: "ready",
      sendAmount: "80",
      maxSendableAmount: "80",
      prepared: {
        transaction: tokenCall(80n),
        transfer: { assetId: TOKEN_ASSET, amount: "80", to: RECIPIENT },
      },
    });
    expect(gasRequests()).toEqual([[tokenCall(80n)]]);
  });

  it("reports both token and native fee shortfalls after probing an ERC-20 transfer", async () => {
    const { prepare, gasRequests } = createFixture({ nativeBalance: 8n });
    const quote = await prepare({ assetId: TOKEN_ASSET, amount: { type: "exact", value: "100" } });

    expect(quote).toMatchObject({
      status: "insufficient_balance",
      maxSendableAmount: "80",
      shortfalls: [
        { assetId: TOKEN_ASSET, available: "80", required: "100", shortfall: "20" },
        { assetId: NATIVE_ASSET, available: "8", required: "10", shortfall: "2" },
      ],
    });
    expect(gasRequests()).toEqual([[tokenCall(1n)]]);
  });

  it("validates custom fee bounds and fee market compatibility", async () => {
    const { prepare } = createFixture();

    await expect(
      prepare({
        amount: { type: "exact", value: "1" },
        fee: {
          type: "custom",
          feeMarket: "eip1559",
          maxFeePerGas: "1",
          maxPriorityFeePerGas: "2",
          gasLimit: "21000",
        },
      }),
    ).rejects.toBeInstanceOf(Eip155PriorityFeeExceedsMaxFeeError);

    await expect(
      prepare({
        amount: { type: "exact", value: "1" },
        fee: {
          type: "custom",
          feeMarket: "legacy",
          gasPrice: "10",
          gasLimit: "21000",
        },
      }),
    ).rejects.toBeInstanceOf(Eip155FeeModelUnsupportedError);
  });
});
