import type { AccountId, AssetId, ChainRef, Network, Token } from "@arx/core/wallet";
import { Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AssetRowContent } from "@/ui/components/assets/AssetRowContent";
import { NetworkFilter } from "@/ui/components/networks/NetworkFilter";
import { PageHeader } from "@/ui/components/PageHeader";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/components/ui/input-group";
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
  const { t } = useTranslation("wallet");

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
    <>
      <title>{`${t("selectAsset")} · ARX`}</title>
      <PageHeader title={t("selectAsset")} subtitle={subtitle} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3.5 pb-3.5">
        <InputGroup className="h-auto shrink-0 rounded-2xl border-border bg-card py-1 shadow-[0_1px_2px_var(--shadow)]">
          <InputGroupAddon align="inline-start">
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
            <ul className="min-h-0 overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-[0_1px_3px_var(--shadow)]">
              {rows.map((row) => (
                <li key={row.assetId} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onSelectAsset(row.assetId)}
                    className="grid min-h-14 w-full grid-cols-[2rem_minmax(5rem,1fr)_minmax(0,max-content)] items-center gap-3 px-3.5 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <AssetRowContent row={row} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("noMatchingAssets")}</p>
          )}
        </section>
      </div>
    </>
  );
}
