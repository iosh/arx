import type { Namespace } from "../namespaces/types.js";
import type { Network } from "../networks/types.js";

import type { AssetId } from "./assetId.js";
import type { TokenRecord } from "./persistence.js";
import type { AssetBalance, Token, TokenInput } from "./types.js";

export type AssetsNamespaceAdapter = Readonly<{
  namespace: Namespace;

  /** Validates token input and returns its canonical asset ID without RPC. */
  getTokenAssetId(input: TokenInput): AssetId;

  /** Projects a persisted token record into a runtime token. */
  tokenFromRecord(record: TokenRecord): Token;

  /** Reads on-chain token metadata and returns a complete token. */
  readToken(input: TokenInput): Promise<Token>;

  /** Reads current on-chain balance for a single token contract; returns null if unreadable. */
  getTokenBalance(input: { token: TokenInput; address: string }): Promise<string | null>;

  /** Reads current on-chain balances for native currency and catalog tokens. */
  getBalances(input: { network: Network; address: string; tokens: readonly Token[] }): Promise<readonly AssetBalance[]>;
}>;

export type AssetsNamespaceAdapters = Readonly<Record<Namespace, AssetsNamespaceAdapter>>;
