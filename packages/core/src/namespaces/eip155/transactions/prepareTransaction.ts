import type { Address } from "ox/Address";
import * as Hex from "ox/Hex";
import type { AccountId } from "../../../accounts/accountId.js";
import { type AssetId, formatNativeAssetId } from "../../../assets/assetId.js";
import { ChainJsonRpcResponseError } from "../../../chainJsonRpc/errors.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import type { TransferBalanceShortfall } from "../../../transactions/transfer.js";
import { EIP155_NAMESPACE } from "../constants.js";
import type { Eip155Rpc } from "../rpc.js";
import {
  buildEip155FeeQuote,
  type Eip155FeeInput,
  type Eip155FeeQuote,
  parseEip155FeeInput,
  selectEip155FeeMarket,
} from "./feeQuote.js";
import {
  createEip155FeeEstimator,
  type Eip155FeeLevel,
  type Eip155FeeMarket,
  type Eip155FeeRate,
  readEip155FeeMarket,
} from "./fees.js";
import { decodeEip155RevertReason, isEip155ExecutionError } from "./revertReason.js";
import type * as Eip155 from "./types.js";

export type Eip155PrepareTransactionInput = Readonly<{
  namespace: "eip155";
  chainRef: ChainRef;
  accountId: AccountId;
  transaction: Eip155.TransactionRequest;
  /** Defaults to the network's recommended level. */
  fee?: Eip155FeeInput;
}>;

export type Eip155SimulationError = Readonly<{
  reason?: string;
}>;

/** Recommended network fee rates when gas estimation fails and no gas limit is available. */
export type Eip155SuggestedFeeMarket =
  | Readonly<{
      feeMarket: "eip1559";
      baseFeePerGas: string;
      recommendedLevel: Eip155FeeLevel;
      maxFeePerGas: string;
      maxPriorityFeePerGas: string;
    }>
  | Readonly<{
      feeMarket: "legacy";
      recommendedLevel: Eip155FeeLevel;
      gasPrice: string;
    }>;

type Eip155TransactionQuoteCommon = Readonly<{
  namespace: "eip155";
  accountId: AccountId;
  chainRef: ChainRef;
  feeAssetId: AssetId;
  feeAssetBalance: string;
  simulationError?: Eip155SimulationError;
}>;

type Eip155TransactionQuoteBase = Eip155TransactionQuoteCommon &
  Readonly<{
    fee: Eip155FeeQuote;
  }>;

export type Eip155TransactionQuote =
  | (Eip155TransactionQuoteBase & Readonly<{ status: "ready"; transaction: Eip155.PreparedTransaction }>)
  | (Eip155TransactionQuoteBase & Readonly<{ status: "insufficient_balance"; shortfall: TransferBalanceShortfall }>)
  | (Eip155TransactionQuoteCommon &
      Readonly<{
        status: "simulation_failed";
        simulationError: Eip155SimulationError;
        feeMarket: Eip155SuggestedFeeMarket;
      }>);

export type Eip155TransactionPreparer = (input: {
  request: Eip155PrepareTransactionInput;
  from: Address;
}) => Promise<Eip155TransactionQuote>;

const buildPreparedTransaction = ({
  from,
  original,
  gasLimit,
  rate,
}: Readonly<{
  from: Address;
  original: Eip155.TransactionRequest;
  gasLimit: bigint;
  rate: Eip155FeeRate;
}>): Eip155.PreparedTransaction => {
  const base = {
    from,
    to: original.to ?? null,
    value: original.value ?? ("0x0" as const),
    data: original.data ?? ("0x" as const),
    gas: Hex.fromNumber(gasLimit),
  } as const;

  if (rate.feeMarket === "legacy") {
    if (original.type === "eip2930" && original.accessList !== undefined) {
      return { ...base, type: "eip2930", gasPrice: Hex.fromNumber(rate.gasPrice), accessList: original.accessList };
    }
    return { ...base, type: "legacy", gasPrice: Hex.fromNumber(rate.gasPrice) };
  }

  return {
    ...base,
    type: "eip1559",
    accessList: original.type === "eip1559" || original.type === "eip2930" ? (original.accessList ?? []) : [],
    maxFeePerGas: Hex.fromNumber(rate.maxFeePerGas),
    maxPriorityFeePerGas: Hex.fromNumber(rate.maxPriorityFeePerGas),
  };
};

const formatSuggestedFeeMarket = (market: Eip155FeeMarket): Eip155SuggestedFeeMarket => {
  if (market.feeMarket === "eip1559") {
    const recommended = market.options.find((option) => option.level === market.recommendedLevel) ?? market.options[0];
    if (!recommended) throw new Error("Missing recommended EIP-1559 fee option.");
    return {
      feeMarket: "eip1559",
      baseFeePerGas: market.baseFeePerGas.toString(),
      recommendedLevel: market.recommendedLevel,
      maxFeePerGas: recommended.maxFeePerGas.toString(),
      maxPriorityFeePerGas: recommended.maxPriorityFeePerGas.toString(),
    };
  }

  const recommended = market.options.find((option) => option.level === market.recommendedLevel) ?? market.options[0];
  if (!recommended) throw new Error("Missing recommended legacy fee option.");
  return {
    feeMarket: "legacy",
    recommendedLevel: market.recommendedLevel,
    gasPrice: recommended.gasPrice.toString(),
  };
};

type GasEstimateOutcome =
  | Readonly<{ status: "estimated"; gasLimit: bigint }>
  | Readonly<{ status: "reverted"; simulationError: Eip155SimulationError }>;

export const createEip155TransactionPreparer = ({ eip155Rpc }: { eip155Rpc: Eip155Rpc }): Eip155TransactionPreparer => {
  return async ({ request, from }) => {
    const { chainRef, transaction } = request;
    const requestedFee = parseEip155FeeInput(request.fee);
    const to = transaction.to ?? null;
    const value = BigInt(transaction.value ?? "0x0");
    const data = transaction.data ?? ("0x" as const);
    const accessList =
      transaction.type === "eip2930" || transaction.type === "eip1559" ? transaction.accessList : undefined;

    const dappGasLimit = transaction.gas !== undefined ? BigInt(transaction.gas) : undefined;

    const estimateGasLimit = async (): Promise<GasEstimateOutcome> => {
      try {
        // Always simulate via eth_estimateGas (even when the dapp supplied `gas`) so reverting calls surface warnings.
        // Omit fee fields so nodes estimate gas even when the account balance cannot cover fees.
        const gasLimit = await eip155Rpc.estimateGas({
          chainRef,
          transaction: { from, to, value, data, ...(accessList !== undefined ? { accessList } : {}) },
        });
        return { status: "estimated", gasLimit: dappGasLimit ?? gasLimit };
      } catch (error) {
        if (error instanceof ChainJsonRpcResponseError && isEip155ExecutionError(error)) {
          const reason = decodeEip155RevertReason(error);
          return {
            status: "reverted",
            simulationError: reason === undefined ? {} : { reason },
          };
        }
        throw error;
      }
    };

    const [nativeBalance, market, gasOutcome] = await Promise.all([
      eip155Rpc.getBalance({ chainRef, address: from, block: "latest" }),
      readEip155FeeMarket({ chainRef, eip155Rpc }),
      estimateGasLimit(),
    ]);

    const feeAssetId = formatNativeAssetId(chainRef);

    if (gasOutcome.status === "reverted" && requestedFee?.type !== "custom" && dappGasLimit === undefined) {
      return {
        namespace: EIP155_NAMESPACE,
        accountId: request.accountId,
        chainRef,
        feeAssetId,
        feeAssetBalance: nativeBalance.toString(),
        status: "simulation_failed",
        simulationError: gasOutcome.simulationError,
        feeMarket: formatSuggestedFeeMarket(market),
      };
    }

    const selectedFee = selectEip155FeeMarket({ chainRef, market, requestedFee });
    const estimateFee = createEip155FeeEstimator({ chainRef, from, eip155Rpc });
    const gasLimit =
      selectedFee.selected.type === "custom"
        ? selectedFee.selected.gasLimit
        : gasOutcome.status === "estimated"
          ? gasOutcome.gasLimit
          : dappGasLimit !== undefined
            ? dappGasLimit
            : (() => {
                throw new Error("Expected custom or dapp gas limit when gas estimation reverted.");
              })();
    const estimatedGasLimit = gasOutcome.status === "estimated" ? gasOutcome.gasLimit : gasLimit;
    const feeEstimateInput = {
      transaction: { to, value, data },
      estimatedGasLimit,
      gasLimit,
      rate: selectedFee.selected.rate,
    };
    const feeEstimate = await estimateFee(feeEstimateInput);
    const fee = await buildEip155FeeQuote({
      selectedFee,
      estimated: { ...feeEstimateInput, ...feeEstimate },
      estimateFee,
    });

    const required = value + feeEstimate.feeReserve;
    const baseQuote: Eip155TransactionQuoteBase = {
      namespace: EIP155_NAMESPACE,
      accountId: request.accountId,
      chainRef,
      feeAssetId,
      feeAssetBalance: nativeBalance.toString(),
      ...(gasOutcome.status === "reverted" ? { simulationError: gasOutcome.simulationError } : {}),
      fee,
    };

    if (nativeBalance < required) {
      return {
        ...baseQuote,
        status: "insufficient_balance",
        shortfall: {
          assetId: feeAssetId,
          available: nativeBalance.toString(),
          required: required.toString(),
          shortfall: (required - nativeBalance).toString(),
        },
      };
    }

    return {
      ...baseQuote,
      status: "ready",
      transaction: buildPreparedTransaction({
        from,
        original: transaction,
        gasLimit,
        rate: selectedFee.selected.rate,
      }),
    };
  };
};
