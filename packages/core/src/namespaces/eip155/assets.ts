import * as AbiFunction from "ox/AbiFunction";
import * as Address from "ox/Address";
import type { Hex } from "ox/Hex";

import { type AssetId, formatAssetId, formatNativeAssetId, splitAssetId } from "../../assets/assetId.js";
import type { AssetsNamespaceAdapter } from "../../assets/namespaceAdapter.js";
import { ChainJsonRpcResponseError } from "../../chainJsonRpc/errors.js";
import type { ChainRef } from "../../networks/chainRef.js";

import { parseAddressInput } from "./address.js";
import { Eip155TokenAddressInvalidError, Eip155TokenMetadataUnavailableError } from "./assetErrors.js";
import { EIP155_NAMESPACE } from "./constants.js";
import { erc20BalanceOf, erc20Decimals, erc20Name, erc20Symbol } from "./erc20.js";
import type { Eip155Rpc } from "./rpc.js";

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

const parseTokenAddress = (input: Eip155TokenInput): Address.Address => {
  const address = parseAddressInput(input.address);
  if (!address) throw new Eip155TokenAddressInvalidError(input);
  return address;
};

async function readErc20<const F extends AbiFunction.AbiFunction>(
  eip155Rpc: Eip155Rpc,
  chainRef: ChainRef,
  address: Address.Address,
  abiFunction: F,
  ...args: AbiFunction.encodeData.Args<F>
): Promise<AbiFunction.decodeResult.ReturnType<F> | null> {
  const data = AbiFunction.encodeData(abiFunction, ...args);

  let result: Hex;
  try {
    result = await eip155Rpc.call({ chainRef, transaction: { to: address, data } });
  } catch (error) {
    if (error instanceof ChainJsonRpcResponseError && error.rpcCode === 3) return null;
    throw error;
  }

  try {
    return AbiFunction.decodeResult(abiFunction, result);
  } catch {
    return null;
  }
}

export const createEip155AssetsAdapter = ({ eip155Rpc }: { eip155Rpc: Eip155Rpc }): AssetsNamespaceAdapter => {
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
        readErc20(eip155Rpc, input.chainRef, address, erc20Name),
        readErc20(eip155Rpc, input.chainRef, address, erc20Symbol),
        readErc20(eip155Rpc, input.chainRef, address, erc20Decimals),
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

    async getTokenBalance({ token, address }) {
      const tokenAddress = parseTokenAddress(token);
      const balance = await readErc20(eip155Rpc, token.chainRef, tokenAddress, erc20BalanceOf, [
        address as Address.Address,
      ]);
      return balance === null ? null : balance.toString();
    },

    async getBalances({ network, address, tokens }) {
      const accountAddress = address as Address.Address;
      const nativeReading = eip155Rpc.getBalance({ chainRef: network.chainRef, address: accountAddress });

      const tokenReadings = tokens.map(async (token) => {
        const balance = await readErc20(eip155Rpc, token.chainRef, token.address as Address.Address, erc20BalanceOf, [
          accountAddress,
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
          balance: nativeBalance.toString(),
        },
        ...tokenBalances,
      ];
    },
  };
};
