import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/components/ui/button";

import type { HomeBalanceStatus } from "./useHomeAssets";

export function BalanceStatus({
  status,
  networkName,
  onRefresh,
}: {
  status: HomeBalanceStatus;
  networkName?: string;
  onRefresh(): Promise<void>;
}) {
  const { t, i18n } = useTranslation("wallet");
  const { updating, failedNetworkCount, updatedAt, canRefresh } = status;
  const parts: string[] = [];

  if (networkName) parts.push(t("filteredNetwork", { network: networkName }));

  if (updating) {
    parts.push(t("updatingBalances"));
  } else {
    if (failedNetworkCount > 0) parts.push(t("balanceUpdateFailed", { count: failedNetworkCount }));

    if (updatedAt !== undefined) {
      const time = new Date(updatedAt).toLocaleString(i18n.language, {
        dateStyle: "short",
        timeStyle: "short",
      });
      parts.push(t("balancesUpdatedAt", { time }));
    }
  }

  const label = parts.join(" · ");

  return (
    <div className="flex h-8 items-center justify-between gap-3">
      <p
        role="status"
        className={`min-w-0 truncate text-xs ${failedNetworkCount > 0 && !updating ? "text-warning-foreground" : "text-muted-foreground"}`}
        title={label}
      >
        {label}
      </p>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-8 shrink-0 text-foreground"
        aria-label={t("refreshBalances")}
        aria-busy={updating}
        disabled={!canRefresh}
        onClick={() => void onRefresh()}
      >
        <RefreshCw
          aria-hidden="true"
          className={`size-4 ${updating ? "animate-spin motion-reduce:animate-none" : ""}`}
        />
      </Button>
    </div>
  );
}
