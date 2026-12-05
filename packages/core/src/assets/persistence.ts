import { defineKeyedPersistenceType } from "../persistence/definition.js";

import type { AssetId } from "./assetId.js";

export type TokenRecord = Readonly<{
  assetId: AssetId;
  name: string;
  symbol: string;
  decimals: number;
}>;

export interface TokensReader {
  listAll(): Promise<readonly TokenRecord[]>;
}

export const tokenWrites = defineKeyedPersistenceType<"token", TokenRecord, AssetId>("token");
