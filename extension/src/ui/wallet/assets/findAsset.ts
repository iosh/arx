import { formatNativeAssetId, type Network, type Token } from "@arx/core/wallet";

export type ResolvedAsset = NonNullable<ReturnType<typeof findAsset>>;

export function findAsset(assetId: string, networks: readonly Network[], tokens: readonly Token[]) {
  const token = tokens.find((candidate) => candidate.assetId === assetId);
  const network = networks.find((candidate) =>
    token ? candidate.chainRef === token.chainRef : formatNativeAssetId(candidate.chainRef) === assetId,
  );

  if (!network) return;

  return {
    assetId: token?.assetId ?? formatNativeAssetId(network.chainRef),
    network,
    token,
    metadata: token ?? network.nativeCurrency,
  };
}
