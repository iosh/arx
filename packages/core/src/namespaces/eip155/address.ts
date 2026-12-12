import { Address } from "ox";

export const formatEip155DisplayAddress = (address: string): string => Address.checksum(address as Address.Address);

export const parseAddress = (value: string): Address.Address | null => {
  const address = value.toLowerCase();
  return Address.validate(address, { strict: false }) ? address : null;
};
