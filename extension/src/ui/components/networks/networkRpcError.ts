import {
  chainIdFromChainRef,
  NetworkRpcEndpointInvalidError,
  NetworkRpcEndpointMismatchError,
  NetworkRpcEndpointReadError,
} from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";

type NetworkRpcErrorT = (
  key: "rpcUrlInvalid" | "rpcChainMismatch" | "rpcReadFailed",
  options: { ns: "networks"; actualChainId?: string; expectedChainId?: string; networkName?: string },
) => string;

export function getNetworkRpcError(error: unknown, networkName: string, t: NetworkRpcErrorT) {
  if (isWalletApiError(error, NetworkRpcEndpointInvalidError)) {
    const { endpoint } = error.details as { endpoint: string };
    return { endpoint, message: t("rpcUrlInvalid", { ns: "networks" }) };
  }
  if (isWalletApiError(error, NetworkRpcEndpointMismatchError)) {
    const { endpoint, actualChainRef, expectedChainRef } = error.details as ConstructorParameters<
      typeof NetworkRpcEndpointMismatchError
    >[0];
    return {
      endpoint,
      message: t("rpcChainMismatch", {
        ns: "networks",
        actualChainId: `${chainIdFromChainRef(actualChainRef)}`,
        expectedChainId: `${chainIdFromChainRef(expectedChainRef)}`,
        networkName,
      }),
    };
  }
  if (isWalletApiError(error, NetworkRpcEndpointReadError)) {
    const { endpoint } = error.details as { endpoint: string };
    return { endpoint, message: t("rpcReadFailed", { ns: "networks" }) };
  }
  return null;
}
