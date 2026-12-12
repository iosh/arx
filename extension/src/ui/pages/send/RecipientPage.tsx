import {
  type AccountGroup,
  type AccountId,
  type AssetId,
  formatDisplayAddress,
  formatNativeAssetId,
  type Network,
} from "@arx/core/wallet";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Info, X, XCircle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/ui/components/ui/input-group";
import { getNamespaceUi } from "@/ui/namespaces";
import { parseEvmAddress } from "@/ui/namespaces/eip155/address";
import { formatShortHex } from "@/ui/utils/units";
import { useSelectedAccount, useVisibleAccounts } from "@/ui/wallet/accounts/useAccounts";
import { useTokens } from "@/ui/wallet/assets/useTokens";
import { useMnemonicSource } from "@/ui/wallet/keyring/useMnemonicSources";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { type RecentRecipient, useRecentRecipients } from "@/ui/wallet/transactions/useRecentRecipients";

import { type OwnAccountItem, RecipientSuggestions } from "./RecipientSuggestions";

const RECENT_PAGE_SIZE = 10;

export function RecipientPage({
  assetId,
  initialTo,
}: Readonly<{
  assetId: AssetId;
  initialTo?: string;
}>) {
  const { t } = useTranslation("wallet");
  const selectedAccount = useSelectedAccount();
  const networksQuery = useNetworks();

  const accountGroup = selectedAccount.data;
  const { data: mnemonicSource } = useMnemonicSource(accountGroup);
  const account = accountGroup?.accounts[0];

  if (selectedAccount.isSuccess && !account) return <Navigate to="/wallet" replace />;
  if (!accountGroup || !account || !networksQuery.isSuccess) {
    return (
      <main className="flex h-full flex-col font-sans">
        <title>{`${t("send")} · ARX`}</title>
        <PageHeader title={t("send")} />
      </main>
    );
  }

  const network = networksQuery.data.find((item) => formatNativeAssetId(item.chainRef) === assetId);
  if (!network) return <Navigate to="/wallet" replace />;

  const accountName = getAccountName(accountGroup, t);
  const accountContext = mnemonicSource ? `${mnemonicSource.name} · ${accountName}` : accountName;

  return (
    <main className="flex h-full flex-col font-sans">
      <RecipientContent
        accountId={account.accountId}
        assetId={assetId}
        network={network}
        subtitle={`${getNetworkLabel(network)} · ${accountContext}`}
        initialTo={initialTo}
      />
    </main>
  );
}

function RecipientContent({
  accountId,
  assetId,
  network,
  subtitle,
  initialTo,
}: Readonly<{
  accountId: AccountId;
  assetId: AssetId;
  network: Network;
  subtitle: string;
  initialTo?: string;
}>) {
  const { t } = useTranslation(["wallet", "common"]);
  const navigate = useNavigate();
  const visibleAccounts = useVisibleAccounts();
  const tokensQuery = useTokens();
  const recentRecipients = useRecentRecipients(accountId);
  const { GroupedAddress } = getNamespaceUi(network.namespace);

  const [rawInput, setRawInput] = useState(() =>
    initialTo ? (parseEvmAddress(initialTo)?.displayAddress ?? initialTo) : "",
  );
  const [similarConfirmed, setSimilarConfirmed] = useState(false);
  const [visibleRecentCount, setVisibleRecentCount] = useState(RECENT_PAGE_SIZE);

  const title = t("sendAssetTitle", { symbol: network.nativeCurrency.symbol });
  const trimmed = rawInput.trim();
  const parsed = trimmed ? parseEvmAddress(trimmed) : null;
  const isInvalid = trimmed.length > 0 && parsed === null;

  const { ownAddresses, otherAccounts } = collectOwnAccounts(
    visibleAccounts.data ?? [],
    network.namespace,
    accountId,
    t,
  );

  const isTokenContract =
    parsed !== null &&
    (tokensQuery.data ?? []).some(
      (token) => token.chainRef === network.chainRef && token.address.toLowerCase() === parsed.canonicalAddress,
    );

  const sentRecord =
    parsed !== null ? recentRecipients.find((item) => item.canonicalAddress === parsed.canonicalAddress) : undefined;

  const isOwnAddress = parsed !== null && ownAddresses.has(parsed.canonicalAddress);
  const similarRecipient =
    parsed !== null && !isTokenContract && !sentRecord && !isOwnAddress
      ? findSimilarRecipient(parsed.canonicalAddress, recentRecipients)
      : undefined;

  const isFirstTransfer = parsed !== null && !isTokenContract && !sentRecord && !similarRecipient && !isOwnAddress;
  const canContinue = parsed !== null && !isTokenContract && (!similarRecipient || similarConfirmed);

  function updateInput(next: string) {
    setRawInput(next);
    setSimilarConfirmed(false);
  }

  function proceed(canonicalAddress: string) {
    void navigate({ to: "/wallet/send/amount", search: { assetId, to: canonicalAddress } });
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) updateInput(text.trim());
    } catch {
      // Clipboard read may be denied by browser permissions; user can still paste directly.
    }
  }

  return (
    <>
      <title>{`${title} · ARX`}</title>
      <PageHeader title={title} subtitle={subtitle} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3.5 pb-3.5">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {parsed ? (
            <div
              className={`flex shrink-0 items-center gap-3 rounded-2xl border bg-card px-3.5 py-3 shadow-[0_1px_2px_var(--shadow)] ${
                isTokenContract ? "border-destructive" : "border-border"
              }`}
            >
              <AccountIdenticon seed={parsed.canonicalAddress} size={36} />
              <div dir="ltr" className="min-w-0 flex-1">
                <GroupedAddress address={parsed.displayAddress} />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="icon-xs"
                className="size-7 shrink-0 rounded-full text-muted-foreground"
                aria-label={t("clear", { ns: "common" })}
                onClick={() => updateInput("")}
              >
                <X aria-hidden="true" className="size-3.5" />
              </Button>
            </div>
          ) : (
            <InputGroup className="h-auto shrink-0 rounded-2xl border-border bg-card shadow-[0_1px_2px_var(--shadow)]">
              <InputGroupTextarea
                rows={isInvalid ? 2 : 1}
                value={rawInput}
                onChange={(event) => updateInput(event.target.value)}
                placeholder={t("recipientPlaceholder")}
                aria-label={t("recipientAddress")}
                aria-invalid={isInvalid || undefined}
                spellCheck={false}
                autoComplete="off"
                dir="ltr"
                className="leading-6 break-all"
              />
              <InputGroupAddon align="inline-end" className="pr-2">
                {trimmed ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-xs"
                    className="size-7 rounded-full text-muted-foreground"
                    aria-label={t("clear", { ns: "common" })}
                    onClick={() => updateInput("")}
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    className="h-7 rounded-lg px-2.5 text-xs font-medium"
                    onClick={() => void handlePaste()}
                  >
                    {t("paste", { ns: "common" })}
                  </Button>
                )}
              </InputGroupAddon>
            </InputGroup>
          )}

          {isInvalid && (
            <p role="alert" className="flex items-start gap-1.5 px-1 text-xs leading-4 text-destructive-foreground">
              <XCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <span>{t("invalidEvmAddressError", { network: network.name })}</span>
            </p>
          )}

          {isTokenContract && (
            <p role="alert" className="flex items-start gap-1.5 px-1 text-xs leading-4 text-destructive-foreground">
              <XCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <span>{t("tokenContractAddressError")}</span>
            </p>
          )}

          {similarRecipient && (
            <p role="alert" className="flex items-start gap-1.5 px-1 text-xs leading-4 text-warning-foreground">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />
              <span>
                {t("similarAddressWarning", {
                  count: similarRecipient.count,
                  address: formatShortHex(similarRecipient.displayAddress),
                })}
              </span>
            </p>
          )}

          {isFirstTransfer && (
            <p className="flex items-start gap-1.5 px-1 text-xs leading-4 text-muted-foreground">
              <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span>{t("firstTransferHint")}</span>
            </p>
          )}

          {!trimmed && (
            <RecipientSuggestions
              otherAccounts={otherAccounts}
              recentRecipients={recentRecipients}
              visibleRecentCount={visibleRecentCount}
              onShowMoreRecent={() => setVisibleRecentCount((count) => count + RECENT_PAGE_SIZE)}
              onSelect={proceed}
            />
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 pt-1">
          {similarRecipient && (
            <div className="flex items-center gap-2.5 px-1 text-sm select-none">
              <Checkbox
                id="similar-address-confirm"
                checked={similarConfirmed}
                onCheckedChange={(checked) => setSimilarConfirmed(checked === true)}
              />
              <label htmlFor="similar-address-confirm" className="cursor-pointer">
                {t("similarAddressConfirm")}
              </label>
            </div>
          )}

          <Button
            type="button"
            className="h-11 w-full"
            disabled={!canContinue}
            onClick={() => {
              if (parsed) proceed(parsed.canonicalAddress);
            }}
          >
            {t("continue", { ns: "common" })}
          </Button>
        </div>
      </div>
    </>
  );
}

function collectOwnAccounts(
  groups: readonly AccountGroup[],
  namespace: string,
  currentAccountId: string,
  t: ReturnType<typeof useTranslation<["wallet", "common"]>>["t"],
) {
  const ownAddresses = new Set<string>();
  const otherAccounts: OwnAccountItem[] = [];

  for (const group of groups) {
    const account = group.accounts.find((candidate) => candidate.namespace === namespace);
    if (!account) continue;

    const canonicalAddress = account.defaultAddress.toLowerCase();
    ownAddresses.add(canonicalAddress);

    if (account.accountId !== currentAccountId) {
      otherAccounts.push({
        accountGroupId: group.accountGroupId,
        name: getAccountName(group, t),
        canonicalAddress,
        displayAddress: formatDisplayAddress({ namespace: account.namespace, address: account.defaultAddress }),
      });
    }
  }

  return { ownAddresses, otherAccounts };
}

function findSimilarRecipient(
  canonicalAddress: string,
  recentRecipients: readonly RecentRecipient[],
): RecentRecipient | undefined {
  const prefix = canonicalAddress.slice(0, 6);
  const suffix = canonicalAddress.slice(-4);

  return recentRecipients.find(
    (item) =>
      item.canonicalAddress !== canonicalAddress &&
      item.canonicalAddress.slice(0, 6) === prefix &&
      item.canonicalAddress.slice(-4) === suffix,
  );
}
