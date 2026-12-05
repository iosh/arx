import { chainIdFromChainRef, type Network } from "@arx/core/wallet";

export function getNetworkLabel(network: Network) {
  return `${network.name} (${chainIdFromChainRef(network.chainRef)})`;
}
