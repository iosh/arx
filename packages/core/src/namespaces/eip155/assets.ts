import * as AbiFunction from "ox/AbiFunction";
import * as Address from "ox/Address";
import type { Hex } from "ox/Hex";

import { type AssetId, formatAssetId, formatNativeAssetId, splitAssetId } from "../../assets/assetId.js";
import type { AssetsNamespaceAdapter } from "../../assets/namespaceAdapter.js";
import type { ChainJsonRpc } from "../../chainJsonRpc/ChainJsonRpc.js";
import { ChainJsonRpcResponseError } from "../../chainJsonRpc/errors.js";
import type { ChainRef } from "../../networks/chainRef.js";

import { parseAddress } from "./address.js";
import { Eip155TokenAddressInvalidError, Eip155TokenMetadataUnavailableError } from "./assetErrors.js";
import { EIP155_NAMESPACE } from "./constants.js";

const ERC20_PREFIX = "erc20:";

export type Eip155TokenInput = Readonly<{
  namespace: typeof EIP155_NAMESPACE;
  chainRef: ChainRef;
  address: string;
}>;

export type Eip155Token = Readonly<{
  namespace: typeof EIP155_NAMESPACE;
  assetId: AssetId;
  chainRef: ChainRef;
  address: string;
  /** EIP-55 checksum address derived from the canonical address, never persisted. */
  displayAddress: string;
  name: string;
  symbol: string;
  decimals: number;
}>;

const nameFunction = AbiFunction.from("function name() view returns (string)");
const symbolFunction = AbiFunction.from("function symbol() view returns (string)");
const decimalsFunction = AbiFunction.from("function decimals() view returns (uint8)");
const balanceFunction = AbiFunction.from("function balanceOf(address) view returns (uint256)");

const parseTokenAddress = (input: Eip155TokenInput): Address.Address => {
  const address = parseAddress(input.address.trim());
  if (!address) throw new Eip155TokenAddressInvalidError(input);
  return address;
};

export const createEip155AssetsAdapter = ({ chainJsonRpc }: { chainJsonRpc: ChainJsonRpc }): AssetsNamespaceAdapter => {
  async function readContract<const F extends AbiFunction.AbiFunction>(
    chainRef: ChainRef,
    contractAddress: string,
    abiFunction: F,
    ...args: AbiFunction.encodeData.Args<F>
  ): Promise<AbiFunction.decodeResult.ReturnType<F> | null> {
    const data = AbiFunction.encodeData(abiFunction, ...args);
    let result: Hex;

    try {
      result = await chainJsonRpc.request<Hex>({
        chainRef,
        method: "eth_call",
        params: [{ to: contractAddress, data }, "latest"],
      });
    } catch (error) {
      // Geth's execution-reverted code is contract-local; other RPC errors keep their network scope.
      if (error instanceof ChainJsonRpcResponseError && error.rpcCode === 3) return null;

      throw error;
    }

    try {
      return AbiFunction.decodeResult(abiFunction, result);
    } catch {
      return null;
    }
  }

  return {
    namespace: EIP155_NAMESPACE,

    getTokenAssetId(input) {
      const address = parseTokenAddress(input);
      return formatAssetId(input.chainRef, `${ERC20_PREFIX}${address}`);
    },

    tokenFromRecord(record) {
      const { chainRef, reference } = splitAssetId(record.assetId);
      const address = reference.slice(ERC20_PREFIX.length) as Address.Address;

      return {
        namespace: EIP155_NAMESPACE,
        ...record,
        chainRef,
        address,
        displayAddress: Address.checksum(address),
      };
    },

    async readToken(input) {
      const address = parseTokenAddress(input);
      const [name, symbol, decimals] = await Promise.all([
        readContract(input.chainRef, address, nameFunction),
        readContract(input.chainRef, address, symbolFunction),
        readContract(input.chainRef, address, decimalsFunction),
      ]);

      const trimmedSymbol = symbol?.trim() ?? "";
      if (trimmedSymbol.length === 0 || decimals === null) {
        throw new Eip155TokenMetadataUnavailableError({ chainRef: input.chainRef, address });
      }

      return {
        namespace: EIP155_NAMESPACE,
        assetId: formatAssetId(input.chainRef, `${ERC20_PREFIX}${address}`),
        chainRef: input.chainRef,
        address,
        displayAddress: Address.checksum(address),
        name: name?.trim() ?? "",
        symbol: trimmedSymbol,
        decimals,
      };
    },

    async getBalances({ network, address, tokens }) {
      const nativeReading = chainJsonRpc.request<Hex>({
        chainRef: network.chainRef,
        method: "eth_getBalance",
        params: [address, "latest"],
      });

      const tokenReadings = tokens.map(async (token) => {
        const balance = await readContract(token.chainRef, token.address, balanceFunction, [
          address as Address.Address,
        ]);

        return {
          assetId: token.assetId,
          name: token.name,
          symbol: token.symbol,
          decimals: token.decimals,
          balance: balance === null ? null : `${balance}`,
        };
      });

      const [nativeBalance, tokenBalances] = await Promise.all([nativeReading, Promise.all(tokenReadings)]);

      return [
        {
          assetId: formatNativeAssetId(network.chainRef),
          ...network.nativeCurrency,
          balance: `${BigInt(nativeBalance)}`,
        },
        ...tokenBalances,
      ];
    },
  };
};
