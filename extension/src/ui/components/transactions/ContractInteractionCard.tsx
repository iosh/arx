import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { DetailRow } from "@/ui/layout/DetailCard";
import { getNamespaceUi } from "@/ui/namespaces";
import { formatBaseUnits } from "@/ui/utils/units";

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
    <section className="flex shrink-0 flex-col gap-2.5 rounded-2xl bg-card p-3.5 shadow-[0_1px_3px_var(--shadow)]">
      <p className="text-xs font-medium text-muted-foreground">
        {isDeployment ? t("transactions:contractDeployment") : t("approvalContractInteraction")}
      </p>

      {attachedValue > 0n && (
        <div className="flex items-center gap-3">
          <AssetAvatar name={feeSymbol || "?"} className="size-8 text-[13px] font-semibold" />
          <p dir="ltr" className="text-[17px] leading-snug font-semibold text-foreground wrap-anywhere">
            −{formatBaseUnits(attachedValue.toString(), feeDecimals)} {feeSymbol}
          </p>
        </div>
      )}

      {attachedValue === 0n && methodSelector && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">{t("approvalMethodSelector")}</span>
          <span dir="ltr" className="rounded-md bg-secondary px-2 py-0.5 font-mono font-medium text-foreground">
            {methodSelector}
          </span>
        </div>
      )}

      <p className="border-t border-border pt-2.5 text-xs leading-relaxed font-medium text-muted-foreground">
        {attachedValue > 0n ? t("approvalOtherBalanceChangesUnavailable") : t("approvalBalanceChangesUnavailable")}
      </p>
    </section>
  );
}

export function InteractingContractRow({ displayAddress }: Readonly<{ displayAddress: string | null }>) {
  const { t } = useTranslation(["transactions", "approvals"]);
  const { shortAddress } = getNamespaceUi("eip155");

  return (
    <DetailRow label={t("interactingContract")}>
      {displayAddress === null ? (
        <span>{t("contractDeployment")}</span>
      ) : (
        <span className="block text-right">
          <span className="block text-[13px] leading-tight font-semibold text-foreground">
            {t("approvals:approvalSpenderUnknownContract")}
          </span>
          <span dir="ltr" className="block text-xs leading-tight font-medium text-muted-foreground">
            {shortAddress(displayAddress)}
          </span>
        </span>
      )}
    </DetailRow>
  );
}
