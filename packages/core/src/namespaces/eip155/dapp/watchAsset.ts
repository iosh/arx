import { z } from "zod";
import type { Assets } from "../../../assets/Assets.js";
import { formatAssetId } from "../../../assets/assetId.js";
import { TokenAlreadyAddedError } from "../../../assets/errors.js";
import type { Token } from "../../../assets/types.js";
import { ChainJsonRpcUnavailableError } from "../../../chainJsonRpc/errors.js";
import { defineDappMethod, invalidDappParams } from "../../../dappConnections/defineDappMethod.js";
import {
  RpcChainUnavailableError,
  RpcInvalidParamsError,
  RpcUnsupportedMethodError,
} from "../../../dappConnections/errors.js";
import type { DappRequestMethod } from "../../../dappConnections/requestTypes.js";
import { NetworkNotFoundError } from "../../../networks/errors.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import { parseAddress } from "../address.js";
import { Eip155TokenAddressInvalidError, Eip155TokenMetadataUnavailableError } from "../assetErrors.js";
import { EIP155_NAMESPACE } from "../constants.js";

type CreateEip155WatchAssetMethodOptions = Readonly<{
  assets: Pick<Assets, "getToken" | "previewToken" | "addToken">;
  requestApproval: DappAuthorization["requestApproval"];
}>;

const WATCH_ASSET_OBJECT_SCHEMA = z.object({
  type: z.string(),
  options: z.object({
    address: z.string(),
  }),
});

const decodeWatchAssetParams = (params: unknown, method: string): Readonly<{ address: string }> => {
  const candidate = Array.isArray(params) ? (params.length === 1 ? params[0] : null) : params;
  const parsed = WATCH_ASSET_OBJECT_SCHEMA.safeParse(candidate);
  if (!parsed.success) {
    throw invalidDappParams(method, "expected an asset descriptor with type and options.address.");
  }

  if (parsed.data.type !== "ERC20") {
    throw new RpcUnsupportedMethodError({
      message: `${method}: asset type "${parsed.data.type}" is not supported.`,
    });
  }

  const address = parseAddress(parsed.data.options.address);
  if (address === null) {
    throw invalidDappParams(method, "expected a valid EIP-155 token contract address.");
  }

  return { address };
};

export const createEip155WatchAssetMethod = ({
  assets,
  requestApproval,
}: CreateEip155WatchAssetMethodOptions): DappRequestMethod =>
  defineDappMethod({
    decode: decodeWatchAssetParams,
    execute: async ({ origin, chainRef, params: { address } }) => {
      const assetId = formatAssetId(chainRef, `erc20:${address}`);
      if (assets.getToken(assetId) !== null) return true;

      let token: Token;
      try {
        token = await assets.previewToken({
          namespace: EIP155_NAMESPACE,
          chainRef,
          address,
        });
      } catch (error) {
        if (error instanceof Eip155TokenAddressInvalidError || error instanceof Eip155TokenMetadataUnavailableError) {
          throw new RpcInvalidParamsError({ message: error.message });
        }
        if (error instanceof ChainJsonRpcUnavailableError || error instanceof NetworkNotFoundError) {
          throw new RpcChainUnavailableError({ message: error.message });
        }
        throw error;
      }

      await requestApproval({
        type: "addToken",
        namespace: EIP155_NAMESPACE,
        origin,
        request: token,
      });

      try {
        await assets.addToken({
          namespace: EIP155_NAMESPACE,
          chainRef,
          address,
        });
      } catch (error) {
        if (error instanceof TokenAlreadyAddedError) return true;
        if (error instanceof Eip155TokenAddressInvalidError || error instanceof Eip155TokenMetadataUnavailableError) {
          throw new RpcInvalidParamsError({ message: error.message });
        }
        if (error instanceof ChainJsonRpcUnavailableError || error instanceof NetworkNotFoundError) {
          throw new RpcChainUnavailableError({ message: error.message });
        }
        throw error;
      }

      return true;
    },
  });
