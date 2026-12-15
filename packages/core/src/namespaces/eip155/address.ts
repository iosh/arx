import { Address } from "ox";
import type { Hex } from "ox/Hex";

/**
 * EIP-7702 delegation designator: 0xef0100 || 20-byte address (23 bytes = 48 hex chars with 0x prefix).
 * Delegated EOAs hold code on chain, so checking `code !== "0x"` alone misclassifies them as contracts.
 */
const EIP7702_DELEGATION_PREFIX = "0xef0100";
const EIP7702_DELEGATION_HEX_LENGTH = 48;

export type Eip155AddressType = "eoa" | "delegated-eoa" | "contract";

export const addressTypeFromCode = (code: Hex): Eip155AddressType => {
  if (code === "0x") return "eoa";
  if (code.length === EIP7702_DELEGATION_HEX_LENGTH && code.toLowerCase().startsWith(EIP7702_DELEGATION_PREFIX)) {
    return "delegated-eoa";
  }
  return "contract";
};

export const formatEip155DisplayAddress = (address: string): string => Address.checksum(address as Address.Address);

export const parseAddress = (value: string): Address.Address | null => {
  if (!value.startsWith("0x")) return null;

  const body = value.slice(2);
  const isMixedCase = body !== body.toLowerCase() && body !== body.toUpperCase();
  if (!Address.validate(value, { strict: isMixedCase })) return null;

  return value.toLowerCase() as Address.Address;
};

export const parseAddressInput = (value: string): Address.Address | null => {
  const trimmed = value.trim();
  return parseAddress(trimmed.startsWith("0X") ? `0x${trimmed.slice(2)}` : trimmed);
};
