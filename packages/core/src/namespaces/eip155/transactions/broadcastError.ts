import type { Hex } from "ox/Hex";
import * as RpcResponse from "ox/RpcResponse";
import type { ChainJsonRpcResponseError } from "../../../chainJsonRpc/errors.js";
import type { BroadcastOutcome } from "./types.js";

// eth_sendRawTransaction error codes: https://ethereum.github.io/execution-apis/api/methods/eth_sendRawTransaction/
const ALREADY_KNOWN = 1000;
const rejectionCodes = new Set<number>([
  RpcResponse.ParseError.code,
  RpcResponse.InvalidRequestError.code,
  RpcResponse.MethodNotFoundError.code,
  RpcResponse.InvalidParamsError.code,
  RpcResponse.MethodNotSupportedError.code,
  RpcResponse.VersionNotSupportedError.code,
  2, // Nonce too high
  800, // Intrinsic gas too low
  802, // Max fee per gas too low
  803, // Block gas limit exceeded
  804, // Priority fee above fee cap
  806, // Fee cap below base fee
  807, // Priority fee exceeds uint256
  808, // Fee cap exceeds uint256
  809, // Insufficient funds
]);

const rethInsufficientFunds = /^insufficient funds for gas \* price \+ value: have \d+ want \d+$/;

// Generic codes also carry ambiguous replies. In eSpace, -32003 can mean the nonce has already been used.
const rejectionReasonsByCode = new Map<number, readonly (string | RegExp)[]>([
  [
    RpcResponse.InvalidInputError.code,
    [
      "insufficient funds",
      "insufficient funds for transfer",
      "insufficient funds for gas * price + value",
      rethInsufficientFunds,
      /^insufficient funds for gas \* price \+ value: balance \d+, (?:queued cost \d+, )?tx cost \d+, overshot \d+$/,
      "invalid sender",
      "invalid chain id",
      "nonce too high",
      "intrinsic gas too low",
      "intrinsic gas too high",
      "exceeds block gas limit",
      "exceeds max transaction gas limit",
      /^oversized data: transaction size \d+, limit \d+$/,
      "transaction underpriced",
      "replacement transaction underpriced",
      "max fee per gas less than block base fee",
    ],
  ],
  [
    RpcResponse.TransactionRejectedError.code,
    [
      "insufficient funds for transfer",
      "insufficient funds for gas * price + value",
      rethInsufficientFunds,
      "nonce too high",
      "nonce has max value",
      "gas uint64 overflow",
      "max initcode size exceeded",
      "transaction type not supported",
      "max priority fee per gas higher than max fee per gas",
      "txpool is full",
    ],
  ],
  [
    RpcResponse.InternalError.code,
    ["transaction underpriced", "replacement transaction underpriced", "exceeds block gas limit", "txpool is full"],
  ],
]);

export function broadcastOutcomeFromRpcError(error: ChainJsonRpcResponseError, transactionHash: Hex): BroadcastOutcome {
  const { rpcCode: code, message, rpcData: data } = error;
  const description = message.trim().toLowerCase();
  const alreadyKnown =
    description === "already known" &&
    (code === RpcResponse.InvalidInputError.code || code === RpcResponse.InternalError.code);
  if (code === ALREADY_KNOWN || alreadyKnown) return { status: "accepted", transactionHash };

  const reasons = rejectionReasonsByCode.get(code);
  if (
    rejectionCodes.has(code) ||
    reasons?.some((reason) => (typeof reason === "string" ? reason === description : reason.test(description)))
  ) {
    return {
      status: "rejected",
      failure: { type: "broadcast", code, message, ...(data === undefined ? {} : { data }) },
    };
  }

  return { status: "unknown" };
}
