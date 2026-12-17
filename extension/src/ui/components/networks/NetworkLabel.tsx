import type { Network } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";
import { getNetworkLabel } from "./getNetworkLabel";

export function NetworkLabel({ network }: Readonly<{ network: Network }>) {
  const { t } = useTranslation("wallet");

  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      <span className="wrap-anywhere">{getNetworkLabel(network)}</span>
      {network.isTestnet && (
        <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
          {t("testnet")}
        </span>
      )}
    </span>
  );
}
