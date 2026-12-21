import type { TFunction } from "i18next";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import { Checkbox } from "@/ui/primitives/checkbox";
import type { useAddressType } from "@/ui/wallet/networks/networkQueries";

export type SpenderStatus = "checking" | "personalWallet" | "contract" | "unavailable";

export type SpenderAlert = Readonly<{
  label: string;
  warning: string;
}>;

export function getSpenderStatus(hasChainRef: boolean, query: ReturnType<typeof useAddressType>): SpenderStatus {
  if (!hasChainRef || query.isError) return "unavailable";
  if (query.isPending) return "checking";
  return query.data.type === "contract" ? "contract" : "personalWallet";
}

export function getSpenderAlert(
  status: SpenderStatus | null,
  scope: string,
  kind: "permit" | "approve",
  t: TFunction<readonly ["approvals", ...("transactions" | "common")[]]>,
): SpenderAlert | null {
  switch (status) {
    case "personalWallet":
      return {
        label: t("approvalSpenderPersonalWallet"),
        warning: t(kind === "permit" ? "approvalPermitPersonalWalletWarning" : "approvalApprovePersonalWalletWarning", {
          scope,
        }),
      };
    case "contract":
      return {
        label: t("approvalSpenderUnknownContract"),
        warning: t(
          kind === "permit" ? "approvalPermitUnknownContractWarning" : "approvalApproveUnknownContractWarning",
          { scope },
        ),
      };
    case "unavailable":
      return {
        label: t("approvalSpenderUnknownAddress"),
        warning: t(kind === "permit" ? "approvalPermitInspectFailedWarning" : "approvalApproveInspectFailedWarning", {
          scope,
        }),
      };
    default:
      return null;
  }
}

export function TrustSpenderCheckbox({
  checked,
  disabled,
  onCheckedChange,
}: Readonly<{
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}>) {
  const { t } = useTranslation("approvals");
  const checkboxId = useId();

  return (
    <label
      htmlFor={checkboxId}
      className="flex cursor-pointer items-center gap-2 px-1 text-[13px] font-medium text-foreground select-none"
    >
      <Checkbox
        id={checkboxId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onCheckedChange(next === true)}
      />
      <span>{t("approvalTrustSpenderAcknowledge")}</span>
    </label>
  );
}
