import type { ChainRef, Network } from "@arx/core/wallet";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NetworkAvatar } from "@/ui/components/networks/NetworkAvatar";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";

export function SiteNetworkSheet({
  open,
  onOpenChange,
  hostname,
  networks,
  currentChainRef,
  submitting,
  onSelect,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hostname: string;
  networks: readonly Network[];
  currentChainRef: ChainRef | undefined;
  submitting: boolean;
  onSelect: (chainRef: ChainRef) => void;
}>) {
  const { t } = useTranslation(["connections", "common"]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader title={t("currentNetwork")} closeDisabled={submitting} />

        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {networks.map((network) => {
            const isSelected = network.chainRef === currentChainRef;
            return (
              <li key={network.chainRef}>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onSelect(network.chainRef)}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
                >
                  <NetworkAvatar name={network.name} />
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="truncate">{network.name}</span>
                    {network.isTestnet && (
                      <span className="shrink-0 rounded bg-secondary px-1.5 py-px text-xs font-medium text-muted-foreground">
                        {t("common:testnet")}
                      </span>
                    )}
                  </span>
                  {isSelected && <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />}
                </button>
              </li>
            );
          })}
        </ul>

        <p className="px-1 text-xs leading-relaxed text-muted-foreground">
          {t("siteNetworkSwitchNotice", { site: hostname })}
        </p>
      </SheetContent>
    </Sheet>
  );
}
