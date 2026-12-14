import { formatEip155DisplayAddress, parseAddressInput as parseEip155AddressInput } from "./eip155/address.js";
import type { Namespace } from "./types.js";

/** Derives a namespace-formatted address for UI display, copying, and explorer links. */
export const formatDisplayAddress = ({ namespace, address }: { namespace: Namespace; address: string }): string => {
  switch (namespace) {
    case "eip155":
      return formatEip155DisplayAddress(address);
  }
};

/** Validates and normalizes an untrusted address input for the given namespace. */
export const parseAddress = ({
  namespace,
  address,
}: {
  namespace: Namespace;
  address: string;
}): Readonly<{ canonicalAddress: string; displayAddress: string }> | null => {
  switch (namespace) {
    case "eip155": {
      const canonicalAddress = parseEip155AddressInput(address);
      if (canonicalAddress === null) return null;
      return {
        canonicalAddress,
        displayAddress: formatEip155DisplayAddress(canonicalAddress),
      };
    }
  }
};
