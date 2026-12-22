import { type AccountGroup, type AccountId, formatDisplayAddress, parseAddress, type Token } from "@arx/core/wallet";
import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { Checkbox } from "@/ui/primitives/checkbox";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/ui/primitives/input-group";
import { formatShortHex } from "@/ui/utils/units";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import type { ResolvedAsset } from "@/ui/wallet/assets/findAsset";
import { type RecentRecipient, useRecentRecipients } from "@/ui/wallet/transactions/useRecentRecipients";

import { type OwnAccountItem, RecipientSuggestions } from "./RecipientSuggestions";

const RECENT_PAGE_SIZE = 10;

export function RecipientStep({
  accountId,
  asset,
  tokens,
  subtitle,
  initialTo,
  onBack,
  onContinue,
}: Readonly<{
  accountId: AccountId;
  asset: ResolvedAsset;
  tokens: readonly Token[];
  subtitle: string;
  initialTo?: string;
  onBack?: () => void;
  onContinue: (canonicalAddress: string) => void;
}>) {
  const { t } = useTranslation(["transactions", "accounts", "common"]);
  const visibleAccounts = useVisibleAccounts();
  const recentRecipients = useRecentRecipients(accountId);
  const { network } = asset;
  const { GroupedAddress } = getNamespaceUi(network.namespace);

  const [rawInput, setRawInput] = useState(() =>
    initialTo ? (parseAddress({ namespace: network.namespace, address: initialTo })?.displayAddress ?? initialTo) : "",
  );
  const [similarConfirmed, setSimilarConfirmed] = useState(false);
  const [visibleRecentCount, setVisibleRecentCount] = useState(RECENT_PAGE_SIZE);

  const title = t("sendAssetTitle", { symbol: asset.metadata.symbol });
  const trimmed = rawInput.trim();
  const parsed = trimmed ? parseAddress({ namespace: network.namespace, address: trimmed }) : null;
  const isInvalid = trimmed.length > 0 && parsed === null;

  const { ownAddresses, otherAccounts } = collectOwnAccounts(
    visibleAccounts.data ?? [],
    network.namespace,
    accountId,
    t,
  );

  const isTokenContract =
    parsed !== null &&
    tokens.some(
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
    onContinue(canonicalAddress);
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
    <PageLayout
      title={title}
      header={<PageHeader title={title} subtitle={subtitle} onBack={onBack} />}
      footer={
        <div className="flex flex-col gap-3">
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
            className="w-full"
            disabled={!canContinue}
            onClick={() => {
              if (parsed) proceed(parsed.canonicalAddress);
            }}
          >
            {t("continue", { ns: "common" })}
          </Button>
        </div>
      }
    >
      {parsed ? (
        <Card className={`flex-row items-center gap-3 px-4 py-3 ${isTokenContract ? "border border-destructive" : ""}`}>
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
        </Card>
      ) : (
        <InputGroup className="h-auto shrink-0 py-1">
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
            className="font-mono leading-6 break-all"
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
                className="h-7 px-2.5"
                onClick={() => void handlePaste()}
              >
                {t("paste", { ns: "common" })}
              </Button>
            )}
          </InputGroupAddon>
        </InputGroup>
      )}

      {isInvalid && (
        <InlineStatus tone="destructive">{t("invalidEvmAddressError", { network: network.name })}</InlineStatus>
      )}

      {isTokenContract && <InlineStatus tone="destructive">{t("tokenContractAddressError")}</InlineStatus>}

      {similarRecipient && (
        <InlineStatus tone="warning">
          {t("similarAddressWarning", { address: formatShortHex(similarRecipient.displayAddress) })}
        </InlineStatus>
      )}

      {isFirstTransfer && <InlineStatus tone="info">{t("firstTransferHint")}</InlineStatus>}

      {!trimmed && (
        <RecipientSuggestions
          otherAccounts={otherAccounts}
          recentRecipients={recentRecipients}
          visibleRecentCount={visibleRecentCount}
          onShowMoreRecent={() => setVisibleRecentCount((count) => count + RECENT_PAGE_SIZE)}
          onSelect={proceed}
        />
      )}
    </PageLayout>
  );
}

function collectOwnAccounts(
  groups: readonly AccountGroup[],
  namespace: string,
  currentAccountId: string,
  t: ReturnType<typeof useTranslation<["transactions", "accounts", "common"]>>["t"],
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
