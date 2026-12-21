import { type ChainRef, chainIdFromChainRef, type Network } from "@arx/core/wallet";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { Button } from "@/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";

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

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={`h-7 max-w-48 gap-1.5 rounded-full px-3 text-xs font-medium ${selectedNetwork ? "bg-brand-subtle text-brand" : "bg-card"}`}
          aria-label={t("filterNetworks")}
          title={selectedNetwork ? getNetworkLabel(selectedNetwork) : undefined}
        >
          <span className="min-w-0 truncate">{selectedNetwork?.name ?? t("allNetworks")}</span>
          {selectedNetwork && (
            <span className="shrink-0">({String(chainIdFromChainRef(selectedNetwork.chainRef))})</span>
          )}
          <ChevronDown aria-hidden="true" className="size-3 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      {open && (
        <DropdownMenuPortal>
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 bg-overlay" />
        </DropdownMenuPortal>
      )}
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        collisionPadding={14}
        className="w-65 rounded-2xl border-0 bg-card p-1"
      >
        <DropdownMenuRadioGroup
          value={selectedNetwork?.chainRef ?? "all"}
          onValueChange={(value) => onSelect(value === "all" ? null : (value as ChainRef))}
        >
          <DropdownMenuRadioItem value="all" className="min-h-11 px-3 pr-8">
            {t("allNetworks")}
          </DropdownMenuRadioItem>
          {networks.map((network) => (
            <DropdownMenuRadioItem key={network.chainRef} value={network.chainRef} className="min-h-11 gap-2 px-3 pr-8">
              <span className="min-w-0 flex-1 truncate" title={getNetworkLabel(network)}>
                {network.name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {String(chainIdFromChainRef(network.chainRef))}
              </span>
              {network.isTestnet && (
                <span className="shrink-0 rounded bg-secondary px-1 text-xs leading-4 text-muted-foreground">
                  {t("common:testnet")}
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
