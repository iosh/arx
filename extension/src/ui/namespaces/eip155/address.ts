import { formatDisplayAddress } from "@arx/core/wallet";
import { Address } from "ox";

export function parseEvmAddress(raw: string): Readonly<{
  canonicalAddress: string;
  displayAddress: string;
}> | null {
  const trimmed = raw.trim();
  const body = trimmed.slice(2);
  const isMixedCase = body !== body.toLowerCase() && body !== body.toUpperCase();

  if (!Address.validate(trimmed, { strict: isMixedCase })) return null;

  const canonicalAddress = trimmed.toLowerCase();
  return {
    canonicalAddress,
    displayAddress: formatDisplayAddress({ namespace: "eip155", address: canonicalAddress }),
  };
}
