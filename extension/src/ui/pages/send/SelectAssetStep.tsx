import type { AccountId, AssetId, ChainRef, Network, Token } from "@arx/core/wallet";
import { Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AssetRowContent } from "@/ui/components/assets/AssetRowContent";
import { NetworkFilter } from "@/ui/components/networks/NetworkFilter";
import { EmptyState } from "@/ui/layout/EmptyState";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";
import { useAccountAssets } from "@/ui/wallet/assets/useAccountAssets";

export function SelectAssetStep({
  accountId,
  subtitle,
  networks,
  tokens,
  initialChainRef,
  onSelectAsset,
}: Readonly<{
  accountId: AccountId;
  subtitle: string;
  networks: readonly Network[];
  tokens: readonly Token[];
  initialChainRef?: ChainRef;
  onSelectAsset: (assetId: AssetId) => void;
}>) {
  const { t } = useTranslation("transactions");

  const [search, setSearch] = useState("");
  const [chainRef, setChainRef] = useState<ChainRef | null>(initialChainRef ?? null);

  const selectedNetwork = networks.find((network) => network.chainRef === chainRef);
  const scopedNetworks = selectedNetwork ? [selectedNetwork] : networks;
  const { rows: allRows } = useAccountAssets({ accountId, networks: scopedNetworks, tokens });

  const query = search.trim().toLowerCase();
  const rows = query
    ? allRows.filter((row) =>
        [row.name, row.symbol, row.networkLabel, row.network.name].some((value) => value.toLowerCase().includes(query)),
      )
    : allRows;

  return (
    <PageLayout
      title={t("selectAsset")}
      header={<PageHeader title={t("selectAsset")} subtitle={subtitle} />}
      contentClassName="overflow-hidden"
    >
      <InputGroup className="h-11 shrink-0">
        <InputGroupAddon align="inline-start" className="pl-3">
          <Search aria-hidden="true" className="size-4" />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchAssets")}
          aria-label={t("searchAssets")}
        />
        <InputGroupAddon align="inline-end" className="pr-1.5 [&_button]:bg-secondary">
          <NetworkFilter networks={networks} selectedNetwork={selectedNetwork} onSelect={setChainRef} />
        </InputGroupAddon>
      </InputGroup>

      <section aria-label={t("selectAsset")} className="flex min-h-0 flex-1 flex-col">
        {rows.length > 0 ? (
          <ListCard className="flex min-h-0 flex-col">
            <ul className="min-h-0 overflow-y-auto">
              {rows.map((row) => (
                <li key={row.assetId}>
                  <button
                    type="button"
                    onClick={() => onSelectAsset(row.assetId)}
                    className="grid min-h-14 w-full cursor-pointer grid-cols-[2rem_minmax(5rem,1fr)_minmax(0,max-content)] items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <AssetRowContent row={row} />
                  </button>
                </li>
              ))}
            </ul>
          </ListCard>
        ) : (
          <EmptyState title={t("noMatchingAssets")} />
        )}
      </section>
    </PageLayout>
  );
}
