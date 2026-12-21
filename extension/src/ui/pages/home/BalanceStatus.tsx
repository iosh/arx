import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/primitives/button";
import { formatDateTime } from "@/ui/utils/date";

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
  const { t, i18n } = useTranslation(["assets", "networks"]);
  const { updating, failedNetworkCount, updatedAt, canRefresh } = status;
  const parts: string[] = [];

  if (networkName) parts.push(t("networks:filteredNetwork", { network: networkName }));

  if (updating) {
    parts.push(t("updatingBalances"));
  } else {
    if (failedNetworkCount > 0) parts.push(t("balanceUpdateFailed", { count: failedNetworkCount }));

    if (updatedAt !== undefined) {
      const time = formatDateTime(updatedAt, i18n.language);
      parts.push(t("balancesUpdatedAt", { time }));
    }
  }

  const label = parts.join(" · ");

  return (
    <div className="flex min-h-7 shrink-0 items-center justify-between gap-2 px-1">
      <p
        role="status"
        className={`min-w-0 truncate text-xs tabular-nums ${failedNetworkCount > 0 && !updating ? "text-warning-foreground" : "text-muted-foreground"}`}
        title={label}
      >
        {label}
      </p>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
        aria-label={t("refreshBalances")}
        aria-busy={updating}
        disabled={!canRefresh}
        onClick={() => void onRefresh()}
      >
        <RefreshCw
          aria-hidden="true"
          className={`size-3.5 ${updating ? "animate-spin motion-reduce:animate-none" : ""}`}
        />
      </Button>
    </div>
  );
}
