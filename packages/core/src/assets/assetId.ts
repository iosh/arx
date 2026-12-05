import type { ChainRef } from "../networks/chainRef.js";

export const NATIVE_ASSET_REFERENCE = "native";

/** Network-scoped asset identity formatted as "<chainRef>/<reference>". */
export type AssetId = `${ChainRef}/${string}`;

export type ParsedAssetId = Readonly<{
  chainRef: ChainRef;
  reference: string;
}>;

export const formatAssetId = (chainRef: ChainRef, reference: string): AssetId => `${chainRef}/${reference}`;

export const formatNativeAssetId = (chainRef: ChainRef): AssetId => formatAssetId(chainRef, NATIVE_ASSET_REFERENCE);

/** Splits an already validated asset ID without decoding it again. */
export const splitAssetId = (assetId: AssetId): ParsedAssetId => {
  const separator = assetId.indexOf("/");
  return {
    chainRef: assetId.slice(0, separator) as ChainRef,
    reference: assetId.slice(separator + 1),
  };
};

export const isNativeAssetId = (assetId: AssetId): boolean =>
  splitAssetId(assetId).reference === NATIVE_ASSET_REFERENCE;
