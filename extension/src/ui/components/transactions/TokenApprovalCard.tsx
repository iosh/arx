import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNamespaceUi } from "@/ui/namespaces";

export function AllowanceSummaryRow({
  avatarSymbol,
  headline,
  caption,
  action,
}: Readonly<{
  avatarSymbol: string;
  headline: string;
  caption: string;
  action?: ReactNode;
}>) {
  return (
    <div className="flex items-center gap-3">
      <AssetAvatar name={avatarSymbol} className="size-10 text-[15px] font-bold" />
      <div className="min-w-0 flex-1">
        <p dir="ltr" className="text-[17px] leading-snug font-semibold text-foreground wrap-anywhere">
          {headline}
        </p>
        <p className="mt-0.5 text-xs font-medium text-muted-foreground">{caption}</p>
      </div>
      {action}
    </div>
  );
}

export function TokenApprovalCard({
  children,
  contractAddress,
  spenderAddress,
  spenderLabel,
}: Readonly<{
  children: ReactNode;
  contractAddress?: string;
  spenderAddress: string;
  spenderLabel?: string;
}>) {
  const { t } = useTranslation(["assets", "approvals"]);
  const { GroupedAddress } = getNamespaceUi("eip155");

  return (
    <section className="flex shrink-0 flex-col gap-4 rounded-2xl bg-card p-4 shadow-[0_1px_3px_var(--shadow)]">
      {children}

      {contractAddress && (
        <div className="flex flex-col gap-1.5 border-t border-border pt-3.5">
          <span className="text-xs font-medium text-muted-foreground">{t("contractAddress")}</span>
          <div dir="ltr">
            <GroupedAddress address={contractAddress} />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5 border-t border-border pt-3.5">
        <span className="text-xs font-medium text-muted-foreground">{t("approvals:approvalPermitSpender")}</span>
        {spenderLabel && <p className="text-[13px] font-semibold text-foreground">{spenderLabel}</p>}
        <div dir="ltr">
          <GroupedAddress address={spenderAddress} />
        </div>
      </div>
    </section>
  );
}
