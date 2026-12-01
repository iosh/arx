import { z } from "zod";
import {
  AccountHiddenSelectionError,
  AccountNamespaceMismatchError,
  AccountNotFoundError,
} from "../../accounts/errors.js";
import type { DappConnections } from "../../dappConnections/DappConnections.js";
import { decodeNoParams, defineDappMethod } from "../../dappConnections/defineDappMethod.js";
import { RpcUnauthorizedError } from "../../dappConnections/errors.js";
import type { DappNamespace } from "../../dappConnections/routeDappRequest.js";
import type { Networks } from "../../networks/Networks.js";
import type { DappAuthorization } from "../../permissions/createDappAuthorization.js";
import { buildEip2255Permissions } from "../../permissions/eip2255.js";
import { PermissionAccountAccessUnavailableError } from "../../permissions/errors.js";
import type { DappScope } from "../../permissions/scope.js";
import type { Transactions } from "../../transactions/Transactions.js";
import { WalletLockedError } from "../../wallet/errors.js";
import type { Eip155AccountSigning } from "./accountSigning.js";
import type { BroadcastEip155RawTransaction } from "./broadcastRawTransaction.js";
import { chainIdFromChainRef } from "./chainId.js";
import { EIP155_NAMESPACE } from "./constants.js";
import type { AuthorizedAccountDependencies } from "./dappAccount.js";
import { createEip155DappNetworkHandlers } from "./dappNetworks.js";
import { createEip155DappSigningHandlers } from "./dappSigning.js";
import { createEip155DappTransactionHandlers } from "./dappTransactions.js";
import { createEip155SendRawTransactionMethod } from "./eth_sendRawTransaction.js";

type CreateEip155DappNamespaceOptions = AuthorizedAccountDependencies &
  Readonly<{
    broadcastRawTransaction: BroadcastEip155RawTransaction;
    dappConnections: Pick<DappConnections, "getConnectionState" | "requireOpenConnection" | "selectNetwork">;
    dappAuthorization: Pick<DappAuthorization, "requestApproval" | "requestAccounts" | "requestAccountPermission"> &
      Readonly<{ permissions: Pick<DappAuthorization["permissions"], "revoke"> }>;
    accountSigning: Eip155AccountSigning;
    networks: Pick<Networks, "get" | "addCustom">;
    transactions: Pick<Transactions, "prepare" | "submit">;
  }>;

const EIP155_ACCOUNT_PERMISSION_PARAMS_SCHEMA = z.tuple([
  z.strictObject({
    eth_accounts: z.strictObject({}),
  }),
]);

const EIP155_NODE_READ_METHODS: ReadonlySet<string> = new Set([
  "eth_blockNumber",
  "eth_syncing",
  "net_version",
  "web3_clientVersion",
  "eth_getBalance",
  "eth_getCode",
  "eth_getStorageAt",
  "eth_getTransactionCount",
  "eth_getProof",
  "eth_call",
  "eth_estimateGas",
  "eth_createAccessList",
  "eth_gasPrice",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory",
  "eth_getBlockByHash",
  "eth_getBlockByNumber",
  "eth_getBlockTransactionCountByHash",
  "eth_getBlockTransactionCountByNumber",
  "eth_getTransactionByHash",
  "eth_getTransactionByBlockHashAndIndex",
  "eth_getTransactionByBlockNumberAndIndex",
  "eth_getTransactionReceipt",
  "eth_getLogs",
]);

const decodeAccountPermissionRequest = (params: unknown): undefined => {
  EIP155_ACCOUNT_PERMISSION_PARAMS_SCHEMA.parse(params);
  return undefined;
};

const eip155ConnectionScope = (origin: string): DappScope => ({
  origin,
  namespace: EIP155_NAMESPACE,
});

const throwAccountRequestError = (error: unknown): never => {
  if (
    error instanceof PermissionAccountAccessUnavailableError ||
    error instanceof WalletLockedError ||
    error instanceof AccountNotFoundError ||
    error instanceof AccountNamespaceMismatchError ||
    error instanceof AccountHiddenSelectionError
  ) {
    throw new RpcUnauthorizedError();
  }
  throw error;
};

export const createEip155DappNamespace = (options: CreateEip155DappNamespaceOptions): DappNamespace => {
  const getConnectionState = (origin: string) =>
    options.dappConnections.getConnectionState(eip155ConnectionScope(origin));

  const getAccounts = (origin: string): readonly string[] => getConnectionState(origin).accounts;

  const getPermissions = (origin: string) =>
    buildEip2255Permissions({
      origin,
      accountAddresses: getAccounts(origin),
    });

  const signingHandlers = createEip155DappSigningHandlers({
    accounts: options.accounts,
    permissions: options.permissions,
    requestApproval: options.dappAuthorization.requestApproval,
    accountSigning: options.accountSigning,
  });
  const transactionHandlers = createEip155DappTransactionHandlers({
    accounts: options.accounts,
    permissions: options.permissions,
    requestApproval: options.dappAuthorization.requestApproval,
    dappConnections: options.dappConnections,
    transactions: options.transactions,
  });
  const sendRawTransaction = createEip155SendRawTransactionMethod(options.broadcastRawTransaction);
  const networkHandlers = createEip155DappNetworkHandlers({
    networks: options.networks,
    dappConnections: options.dappConnections,
    requestApproval: options.dappAuthorization.requestApproval,
  });

  return {
    namespaceMethods: new Map([
      [
        "eth_chainId",
        defineDappMethod({
          decode: decodeNoParams,
          execute: async ({ chainRef }) => `0x${chainIdFromChainRef(chainRef).toString(16)}`,
        }),
      ],
      [
        "eth_accounts",
        defineDappMethod({
          decode: decodeNoParams,
          execute: async ({ origin }) => getAccounts(origin),
        }),
      ],
      [
        "eth_requestAccounts",
        defineDappMethod({
          decode: decodeNoParams,
          execute: ({ origin }) =>
            options.dappAuthorization.requestAccounts(eip155ConnectionScope(origin)).catch(throwAccountRequestError),
        }),
      ],
      [
        "wallet_getPermissions",
        defineDappMethod({
          decode: decodeNoParams,
          execute: async ({ origin }) => getPermissions(origin),
        }),
      ],
      [
        "wallet_requestPermissions",
        defineDappMethod({
          decode: decodeAccountPermissionRequest,
          execute: async ({ origin }) => {
            const accountAddresses = await options.dappAuthorization
              .requestAccountPermission(eip155ConnectionScope(origin))
              .catch(throwAccountRequestError);
            return buildEip2255Permissions({ origin, accountAddresses });
          },
        }),
      ],
      [
        "wallet_revokePermissions",
        defineDappMethod({
          decode: decodeAccountPermissionRequest,
          execute: async ({ origin }) => {
            await options.dappAuthorization.permissions.revoke(eip155ConnectionScope(origin));
            return null;
          },
        }),
      ],
      ["personal_sign", signingHandlers.personalSign],
      ["eth_signTypedData_v4", signingHandlers.signTypedDataV4],
      ["eth_sendTransaction", transactionHandlers.sendTransaction],
      ["eth_sendRawTransaction", sendRawTransaction],
      ["wallet_switchEthereumChain", networkHandlers.switchEthereumChain],
      ["wallet_addEthereumChain", networkHandlers.addEthereumChain],
    ]),
    nodeReadMethods: EIP155_NODE_READ_METHODS,
  };
};
