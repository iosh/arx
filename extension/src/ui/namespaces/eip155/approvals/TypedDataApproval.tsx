import {
  type Approval,
  type ChainRef,
  type Eip155TypedData,
  type Eip155TypedDataValue,
  formatDisplayAddress,
} from "@arx/core/wallet";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AccountRow } from "@/ui/components/accounts/AccountRow";
import { NetworkLabel } from "@/ui/components/networks/NetworkLabel";
import { RawDataSheet } from "@/ui/components/RawDataSheet";
import { DetailCard, DetailRow } from "@/ui/layout/DetailCard";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { formatShortHex } from "@/ui/utils/units";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetwork } from "@/ui/wallet/networks/networkQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;

const formatTypedScalar = (
  value: string | number | boolean | null,
  solidityType: string,
): { text: string; ltr: boolean; mono: boolean } => {
  if (typeof value !== "string") return { text: String(value), ltr: true, mono: false };

  if (solidityType === "address") {
    return {
      text: formatShortHex(formatDisplayAddress({ namespace: "eip155", address: value })),
      ltr: true,
      mono: true,
    };
  }

  if (solidityType.startsWith("bytes") && value.length > 18) {
    return { text: formatShortHex(value), ltr: true, mono: true };
  }

  return { text: value, ltr: solidityType.startsWith("uint") || solidityType.startsWith("int"), mono: false };
};

const formatDomainMeta = (domain: Eip155TypedData["domain"]): string | null => {
  const parts = [domain.name, domain.version]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .map((part) => part.trim());
  return parts.length > 0 ? parts.join(" · ") : null;
};

function TypedDataStruct({
  types,
  typeName,
  record,
  depth = 0,
}: Readonly<{
  types: Eip155TypedData["types"];
  typeName: string;
  record: Readonly<Record<string, Eip155TypedDataValue>>;
  depth?: number;
}>) {
  const fields = types[typeName] ?? [];

  return (
    <div className={depth > 0 ? "mt-1.5 flex flex-col gap-1.5 border-l border-border pl-3" : "flex flex-col"}>
      {fields.map((field) => (
        <TypedDataField
          key={field.name}
          types={types}
          label={field.name}
          solidityType={field.type}
          value={record[field.name] ?? null}
          depth={depth}
        />
      ))}
    </div>
  );
}

function TypedDataField({
  types,
  label,
  solidityType,
  value,
  depth,
}: Readonly<{
  types: Eip155TypedData["types"];
  label: string;
  solidityType: string;
  value: Eip155TypedDataValue;
  depth: number;
}>) {
  if (Array.isArray(value)) {
    const itemType = solidityType.slice(0, solidityType.lastIndexOf("["));

    return (
      <div className={depth === 0 ? "py-2" : "py-1"}>
        <p dir="ltr" className="text-xs font-medium text-muted-foreground">
          {label}
        </p>
        {value.length > 0 ? (
          <div className="mt-1.5 flex flex-col gap-1.5 border-l border-border pl-3">
            {value.map((item, index) => (
              <TypedDataField
                // biome-ignore lint/suspicious/noArrayIndexKey: EIP-712 array elements are positional
                key={index}
                types={types}
                label={`[${index}]`}
                solidityType={itemType}
                value={item}
                depth={depth + 1}
              />
            ))}
          </div>
        ) : (
          <p dir="ltr" className="mt-0.5 text-sm font-medium text-muted-foreground">
            []
          </p>
        )}
      </div>
    );
  }

  if (typeof value === "object" && value !== null) {
    return (
      <div className={depth === 0 ? "py-2" : "py-1"}>
        <p dir="ltr" className="text-xs font-medium text-muted-foreground">
          {label}
        </p>
        <TypedDataStruct
          types={types}
          typeName={solidityType}
          record={value as Readonly<Record<string, Eip155TypedDataValue>>}
          depth={depth + 1}
        />
      </div>
    );
  }

  const formatted = formatTypedScalar(value, solidityType);
  return (
    <div className={`flex items-start justify-between gap-3 ${depth === 0 ? "py-2" : "py-0.5"}`}>
      <span dir="ltr" className="shrink-0 text-xs font-medium text-muted-foreground">
        {label}
      </span>
      <span
        dir={formatted.ltr ? "ltr" : undefined}
        className={`min-w-0 text-right text-sm font-medium tabular-nums text-foreground wrap-anywhere ${
          formatted.mono ? "font-mono text-xs" : ""
        }`}
      >
        {formatted.text}
      </span>
    </div>
  );
}

export function TypedDataApproval({
  approval,
  typedData,
  chainRef,
  displayVerifyingContract,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155SignApprovalRecord;
  typedData: Eip155TypedData;
  chainRef?: ChainRef;
  displayVerifyingContract?: string;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["approvals", "common"]);
  const { data: network } = useNetwork(chainRef ?? "");
  const [rawOpen, setRawOpen] = useState(false);

  const approveMutation = useWalletMutation({
    mutationFn: () =>
      wallet.approvals.approve({
        approvalId: approval.approvalId,
        type: "sign",
      }),
  });

  const domainMeta = formatDomainMeta(typedData.domain);
  const hasMessageFields = Object.keys(typedData.message).length > 0;
  const busy = rejecting || approveMutation.isPending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
        <Card className="py-1">
          <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3">
            <span dir="ltr" className="truncate text-base font-semibold text-foreground">
              {typedData.primaryType}
            </span>
            {domainMeta && (
              <span dir="ltr" className="shrink-0 truncate text-xs font-medium text-muted-foreground">
                {domainMeta}
              </span>
            )}
          </div>

          {hasMessageFields && (
            <div className="max-h-64 overflow-y-auto px-4 py-1">
              <TypedDataStruct types={typedData.types} typeName={typedData.primaryType} record={typedData.message} />
            </div>
          )}
        </Card>

        <DetailCard>
          {displayVerifyingContract && (
            <DetailRow label={t("approvalVerifyingContract")}>
              <span dir="ltr" title={displayVerifyingContract} className="font-mono text-xs tabular-nums">
                {formatShortHex(displayVerifyingContract)}
              </span>
            </DetailRow>
          )}
          <DetailRow label={t("common:network")}>
            {chainRef === undefined ? (
              <span>{t("approvalAnyNetwork")}</span>
            ) : (
              network && <NetworkLabel network={network} />
            )}
          </DetailRow>
          <AccountRow
            accountId={approval.accountId}
            account={approval.request.account}
            namespace={approval.namespace}
          />
        </DetailCard>

        <div className="px-1">
          <button
            type="button"
            onClick={() => setRawOpen(true)}
            className="cursor-pointer text-xs font-semibold text-primary underline-offset-2 hover:underline"
          >
            {t("approvalViewRawData")}
          </button>
        </div>
      </div>

      <footer className="flex shrink-0 gap-2.5 border-t border-border/60 px-4 py-3.5">
        <Button type="button" variant="secondary" onClick={onReject} disabled={busy} className="flex-1">
          {t("reject")}
        </Button>
        <Button
          type="button"
          onClick={() => approveMutation.mutate()}
          disabled={busy}
          loading={approveMutation.isPending}
          className="flex-1"
        >
          {t("approvalSignAction")}
        </Button>
      </footer>

      <RawDataSheet
        open={rawOpen}
        onOpenChange={setRawOpen}
        title={t("approvalRawDataTitle")}
        content={JSON.stringify(typedData, null, 2)}
      />
    </div>
  );
}
