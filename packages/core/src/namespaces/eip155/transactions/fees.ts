import * as AbiFunction from "ox/AbiFunction";
import type { Address } from "ox/Address";
import type { Hex } from "ox/Hex";
import * as TxEnvelopeEip1559 from "ox/TxEnvelopeEip1559";
import * as TxEnvelopeLegacy from "ox/TxEnvelopeLegacy";
import { ChainJsonRpcResponseError } from "../../../chainJsonRpc/errors.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import { chainIdFromChainRef } from "../chainId.js";
import type { Eip155Rpc, Eip155TransactionReceipt } from "../rpc.js";

export type Eip155FeeLevel = "slow" | "standard" | "fast";

export type Eip1559FeeRate = Readonly<{
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
}>;

export type LegacyFeeRate = Readonly<{
  gasPrice: bigint;
}>;

export type Eip155FeeMarket =
  | Readonly<{
      feeMarket: "eip1559";
      baseFeePerGas: bigint;
      recommendedLevel: Eip155FeeLevel;
      options: readonly (Eip1559FeeRate & Readonly<{ level: Eip155FeeLevel }>)[];
    }>
  | Readonly<{
      feeMarket: "legacy";
      recommendedLevel: Eip155FeeLevel;
      options: readonly (LegacyFeeRate & Readonly<{ level: Eip155FeeLevel }>)[];
    }>;

export type Eip155FeeRate =
  | (Eip1559FeeRate & Readonly<{ feeMarket: "eip1559"; baseFeePerGas: bigint }>)
  | (LegacyFeeRate & Readonly<{ feeMarket: "legacy" }>);

export type Eip155FeeEstimateInput = Readonly<{
  transaction: Readonly<{ to: Address | null; value: bigint; data?: Hex }>;
  estimatedGasLimit: bigint;
  gasLimit: bigint;
  rate: Eip155FeeRate;
}>;

export type Eip155FeeEstimate = Readonly<{
  estimatedFee: bigint;
  feeReserve: bigint;
}>;

export type Eip155FeeEstimator = (input: Eip155FeeEstimateInput) => Promise<Eip155FeeEstimate>;

const POLYGON_CHAIN_REF: ChainRef = "eip155:137";
const OPTIMISM_CHAIN_REF: ChainRef = "eip155:10";
const CONFLUX_MAINNET_CHAIN_REF: ChainRef = "eip155:1030";
const CONFLUX_TESTNET_CHAIN_REF: ChainRef = "eip155:71";

const POLYGON_MIN_PRIORITY_FEE = 25_000_000_000n;
const OP_GAS_PRICE_ORACLE = "0x420000000000000000000000000000000000000f";
const opGetL1Fee = AbiFunction.from("function getL1Fee(bytes) view returns (uint256)");
const opGetOperatorFee = AbiFunction.from("function getOperatorFee(uint256) view returns (uint256)");

export const readEip155FeeMarket = async ({
  chainRef,
  eip155Rpc,
}: {
  chainRef: ChainRef;
  eip155Rpc: Pick<Eip155Rpc, "getBlockBaseFee" | "getFeeHistory" | "getGasPrice" | "getMaxPriorityFeePerGas">;
}): Promise<Eip155FeeMarket> => {
  const [latestBaseFee, history] = await Promise.all([
    eip155Rpc.getBlockBaseFee({ chainRef, block: "latest" }),
    eip155Rpc
      .getFeeHistory({
        chainRef,
        blockCount: 20,
        newestBlock: "latest",
        rewardPercentiles: [20, 50, 80],
      })
      .catch((error: unknown) => {
        if (error instanceof ChainJsonRpcResponseError) return;
        throw error;
      }),
  ]);

  if (latestBaseFee === undefined) {
    const gasPrice = await eip155Rpc.getGasPrice(chainRef);
    return {
      feeMarket: "legacy",
      recommendedLevel: "standard",
      options: [{ level: "standard", gasPrice }],
    };
  }

  const nextBaseFee = history?.baseFeePerGas?.at(-1);
  const rewards = history?.reward;
  const hasUsableHistory =
    nextBaseFee !== undefined && rewards !== undefined && rewards.length > 0 && rewards.every(hasThreePercentiles);

  const baseFeePerGas = hasUsableHistory ? nextBaseFee : latestBaseFee;
  const priorityLevels: readonly [Eip155FeeLevel, bigint][] = hasUsableHistory
    ? pickPriorityFeeLevels(rewards)
    : [["standard", await eip155Rpc.getMaxPriorityFeePerGas(chainRef)]];

  const minPriorityFee = chainRef === POLYGON_CHAIN_REF ? POLYGON_MIN_PRIORITY_FEE : 0n;
  // 1.33x ceiling buffer on baseFeePerGas across tiers.
  const bufferedBaseFee = (baseFeePerGas * 133n + 99n) / 100n;

  return {
    feeMarket: "eip1559",
    baseFeePerGas,
    recommendedLevel: "standard",
    options: priorityLevels.map(([level, priorityFee]) => {
      const maxPriorityFeePerGas = priorityFee > minPriorityFee ? priorityFee : minPriorityFee;
      return {
        level,
        maxFeePerGas: bufferedBaseFee + maxPriorityFeePerGas,
        maxPriorityFeePerGas,
      };
    }),
  };
};

export const createEip155FeeEstimator = (options: {
  chainRef: ChainRef;
  from: Address;
  eip155Rpc: Pick<Eip155Rpc, "call" | "getTransactionCount">;
}): Eip155FeeEstimator => {
  switch (options.chainRef) {
    case OPTIMISM_CHAIN_REF:
      return createOptimismFeeEstimator(options);

    case CONFLUX_MAINNET_CHAIN_REF:
    case CONFLUX_TESTNET_CHAIN_REF:
      return async (input) => {
        // Conflux eSpace refunds at most 1/4 of gasLimit, so charged gas is at least ceil(3/4 * gasLimit).
        const expectedGasUsed = input.estimatedGasLimit < input.gasLimit ? input.estimatedGasLimit : input.gasLimit;
        const minimumCharged = (input.gasLimit * 3n + 3n) / 4n;
        const chargedGas = expectedGasUsed > minimumCharged ? expectedGasUsed : minimumCharged;
        return calculateExecutionFee(input, chargedGas);
      };

    default:
      return async (input) => {
        const expectedGasUsed = input.estimatedGasLimit < input.gasLimit ? input.estimatedGasLimit : input.gasLimit;
        return calculateExecutionFee(input, expectedGasUsed);
      };
  }
};

export const calculateEip155ReceiptFeePaid = (
  chainRef: ChainRef,
  receipt: Eip155TransactionReceipt,
): bigint | undefined => {
  switch (chainRef) {
    case CONFLUX_MAINNET_CHAIN_REF:
    case CONFLUX_TESTNET_CHAIN_REF:
      return receipt.gasFee;

    case OPTIMISM_CHAIN_REF: {
      if (receipt.effectiveGasPrice === undefined || receipt.l1Fee === undefined) return;
      return receipt.gasUsed * receipt.effectiveGasPrice + receipt.l1Fee + (receipt.operatorFee ?? 0n);
    }

    default:
      return receipt.effectiveGasPrice === undefined ? undefined : receipt.gasUsed * receipt.effectiveGasPrice;
  }
};

type PercentileRow = readonly [slow: bigint, standard: bigint, fast: bigint];

const hasThreePercentiles = (row: readonly bigint[]): row is PercentileRow => row.length === 3;

const sortBigInts = (values: bigint[]): bigint[] => values.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

const pickPriorityFeeLevels = (rewards: readonly PercentileRow[]): readonly [Eip155FeeLevel, bigint][] => {
  const index = Math.floor(rewards.length * 0.4);
  const slowSorted = sortBigInts(rewards.map(([slow]) => slow));
  const standardSorted = sortBigInts(rewards.map(([, standard]) => standard));
  const fastSorted = sortBigInts(rewards.map(([, , fast]) => fast));
  const standard = standardSorted[index] as bigint;

  // Step outward when percentiles tie so slow/standard/fast stay distinct when history allows.
  const slow = slowSorted.slice(0, index + 1).findLast((fee) => fee < standard) ?? standard;
  const fast = fastSorted.slice(index).find((fee) => fee > standard) ?? standard;

  return [
    ["slow", slow],
    ["standard", standard],
    ["fast", fast],
  ];
};

const calculateExecutionFee = (input: Eip155FeeEstimateInput, chargedGas: bigint): Eip155FeeEstimate => {
  const { gasLimit, rate } = input;
  const maxPrice = rate.feeMarket === "eip1559" ? rate.maxFeePerGas : rate.gasPrice;
  const basePlusPriority = rate.feeMarket === "eip1559" ? rate.baseFeePerGas + rate.maxPriorityFeePerGas : maxPrice;
  const effectivePrice = basePlusPriority < maxPrice ? basePlusPriority : maxPrice;

  return {
    estimatedFee: chargedGas * effectivePrice,
    feeReserve: gasLimit * maxPrice,
  };
};

const createOptimismFeeEstimator = ({
  chainRef,
  from,
  eip155Rpc,
}: {
  chainRef: ChainRef;
  from: Address;
  eip155Rpc: Pick<Eip155Rpc, "call" | "getTransactionCount">;
}): Eip155FeeEstimator => {
  const chainId = Number(chainIdFromChainRef(chainRef));
  let pendingNonce: Promise<bigint> | undefined;
  const operatorFeeCache = new Map<bigint, Promise<bigint>>();
  const l1FeeCache = new Map<Hex, Promise<bigint>>();

  const readOperatorFee = (gas: bigint): Promise<bigint> => {
    let pending = operatorFeeCache.get(gas);
    if (pending === undefined) {
      const data = AbiFunction.encodeData(opGetOperatorFee, [gas]);
      pending = eip155Rpc
        .call({ chainRef, transaction: { to: OP_GAS_PRICE_ORACLE, data } })
        .then((result) => AbiFunction.decodeResult(opGetOperatorFee, result));
      operatorFeeCache.set(gas, pending);
    }
    return pending;
  };

  const readL1Fee = async ({ transaction, gasLimit, rate }: Eip155FeeEstimateInput): Promise<bigint> => {
    // Pending nonce is only used for RLP sizing; submit allocates the actual nonce.
    pendingNonce ??= eip155Rpc.getTransactionCount({ chainRef, address: from, block: "pending" });
    const baseEnvelope = {
      ...(transaction.to === null ? {} : { to: transaction.to }),
      value: transaction.value,
      ...(transaction.data === undefined ? {} : { data: transaction.data }),
      chainId,
      gas: gasLimit,
      nonce: await pendingNonce,
    };
    const serialized =
      rate.feeMarket === "eip1559"
        ? TxEnvelopeEip1559.serialize({
            ...baseEnvelope,
            maxFeePerGas: rate.maxFeePerGas,
            maxPriorityFeePerGas: rate.maxPriorityFeePerGas,
          })
        : TxEnvelopeLegacy.serialize({ ...baseEnvelope, gasPrice: rate.gasPrice });

    let pending = l1FeeCache.get(serialized);
    if (pending === undefined) {
      const data = AbiFunction.encodeData(opGetL1Fee, [serialized]);
      pending = eip155Rpc
        .call({ chainRef, transaction: { to: OP_GAS_PRICE_ORACLE, data } })
        .then((result) => AbiFunction.decodeResult(opGetL1Fee, result));
      l1FeeCache.set(serialized, pending);
    }
    return pending;
  };

  return async (input) => {
    const expectedGasUsed = input.estimatedGasLimit < input.gasLimit ? input.estimatedGasLimit : input.gasLimit;
    const execution = calculateExecutionFee(input, expectedGasUsed);

    const [l1Fee, estimatedOperatorFee, reserveOperatorFee] = await Promise.all([
      readL1Fee(input),
      readOperatorFee(expectedGasUsed),
      readOperatorFee(input.gasLimit),
    ]);
    // 1.25x ceiling reserve on L1 data fee.
    const l1FeeReserve = (l1Fee * 5n + 3n) / 4n;

    return {
      estimatedFee: execution.estimatedFee + l1Fee + estimatedOperatorFee,
      feeReserve: execution.feeReserve + l1FeeReserve + reserveOperatorFee,
    };
  };
};
