import type { Address } from "ox/Address";
import * as Hex from "ox/Hex";
import type { AccountId } from "../../../accounts/accountId.js";
import { type AssetId, formatNativeAssetId } from "../../../assets/assetId.js";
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
import { createEip155FeeEstimator, type Eip155FeeRate, readEip155FeeMarket } from "./fees.js";
import type * as Eip155 from "./types.js";

export type Eip155PrepareTransactionInput = Readonly<{
  namespace: "eip155";
  chainRef: ChainRef;
  accountId: AccountId;
  transaction: Eip155.TransactionRequest;
  /** Defaults to the network's recommended level. */
  fee?: Eip155FeeInput;
}>;

type Eip155TransactionQuoteBase = Readonly<{
  namespace: "eip155";
  accountId: AccountId;
  chainRef: ChainRef;
  feeAssetId: AssetId;
  feeAssetBalance: string;
  fee: Eip155FeeQuote;
}>;

export type Eip155TransactionQuote =
  | (Eip155TransactionQuoteBase & Readonly<{ status: "ready"; transaction: Eip155.PreparedTransaction }>)
  | (Eip155TransactionQuoteBase & Readonly<{ status: "insufficient_balance"; shortfall: TransferBalanceShortfall }>);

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

export const createEip155TransactionPreparer = ({ eip155Rpc }: { eip155Rpc: Eip155Rpc }): Eip155TransactionPreparer => {
  return async ({ request, from }) => {
    const { chainRef, transaction } = request;
    const requestedFee = parseEip155FeeInput(request.fee);
    const to = transaction.to ?? null;
    const value = BigInt(transaction.value ?? "0x0");
    const data = transaction.data ?? ("0x" as const);
    const accessList =
      transaction.type === "eip2930" || transaction.type === "eip1559" ? transaction.accessList : undefined;

    const estimateGasLimit = (): Promise<bigint> => {
      if (transaction.gas !== undefined) return Promise.resolve(BigInt(transaction.gas));
      // Omit fee fields so nodes estimate gas even when the account balance cannot cover fees.
      return eip155Rpc.estimateGas({
        chainRef,
        transaction: { from, to, value, data, ...(accessList !== undefined ? { accessList } : {}) },
      });
    };

    const [nativeBalance, market, estimatedGasLimit] = await Promise.all([
      eip155Rpc.getBalance({ chainRef, address: from, block: "latest" }),
      readEip155FeeMarket({ chainRef, eip155Rpc }),
      estimateGasLimit(),
    ]);

    const selectedFee = selectEip155FeeMarket({ chainRef, market, requestedFee });
    const estimateFee = createEip155FeeEstimator({ chainRef, from, eip155Rpc });
    const gasLimit = selectedFee.selected.type === "custom" ? selectedFee.selected.gasLimit : estimatedGasLimit;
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

    const feeAssetId = formatNativeAssetId(chainRef);
    const required = value + feeEstimate.feeReserve;
    const baseQuote: Eip155TransactionQuoteBase = {
      namespace: EIP155_NAMESPACE,
      accountId: request.accountId,
      chainRef,
      feeAssetId,
      feeAssetBalance: nativeBalance.toString(),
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
