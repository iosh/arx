import type {
  AccountAddress,
  AccountId,
  Eip155FeeInput,
  Eip155FeeQuote,
  Eip155SuggestedFeeMarket,
  Namespace,
  Network,
} from "@arx/core/wallet";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { DetailCard, DetailRow } from "@/ui/components/DetailCard";
import { FeeSheet } from "@/ui/components/fees/FeeSheet";
import { NetworkFeeRow } from "@/ui/components/fees/NetworkFeeRow";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";

export function TransactionConfirmBody({
  namespace,
  network,
  accountId,
  account,
  feeQuote,
  feeMarket,
  hideEstimatedGas = false,
  isQuoting,
  feeDisabled,
  onSelectFee,
  topNotice,
  summaryCard,
  middleNotice,
  extraDetails,
  bottomNotice,
}: Readonly<{
  namespace: Namespace;
  network: Network | undefined;
  accountId: AccountId;
  account: Pick<AccountAddress, "canonicalAddress" | "displayAddress">;
  feeQuote?: Eip155FeeQuote;
  feeMarket?: Eip155SuggestedFeeMarket;
  hideEstimatedGas?: boolean;
  isQuoting: boolean;
  feeDisabled: boolean;
  onSelectFee: (fee: Eip155FeeInput) => void;
  topNotice?: ReactNode;
  summaryCard: ReactNode;
  middleNotice?: ReactNode;
  extraDetails?: ReactNode;
  bottomNotice?: ReactNode;
}>) {
  const { t } = useTranslation("wallet");
  const [feeSheetOpen, setFeeSheetOpen] = useState(false);

  const feeSymbol = network?.nativeCurrency.symbol ?? "";
  const feeDecimals = network?.nativeCurrency.decimals ?? 18;
  const canOpenFeeSheet = feeQuote !== undefined || feeMarket !== undefined;

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        {topNotice}

        {summaryCard}

        {middleNotice}

        <DetailCard>
          <NetworkFeeRow
            feeQuote={feeQuote}
            hasFeeMarket={feeMarket !== undefined}
            isQuoting={isQuoting}
            feeSymbol={feeSymbol}
            feeDecimals={feeDecimals}
            disabled={!canOpenFeeSheet || feeDisabled}
            onClick={() => setFeeSheetOpen(true)}
          />

          {extraDetails}

          <DetailRow label={t("network")}>{network && <NetworkLabel network={network} />}</DetailRow>

          <AccountRow accountId={accountId} account={account} namespace={namespace} />
        </DetailCard>

        {bottomNotice}
      </div>

      {canOpenFeeSheet && (
        <FeeSheet
          open={feeSheetOpen}
          feeQuote={feeQuote}
          feeMarket={feeMarket}
          hideEstimatedGas={hideEstimatedGas}
          symbol={feeSymbol}
          decimals={feeDecimals}
          onOpenChange={setFeeSheetOpen}
          onSelectFee={onSelectFee}
        />
      )}
    </>
  );
}
