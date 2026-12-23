import type { Assets } from "../../../assets/Assets.js";
import type { DappConnections } from "../../../dappConnections/DappConnections.js";
import type { DappNamespace } from "../../../dappConnections/requestTypes.js";
import type { Networks } from "../../../networks/Networks.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import type { Transactions } from "../../../transactions/Transactions.js";
import type { Eip155AccountSigning } from "../accountSigning.js";
import type { BroadcastEip155RawTransaction } from "../broadcastRawTransaction.js";
import { createEip155DappAccountHandlers } from "./accounts.js";
import type { AuthorizedAccountDependencies } from "./authorizedAccount.js";
import { createEip155DappNetworkHandlers } from "./networks.js";
import { createEip155DappSigningHandlers } from "./signing.js";
import { createEip155DappTransactionHandlers, createEip155SendRawTransactionMethod } from "./transactions.js";
import { createEip155WatchAssetMethod } from "./watchAsset.js";

type CreateEip155DappNamespaceOptions = AuthorizedAccountDependencies &
  Readonly<{
    broadcastRawTransaction: BroadcastEip155RawTransaction;
    dappConnections: Pick<DappConnections, "getConnectionState" | "selectNetwork">;
    dappAuthorization: Pick<DappAuthorization, "requestApproval" | "requestAccounts" | "requestAccountPermission"> &
      Readonly<{ permissions: Pick<DappAuthorization["permissions"], "revoke"> }>;
    accountSigning: Eip155AccountSigning;
    networks: Pick<Networks, "get" | "addCustom">;
    assets: Pick<Assets, "getToken" | "previewToken" | "addToken">;
    transactions: Pick<Transactions, "submit">;
  }>;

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

export const createEip155DappNamespace = (options: CreateEip155DappNamespaceOptions): DappNamespace => {
  const accountHandlers = createEip155DappAccountHandlers({
    dappConnections: options.dappConnections,
    dappAuthorization: options.dappAuthorization,
  });
  const signingHandlers = createEip155DappSigningHandlers({
    accounts: options.accounts,
    permissions: options.permissions,
    dappConnections: options.dappConnections,
    requestApproval: options.dappAuthorization.requestApproval,
    accountSigning: options.accountSigning,
  });
  const transactionHandlers = createEip155DappTransactionHandlers({
    accounts: options.accounts,
    permissions: options.permissions,
    requestApproval: options.dappAuthorization.requestApproval,
    transactions: options.transactions,
  });
  const sendRawTransaction = createEip155SendRawTransactionMethod(options.broadcastRawTransaction);
  const networkHandlers = createEip155DappNetworkHandlers({
    networks: options.networks,
    dappConnections: options.dappConnections,
    requestApproval: options.dappAuthorization.requestApproval,
  });
  const watchAsset = createEip155WatchAssetMethod({
    assets: options.assets,
    requestApproval: options.dappAuthorization.requestApproval,
  });

  return {
    namespaceMethods: new Map([
      ["eth_chainId", networkHandlers.getChainId],
      ["eth_accounts", accountHandlers.getAccounts],
      ["eth_requestAccounts", accountHandlers.requestAccounts],
      ["wallet_getPermissions", accountHandlers.getPermissions],
      ["wallet_requestPermissions", accountHandlers.requestPermissions],
      ["wallet_revokePermissions", accountHandlers.revokePermissions],
      ["personal_sign", signingHandlers.personalSign],
      ["eth_signTypedData_v4", signingHandlers.signTypedDataV4],
      ["eth_sendTransaction", transactionHandlers.sendTransaction],
      ["eth_sendRawTransaction", sendRawTransaction],
      ["wallet_switchEthereumChain", networkHandlers.switchEthereumChain],
      ["wallet_addEthereumChain", networkHandlers.addEthereumChain],
      ["wallet_watchAsset", watchAsset],
    ]),
    nodeReadMethods: EIP155_NODE_READ_METHODS,
  };
};
