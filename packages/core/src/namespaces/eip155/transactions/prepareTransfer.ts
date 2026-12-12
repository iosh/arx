import * as AbiFunction from "ox/AbiFunction";
import type { Address } from "ox/Address";
import { fromNumber, type Hex } from "ox/Hex";
import type { AccountId } from "../../../accounts/accountId.js";
import { type AssetId, formatNativeAssetId } from "../../../assets/assetId.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import { TransferAmountInvalidError } from "../../../transactions/errors.js";
import type { Eip155PreparedTransaction } from "../../../transactions/preparedTransaction.js";
import type { TransferAmountInput, TransferBalanceShortfall } from "../../../transactions/transfer.js";
import { parseAddress } from "../address.js";
import type { Eip155Token } from "../assets.js";
import type { Eip155Rpc } from "../rpc.js";
import {
  Eip155FeeModelUnsupportedError,
  Eip155FeeOptionUnavailableError,
  Eip155PriorityFeeExceedsMaxFeeError,
  Eip155TransferFeeInvalidError,
  Eip155TransferRecipientInvalidError,
} from "./errors.js";
import {
  createEip155FeeEstimator,
  type Eip155FeeEstimate,
  type Eip155FeeEstimator,
  type Eip155FeeLevel,
  type Eip155FeeMarket,
  type Eip155FeeRate,
  type Eip1559FeeRate,
  type LegacyFeeRate,
  readEip155FeeMarket,
} from "./fees.js";
import type { PreparedTransaction } from "./types.js";

/** Custom gas quantities and per-gas fees are unsigned decimal integers in base units. */
export type Eip155TransferFeeInput =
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

export type Eip155PrepareTransferInput = Readonly<{
  namespace: "eip155";
  accountId: AccountId;
  assetId: AssetId;
  to: string;
  amount: TransferAmountInput;
  /** Defaults to the network's recommended level. */
  fee?: Eip155TransferFeeInput;
}>;

type Eip155FeeAmounts = Readonly<{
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
export type Eip155TransferFeeQuote =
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

type Eip155TransferQuoteBase = Readonly<{
  namespace: "eip155";
  accountId: AccountId;
  chainRef: ChainRef;
  assetId: AssetId;
  feeAssetId: AssetId;
  to: string;
  requestedAmount: TransferAmountInput;
  assetBalance: string;
  feeAssetBalance: string;
  /**
   * ERC-20 quotes report the token balance. Unaffordable native max quotes report "0".
   * Native quotes may omit this amount when candidate re-estimation remains unaffordable.
   */
  maxSendableAmount?: string;
  fee: Eip155TransferFeeQuote;
}>;

export type Eip155TransferQuote =
  | (Eip155TransferQuoteBase &
      Readonly<{
        status: "ready";
        sendAmount: string;
        prepared: Eip155PreparedTransaction;
      }>)
  | (Eip155TransferQuoteBase &
      Readonly<{
        status: "insufficient_balance";
        shortfalls: readonly TransferBalanceShortfall[];
      }>);

export type Eip155TransferTarget =
  | Readonly<{ type: "native"; assetId: AssetId; symbol: string; decimals: number }>
  | Readonly<{ type: "token"; token: Eip155Token }>;

export type Eip155TransferPreparer = (input: {
  request: Eip155PrepareTransferInput;
  chainRef: ChainRef;
  from: string;
  target: Eip155TransferTarget;
}) => Promise<Eip155TransferQuote>;

const erc20BalanceOf = AbiFunction.from("function balanceOf(address) view returns (uint256)");
const erc20Transfer = AbiFunction.from("function transfer(address,uint256) returns (bool)");
const UNSIGNED_DECIMAL = /^(?:0|[1-9]\d*)$/;

type TransferCall = Readonly<{ to: Address; value: bigint; data: Hex }>;

type EstimatedCall = Readonly<{
  transaction: TransferCall;
  estimatedGasLimit: bigint;
  gasLimit: bigint;
  rate: Eip155FeeRate;
}> &
  Eip155FeeEstimate;

type FeeSelection<TRate extends Eip155FeeRate> =
  | Readonly<{ type: "level"; level: Eip155FeeLevel; rate: TRate }>
  | Readonly<{ type: "custom"; gasLimit: bigint; rate: TRate }>;

type ResolvedFeeMarket =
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

type AssessmentResult = Readonly<{
  estimated: EstimatedCall;
  maxSendableAmount: bigint | undefined;
}> &
  (
    | Readonly<{ status: "ready"; sendAmount: bigint }>
    | Readonly<{ status: "insufficient_balance"; shortfalls: readonly TransferBalanceShortfall[] }>
  );

export const createEip155TransferPreparer = ({ eip155Rpc }: { eip155Rpc: Eip155Rpc }): Eip155TransferPreparer => {
  return async ({ request, chainRef, from: rawFrom, target }) => {
    const from = rawFrom as Address;
    const to = parseAddress(request.to.trim());
    if (to === null) throw new Eip155TransferRecipientInvalidError(request.to);

    const exactAmount = request.amount.type === "exact" ? parseExactAmount(request.amount.value) : undefined;
    const requestedFee = parseFeeInput(request.fee);

    const tokenAddress = target.type === "token" ? (target.token.address as Address) : undefined;
    const [nativeBalance, tokenBalance, market] = await Promise.all([
      eip155Rpc.getBalance({ chainRef, address: from, block: "latest" }),
      tokenAddress === undefined ? undefined : readErc20Balance({ eip155Rpc, chainRef, tokenAddress, owner: from }),
      readEip155FeeMarket({ chainRef, eip155Rpc }),
    ]);

    const resolvedFee = resolveFeeMarket({ chainRef, market, requestedFee });
    const estimateFee = createEip155FeeEstimator({ chainRef, from, eip155Rpc });

    const estimateWithGas = async (transaction: TransferCall, estimatedGasLimit: bigint): Promise<EstimatedCall> => {
      const input = {
        transaction,
        estimatedGasLimit,
        gasLimit: resolvedFee.selected.type === "custom" ? resolvedFee.selected.gasLimit : estimatedGasLimit,
        rate: resolvedFee.selected.rate,
      };
      return { ...input, ...(await estimateFee(input)) };
    };

    const estimateCall = async (transaction: TransferCall): Promise<EstimatedCall> => {
      // Omit fee fields so nodes estimate gas even when the account balance cannot cover fees.
      const estimatedGasLimit = await eip155Rpc.estimateGas({ chainRef, transaction: { from, ...transaction } });
      return estimateWithGas(transaction, estimatedGasLimit);
    };

    const asset = target.type === "native" ? target : target.token;
    const feeAssetId = formatNativeAssetId(chainRef);
    const assetBalance = tokenBalance ?? nativeBalance;

    const assessment =
      tokenAddress !== undefined
        ? await assessErc20Transfer({
            assetId: asset.assetId,
            feeAssetId,
            to,
            tokenAddress,
            exactAmount,
            tokenBalance: assetBalance,
            nativeBalance,
            estimateCall,
          })
        : exactAmount !== undefined
          ? await assessNativeExactTransfer({
              assetId: asset.assetId,
              to,
              exactAmount,
              nativeBalance,
              estimateCall,
            })
          : await assessNativeMaxTransfer({
              assetId: asset.assetId,
              to,
              nativeBalance,
              estimateCall,
              estimateWithGas,
            });

    const fee = await buildFeeQuote({ resolvedFee, estimated: assessment.estimated, estimateFee });
    const baseQuote: Eip155TransferQuoteBase = {
      namespace: request.namespace,
      accountId: request.accountId,
      chainRef,
      assetId: asset.assetId,
      feeAssetId,
      to,
      requestedAmount: request.amount,
      assetBalance: assetBalance.toString(),
      feeAssetBalance: nativeBalance.toString(),
      ...(assessment.maxSendableAmount === undefined
        ? {}
        : { maxSendableAmount: assessment.maxSendableAmount.toString() }),
      fee,
    };

    if (assessment.status === "insufficient_balance") {
      return { ...baseQuote, status: "insufficient_balance", shortfalls: assessment.shortfalls };
    }

    const sendAmount = assessment.sendAmount.toString();
    return {
      ...baseQuote,
      status: "ready",
      sendAmount,
      prepared: {
        namespace: request.namespace,
        chainRef,
        accountId: request.accountId,
        initiator: { type: "wallet" },
        transaction: buildPreparedTransaction(from, assessment.estimated),
        transfer: {
          assetId: asset.assetId,
          symbol: asset.symbol,
          decimals: asset.decimals,
          amount: sendAmount,
          to,
        },
      },
    };
  };
};

const parseExactAmount = (value: string): bigint => {
  if (!UNSIGNED_DECIMAL.test(value)) throw new TransferAmountInvalidError(value);
  return BigInt(value);
};

const parseFeeField = (
  field: "gasLimit" | "gasPrice" | "maxFeePerGas" | "maxPriorityFeePerGas",
  value: string,
): bigint => {
  if (!UNSIGNED_DECIMAL.test(value) || (field === "gasLimit" && value === "0")) {
    throw new Eip155TransferFeeInvalidError({ field, value });
  }
  return BigInt(value);
};

type ParsedFeeInput =
  | Readonly<{ type: "level"; level: Eip155FeeLevel }>
  | Readonly<{ type: "custom"; feeMarket: "eip1559"; gasLimit: bigint; rate: Eip1559FeeRate }>
  | Readonly<{ type: "custom"; feeMarket: "legacy"; gasLimit: bigint; rate: LegacyFeeRate }>;

const parseFeeInput = (fee: Eip155TransferFeeInput | undefined): ParsedFeeInput | undefined => {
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

const resolveFeeMarket = ({
  chainRef,
  market,
  requestedFee,
}: {
  chainRef: ChainRef;
  market: Eip155FeeMarket;
  requestedFee: ParsedFeeInput | undefined;
}): ResolvedFeeMarket => {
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

const readErc20Balance = async ({
  eip155Rpc,
  chainRef,
  tokenAddress,
  owner,
}: {
  eip155Rpc: Eip155Rpc;
  chainRef: ChainRef;
  tokenAddress: Address;
  owner: Address;
}): Promise<bigint> => {
  const result = await eip155Rpc.call({
    chainRef,
    transaction: { to: tokenAddress, data: AbiFunction.encodeData(erc20BalanceOf, [owner]) },
    block: "latest",
  });
  return AbiFunction.decodeResult(erc20BalanceOf, result);
};

const subtractOrZero = (balance: bigint, reserve: bigint): bigint => (balance > reserve ? balance - reserve : 0n);

const makeShortfall = (assetId: AssetId, available: bigint, required: bigint): TransferBalanceShortfall => ({
  assetId,
  available: available.toString(),
  required: required.toString(),
  shortfall: (required - available).toString(),
});

const assessNativeExactTransfer = async ({
  assetId,
  to,
  exactAmount,
  nativeBalance,
  estimateCall,
}: {
  assetId: AssetId;
  to: Address;
  exactAmount: bigint;
  nativeBalance: bigint;
  estimateCall: (transaction: TransferCall) => Promise<EstimatedCall>;
}): Promise<AssessmentResult> => {
  const probeValue = nativeBalance > 0n ? 1n : 0n;
  const initialValue = exactAmount <= nativeBalance ? exactAmount : probeValue;
  const initial = await estimateCall({ to, value: initialValue, data: "0x" });
  const candidate = subtractOrZero(nativeBalance, initial.feeReserve);

  const required = exactAmount + initial.feeReserve;
  if (nativeBalance >= required) {
    return { status: "ready", estimated: initial, sendAmount: exactAmount, maxSendableAmount: candidate };
  }

  let maxSendableAmount: bigint | undefined = candidate;
  if (candidate > 0n) {
    const reestimated = await estimateCall({ to, value: candidate, data: "0x" });
    maxSendableAmount =
      candidate + reestimated.feeReserve <= nativeBalance ? nativeBalance - reestimated.feeReserve : undefined;
  }

  return {
    status: "insufficient_balance",
    estimated: initial,
    maxSendableAmount,
    shortfalls: [makeShortfall(assetId, nativeBalance, required)],
  };
};

const insufficientNativeMax = (
  assetId: AssetId,
  nativeBalance: bigint,
  estimated: EstimatedCall,
  maxSendableAmount: bigint | undefined = 0n,
): AssessmentResult => {
  const required = nativeBalance < estimated.feeReserve ? estimated.feeReserve : estimated.feeReserve + 1n;
  return {
    status: "insufficient_balance",
    estimated,
    maxSendableAmount,
    shortfalls: [makeShortfall(assetId, nativeBalance, required)],
  };
};

const assessNativeMaxTransfer = async ({
  assetId,
  to,
  nativeBalance,
  estimateCall,
  estimateWithGas,
}: {
  assetId: AssetId;
  to: Address;
  nativeBalance: bigint;
  estimateCall: (transaction: TransferCall) => Promise<EstimatedCall>;
  estimateWithGas: (transaction: TransferCall, estimatedGasLimit: bigint) => Promise<EstimatedCall>;
}): Promise<AssessmentResult> => {
  // Bounded to at most 2 estimateGas calls: probe, then re-estimate at the candidate amount.
  const probeValue = nativeBalance > 0n ? 1n : 0n;
  const initial = await estimateCall({ to, value: probeValue, data: "0x" });
  const candidate = subtractOrZero(nativeBalance, initial.feeReserve);
  if (candidate === 0n) return insufficientNativeMax(assetId, nativeBalance, initial);

  const reestimated = await estimateCall({ to, value: candidate, data: "0x" });
  const sendAmount = subtractOrZero(nativeBalance, reestimated.feeReserve);
  if (sendAmount === 0n) return insufficientNativeMax(assetId, nativeBalance, reestimated);

  if (sendAmount === candidate) {
    return { status: "ready", estimated: reestimated, sendAmount, maxSendableAmount: sendAmount };
  }

  // Re-estimate fees for the actual sendAmount (captures RLP byte-length changes on OP Stack without extra estimateGas).
  const adjustedFee = await estimateWithGas({ to, value: sendAmount, data: "0x" }, reestimated.estimatedGasLimit);
  if (sendAmount + adjustedFee.feeReserve <= nativeBalance) {
    return { status: "ready", estimated: adjustedFee, sendAmount, maxSendableAmount: sendAmount };
  }

  const adjustedAmount = subtractOrZero(nativeBalance, adjustedFee.feeReserve);
  if (adjustedAmount === 0n) return insufficientNativeMax(assetId, nativeBalance, adjustedFee);

  const finalEstimate = await estimateWithGas({ to, value: adjustedAmount, data: "0x" }, reestimated.estimatedGasLimit);
  if (adjustedAmount + finalEstimate.feeReserve <= nativeBalance) {
    return { status: "ready", estimated: finalEstimate, sendAmount: adjustedAmount, maxSendableAmount: adjustedAmount };
  }

  return insufficientNativeMax(assetId, nativeBalance, finalEstimate, undefined);
};

const assessErc20Transfer = async ({
  assetId,
  feeAssetId,
  to,
  tokenAddress,
  exactAmount,
  tokenBalance,
  nativeBalance,
  estimateCall,
}: {
  assetId: AssetId;
  feeAssetId: AssetId;
  to: Address;
  tokenAddress: Address;
  exactAmount: bigint | undefined;
  tokenBalance: bigint;
  nativeBalance: bigint;
  estimateCall: (transaction: TransferCall) => Promise<EstimatedCall>;
}): Promise<AssessmentResult> => {
  const sendAmount = exactAmount ?? tokenBalance;
  const estimateValue = sendAmount <= tokenBalance ? sendAmount : tokenBalance > 0n ? 1n : 0n;
  const data = AbiFunction.encodeData(erc20Transfer, [to, estimateValue]);
  const estimated = await estimateCall({ to: tokenAddress, value: 0n, data });

  const shortfalls: TransferBalanceShortfall[] = [];
  const requiredTokenAmount = exactAmount ?? 1n;
  if (tokenBalance < requiredTokenAmount) {
    shortfalls.push(makeShortfall(assetId, tokenBalance, requiredTokenAmount));
  }
  if (nativeBalance < estimated.feeReserve) {
    shortfalls.push(makeShortfall(feeAssetId, nativeBalance, estimated.feeReserve));
  }

  if (shortfalls.length > 0) {
    return { status: "insufficient_balance", estimated, maxSendableAmount: tokenBalance, shortfalls };
  }

  return { status: "ready", estimated, maxSendableAmount: tokenBalance, sendAmount };
};

const formatFeeAmounts = (gasLimit: bigint, estimate: Eip155FeeEstimate): Eip155FeeAmounts => ({
  gasLimit: gasLimit.toString(),
  estimatedFee: estimate.estimatedFee.toString(),
  feeReserve: estimate.feeReserve.toString(),
});

const buildFeeQuote = async ({
  resolvedFee,
  estimated,
  estimateFee,
}: {
  resolvedFee: ResolvedFeeMarket;
  estimated: EstimatedCall;
  estimateFee: Eip155FeeEstimator;
}): Promise<Eip155TransferFeeQuote> => {
  const { transaction, estimatedGasLimit } = estimated;
  const selectedAmounts = formatFeeAmounts(estimated.gasLimit, estimated);
  const common = {
    estimatedGasLimit: estimatedGasLimit.toString(),
    recommendedLevel: resolvedFee.market.recommendedLevel,
  };

  const estimateOption = async (level: Eip155FeeLevel, rate: Eip155FeeRate): Promise<Eip155FeeAmounts> =>
    resolvedFee.selected.type === "level" && resolvedFee.selected.level === level
      ? selectedAmounts
      : formatFeeAmounts(
          estimatedGasLimit,
          await estimateFee({ transaction, estimatedGasLimit, gasLimit: estimatedGasLimit, rate }),
        );

  if (resolvedFee.feeMarket === "eip1559") {
    const { market, selected } = resolvedFee;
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

  const { market, selected } = resolvedFee;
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

const buildPreparedTransaction = (from: Address, estimated: EstimatedCall): PreparedTransaction => {
  const base = {
    from,
    to: estimated.transaction.to,
    value: fromNumber(estimated.transaction.value),
    data: estimated.transaction.data,
    gas: fromNumber(estimated.gasLimit),
  } as const;

  if (estimated.rate.feeMarket === "legacy") {
    return {
      ...base,
      type: "legacy",
      gasPrice: fromNumber(estimated.rate.gasPrice),
    };
  }

  return {
    ...base,
    type: "eip1559",
    accessList: [],
    maxFeePerGas: fromNumber(estimated.rate.maxFeePerGas),
    maxPriorityFeePerGas: fromNumber(estimated.rate.maxPriorityFeePerGas),
  };
};
