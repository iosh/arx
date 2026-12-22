import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { DetailRow } from "@/ui/layout/DetailCard";
import { Card } from "@/ui/primitives/card";
import { formatBaseUnits, formatShortHex } from "@/ui/utils/units";

export function ContractInteractionCard({
  isDeployment,
  attachedValue,
  feeSymbol,
  feeDecimals,
  methodSelector,
}: Readonly<{
  isDeployment: boolean;
  attachedValue: bigint;
  feeSymbol: string;
  feeDecimals: number;
  methodSelector?: string;
}>) {
  const { t } = useTranslation(["approvals", "transactions"]);

  return (
    <Card className="gap-2.5 p-4">
      <p className="text-xs font-medium text-muted-foreground">
        {isDeployment ? t("transactions:contractDeployment") : t("approvalContractInteraction")}
      </p>

      {attachedValue > 0n && (
        <div className="flex items-center gap-3">
          <AssetAvatar name={feeSymbol || "?"} className="size-8 text-xs font-semibold" />
          <p dir="ltr" className="text-lg leading-snug font-semibold tabular-nums text-foreground wrap-anywhere">
            −{formatBaseUnits(attachedValue.toString(), feeDecimals)} {feeSymbol}
          </p>
        </div>
      )}

      {attachedValue === 0n && methodSelector && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">{t("approvalMethodSelector")}</span>
          <span dir="ltr" className="rounded-lg bg-secondary px-2 py-0.5 font-mono font-medium text-foreground">
            {methodSelector}
          </span>
        </div>
      )}

      <p className="border-t border-border pt-2.5 text-xs leading-relaxed font-medium text-muted-foreground">
        {attachedValue > 0n ? t("approvalOtherBalanceChangesUnavailable") : t("approvalBalanceChangesUnavailable")}
      </p>
    </Card>
  );
}

export function InteractingContractRow({ displayAddress }: Readonly<{ displayAddress: string | null }>) {
  const { t } = useTranslation(["transactions", "approvals"]);

  return (
    <DetailRow label={t("interactingContract")}>
      {displayAddress === null ? (
        <span>{t("contractDeployment")}</span>
      ) : (
        <span className="block text-right">
          <span className="block text-sm leading-tight font-semibold text-foreground">
            {t("approvals:approvalSpenderUnknownContract")}
          </span>
          <span dir="ltr" className="block font-mono text-xs leading-tight font-medium text-muted-foreground">
            {formatShortHex(displayAddress)}
          </span>
        </span>
      )}
    </DetailRow>
  );
}
