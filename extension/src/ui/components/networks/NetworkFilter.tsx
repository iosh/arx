import { type ChainRef, chainIdFromChainRef, type Network } from "@arx/core/wallet";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { SelectSheet, type SelectSheetOption } from "@/ui/layout/SelectSheet";
import { Badge } from "@/ui/primitives/badge";
import { Button } from "@/ui/primitives/button";

const ALL_NETWORKS = "__all__";

export function NetworkFilter({
  networks,
  selectedNetwork,
  onSelect,
}: Readonly<{
  networks: readonly Network[];
  selectedNetwork?: Network;
  onSelect(chainRef: ChainRef | null): void;
}>) {
  const { t } = useTranslation(["networks", "common"]);
  const [open, setOpen] = useState(false);

  const options: SelectSheetOption<string>[] = [
    {
      value: ALL_NETWORKS,
      label: t("allNetworks"),
    },
    ...networks.map((network) => {
      const chainId = String(chainIdFromChainRef(network.chainRef));
      return {
        value: network.chainRef,
        label: network.name,
        badge: network.isTestnet ? <Badge>{t("common:testnet")}</Badge> : undefined,
        trailing: <span className="text-xs text-muted-foreground tabular-nums">{chainId}</span>,
        keywords: chainId,
      };
    }),
  ];

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className={`h-7 max-w-48 gap-1.5 rounded-full px-3 text-xs font-medium ${selectedNetwork ? "bg-brand-subtle text-brand-subtle-foreground hover:bg-brand-subtle" : "bg-card dark:border dark:border-border/60"}`}
        aria-label={t("filterNetworks")}
        aria-expanded={open}
        title={selectedNetwork ? getNetworkLabel(selectedNetwork) : undefined}
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0 truncate">{selectedNetwork?.name ?? t("allNetworks")}</span>
        {selectedNetwork && (
          <span className="shrink-0 tabular-nums">({String(chainIdFromChainRef(selectedNetwork.chainRef))})</span>
        )}
        <ChevronDown aria-hidden="true" className="size-3 shrink-0" />
      </Button>

      <SelectSheet
        open={open}
        onOpenChange={setOpen}
        title={t("filterNetworks")}
        value={selectedNetwork?.chainRef ?? ALL_NETWORKS}
        options={options}
        searchable={networks.length > 5}
        searchPlaceholder={t("searchNetworks")}
        emptyMessage={t("noMatchingNetworks")}
        onSelect={(value) => {
          onSelect(value === ALL_NETWORKS ? null : (value as ChainRef));
          setOpen(false);
        }}
      />
    </>
  );
}
