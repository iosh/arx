import type { Accounts } from "../accounts/Accounts.js";
import { AccountNotFoundError } from "../accounts/errors.js";
import type { Assets } from "../assets/Assets.js";
import { type AssetId, isNativeAssetId, splitAssetId } from "../assets/assetId.js";
import type {
  Eip155PrepareTransferInput,
  Eip155TransferPreparer,
  Eip155TransferQuote,
} from "../namespaces/eip155/transactions/prepareTransfer.js";
import { splitChainRef } from "../networks/chainRef.js";
import { ChainNamespaceMismatchError, NetworkNotFoundError } from "../networks/errors.js";
import type { NetworksReader } from "../networks/types.js";
import { TransferAssetNotFoundError } from "./errors.js";

/** An exact amount is an unsigned base-unit integer encoded in decimal. */
export type TransferAmountInput = Readonly<{ type: "exact"; value: string }> | Readonly<{ type: "max" }>;

export type TransferBalanceShortfall = Readonly<{
  assetId: AssetId;
  available: string;
  required: string;
  /** The positive difference between required and available, in base units. */
  shortfall: string;
}>;

export type PrepareTransferInput = Eip155PrepareTransferInput;

export type TransferQuote = Eip155TransferQuote;

export type TransferPreparer = (input: PrepareTransferInput) => Promise<TransferQuote>;

export type TransferPreparerAdapters = Readonly<{
  eip155: Eip155TransferPreparer;
}>;

export const createTransferPreparer = ({
  accounts,
  networks,
  assets,
  adapters,
}: {
  accounts: Pick<Accounts, "getAccount" | "getAddress">;
  networks: Pick<NetworksReader, "get">;
  assets: Pick<Assets, "getToken">;
  adapters: TransferPreparerAdapters;
}): TransferPreparer => {
  return async (request) => {
    const { assetId, accountId, namespace } = request;
    const { chainRef } = splitAssetId(assetId);
    const { namespace: chainNamespace } = splitChainRef(chainRef);

    if (chainNamespace !== namespace) {
      throw new ChainNamespaceMismatchError({
        chainRef,
        expectedNamespace: namespace,
        actualNamespace: chainNamespace,
      });
    }

    if (!accounts.getAccount(accountId)) throw new AccountNotFoundError(accountId);
    const network = networks.get(chainRef);
    if (!network) throw new NetworkNotFoundError(chainRef);

    const { canonicalAddress: from } = accounts.getAddress({ chainRef, accountId });

    if (isNativeAssetId(assetId)) {
      const { symbol, decimals } = network.nativeCurrency;
      return adapters[namespace]({
        request,
        chainRef,
        from,
        target: { type: "native", assetId, symbol, decimals },
      });
    }

    const token = assets.getToken(assetId);
    if (!token) throw new TransferAssetNotFoundError(assetId);

    return adapters[namespace]({
      request,
      chainRef,
      from,
      target: { type: "token", token },
    });
  };
};
