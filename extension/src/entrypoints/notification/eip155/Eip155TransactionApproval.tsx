import type {
  Approval,
  Eip155FeeInput,
  Eip155TransactionIntent,
  Eip155TransactionQuote,
  Network,
} from "@arx/core/wallet";
import { encodeErc20ApproveData, formatDisplayAddress, parseEip155TransactionIntent } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { StatusMessage } from "@/ui/components/StatusMessage";
import { TransactionConfirmBody } from "@/ui/components/transactions/TransactionConfirmBody";
import { Button } from "@/ui/components/ui/button";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";
import { tokenBalanceQueryOptions, useResolvedToken } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useAddressType } from "@/ui/wallet/networks/useAddressType";
import { useNetwork } from "@/ui/wallet/networks/useNetworks";
import { transactionQuoteQueryOptions } from "@/ui/wallet/transactions/transactionQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

import { ApprovalHeader } from "../ApprovalHeader";
import { RawDataSheet } from "../RawDataSheet";
import { EditLimitSheet } from "./EditLimitSheet";
import { getSpenderStatus, TrustSpenderCheckbox } from "./spenderApproval";
import { buildTransactionPresentation } from "./transactionPresentation";

type Eip155TransactionApprovalRecord = Extract<Approval, { type: "sendTransaction"; namespace: "eip155" }>;

export function Eip155TransactionApproval({
  approval,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155TransactionApprovalRecord;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["wallet", "common"]);
  const { chainRef, from } = approval.request;
  const { data: networkData } = useNetwork(chainRef);
  const network = networkData ?? undefined;

  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [selectedFee, setSelectedFee] = useState<Eip155FeeInput | undefined>(undefined);
  const [spenderTrusted, setSpenderTrusted] = useState(false);
  const [editLimitOpen, setEditLimitOpen] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);

  const initialIntent = parseEip155TransactionIntent(approval.request.transaction);
  const transaction =
    initialIntent.type === "erc20Approve" && amountOverride !== null
      ? {
          ...approval.request.transaction,
          data: encodeErc20ApproveData({ spender: initialIntent.spender, amount: amountOverride }),
          // Re-estimate gas when user edits the approve amount rather than trusting dapp's prior gas hint.
          gas: undefined,
        }
      : approval.request.transaction;
  const intent = parseEip155TransactionIntent(transaction);

  const tokenAddress =
    intent.type === "erc20Approve" || intent.type === "erc20Transfer" ? intent.tokenAddress : undefined;
  const token = useResolvedToken(chainRef, tokenAddress);
  const tokenBalanceQuery = useQuery(
    tokenBalanceQueryOptions(
      wallet,
      intent.type === "erc20Approve"
        ? { namespace: "eip155", chainRef, address: intent.tokenAddress, accountId: approval.accountId }
        : undefined,
    ),
  );

  const addressToInspect = getAddressToInspect(intent);
  const addressTypeQuery = useAddressType(
    addressToInspect ? { namespace: "eip155", chainRef, address: addressToInspect } : undefined,
  );

  const quoteQuery = useQuery(
    transactionQuoteQueryOptions(wallet, {
      namespace: approval.namespace,
      chainRef,
      accountId: approval.accountId,
      transaction,
      ...(selectedFee ? { fee: selectedFee } : {}),
    }),
  );

  const approveMutation = useWalletMutation({
    mutationFn: (prepared: Extract<Eip155TransactionQuote, { status: "ready" }>["transaction"]) =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "sendTransaction",
        input: prepared,
      }),
  });

  const quote = quoteQuery.data;
  const isQuoting = quoteQuery.isFetching;
  const quoteFailed = quoteQuery.isError && !isQuoting;
  const readyTransaction = quote?.status === "ready" ? quote.transaction : null;
  const feeQuote = quote && quote.status !== "simulation_failed" ? quote.fee : undefined;
  const feeMarket = quote?.status === "simulation_failed" ? quote.feeMarket : undefined;
  const busy = rejecting || approveMutation.isPending;

  const isGrantApproval =
    (intent.type === "erc20Approve" && intent.amount !== "0") ||
    (intent.type === "nftSetApprovalForAll" && intent.approved);
  const spenderStatus = isGrantApproval ? getSpenderStatus(true, addressTypeQuery) : null;

  const presentation = buildTransactionPresentation({
    intent,
    network,
    token,
    feeQuote,
    targetIsContract: addressTypeQuery.data?.type === "contract",
    spenderStatus,
    busy,
    onEditLimit: () => setEditLimitOpen(true),
    t,
  });

  const insufficientBalanceMessage = getInsufficientBalanceMessage({
    quote,
    isQuoting,
    network,
    attachedValue: presentation.attachedValue,
    t,
  });

  const isCheckingNativeTarget = intent.type === "nativeTransfer" && addressTypeQuery.isPending;

  const confirmBlocked =
    busy ||
    isQuoting ||
    isCheckingNativeTarget ||
    readyTransaction === null ||
    spenderStatus === "checking" ||
    (spenderStatus === "personalWallet" && !spenderTrusted);

  return (
    <>
      <ApprovalHeader
        origin={approval.origin}
        subtitle={isGrantApproval ? t("approvalRequestPermit") : t("approvalRequestTransaction")}
      />

      <div className="flex min-h-0 flex-1 flex-col">
        <TransactionConfirmBody
          namespace={approval.namespace}
          network={network}
          accountId={approval.accountId}
          account={{
            canonicalAddress: from,
            displayAddress: formatDisplayAddress({ namespace: approval.namespace, address: from }),
          }}
          feeQuote={feeQuote}
          feeMarket={feeMarket}
          hideEstimatedGas={quote?.simulationError !== undefined}
          isQuoting={isQuoting}
          feeDisabled={isQuoting || approveMutation.isPending}
          onSelectFee={setSelectedFee}
          topNotice={
            <>
              {quote?.simulationError && !isQuoting && (
                <StatusMessage tone="warning">
                  <p>{t("approvalSimulationFailedWarning")}</p>
                  {quote.simulationError.reason && (
                    <p className="mt-1 font-semibold">
                      {t("approvalSimulationReasonLine", { reason: quote.simulationError.reason })}
                    </p>
                  )}
                </StatusMessage>
              )}

              {quoteFailed && (
                <StatusMessage
                  tone="error"
                  action={
                    <button
                      type="button"
                      onClick={() => void quoteQuery.refetch()}
                      className="cursor-pointer font-semibold text-primary hover:underline"
                    >
                      {t("retry", { ns: "common" })}
                    </button>
                  }
                >
                  {t("approvalTransactionEstimateFailed")}
                </StatusMessage>
              )}
            </>
          }
          summaryCard={presentation.summaryCard}
          middleNotice={
            presentation.spenderAlert && (
              <StatusMessage tone="warning">{presentation.spenderAlert.warning}</StatusMessage>
            )
          }
          extraDetails={presentation.extraDetails}
          bottomNotice={
            <>
              {insufficientBalanceMessage && <StatusMessage tone="error">{insufficientBalanceMessage}</StatusMessage>}

              {presentation.note && (
                <p className="px-1.5 text-xs leading-relaxed font-medium text-muted-foreground">{presentation.note}</p>
              )}

              <div className="px-1.5">
                <button
                  type="button"
                  onClick={() => setRawOpen(true)}
                  className="cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline"
                >
                  {t("approvalViewRawData")}
                </button>
              </div>
            </>
          }
        />

        <footer className="flex shrink-0 flex-col gap-3 px-3.5 pt-2 pb-3.5">
          {spenderStatus === "personalWallet" && (
            <TrustSpenderCheckbox checked={spenderTrusted} disabled={busy} onCheckedChange={setSpenderTrusted} />
          )}

          <div className="flex gap-2.5">
            <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
              {t("reject")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (readyTransaction) approveMutation.mutate(readyTransaction);
              }}
              disabled={confirmBlocked}
              loading={approveMutation.isPending}
              className="flex-1 aria-busy:opacity-70"
            >
              {isGrantApproval ? t("approvalApproveAction") : t("approvalSubmitTransactionAction")}
            </Button>
          </div>
        </footer>

        {intent.type === "erc20Approve" && (
          <EditLimitSheet
            open={editLimitOpen}
            onOpenChange={setEditLimitOpen}
            currentAmount={intent.amount}
            isUnlimited={intent.isUnlimited}
            symbol={token?.symbol ?? formatShortHex(intent.displayTokenAddress)}
            decimals={token?.decimals ?? null}
            tokenBalance={tokenBalanceQuery.data ?? null}
            onApply={(nextAmount) => {
              setAmountOverride(nextAmount);
              setSelectedFee(undefined);
            }}
          />
        )}

        <RawDataSheet
          open={rawOpen}
          onOpenChange={setRawOpen}
          title={t("approvalRawDataTitle")}
          content={formatRawTransactionPayload(approval, transaction)}
        />
      </div>
    </>
  );
}

function getAddressToInspect(intent: Eip155TransactionIntent): string | undefined {
  switch (intent.type) {
    case "erc20Approve":
      return intent.spender;
    case "nftSetApprovalForAll":
      return intent.approved ? intent.operator : undefined;
    case "nativeTransfer":
      return intent.to;
    default:
      return undefined;
  }
}

function getInsufficientBalanceMessage({
  quote,
  isQuoting,
  network,
  attachedValue,
  t,
}: Readonly<{
  quote: Eip155TransactionQuote | undefined;
  isQuoting: boolean;
  network: Network | undefined;
  attachedValue: bigint;
  t: TFunction<["wallet", "common"]>;
}>): string | null {
  if (quote?.status !== "insufficient_balance" || isQuoting || !network) return null;

  const { symbol, decimals } = network.nativeCurrency;
  return attachedValue > 0n
    ? t("approvalInsufficientNativeBalance", {
        network: getNetworkLabel(network),
        symbol,
        amount: formatBaseUnits(quote.shortfall.required, decimals),
      })
    : t("insufficientNativeFeeBalanceWithRequired", {
        network: getNetworkLabel(network),
        symbol,
        amount: formatBaseUnits(quote.fee.selected.feeReserve, decimals),
      });
}

function formatRawTransactionPayload(
  approval: Eip155TransactionApprovalRecord,
  transaction: Eip155TransactionApprovalRecord["request"]["transaction"],
): string {
  const data = transaction.data ?? "0x";
  const selector = data.length >= 10 ? data.slice(0, 10) : undefined;
  return JSON.stringify(
    {
      from: formatDisplayAddress({ namespace: approval.namespace, address: approval.request.from }),
      to: transaction.to ? formatDisplayAddress({ namespace: approval.namespace, address: transaction.to }) : null,
      value: transaction.value ?? "0x0",
      ...(selector ? { methodSelector: selector } : {}),
      data,
    },
    null,
    2,
  );
}
