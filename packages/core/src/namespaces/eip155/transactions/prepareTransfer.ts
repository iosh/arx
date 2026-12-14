import * as AbiFunction from "ox/AbiFunction";
import type { Address } from "ox/Address";
import { fromNumber, type Hex } from "ox/Hex";
import type { AccountId } from "../../../accounts/accountId.js";
import { type AssetId, formatNativeAssetId } from "../../../assets/assetId.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import { TransferAmountInvalidError } from "../../../transactions/errors.js";
import type { Eip155PreparedTransaction } from "../../../transactions/preparedTransaction.js";
import type { TransferAmountInput, TransferBalanceShortfall } from "../../../transactions/transfer.js";
import { parseAddressInput } from "../address.js";
import type { Eip155Token } from "../assets.js";
import { erc20BalanceOf, erc20Transfer } from "../erc20.js";
import type { Eip155Rpc } from "../rpc.js";
import { Eip155TransferRecipientInvalidError } from "./errors.js";
import {
  buildEip155FeeQuote,
  type Eip155FeeInput,
  type Eip155FeeQuote,
  parseEip155FeeInput,
  selectEip155FeeMarket,
} from "./feeQuote.js";
import { createEip155FeeEstimator, type Eip155FeeEstimate, type Eip155FeeRate, readEip155FeeMarket } from "./fees.js";
import type { PreparedTransaction } from "./types.js";

export type Eip155PrepareTransferInput = Readonly<{
  namespace: "eip155";
  accountId: AccountId;
  assetId: AssetId;
  to: string;
  amount: TransferAmountInput;
  /** Defaults to the network's recommended level. */
  fee?: Eip155FeeInput;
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
  fee: Eip155FeeQuote;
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

const UNSIGNED_DECIMAL = /^(?:0|[1-9]\d*)$/;

type TransferCall = Readonly<{ to: Address; value: bigint; data: Hex }>;

type EstimatedCall = Readonly<{
  transaction: TransferCall;
  estimatedGasLimit: bigint;
  gasLimit: bigint;
  rate: Eip155FeeRate;
}> &
  Eip155FeeEstimate;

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
    const to = parseAddressInput(request.to);
    if (to === null) throw new Eip155TransferRecipientInvalidError(request.to);

    const exactAmount = request.amount.type === "exact" ? parseExactAmount(request.amount.value) : undefined;
    const requestedFee = parseEip155FeeInput(request.fee);

    const tokenAddress = target.type === "token" ? (target.token.address as Address) : undefined;
    const [nativeBalance, tokenBalance, market] = await Promise.all([
      eip155Rpc.getBalance({ chainRef, address: from, block: "latest" }),
      tokenAddress === undefined ? undefined : readErc20Balance({ eip155Rpc, chainRef, tokenAddress, owner: from }),
      readEip155FeeMarket({ chainRef, eip155Rpc }),
    ]);

    const selectedFee = selectEip155FeeMarket({ chainRef, market, requestedFee });
    const estimateFee = createEip155FeeEstimator({ chainRef, from, eip155Rpc });

    const estimateWithGas = async (transaction: TransferCall, estimatedGasLimit: bigint): Promise<EstimatedCall> => {
      const input = {
        transaction,
        estimatedGasLimit,
        gasLimit: selectedFee.selected.type === "custom" ? selectedFee.selected.gasLimit : estimatedGasLimit,
        rate: selectedFee.selected.rate,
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

    const fee = await buildEip155FeeQuote({ selectedFee, estimated: assessment.estimated, estimateFee });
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
