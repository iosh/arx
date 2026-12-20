import type { AccountGroupId } from "../accounts/accountGroupId.js";
import type { AccountId } from "../accounts/accountId.js";
import type { AccountGroup, AccountPreview, AccountsChanged } from "../accounts/types.js";
import type { Approval, ApprovalId, ApprovalsChanged, ApproveInput } from "../approvals/types.js";
import type { AssetId } from "../assets/assetId.js";
import type { AssetBalance, AssetsChanged, Token, TokenBalanceInput, TokenInput } from "../assets/types.js";
import type { DappNetworkSelection, DappNetworkSelectionsChanged } from "../dappConnections/DappConnections.js";
import type { KeyringChanged, KeySource, KeySourceId } from "../keyring/types.js";
import type { Namespace } from "../namespaces/types.js";
import type { ChainRef } from "../networks/chainRef.js";
import type { AddressTypeResult, GetAddressTypeInput } from "../networks/getAddressType.js";
import type {
  CustomNetworkInput,
  CustomNetworkUpdate,
  Network,
  NetworkRpcConfiguration,
  NetworksChanged,
  NetworkUrlUpdate,
  RpcEndpoint,
} from "../networks/types.js";
import type { UnlockRequest, UnlockRequestsChanged } from "../permissions/createDappAuthorization.js";
import type { Permission, PermissionsChanged } from "../permissions/Permissions.js";
import type { DappScope } from "../permissions/scope.js";
import type {
  PreparedTransaction,
  PrepareTransactionInput,
  TransactionQuote,
} from "../transactions/preparedTransaction.js";
import type { TransactionsChanged } from "../transactions/Transactions.js";
import type { PrepareTransferInput, TransferQuote } from "../transactions/transfer.js";
import type {
  Transaction,
  TransactionId,
  TransactionPage,
  TransactionQuery,
  TransactionReplacementQuote,
  TransactionReplacementStatus,
  TransactionReplacementType,
  TransactionSubmission,
} from "../transactions/types.js";
import type {
  AddMnemonicAndMoveAccountInput,
  AddMnemonicSourceInput,
  AddMnemonicSourceResult,
  AutoLockDurationChanged,
  CreateFromMnemonicInput,
  CreateFromPrivateKeyInput,
  HdAccountGroupCreationResult,
  ImportPrivateKeySourceResult,
  KeySourceAdded,
  MovePrivateKeyAccountInput,
  PrivateKeySourceInput,
  RestoreFromMnemonicInput,
  SetAccountGroupHiddenResult,
  WalletInitializationResult,
  WalletStatus,
  WalletStatusChanged,
} from "../wallet/Wallet.js";

/**
 * Local owner changes invalidate data to reread; wallet status carries the state for immediate lock cleanup.
 * Events contain committed facts and no secrets. Independent reads do not promise one shared snapshot.
 */
export type WalletApiEvent =
  | WalletStatusChanged
  | AutoLockDurationChanged
  | KeyringChanged
  | AccountsChanged
  | NetworksChanged
  | AssetsChanged
  | PermissionsChanged
  | DappNetworkSelectionsChanged
  | ApprovalsChanged
  | UnlockRequestsChanged
  | TransactionsChanged;

export type WalletKeySourcesApi = Readonly<{
  generateMnemonic(): Promise<{ mnemonic: string }>;
  list(): Promise<readonly KeySource[]>;
  /** Saves the source and selects its first account group atomically; other outcomes leave state unchanged. */
  addMnemonic(input: AddMnemonicSourceInput): Promise<AddMnemonicSourceResult>;
  /**
   * Adds the source and moves the matching private-key group in the same commit.
   * Repeating a completed move returns its existing IDs without changing state.
   */
  addMnemonicAndMoveAccount(input: AddMnemonicAndMoveAccountInput): Promise<KeySourceAdded>;
  /** Saves and selects the account group atomically; duplicates, including hidden accounts, leave state unchanged. */
  importPrivateKey(input: PrivateKeySourceInput): Promise<ImportPrivateKeySourceResult>;
  renameMnemonic(input: { keySourceId: KeySourceId; name: string }): Promise<void>;
  confirmMnemonicBackup(input: { keySourceId: KeySourceId }): Promise<void>;
  /** Requires an unlocked wallet. Returns null if the password does not match. */
  exportMnemonic(input: { keySourceId: KeySourceId; password: string }): Promise<{ mnemonic: string } | null>;
  /** Removes the source and its groups atomically, then cancels their pending approvals. */
  remove(input: { keySourceId: KeySourceId }): Promise<void>;
}>;

export type WalletAccountsApi = Readonly<{
  listGroups(): Promise<readonly AccountGroup[]>;
  /** Returns null if the private key is invalid for the requested namespace. */
  previewPrivateKeyAccount(input: { privateKey: string; namespace: Namespace }): Promise<AccountPreview | null>;
  create(input: { keySourceId: KeySourceId }): Promise<HdAccountGroupCreationResult>;
  move(input: MovePrivateKeyAccountInput): Promise<AccountGroup>;
  /** Requires an unlocked wallet. Returns null for an incorrect password; derives or returns only this account's key. */
  exportPrivateKey(input: { accountId: AccountId; password: string }): Promise<{ privateKey: string } | null>;
  rename(input: { accountGroupId: AccountGroupId; alias?: string }): Promise<void>;
  /**
   * Keeps one visible group per recovery source and cancels pending sign and transaction approvals for hidden accounts.
   * Restoring preserves selection and does not restore dapp grants.
   */
  setHidden(input: { accountGroupId: AccountGroupId; hidden: boolean }): Promise<SetAccountGroupHiddenResult>;
  select(input: { accountGroupId: AccountGroupId }): Promise<void>;
}>;

/** Metadata, explorer, and RPC edits return their committed state. */
export type WalletNetworksApi = Readonly<{
  list(): Promise<readonly Network[]>;
  getRpcConfiguration(chainRef: ChainRef): Promise<NetworkRpcConfiguration>;
  /** Reads the chain reference reported by this endpoint using the given namespace's RPC protocol. */
  queryChainRef(input: { namespace: Namespace; endpoint: RpcEndpoint }): Promise<ChainRef>;
  /** Resolves an address's on-chain type (for example EOA vs. contract on EVM). */
  getAddressType(input: GetAddressTypeInput): Promise<AddressTypeResult>;
  addCustom(input: CustomNetworkInput): Promise<void>;
  updateCustom(input: CustomNetworkUpdate): Promise<Network>;
  updateBlockExplorers(input: { chainRef: ChainRef; update: NetworkUrlUpdate }): Promise<Network>;
  removeCustom(input: { chainRef: ChainRef }): Promise<void>;
  updateRpcEndpoints(input: { chainRef: ChainRef; update: NetworkUrlUpdate }): Promise<NetworkRpcConfiguration>;
  clearRpcOverride(input: { chainRef: ChainRef }): Promise<NetworkRpcConfiguration>;
}>;

export type WalletAssetsApi = Readonly<{
  /** The token catalog is shared by all accounts; native currencies come from network configuration. */
  listTokens(): Promise<readonly Token[]>;

  /** Reads on-chain metadata without changing the catalog. */
  previewToken(input: TokenInput): Promise<Token>;

  /** Reads metadata again and commits only if the network still exists and the token is not already added. */
  addToken(input: TokenInput): Promise<Token>;

  /** Ensures the token is absent; missing tokens succeed without a write or event. */
  removeToken(input: { assetId: AssetId }): Promise<void>;

  getTokenBalance(input: TokenBalanceInput): Promise<string | null>;

  getBalances(input: { accountId: AccountId; chainRef: ChainRef }): Promise<readonly AssetBalance[]>;
}>;

export type WalletPermissionsApi = Readonly<{
  get(scope: DappScope): Promise<Permission | null>;
  list(): Promise<readonly Permission[]>;
  listByOrigin(origin: string): Promise<readonly Permission[]>;
  setAccounts(input: Permission): Promise<void>;
  revoke(scope: DappScope): Promise<void>;
  disconnectOrigin(input: { origin: string }): Promise<void>;
  disconnectAll(): Promise<void>;
}>;

export type WalletDappConnectionsApi = Readonly<{
  listNetworkSelections(): Promise<readonly DappNetworkSelection[]>;
  selectNetwork(input: DappNetworkSelection): Promise<void>;
}>;

export type WalletApprovalsApi = Readonly<{
  get(approvalId: ApprovalId): Promise<Approval | null>;
  list(): Promise<readonly Approval[]>;
  /** Lists authorized sites waiting for unlock to receive their accounts. */
  listUnlockRequests(): Promise<readonly UnlockRequest[]>;
  approve(input: ApproveInput): Promise<void>;
  reject(input: { approvalId: ApprovalId }): Promise<void>;
  rejectUnlockRequest(scope: DappScope): Promise<void>;
  rejectAll(): Promise<void>;
}>;

export type WalletTransactionsApi = Readonly<{
  prepare(input: PrepareTransactionInput): Promise<TransactionQuote>;
  prepareTransfer(input: PrepareTransferInput): Promise<TransferQuote>;
  submit(prepared: PreparedTransaction): Promise<TransactionSubmission>;
  prepareReplacement(input: {
    transactionId: TransactionId;
    type: TransactionReplacementType;
  }): Promise<TransactionReplacementQuote>;
  getReplacementStatus(transactionId: TransactionId): Promise<TransactionReplacementStatus | null>;
  get(transactionId: TransactionId): Promise<Transaction | null>;
  list(query: TransactionQuery): Promise<TransactionPage>;
}>;

/**
 * First-party wallet operations. Remote arguments, results, events, and error details use JSON-compatible values.
 * Transports may omit optional undefined fields; void responses omit the result. Subscriptions remain local to the client.
 */
export type WalletApi = Readonly<{
  /** Synchronous local changes are published before their command response on the same connected channel. */
  subscribe(listener: (event: WalletApiEvent) => void): () => void;

  getStatus(): Promise<WalletStatus>;
  createFromMnemonic(input: CreateFromMnemonicInput): Promise<WalletInitializationResult>;
  restoreFromMnemonic(input: RestoreFromMnemonicInput): Promise<WalletInitializationResult>;
  createFromPrivateKey(input: CreateFromPrivateKeyInput): Promise<WalletInitializationResult>;
  /**
   * Returns false if the password does not match.
   * An already unlocked wallet returns true without checking the password.
   */
  unlock(input: { password: string }): Promise<boolean>;
  lock(): Promise<void>;
  /** Returns false when the current password does not match; success does not renew the session. */
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<boolean>;
  /** Clears all local wallet data, settings, permissions, and pending requests, returning to uninitialized. */
  reset(): Promise<void>;
  getAutoLockDuration(): Promise<number>;
  setAutoLockDuration(input: { durationMs: number }): Promise<void>;
  /** Notifies the wallet of authenticated first-party UI input; expired sessions stay locked. */
  notifyUserActivity(): Promise<void>;

  keySources: WalletKeySourcesApi;
  accounts: WalletAccountsApi;
  networks: WalletNetworksApi;
  assets: WalletAssetsApi;
  permissions: WalletPermissionsApi;
  dappConnections: WalletDappConnectionsApi;
  approvals: WalletApprovalsApi;
  transactions: WalletTransactionsApi;
}>;
