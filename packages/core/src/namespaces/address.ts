import { formatEip155DisplayAddress } from "./eip155/address.js";
import type { Namespace } from "./types.js";

/** Derives a namespace-formatted address for UI display, copying, and explorer links. */
export const formatDisplayAddress = ({ namespace, address }: { namespace: Namespace; address: string }): string => {
  switch (namespace) {
    case "eip155":
      return formatEip155DisplayAddress(address);
  }
};
