import type { AccountId } from "../accounts/accountId.js";
import type { Eip155Token, Eip155TokenInput } from "../namespaces/eip155/assets.js";
import type { ChainRef } from "../networks/chainRef.js";

import type { AssetId } from "./assetId.js";

export type TokenInput = Eip155TokenInput;

export type TokenBalanceInput = TokenInput & Readonly<{ accountId: AccountId }>;

export type Token = Eip155Token;

export type AssetsChanged = Readonly<{
  type: "assetsChanged";
  chainRefs: readonly ChainRef[];
}>;

export type AssetBalance = Readonly<{
  assetId: AssetId;
  name: string;
  symbol: string;
  decimals: number;
  /** Unsigned base-unit integer encoded in decimal; null means this asset's balance could not be read. */
  balance: string | null;
}>;
