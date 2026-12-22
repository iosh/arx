import type {
  AccountGroup,
  AccountGroupId,
  AccountId,
  DappNetworkSelection,
  Namespace,
  Network,
  Permission,
} from "@arx/core/wallet";
import { getNamespaceUi } from "@/ui/namespaces";

export type AuthorizedAccountItem = Readonly<{
  accountId: AccountId;
  group: AccountGroup;
  address: string;
}>;

export type ConnectionDetailModel = Readonly<{
  namespace: Namespace | undefined;
  authorizedAccounts: readonly AuthorizedAccountItem[];
  availableGroups: readonly AccountGroup[];
  canSwitchNetwork: boolean;
  switchableNetworks: readonly Network[];
  currentNetwork: Network | undefined;
}>;

const getNamespaceAccount = (group: AccountGroup, namespace: Namespace) =>
  group.accounts.find((account) => account.namespace === namespace);

export function deriveConnectionDetail({
  origin,
  permission,
  accounts,
  networks,
  networkSelections,
}: Readonly<{
  origin: string;
  permission: Permission | undefined;
  accounts: readonly AccountGroup[];
  networks: readonly Network[] | undefined;
  networkSelections: readonly DappNetworkSelection[] | undefined;
}>): ConnectionDetailModel {
  const namespace = permission?.namespace;
  const namespaceUi = namespace ? getNamespaceUi(namespace) : undefined;

  const groupByAccountId = new Map<AccountId, AccountGroup>();
  if (namespace) {
    for (const group of accounts) {
      const member = getNamespaceAccount(group, namespace);
      if (member) groupByAccountId.set(member.accountId, group);
    }
  }

  const authorizedAccounts: AuthorizedAccountItem[] = permission
    ? permission.accountIds
        .map((accountId) => {
          const group = groupByAccountId.get(accountId);
          const member = group ? getNamespaceAccount(group, permission.namespace) : undefined;
          if (!group || !member || !namespaceUi) return null;
          return {
            accountId,
            group,
            address: namespaceUi.shortAddress(member.defaultAddress),
          };
        })
        .filter((entry): entry is AuthorizedAccountItem => entry !== null)
    : [];

  const grantedIds = new Set(permission?.accountIds);
  const availableGroups = namespace
    ? accounts.filter((group) => {
        const member = getNamespaceAccount(group, namespace);
        return member !== undefined && !grantedIds.has(member.accountId);
      })
    : [];

  const canSwitchNetwork = Boolean(namespaceUi?.supportsSiteNetworkSwitch);
  const switchableNetworks =
    canSwitchNetwork && namespace ? (networks ?? []).filter((network) => network.namespace === namespace) : [];
  const savedChainRef =
    canSwitchNetwork && namespace
      ? networkSelections?.find((selection) => selection.origin === origin && selection.namespace === namespace)
          ?.chainRef
      : undefined;
  const targetChainRef = savedChainRef ?? namespaceUi?.defaultChainRef;
  const currentNetwork =
    switchableNetworks.find((network) => network.chainRef === targetChainRef) ?? switchableNetworks[0];

  return {
    namespace,
    authorizedAccounts,
    availableGroups,
    canSwitchNetwork,
    switchableNetworks,
    currentNetwork,
  };
}

export function resolveAddedAccountIds(
  permission: Permission,
  accounts: readonly AccountGroup[],
  addedGroupIds: readonly AccountGroupId[],
): AccountId[] {
  const grantedIds = new Set(permission.accountIds);
  const groupsById = new Map(accounts.map((group) => [group.accountGroupId, group]));

  return addedGroupIds
    .map((id) => {
      const group = groupsById.get(id);
      return group ? getNamespaceAccount(group, permission.namespace)?.accountId : undefined;
    })
    .filter((id): id is AccountId => id !== undefined && !grantedIds.has(id));
}
