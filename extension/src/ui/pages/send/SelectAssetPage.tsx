import { type AccountId, type ChainRef, formatNativeAssetId, type Network } from "@arx/core/wallet";
import { useQueries } from "@tanstack/react-query";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { Search, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/components/ui/input-group";
import { HomeNetworkFilter } from "@/ui/pages/home/HomeNetworkFilter";
import { formatDateTime } from "@/ui/utils/date";
import { formatBaseUnits } from "@/ui/utils/units";
import { useSelectedAccount } from "@/ui/wallet/accounts/useAccounts";
import { getAssetBalanceDisplay } from "@/ui/wallet/assets/assetBalanceDisplay";
import { assetBalancesQueryOptions } from "@/ui/wallet/assets/assetBalanceQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSource } from "@/ui/wallet/keyring/useMnemonicSources";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";

export function SelectAssetPage({ initialChainRef }: Readonly<{ initialChainRef?: ChainRef }>) {
  const { t } = useTranslation("wallet");
  const selectedAccount = useSelectedAccount();
  const networksQuery = useNetworks();

  const accountGroup = selectedAccount.data;
  const { data: mnemonicSource } = useMnemonicSource(accountGroup);
  const account = accountGroup?.accounts[0];

  if (selectedAccount.isSuccess && !account) return <Navigate to="/wallet" replace />;
  if (!accountGroup || !account || !networksQuery.isSuccess) {
    return (
      <main className="flex h-full flex-col font-sans">
        <title>{`${t("selectAsset")} · ARX`}</title>
        <PageHeader title={t("selectAsset")} />
      </main>
    );
  }

  const accountName = getAccountName(accountGroup, t);
  const subtitle = mnemonicSource ? `${mnemonicSource.name} · ${accountName}` : accountName;
  const networks = networksQuery.data.filter((network) => network.namespace === account.namespace);

  return (
    <main className="flex h-full flex-col font-sans">
      <SelectAssetContent
        accountId={account.accountId}
        subtitle={subtitle}
        networks={networks}
        initialChainRef={initialChainRef}
      />
    </main>
  );
}

function SelectAssetContent({
  accountId,
  subtitle,
  networks,
  initialChainRef,
}: Readonly<{
  accountId: AccountId;
  subtitle: string;
  networks: readonly Network[];
  initialChainRef?: ChainRef;
}>) {
  const { t, i18n } = useTranslation("wallet");
  const navigate = useNavigate();
  const { client: wallet } = useWallet();

  const [search, setSearch] = useState("");
  const [chainRef, setChainRef] = useState<ChainRef | null>(initialChainRef ?? null);

  const selectedNetwork = networks.find((network) => network.chainRef === chainRef);
  const scopedNetworks = selectedNetwork ? [selectedNetwork] : networks;

  const balances = useQueries({
    queries: scopedNetworks.map((network) =>
      assetBalancesQueryOptions(wallet, { accountId, chainRef: network.chainRef }),
    ),
  });

  const query = search.trim().toLowerCase();

  const rows = scopedNetworks.flatMap((network, index) => {
    const balanceQuery = balances[index];
    const assetId = formatNativeAssetId(network.chainRef);
    const cached = balanceQuery?.data?.find((item) => item.assetId === assetId);
    const { name, reading } = getAssetBalanceDisplay(network.nativeCurrency, cached);
    const networkLabel = getNetworkLabel(network);

    if (query) {
      const haystacks = [name, network.nativeCurrency.symbol, networkLabel, network.name].map((v) => v.toLowerCase());
      if (!haystacks.some((item) => item.includes(query))) return [];
    }

    let warning: string | undefined;
    if (balanceQuery?.isError && !balanceQuery.isFetching) {
      warning =
        reading && reading.balance !== null
          ? t("networkBalanceCached", {
              network: networkLabel,
              time: formatDateTime(balanceQuery.dataUpdatedAt, i18n.language),
            })
          : t("networkBalanceUnavailable", { network: networkLabel });
    }

    return [{ assetId, name, network, networkLabel, reading, isFetching: balanceQuery?.isFetching ?? false, warning }];
  });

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
            <HomeNetworkFilter networks={networks} selectedNetwork={selectedNetwork} onSelect={setChainRef} />
          </InputGroupAddon>
        </InputGroup>

        <section aria-label={t("selectAsset")} className="flex min-h-0 flex-1 flex-col">
          {rows.length > 0 ? (
            <ul className="min-h-0 overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-[0_1px_3px_var(--shadow)]">
              {rows.map((row) => (
                <li key={row.assetId} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => void navigate({ to: "/wallet/send/recipient", search: { assetId: row.assetId } })}
                    className="grid min-h-14 w-full grid-cols-[2rem_minmax(5rem,1fr)_minmax(0,max-content)] items-center gap-3 px-3.5 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <AssetAvatar name={row.name} />

                    <span className="min-w-0">
                      <span className="block truncate text-sm leading-5 font-semibold" title={row.name}>
                        {row.name}
                      </span>
                      <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground">
                        <span className="min-w-0 truncate" title={row.networkLabel}>
                          {row.networkLabel}
                        </span>
                        {row.network.isTestnet && (
                          <span className="shrink-0 rounded bg-secondary px-1 text-xs">{t("testnet")}</span>
                        )}
                      </span>
                    </span>

                    <span className="flex min-w-0 items-center justify-end gap-1.5 text-right text-xs leading-4 text-muted-foreground">
                      {row.warning && (
                        <span role="img" aria-label={row.warning} title={row.warning} className="shrink-0 text-warning">
                          <TriangleAlert aria-hidden="true" className="size-3.5" />
                        </span>
                      )}

                      {row.reading && row.reading.balance !== null ? (
                        <span dir="ltr" className="min-w-0 wrap-anywhere">
                          {formatBaseUnits(row.reading.balance, row.reading.decimals)} {row.reading.symbol}
                        </span>
                      ) : !row.reading && row.isFetching ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-3 w-16 animate-pulse rounded bg-muted motion-reduce:animate-none"
                          />
                          <span className="sr-only">{t("updatingBalances")}</span>
                        </>
                      ) : (
                        <span>—</span>
                      )}
                    </span>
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
