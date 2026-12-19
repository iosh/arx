import * as AbiError from "ox/AbiError";
import * as Hex from "ox/Hex";
import type { ChainJsonRpcResponseError } from "../../../chainJsonRpc/errors.js";
import type { JsonValue } from "../../../errors.js";

const EXECUTION_ERROR_MESSAGE_PATTERN =
  /revert|out of gas|gas required exceeds|invalid opcode|always failing|execution/i;

const toRevertHex = (value: JsonValue | undefined): Hex.Hex | null => {
  if (typeof value !== "string") return null;
  const normalized = value.toLowerCase();
  if (normalized === "0x" || !Hex.validate(normalized, { strict: true, even: true })) {
    return null;
  }
  return normalized;
};

const extractRevertData = (data: JsonValue | undefined): Hex.Hex | null => {
  const direct = toRevertHex(data);
  if (direct !== null) return direct;

  if (data !== null && typeof data === "object" && !Array.isArray(data) && "data" in data) {
    return toRevertHex(data.data);
  }

  return null;
};

const decodeRevertData = (data: Hex.Hex): string | undefined => {
  if (Hex.size(data) < 4) return undefined;
  const selector = Hex.slice(data, 0, 4);

  if (selector === AbiError.solidityErrorSelector) {
    try {
      const reason = AbiError.decode(AbiError.solidityError, data).trim();
      return reason || undefined;
    } catch {
      return undefined;
    }
  }

  if (selector === AbiError.solidityPanicSelector) {
    try {
      const code = AbiError.decode(AbiError.solidityPanic, data);
      const description = AbiError.panicReasons[code as keyof typeof AbiError.panicReasons];
      return description ?? `Panic(${Hex.fromNumber(code)})`;
    } catch {
      return undefined;
    }
  }

  return `Custom error: ${selector}`;
};

const REVERT_PREFIX_PATTERN = /^(?:execution reverted:?\s*)+/i;

const cleanRpcErrorMessage = (message: string): string | undefined => {
  const trimmed = message.trim();
  if (!trimmed) return undefined;

  const stripped = trimmed.replace(REVERT_PREFIX_PATTERN, "").trim();
  return stripped || undefined;
};

/** Returns whether an estimateGas JSON-RPC error represents a transaction execution failure rather than an RPC/node fault. */
export const isEip155ExecutionError = (
  error: Pick<ChainJsonRpcResponseError, "rpcCode" | "message" | "rpcData">,
): boolean => {
  if (error.rpcCode === 3 || error.rpcCode === -32015) return true;
  if (extractRevertData(error.rpcData) !== null) return true;
  return error.rpcCode === -32000 && EXECUTION_ERROR_MESSAGE_PATTERN.test(error.message);
};

/** Decodes a human-readable revert reason from a failed EIP-155 simulation / estimateGas RPC error. */
export const decodeEip155RevertReason = (
  error: Pick<ChainJsonRpcResponseError, "message" | "rpcData">,
): string | undefined => {
  const data = extractRevertData(error.rpcData);
  if (data !== null) {
    const decoded = decodeRevertData(data);
    if (decoded !== undefined) return decoded;
  }

  return cleanRpcErrorMessage(error.message);
};
