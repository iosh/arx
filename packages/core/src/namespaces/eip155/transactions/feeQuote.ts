import type { Address } from "ox/Address";
import type { Hex } from "ox/Hex";
import type { ChainRef } from "../../../networks/chainRef.js";
import {
  Eip155FeeModelUnsupportedError,
  Eip155FeeOptionUnavailableError,
  Eip155PriorityFeeExceedsMaxFeeError,
  Eip155TransferFeeInvalidError,
} from "./errors.js";
import type {
  Eip155FeeEstimate,
  Eip155FeeEstimator,
  Eip155FeeLevel,
  Eip155FeeMarket,
  Eip155FeeRate,
  Eip1559FeeRate,
  LegacyFeeRate,
} from "./fees.js";

/** Custom gas quantities and per-gas fees are unsigned decimal integers in base units. */
export type Eip155FeeInput =
  | Readonly<{ type: "level"; level: Eip155FeeLevel }>
  | Readonly<{
      type: "custom";
      feeMarket: "eip1559";
      maxFeePerGas: string;
      maxPriorityFeePerGas: string;
      gasLimit: string;
    }>
  | Readonly<{
      type: "custom";
      feeMarket: "legacy";
      gasPrice: string;
      gasLimit: string;
    }>;

export type Eip155FeeAmounts = Readonly<{
  gasLimit: string;
  estimatedFee: string;
  feeReserve: string;
}>;

export type Eip1559FeeOption = Eip155FeeAmounts &
  Readonly<{
    level: Eip155FeeLevel;
    maxFeePerGas: string;
    maxPriorityFeePerGas: string;
  }>;

export type LegacyFeeOption = Eip155FeeAmounts &
  Readonly<{
    level: Eip155FeeLevel;
    gasPrice: string;
  }>;

export type Eip1559SelectedFee =
  | (Eip1559FeeOption & Readonly<{ type: "level" }>)
  | (Eip155FeeAmounts & Readonly<{ type: "custom"; maxFeePerGas: string; maxPriorityFeePerGas: string }>);

export type LegacySelectedFee =
  | (LegacyFeeOption & Readonly<{ type: "level" }>)
  | (Eip155FeeAmounts & Readonly<{ type: "custom"; gasPrice: string }>);

/** Gas quantities and fees are unsigned decimal integers in base units. */
export type Eip155FeeQuote =
  | Readonly<{
      feeMarket: "eip1559";
      baseFeePerGas: string;
      estimatedGasLimit: string;
      recommendedLevel: Eip155FeeLevel;
      options: readonly Eip1559FeeOption[];
      selected: Eip1559SelectedFee;
    }>
  | Readonly<{
      feeMarket: "legacy";
      estimatedGasLimit: string;
      recommendedLevel: Eip155FeeLevel;
      options: readonly LegacyFeeOption[];
      selected: LegacySelectedFee;
    }>;

export type ParsedEip155FeeInput =
  | Readonly<{ type: "level"; level: Eip155FeeLevel }>
  | Readonly<{ type: "custom"; feeMarket: "eip1559"; gasLimit: bigint; rate: Eip1559FeeRate }>
  | Readonly<{ type: "custom"; feeMarket: "legacy"; gasLimit: bigint; rate: LegacyFeeRate }>;

type FeeSelection<TRate extends Eip155FeeRate> =
  | Readonly<{ type: "level"; level: Eip155FeeLevel; rate: TRate }>
  | Readonly<{ type: "custom"; gasLimit: bigint; rate: TRate }>;

export type SelectedEip155FeeMarket =
  | Readonly<{
      feeMarket: "eip1559";
      market: Extract<Eip155FeeMarket, { feeMarket: "eip1559" }>;
      selected: FeeSelection<Extract<Eip155FeeRate, { feeMarket: "eip1559" }>>;
    }>
  | Readonly<{
      feeMarket: "legacy";
      market: Extract<Eip155FeeMarket, { feeMarket: "legacy" }>;
      selected: FeeSelection<Extract<Eip155FeeRate, { feeMarket: "legacy" }>>;
    }>;

export type EstimatedFeeCall = Readonly<{
  transaction: Readonly<{ to: Address | null; value: bigint; data: Hex }>;
  estimatedGasLimit: bigint;
  gasLimit: bigint;
  rate: Eip155FeeRate;
}> &
  Eip155FeeEstimate;

const UNSIGNED_DECIMAL = /^(?:0|[1-9]\d*)$/;

const parseFeeField = (
  field: "gasLimit" | "gasPrice" | "maxFeePerGas" | "maxPriorityFeePerGas",
  value: string,
): bigint => {
  if (!UNSIGNED_DECIMAL.test(value) || (field === "gasLimit" && value === "0")) {
    throw new Eip155TransferFeeInvalidError({ field, value });
  }
  return BigInt(value);
};

export const parseEip155FeeInput = (fee: Eip155FeeInput | undefined): ParsedEip155FeeInput | undefined => {
  if (fee === undefined || fee.type === "level") return fee;

  const gasLimit = parseFeeField("gasLimit", fee.gasLimit);
  if (fee.feeMarket === "legacy") {
    return {
      type: "custom",
      feeMarket: "legacy",
      gasLimit,
      rate: { gasPrice: parseFeeField("gasPrice", fee.gasPrice) },
    };
  }

  const maxFeePerGas = parseFeeField("maxFeePerGas", fee.maxFeePerGas);
  const maxPriorityFeePerGas = parseFeeField("maxPriorityFeePerGas", fee.maxPriorityFeePerGas);
  if (maxPriorityFeePerGas > maxFeePerGas) {
    throw new Eip155PriorityFeeExceedsMaxFeeError({
      maxFeePerGas: fee.maxFeePerGas,
      maxPriorityFeePerGas: fee.maxPriorityFeePerGas,
    });
  }

  return {
    type: "custom",
    feeMarket: "eip1559",
    gasLimit,
    rate: { maxFeePerGas, maxPriorityFeePerGas },
  };
};

const findFeeOption = <TOption extends Readonly<{ level: Eip155FeeLevel }>>(
  chainRef: ChainRef,
  options: readonly TOption[],
  level: Eip155FeeLevel,
): TOption => {
  const option = options.find((candidate) => candidate.level === level);
  if (!option) throw new Eip155FeeOptionUnavailableError({ chainRef, level });
  return option;
};

export const selectEip155FeeMarket = ({
  chainRef,
  market,
  requestedFee,
}: {
  chainRef: ChainRef;
  market: Eip155FeeMarket;
  requestedFee: ParsedEip155FeeInput | undefined;
}): SelectedEip155FeeMarket => {
  if (market.feeMarket === "eip1559") {
    if (requestedFee?.type === "custom") {
      if (requestedFee.feeMarket !== "eip1559") {
        throw new Eip155FeeModelUnsupportedError(chainRef, requestedFee.feeMarket);
      }
      return {
        feeMarket: "eip1559",
        market,
        selected: {
          type: "custom",
          gasLimit: requestedFee.gasLimit,
          rate: { feeMarket: "eip1559", baseFeePerGas: market.baseFeePerGas, ...requestedFee.rate },
        },
      };
    }

    const level = requestedFee?.level ?? market.recommendedLevel;
    const option = findFeeOption(chainRef, market.options, level);
    return {
      feeMarket: "eip1559",
      market,
      selected: {
        type: "level",
        level,
        rate: {
          feeMarket: "eip1559",
          baseFeePerGas: market.baseFeePerGas,
          maxFeePerGas: option.maxFeePerGas,
          maxPriorityFeePerGas: option.maxPriorityFeePerGas,
        },
      },
    };
  }

  if (requestedFee?.type === "custom") {
    if (requestedFee.feeMarket !== "legacy") {
      throw new Eip155FeeModelUnsupportedError(chainRef, requestedFee.feeMarket);
    }
    return {
      feeMarket: "legacy",
      market,
      selected: {
        type: "custom",
        gasLimit: requestedFee.gasLimit,
        rate: { feeMarket: "legacy", ...requestedFee.rate },
      },
    };
  }

  const level = requestedFee?.level ?? market.recommendedLevel;
  const option = findFeeOption(chainRef, market.options, level);
  return {
    feeMarket: "legacy",
    market,
    selected: {
      type: "level",
      level,
      rate: { feeMarket: "legacy", gasPrice: option.gasPrice },
    },
  };
};

const formatFeeAmounts = (gasLimit: bigint, estimate: Eip155FeeEstimate): Eip155FeeAmounts => ({
  gasLimit: gasLimit.toString(),
  estimatedFee: estimate.estimatedFee.toString(),
  feeReserve: estimate.feeReserve.toString(),
});

export const buildEip155FeeQuote = async ({
  selectedFee,
  estimated,
  estimateFee,
}: {
  selectedFee: SelectedEip155FeeMarket;
  estimated: EstimatedFeeCall;
  estimateFee: Eip155FeeEstimator;
}): Promise<Eip155FeeQuote> => {
  const { transaction, estimatedGasLimit } = estimated;
  const selectedAmounts = formatFeeAmounts(estimated.gasLimit, estimated);
  const common = {
    estimatedGasLimit: estimatedGasLimit.toString(),
    recommendedLevel: selectedFee.market.recommendedLevel,
  };

  const estimateOption = async (level: Eip155FeeLevel, rate: Eip155FeeRate): Promise<Eip155FeeAmounts> =>
    selectedFee.selected.type === "level" && selectedFee.selected.level === level
      ? selectedAmounts
      : formatFeeAmounts(
          estimatedGasLimit,
          await estimateFee({ transaction, estimatedGasLimit, gasLimit: estimatedGasLimit, rate }),
        );

  if (selectedFee.feeMarket === "eip1559") {
    const { market, selected } = selectedFee;
    const options: Eip1559FeeOption[] = await Promise.all(
      market.options.map(async (option) => ({
        level: option.level,
        maxFeePerGas: option.maxFeePerGas.toString(),
        maxPriorityFeePerGas: option.maxPriorityFeePerGas.toString(),
        ...(await estimateOption(option.level, {
          feeMarket: "eip1559",
          baseFeePerGas: market.baseFeePerGas,
          maxFeePerGas: option.maxFeePerGas,
          maxPriorityFeePerGas: option.maxPriorityFeePerGas,
        })),
      })),
    );

    const selectedFields = {
      maxFeePerGas: selected.rate.maxFeePerGas.toString(),
      maxPriorityFeePerGas: selected.rate.maxPriorityFeePerGas.toString(),
      ...selectedAmounts,
    };
    const selectedQuote: Eip1559SelectedFee =
      selected.type === "level"
        ? { type: "level", level: selected.level, ...selectedFields }
        : { type: "custom", ...selectedFields };

    return {
      ...common,
      feeMarket: "eip1559",
      baseFeePerGas: market.baseFeePerGas.toString(),
      options,
      selected: selectedQuote,
    };
  }

  const { market, selected } = selectedFee;
  const options: LegacyFeeOption[] = await Promise.all(
    market.options.map(async (option) => ({
      level: option.level,
      gasPrice: option.gasPrice.toString(),
      ...(await estimateOption(option.level, { feeMarket: "legacy", gasPrice: option.gasPrice })),
    })),
  );

  const selectedFields = {
    gasPrice: selected.rate.gasPrice.toString(),
    ...selectedAmounts,
  };
  const selectedQuote: LegacySelectedFee =
    selected.type === "level"
      ? { type: "level", level: selected.level, ...selectedFields }
      : { type: "custom", ...selectedFields };

  return {
    ...common,
    feeMarket: "legacy",
    options,
    selected: selectedQuote,
  };
};
