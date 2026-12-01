import type { AccountGroupId } from "../accounts/accountGroupId.js";
import type { AccountId } from "../accounts/accountId.js";
import type { AccountGroup, AccountPreview, AccountsChanged } from "../accounts/types.js";
import type { Approval, ApprovalId, ApprovalsChanged, ApproveArgs } from "../approvals/types.js";
import type { Assets } from "../assets/Assets.js";
import type { KeyringChanged, KeySource, KeySourceId } from "../keyring/types.js";
import type { Namespace } from "../namespaces/types.js";
import type { ChainRef } from "../networks/chainRef.js";
import type {
  CustomNetworkInput,
  CustomNetworkUpdate,
  Network,
  NetworkRpcConfiguration,
  NetworksChanged,
  NetworkUrlUpdate,
  RpcEndpoint,
} from "../networks/types.js";
import type { UnlockRequestsChanged } from "../permissions/createDappAuthorization.js";
import type { Permission, PermissionsChanged } from "../permissions/Permissions.js";
import type { DappScope } from "../permissions/scope.js";
import type { PreparedTransaction, WalletPrepareTransactionInput } from "../transactions/preparedTransaction.js";
import type { TransactionsChanged } from "../transactions/Transactions.js";
import type {
  Transaction,
  TransactionId,
  TransactionPage,
  TransactionQuery,
  TransactionReplacementType,
} from "../transactions/types.js";
import type {
  AddMnemonicAndMoveAccountInput,
  AddMnemonicSourceInput,
  AddMnemonicSourceResult,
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
} from "./Wallet.js";

export type WalletApiEvent =
  | WalletStatusChanged
  | KeyringChanged
  | AccountsChanged
  | NetworksChanged
  | PermissionsChanged
  | ApprovalsChanged
  | UnlockRequestsChanged
  | TransactionsChanged;

export type WalletKeySourcesApi = Readonly<{
  generateMnemonic(): Promise<{ mnemonic: string }>;
  get(keySourceId: KeySourceId): Promise<KeySource>;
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
  /** Removes the source and its groups atomically, cancels their pending approvals, and returns removed account IDs. */
  remove(input: { keySourceId: KeySourceId }): Promise<readonly AccountId[]>;
}>;

export type WalletAccountsApi = Readonly<{
  getGroup(accountGroupId: AccountGroupId): Promise<AccountGroup>;
  getSelectedGroup(): Promise<AccountGroup>;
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
  get(chainRef: ChainRef): Promise<Network | null>;
  list(): Promise<readonly Network[]>;
  listByNamespace(namespace: Namespace): Promise<readonly Network[]>;
  getRpcConfiguration(chainRef: ChainRef): Promise<NetworkRpcConfiguration>;
  /** Reads the chain reference reported by this endpoint using the given namespace's RPC protocol. */
  queryChainRef(input: { namespace: Namespace; endpoint: RpcEndpoint }): Promise<ChainRef>;
  addCustom(input: CustomNetworkInput): Promise<void>;
  updateCustom(input: CustomNetworkUpdate): Promise<Network>;
  updateBlockExplorers(input: { chainRef: ChainRef; update: NetworkUrlUpdate }): Promise<Network>;
  removeCustom(chainRef: ChainRef): Promise<void>;
  updateRpcEndpoints(input: { chainRef: ChainRef; update: NetworkUrlUpdate }): Promise<NetworkRpcConfiguration>;
  clearRpcOverride(chainRef: ChainRef): Promise<NetworkRpcConfiguration>;
}>;

export type WalletPermissionsApi = Readonly<{
  get(scope: DappScope): Promise<Permission | null>;
  list(): Promise<readonly Permission[]>;
  listByOrigin(origin: string): Promise<readonly Permission[]>;
  setAccounts(input: Permission): Promise<void>;
  revoke(scope: DappScope): Promise<void>;
  disconnectOrigin(input: { origin: string }): Promise<void>;
}>;

export type WalletApprovalsApi = Readonly<{
  get(approvalId: ApprovalId): Promise<Approval>;
  list(): Promise<readonly Approval[]>;
  approve(...args: ApproveArgs): Promise<void>;
  reject(approvalId: ApprovalId): Promise<void>;
}>;

export type WalletTransactionsApi = Readonly<{
  prepare(input: WalletPrepareTransactionInput): Promise<PreparedTransaction>;
  submit(prepared: PreparedTransaction): Promise<Transaction>;
  prepareReplacement(input: {
    transactionId: TransactionId;
    type: TransactionReplacementType;
  }): Promise<PreparedTransaction>;
  get(transactionId: TransactionId): Promise<Transaction | null>;
  list(query: TransactionQuery): Promise<TransactionPage>;
}>;

export type WalletApi = Readonly<{
  subscribe(listener: (event: WalletApiEvent) => void): () => void;

  getStatus(): Promise<WalletStatus>;
  /** Lists authorized sites waiting for unlock to receive their accounts. */
  listUnlockRequests(): Promise<readonly DappScope[]>;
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
  getAutoLockDuration(): Promise<number>;
  setAutoLockDuration(input: { durationMs: number }): Promise<void>;
  /** Notifies the wallet of authenticated first-party UI input; expired sessions stay locked. */
  notifyUserActivity(): Promise<void>;

  keySources: WalletKeySourcesApi;
  accounts: WalletAccountsApi;
  networks: WalletNetworksApi;
  assets: Assets;
  permissions: WalletPermissionsApi;
  approvals: WalletApprovalsApi;
  transactions: WalletTransactionsApi;
}>;
