import type { Address } from "ox/Address";
import { fromNumber, type Hex } from "ox/Hex";
import type { ChainRef } from "../../../networks/chainRef.js";
import type { Eip155Rpc } from "../rpc.js";
import { Eip155FeeModelUnsupportedError, Eip155PriorityFeeExceedsMaxFeeError } from "./errors.js";
import { createEip155TransactionEnvelope } from "./transactionEnvelope.js";
import type * as Eip155 from "./types.js";

type PreparationInput = Readonly<{
  chainRef: ChainRef;
  from: Address;
  transaction: Eip155.TransactionRequest;
}>;

type PreparedWithoutGas =
  | Omit<Eip155.LegacyPreparedTransaction, "gas">
  | Omit<Eip155.Eip2930PreparedTransaction, "gas">
  | Omit<Eip155.Eip1559PreparedTransaction, "gas">;

type Eip1559Fees = Readonly<{
  maxFeePerGas: Hex;
  maxPriorityFeePerGas: Hex;
}>;

export type Eip155TransactionPreparer = (input: PreparationInput) => Promise<Eip155.PreparedTransaction>;

const completeEip1559Fees = async (
  eip155Rpc: Eip155Rpc,
  chainRef: ChainRef,
  baseFeePerGas: bigint,
  requested: Readonly<{
    maxFeePerGas?: Hex | undefined;
    maxPriorityFeePerGas?: Hex | undefined;
  }>,
): Promise<Eip1559Fees> => {
  const { maxFeePerGas, maxPriorityFeePerGas } = requested;
  const priorityFee =
    maxPriorityFeePerGas === undefined
      ? await eip155Rpc.getMaxPriorityFeePerGas(chainRef)
      : BigInt(maxPriorityFeePerGas);
  const maxFee = maxFeePerGas === undefined ? baseFeePerGas * 2n + priorityFee : BigInt(maxFeePerGas);
  const fees = {
    maxFeePerGas: maxFeePerGas ?? fromNumber(maxFee),
    maxPriorityFeePerGas: maxPriorityFeePerGas ?? fromNumber(priorityFee),
  };

  if (priorityFee > maxFee) {
    throw new Eip155PriorityFeeExceedsMaxFeeError(fees);
  }

  return fees;
};

const completeGasPrice = async (eip155Rpc: Eip155Rpc, chainRef: ChainRef, requested: Hex | undefined): Promise<Hex> =>
  requested ?? fromNumber(await eip155Rpc.getGasPrice(chainRef));

export const createEip155TransactionPreparer = ({ eip155Rpc }: { eip155Rpc: Eip155Rpc }): Eip155TransactionPreparer => {
  return async (input) => {
    const request = input.transaction;
    const { chainRef } = input;
    const common = {
      from: input.from,
      to: request.to ?? null,
      value: request.value ?? ("0x0" as const),
      data: request.data ?? ("0x" as const),
    };

    let transaction: PreparedWithoutGas;
    switch (request.type) {
      case "auto": {
        const baseFeePerGas = await eip155Rpc.getBlockBaseFee({ chainRef });
        if (baseFeePerGas === undefined) {
          transaction = { ...common, type: "legacy", gasPrice: fromNumber(await eip155Rpc.getGasPrice(chainRef)) };
        } else {
          transaction = {
            ...common,
            type: "eip1559",
            ...(await completeEip1559Fees(eip155Rpc, chainRef, baseFeePerGas, {})),
            accessList: [],
          };
        }
        break;
      }
      case "legacy":
        transaction = {
          ...common,
          type: "legacy",
          gasPrice: await completeGasPrice(eip155Rpc, chainRef, request.gasPrice),
        };
        break;
      case "eip2930":
        transaction = {
          ...common,
          type: "eip2930",
          gasPrice: await completeGasPrice(eip155Rpc, chainRef, request.gasPrice),
          accessList: request.accessList ?? [],
        };
        break;
      case "eip1559": {
        const baseFeePerGas = await eip155Rpc.getBlockBaseFee({ chainRef });
        if (baseFeePerGas === undefined) throw new Eip155FeeModelUnsupportedError(chainRef);

        const fees = await completeEip1559Fees(eip155Rpc, chainRef, baseFeePerGas, request);
        transaction = {
          ...common,
          type: "eip1559",
          ...fees,
          accessList: request.accessList ?? [],
        };
        break;
      }
    }

    const envelope = createEip155TransactionEnvelope(chainRef, transaction);
    const gas =
      request.gas ??
      fromNumber(
        await eip155Rpc.estimateGas({
          chainRef,
          transaction: {
            ...envelope,
            from: transaction.from,
            to: transaction.to,
            type: transaction.type,
          },
        }),
      );
    return { ...transaction, gas };
  };
};
