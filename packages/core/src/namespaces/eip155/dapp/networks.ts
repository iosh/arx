import { z } from "zod";
import type { DappConnections } from "../../../dappConnections/DappConnections.js";
import { decodeNoParams, defineDappMethod } from "../../../dappConnections/defineDappMethod.js";
import { RpcInvalidParamsError, RpcUnrecognizedChainError } from "../../../dappConnections/errors.js";
import type { DappRequestMethod } from "../../../dappConnections/requestTypes.js";
import {
  NetworkAlreadyExistsError,
  NetworkNotFoundError,
  NetworkRpcEndpointInvalidError,
  NetworkRpcEndpointMismatchError,
  NetworkRpcEndpointReadError,
} from "../../../networks/errors.js";
import type { Networks } from "../../../networks/Networks.js";
import type { Network } from "../../../networks/types.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import { chainIdFromChainRef, chainRefFromChainId, type Eip155ChainRef } from "../chainId.js";
import { EIP155_NAMESPACE } from "../constants.js";
import { decodeNewEthereumChain } from "./addChainParams.js";
import { chainIdParam } from "./chainIdParam.js";

type CreateEip155DappNetworkHandlersOptions = Readonly<{
  networks: Pick<Networks, "get" | "addCustom">;
  dappConnections: Pick<DappConnections, "selectNetwork">;
  requestApproval: DappAuthorization["requestApproval"];
}>;

const CHAIN_ID_PARAMS_SCHEMA = z.tuple([z.object({ chainId: chainIdParam })], "Expected a single parameter object.");

const decodeChainRef = (params: unknown): Eip155ChainRef => {
  const [{ chainId }] = CHAIN_ID_PARAMS_SCHEMA.parse(params);
  return chainRefFromChainId(chainId);
};

const unrecognizedChain = (chainRef: Eip155ChainRef): RpcUnrecognizedChainError =>
  new RpcUnrecognizedChainError({
    message: `Unrecognized chain ID "0x${chainIdFromChainRef(chainRef).toString(16)}".`,
    details: { chainRef },
  });

export const createEip155DappNetworkHandlers = (
  options: CreateEip155DappNetworkHandlersOptions,
): Readonly<{
  getChainId: DappRequestMethod;
  switchEthereumChain: DappRequestMethod;
  addEthereumChain: DappRequestMethod;
}> => {
  const selectNetwork = async (origin: string, chainRef: Eip155ChainRef): Promise<null> => {
    try {
      await options.dappConnections.selectNetwork({ origin, namespace: EIP155_NAMESPACE, chainRef });
    } catch (error) {
      if (error instanceof NetworkNotFoundError) throw unrecognizedChain(chainRef);
      throw error;
    }
    return null;
  };

  const switchToInstalledNetwork = async (origin: string, currentChainRef: Eip155ChainRef, targetNetwork: Network) => {
    if (currentChainRef === targetNetwork.chainRef) return null;
    const currentNetwork = options.networks.get(currentChainRef);
    if (!currentNetwork) throw new Error("The active EIP-155 network is unavailable.");

    await options.requestApproval({
      type: "switchNetwork",
      namespace: EIP155_NAMESPACE,
      origin,
      request: { currentNetwork, targetNetwork },
    });
    return selectNetwork(origin, targetNetwork.chainRef);
  };

  return {
    getChainId: defineDappMethod({
      decode: decodeNoParams,
      execute: async ({ chainRef }) => `0x${chainIdFromChainRef(chainRef).toString(16)}`,
    }),
    switchEthereumChain: defineDappMethod({
      decode: decodeChainRef,
      execute: async ({ origin, chainRef, params: targetChainRef }) => {
        const target = options.networks.get(targetChainRef);
        if (!target) throw unrecognizedChain(targetChainRef);
        return switchToInstalledNetwork(origin, chainRef, target);
      },
    }),
    addEthereumChain: defineDappMethod({
      decode: (params) => {
        const chainRef = decodeChainRef(params);
        const installedNetwork = options.networks.get(chainRef);
        if (installedNetwork) return { installedNetwork };
        return { newNetwork: decodeNewEthereumChain(chainRef, params) };
      },
      execute: async ({ origin, chainRef, params: { installedNetwork, newNetwork } }) => {
        if (installedNetwork) return switchToInstalledNetwork(origin, chainRef, installedNetwork);

        await options.requestApproval({
          type: "addNetwork",
          namespace: EIP155_NAMESPACE,
          origin,
          request: newNetwork,
        });

        try {
          await options.networks.addCustom(newNetwork);
        } catch (error) {
          if (
            error instanceof NetworkRpcEndpointInvalidError ||
            error instanceof NetworkRpcEndpointMismatchError ||
            error instanceof NetworkRpcEndpointReadError
          ) {
            throw new RpcInvalidParamsError({ message: error.message });
          }
          // A competing installation can finish while this request awaits approval or RPC validation.
          if (!(error instanceof NetworkAlreadyExistsError)) throw error;
        }
        return selectNetwork(origin, newNetwork.definition.chainRef);
      },
    }),
  };
};
