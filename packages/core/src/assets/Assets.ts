import type { Accounts } from "../accounts/Accounts.js";
import type { AccountId } from "../accounts/accountId.js";
import type { Namespace } from "../namespaces/types.js";
import { assertChainNamespace, type ChainRef, splitChainRef } from "../networks/chainRef.js";
import { NetworkNotFoundError } from "../networks/errors.js";
import type { NetworksReader } from "../networks/types.js";
import type { CoreMutationQueue } from "../persistence/mutationQueue.js";
import { commitUpdates, type PreparedUpdate } from "../persistence/preparedUpdate.js";

import { type AssetId, splitAssetId } from "./assetId.js";
import { TokenAlreadyAddedError } from "./errors.js";
import type { AssetsNamespaceAdapters } from "./namespaceAdapter.js";
import { type TokenRecord, tokenWrites } from "./persistence.js";
import type { AssetBalance, AssetsChanged, Token, TokenBalanceInput, TokenInput } from "./types.js";

const sortTokens = (tokens: Iterable<Token>): Token[] =>
  [...tokens].sort((left, right) => (left.assetId < right.assetId ? -1 : left.assetId > right.assetId ? 1 : 0));

export type Assets = Readonly<{
  listTokens(): readonly Token[];

  getToken(assetId: AssetId): Token | null;

  previewToken(input: TokenInput): Promise<Token>;

  addToken(input: TokenInput): Promise<Token>;

  removeToken(assetId: AssetId): Promise<void>;

  /** Used only by the complete network-removal command in the shared mutation queue. */
  prepareRemoveNetworkTokens(chainRef: ChainRef): PreparedUpdate | null;

  /** Clears all custom tokens after persistence is cleared. */
  reset(): void;

  /** Reads current on-chain balance for a single token contract regardless of catalog membership. */
  getTokenBalance(input: TokenBalanceInput): Promise<string | null>;

  /** Reads current on-chain balances using a public account identity. */
  getBalances(input: { accountId: AccountId; chainRef: ChainRef }): Promise<readonly AssetBalance[]>;
}>;

type AssetsOptions = Readonly<{
  accounts: Pick<Accounts, "getAddress">;
  networks: Pick<NetworksReader, "get">;
  adapters: AssetsNamespaceAdapters;

  tokens: readonly TokenRecord[];
  mutations: CoreMutationQueue;

  /** Publishes committed catalog changes and must not throw. */
  publishChanged(event: AssetsChanged): void;
}>;

export const createAssets = ({
  accounts,
  networks,
  adapters,
  tokens: records,
  mutations,
  publishChanged,
}: AssetsOptions): Assets => {
  let tokens = new Map<AssetId, Token>(
    records.map((record) => {
      const { chainRef } = splitAssetId(record.assetId);
      const { namespace } = splitChainRef(chainRef);
      return [record.assetId, adapters[namespace].tokenFromRecord(record)];
    }),
  );

  function getNetwork(chainRef: ChainRef, expectedNamespace?: Namespace) {
    if (expectedNamespace !== undefined) assertChainNamespace(chainRef, expectedNamespace);
    const network = networks.get(chainRef);
    if (!network) throw new NetworkNotFoundError(chainRef);

    return network;
  }

  function prepareRemoval(removed: readonly Token[]): PreparedUpdate | null {
    if (removed.length === 0) return null;

    const next = new Map(tokens);
    for (const token of removed) next.delete(token.assetId);

    const event: AssetsChanged = {
      type: "assetsChanged",
      chainRefs: [...new Set(removed.map((token) => token.chainRef))],
    };

    return {
      persistenceChanges: removed.map((token) => tokenWrites.remove(token.assetId)),
      activate: () => {
        tokens = next;
      },
      publish: () => publishChanged(event),
    };
  }

  return {
    listTokens: () => sortTokens(tokens.values()),

    getToken: (assetId) => tokens.get(assetId) ?? null,

    async previewToken(input) {
      getNetwork(input.chainRef, input.namespace);
      return adapters[input.namespace].readToken(input);
    },

    async addToken(input) {
      getNetwork(input.chainRef, input.namespace);
      const adapter = adapters[input.namespace];
      const assetId = adapter.getTokenAssetId(input);

      if (tokens.has(assetId)) throw new TokenAlreadyAddedError(assetId);

      const token = await adapter.readToken(input);

      return mutations.run(async (commit) => {
        getNetwork(token.chainRef, input.namespace);
        if (tokens.has(token.assetId)) throw new TokenAlreadyAddedError(token.assetId);

        const next = new Map(tokens);
        next.set(token.assetId, token);
        const record: TokenRecord = {
          assetId: token.assetId,
          name: token.name,
          symbol: token.symbol,
          decimals: token.decimals,
        };
        const event: AssetsChanged = { type: "assetsChanged", chainRefs: [token.chainRef] };

        await commitUpdates(commit, [
          {
            persistenceChanges: [tokenWrites.put(record)],
            activate: () => {
              tokens = next;
            },
            publish: () => publishChanged(event),
          },
        ]);

        return token;
      });
    },

    async removeToken(assetId) {
      await mutations.run(async (commit) => {
        const token = tokens.get(assetId);
        if (!token) return;

        await commitUpdates(commit, [prepareRemoval([token])]);
      });
    },

    prepareRemoveNetworkTokens: (chainRef) =>
      prepareRemoval([...tokens.values()].filter((token) => token.chainRef === chainRef)),

    reset() {
      tokens = new Map();
    },

    async getTokenBalance(input) {
      getNetwork(input.chainRef, input.namespace);
      const { canonicalAddress } = accounts.getAddress(input);
      return adapters[input.namespace].getTokenBalance({
        token: input,
        address: canonicalAddress,
      });
    },

    async getBalances(input) {
      const network = getNetwork(input.chainRef);
      const adapter = adapters[network.namespace];
      const { canonicalAddress } = accounts.getAddress(input);
      const networkTokens = sortTokens([...tokens.values()].filter((token) => token.chainRef === input.chainRef));

      return adapter.getBalances({ network, address: canonicalAddress, tokens: networkTokens });
    },
  };
};
