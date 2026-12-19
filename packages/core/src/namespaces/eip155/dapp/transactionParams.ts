import { Hex, Solidity } from "ox";
import type { Address } from "ox/Address";
import { z } from "zod";
import { invalidDappParams } from "../../../dappConnections/defineDappMethod.js";
import { parseAddress } from "../address.js";
import type * as Eip155 from "../transactions/types.js";
import { transactionChainIdParam } from "./chainIdParam.js";
import { hexQuantity } from "./hexQuantity.js";

const uintHex = (max: bigint, label: string) =>
  hexQuantity.refine((value) => BigInt(value) <= max, `Expected a hexadecimal ${label} value.`);

const uint8Hex = uintHex(Solidity.maxUint8, "uint8");
const uint64Hex = uintHex(Solidity.maxUint64, "uint64");
const positiveUint64Hex = uint64Hex.refine((value) => BigInt(value) > 0n, "Expected a positive hexadecimal quantity.");
const uint256Hex = uintHex(Solidity.maxUint256, "uint256");

const address = z.string().transform((value, ctx) => {
  const parsed = parseAddress(value);
  if (parsed !== null) return parsed;
  ctx.addIssue({ code: "custom", message: "Expected a valid EIP-155 address." });
  return z.NEVER;
});

const recipientAddress = z.preprocess(
  (value) => (value === "" || value === "0x" || value === "0X" ? null : value),
  address.nullable(),
);

const hexBytes = z
  .string()
  .toLowerCase()
  .refine(
    (value): value is Hex.Hex => Hex.validate(value, { strict: true, even: true }),
    "Expected complete hexadecimal bytes with a 0x prefix.",
  );

const transactionData = z.preprocess((value) => (value === "" ? "0x" : value), hexBytes);

const sendTransactionParams = z.tuple([
  z.object({
    from: address,
    to: recipientAddress.optional(),
    value: uint256Hex.optional(),
    data: transactionData.optional(),
    gas: positiveUint64Hex.optional(),
    gasLimit: positiveUint64Hex.optional(),
    nonce: uint64Hex.optional(),
    chainId: transactionChainIdParam.optional(),
    type: uint8Hex.optional(),
    gasPrice: uint256Hex.optional(),
    maxFeePerGas: uint256Hex.optional(),
    maxPriorityFeePerGas: uint256Hex.optional(),
    accessList: z
      .array(
        z.object({
          address,
          storageKeys: z.array(hexBytes.refine((value) => Hex.size(value) === 32, "Expected a 32-byte storage key.")),
        }),
      )
      .optional(),
  }),
]);

type RpcTransaction = z.output<typeof sendTransactionParams>[0];

export type DecodedSendTransactionParams = Readonly<{
  from: Address;
  transaction: Eip155.TransactionRequest;
  requestedChainId: bigint | undefined;
}>;

const decodeTransactionType = (request: RpcTransaction, method: string): Eip155.TransactionRequest["type"] => {
  const { type, maxFeePerGas, maxPriorityFeePerGas, accessList, gasPrice } = request;
  if (type === "0x0") return "legacy";
  if (type === "0x1") return "eip2930";
  if (type === "0x2") return "eip1559";
  if (type === "0x3") throw invalidDappParams(method, "EIP-4844 transaction type 0x3 is not supported.");
  if (type === "0x4") throw invalidDappParams(method, "EIP-7702 transaction type 0x4 is not supported.");
  if (type !== undefined) throw invalidDappParams(method, `transaction type ${type} is not supported.`);

  if (maxFeePerGas !== undefined || maxPriorityFeePerGas !== undefined) return "eip1559";
  if (accessList !== undefined) return "eip2930";
  if (gasPrice !== undefined) return "legacy";
  return "auto";
};

export const decodeSendTransactionParams = (params: unknown, method: string): DecodedSendTransactionParams => {
  const [request] = sendTransactionParams.parse(params);
  const {
    from,
    chainId: requestedChainId,
    to,
    value,
    data,
    gasPrice,
    maxFeePerGas,
    maxPriorityFeePerGas,
    accessList,
  } = request;
  const gas = request.gas ?? request.gasLimit;

  if ((to === undefined || to === null) && (data === undefined || data === "0x")) {
    throw invalidDappParams(
      method,
      "to address must be specified for transactions without contract deployment bytecode.",
    );
  }

  const type = decodeTransactionType(request, method);
  if (type === "eip1559" && gasPrice !== undefined) {
    throw invalidDappParams(method, "gasPrice cannot be used with an EIP-1559 transaction.");
  }
  if (type !== "eip1559" && (maxFeePerGas !== undefined || maxPriorityFeePerGas !== undefined)) {
    throw invalidDappParams(method, "EIP-1559 fee fields require an EIP-1559 transaction.");
  }
  if (
    maxFeePerGas !== undefined &&
    maxPriorityFeePerGas !== undefined &&
    BigInt(maxPriorityFeePerGas) > BigInt(maxFeePerGas)
  ) {
    throw invalidDappParams(method, "maxPriorityFeePerGas cannot exceed maxFeePerGas.");
  }
  if (type === "legacy" && accessList !== undefined) {
    throw invalidDappParams(method, "accessList cannot be used with a legacy transaction.");
  }

  const common = { to: to ?? null, value, data, gas };
  switch (type) {
    case "auto":
      return { from, requestedChainId, transaction: { ...common, type } };
    case "legacy":
      return { from, requestedChainId, transaction: { ...common, type, gasPrice } };
    case "eip2930":
      return { from, requestedChainId, transaction: { ...common, type, gasPrice, accessList } };
    case "eip1559":
      return {
        from,
        requestedChainId,
        transaction: { ...common, type, maxFeePerGas, maxPriorityFeePerGas, accessList },
      };
  }
};
