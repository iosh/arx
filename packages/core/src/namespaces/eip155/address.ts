import { Address } from "ox";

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
