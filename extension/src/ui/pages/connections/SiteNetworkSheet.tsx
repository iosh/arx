import type { ChainRef, Network } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";
import { NetworkAvatar } from "@/ui/components/networks/NetworkAvatar";
import { SelectSheet, type SelectSheetOption } from "@/ui/layout/SelectSheet";
import { Badge } from "@/ui/primitives/badge";

export function SiteNetworkSheet({
  open,
  onOpenChange,
  hostname,
  networks,
  currentChainRef,
  submitting,
  error,
  onSelect,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hostname: string;
  networks: readonly Network[];
  currentChainRef: ChainRef | undefined;
  submitting: boolean;
  error?: string | null;
  onSelect: (chainRef: ChainRef) => void;
}>) {
  const { t } = useTranslation(["connections", "networks", "common"]);

  const options: SelectSheetOption<ChainRef>[] = networks.map((network) => ({
    value: network.chainRef,
    label: network.name,
    leading: <NetworkAvatar name={network.name} />,
    badge: network.isTestnet ? <Badge>{t("common:testnet")}</Badge> : undefined,
  }));

  return (
    <SelectSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("currentNetwork")}
      options={options}
      value={currentChainRef}
      onSelect={onSelect}
      searchable={networks.length > 5}
      searchPlaceholder={t("networks:searchNetworks")}
      emptyMessage={t("networks:noMatchingNetworks")}
      disabled={submitting}
      error={error}
      footer={
        <p className="px-1 text-xs leading-relaxed text-muted-foreground">
          {t("siteNetworkSwitchNotice", { site: hostname })}
        </p>
      }
    />
  );
}
