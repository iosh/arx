import type { AssetBalance } from "@arx/core/wallet";

export function getAssetBalanceDisplay(
  metadata: Pick<AssetBalance, "name" | "symbol" | "decimals">,
  cached: AssetBalance | undefined,
) {
  // Catalog edits must not reinterpret a cached quantity with different units.
  const reading = cached?.decimals === metadata.decimals ? cached : undefined;
  const display = reading ?? metadata;

  return { name: display.name.trim() || display.symbol, reading };
}
