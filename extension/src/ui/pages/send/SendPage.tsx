import type {
  Account,
  AccountGroup,
  AssetId,
  ChainRef,
  Eip155FeeInput,
  Network,
  Token,
  TransferAmountInput,
} from "@arx/core/wallet";
import { Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { useSelectedAccount } from "@/ui/wallet/accounts/useAccounts";
import { findAsset } from "@/ui/wallet/assets/findAsset";
import { useTokens } from "@/ui/wallet/assets/useTokens";
import { useMnemonicSource } from "@/ui/wallet/keyring/useMnemonicSources";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";

import { AmountStep } from "./AmountStep";
import { RecipientStep } from "./RecipientStep";
import { ReviewStep } from "./ReviewStep";
import { SelectAssetStep } from "./SelectAssetStep";

type SendStep = "asset" | "recipient" | "amount" | "review";

type SendDraft = Readonly<{
  assetId: AssetId | null;
  to: string;
  amountMode: "exact" | "max";
  rawAmount: string;
  baseUnits: string | null;
  fee: Eip155FeeInput | undefined;
}>;

export function SendPage({
  initialChainRef,
  initialAssetId,
}: Readonly<{
  initialChainRef?: ChainRef;
  initialAssetId?: AssetId;
}>) {
  const { t } = useTranslation("wallet");
  const selectedAccount = useSelectedAccount();
  const networksQuery = useNetworks();
  const tokensQuery = useTokens();

  const accountGroup = selectedAccount.data;
  const { data: mnemonicSource } = useMnemonicSource(accountGroup);
  const defaultAccount = accountGroup?.accounts[0];

  if (selectedAccount.isSuccess && !defaultAccount) return <Navigate to="/wallet" replace />;
  if (!accountGroup || !defaultAccount || !networksQuery.isSuccess || !tokensQuery.isSuccess) {
    const title = initialAssetId ? t("send") : t("selectAsset");
    return (
      <main className="flex h-full flex-col font-sans">
        <title>{`${title} · ARX`}</title>
        <PageHeader title={title} />
      </main>
    );
  }

  const accountName = getAccountName(accountGroup, t);
  const accountContext = mnemonicSource ? `${mnemonicSource.name} · ${accountName}` : accountName;

  return (
    <SendFlow
      key={accountGroup.accountGroupId}
      accountGroup={accountGroup}
      defaultAccount={defaultAccount}
      accountName={accountName}
      accountContext={accountContext}
      networks={networksQuery.data}
      tokens={tokensQuery.data}
      initialChainRef={initialChainRef}
      initialAssetId={initialAssetId}
    />
  );
}

function SendFlow({
  accountGroup,
  defaultAccount,
  accountName,
  accountContext,
  networks,
  tokens,
  initialChainRef,
  initialAssetId,
}: Readonly<{
  accountGroup: AccountGroup;
  defaultAccount: Account;
  accountName: string;
  accountContext: string;
  networks: readonly Network[];
  tokens: readonly Token[];
  initialChainRef?: ChainRef;
  initialAssetId?: AssetId;
}>) {
  const [step, setStep] = useState<SendStep>(initialAssetId ? "recipient" : "asset");
  const [draft, setDraft] = useState<SendDraft>({
    assetId: initialAssetId ?? null,
    to: "",
    amountMode: "exact",
    rawAmount: "",
    baseUnits: null,
    fee: undefined,
  });

  if (step === "asset") {
    const compatibleNetworks = networks.filter((network) => network.namespace === defaultAccount.namespace);
    return (
      <main className="flex h-full flex-col font-sans">
        <SelectAssetStep
          accountId={defaultAccount.accountId}
          subtitle={accountContext}
          networks={compatibleNetworks}
          tokens={tokens}
          initialChainRef={initialChainRef}
          onSelectAsset={(assetId) => {
            setDraft((current) =>
              current.assetId === assetId
                ? current
                : { assetId, to: "", amountMode: "exact", rawAmount: "", baseUnits: null, fee: undefined },
            );
            setStep("recipient");
          }}
        />
      </main>
    );
  }

  const asset = draft.assetId ? findAsset(draft.assetId, networks, tokens) : undefined;
  const account = asset
    ? accountGroup.accounts.find((candidate) => candidate.namespace === asset.network.namespace)
    : undefined;
  if (!asset || !account) return <Navigate to="/wallet" replace />;

  const subtitle = `${getNetworkLabel(asset.network)} · ${accountContext}`;

  switch (step) {
    case "recipient":
      return (
        <main className="flex h-full flex-col font-sans">
          <RecipientStep
            accountId={account.accountId}
            asset={asset}
            tokens={tokens}
            subtitle={subtitle}
            initialTo={draft.to}
            onBack={initialAssetId ? undefined : () => setStep("asset")}
            onContinue={(to) => {
              setDraft((current) => (current.to === to ? current : { ...current, to, fee: undefined }));
              setStep("amount");
            }}
          />
        </main>
      );

    case "amount":
      return (
        <main className="flex h-full flex-col font-sans">
          <AmountStep
            accountGroupId={accountGroup.accountGroupId}
            accountId={account.accountId}
            asset={asset}
            to={draft.to}
            subtitle={subtitle}
            initialMode={draft.amountMode}
            initialAmount={draft.rawAmount}
            onBack={() => setStep("recipient")}
            onEditRecipient={() => setStep("recipient")}
            onContinue={({ mode, rawAmount, baseUnits }) => {
              setDraft((current) => {
                const amountChanged =
                  current.amountMode !== mode || current.rawAmount !== rawAmount || current.baseUnits !== baseUnits;
                const fee = amountChanged && current.fee?.type === "custom" ? undefined : current.fee;
                return { ...current, amountMode: mode, rawAmount, baseUnits, fee };
              });
              setStep("review");
            }}
          />
        </main>
      );

    case "review": {
      const amountInput: TransferAmountInput =
        draft.amountMode === "max" ? { type: "max" } : { type: "exact", value: draft.baseUnits ?? "0" };

      return (
        <main className="flex h-full flex-col font-sans">
          <ReviewStep
            accountGroupId={accountGroup.accountGroupId}
            accountId={account.accountId}
            accountName={accountName}
            asset={asset}
            to={draft.to}
            amountInput={amountInput}
            selectedFee={draft.fee}
            subtitle={subtitle}
            onBack={() => setStep("amount")}
            onSelectFee={(fee) => setDraft((current) => ({ ...current, fee }))}
          />
        </main>
      );
    }
  }
}
