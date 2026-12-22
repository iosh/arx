import type { AssetId } from "@arx/core/wallet";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Coins, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { TokenRemovalSheet } from "@/ui/components/assets/TokenRemovalSheet";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { EmptyState } from "@/ui/layout/EmptyState";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";

export function ManageTokensPage({ query, added }: Readonly<{ query: string; added?: string }>) {
  const { t } = useTranslation(["assets", "networks", "common"]);
  const catalog = useTokens();
  const networks = useNetworks();
  const navigate = useNavigate();

  const [selectedId, setSelectedId] = useState<AssetId>();
  const addedRow = useRef<HTMLButtonElement | null>(null);
  const tokenList = useRef<HTMLUListElement | null>(null);
  const addTokenLink = useRef<HTMLAnchorElement | null>(null);
  const focusOrigin = useRef<{ element: HTMLButtonElement; index: number } | null>(null);

  const networksByChain = new Map(networks.data?.map((network) => [network.chainRef, network]));
  const entries = (catalog.data ?? []).flatMap((token) => {
    const network = networksByChain.get(token.chainRef);
    return network ? [{ token, network }] : [];
  });
  const selected = entries.find(({ token }) => token.assetId === selectedId);

  const search = query.trim().toLocaleLowerCase();
  const matching = entries.filter(({ token, network }) =>
    [token.name, token.symbol, token.address, getNetworkLabel(network)].some((value) =>
      value.toLocaleLowerCase().includes(search),
    ),
  );

  const listReady = catalog.isSuccess && networks.isSuccess && !catalog.isFetching && !networks.isFetching;
  const empty = catalog.data?.length === 0;

  const restoreFocus = useCallback(() => {
    const origin = focusOrigin.current;

    if (origin?.element.isConnected) {
      origin.element.focus({ preventScroll: true });
      return;
    }

    const buttons = tokenList.current?.querySelectorAll<HTMLButtonElement>("button");
    const neighbor = buttons?.item(Math.min(origin?.index ?? 0, buttons.length - 1));
    const target = neighbor ?? addTokenLink.current;

    if (target?.isConnected) target.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (selectedId && catalog.data && networks.data && !selected) {
      setSelectedId(undefined);
      restoreFocus();
    }
  }, [selectedId, catalog.data, networks.data, selected, restoreFocus]);

  useEffect(() => {
    if (!added || !listReady) return;

    addedRow.current?.scrollIntoView({ block: "nearest" });
    addedRow.current?.focus({ preventScroll: true });

    void navigate({
      to: "/wallet/assets/manage",
      search: { query: query || undefined },
      replace: true,
      resetScroll: false,
    });
  }, [added, listReady, navigate, query]);

  function setQuery(value: string) {
    void navigate({
      to: "/wallet/assets/manage",
      search: { query: value || undefined },
      replace: true,
      resetScroll: false,
    });
  }

  return (
    <PageLayout
      title={t("manageTokens")}
      header={
        <PageHeader
          title={t("manageTokens")}
          onBack={() => void navigate({ to: "/wallet", replace: true })}
          backLabel={t("common:backToHome")}
          action={
            !empty && (
              <Button asChild variant="ghost" size="icon-sm" className="-mr-1.5 text-muted-foreground">
                <Link ref={addTokenLink} to="/wallet/assets/add" aria-label={t("addToken")}>
                  <Plus aria-hidden="true" className="size-4" />
                </Link>
              </Button>
            )
          }
        />
      }
    >
      {empty ? (
        <EmptyState
          className="my-auto"
          icon={<Coins aria-hidden="true" className="size-5" />}
          title={t("noAddedTokens")}
          action={
            <Button asChild>
              <Link ref={addTokenLink} to="/wallet/assets/add">
                {t("addToken")}
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <InputGroup className="h-10 shrink-0">
            <InputGroupAddon>
              <Search aria-hidden="true" className="size-4" />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t("searchTokens")}
              placeholder={t("searchTokens")}
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
            {query && (
              <InputGroupAddon align="inline-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t("clearTokenSearch")}
                  onClick={() => setQuery("")}
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              </InputGroupAddon>
            )}
          </InputGroup>

          {catalog.data && <p className="px-1 text-xs text-muted-foreground">{t("sharedTokenList")}</p>}

          {matching.length > 0 && (
            <ListCard>
              <ul ref={tokenList}>
                {matching.map(({ token, network }, index) => {
                  const name = token.name.trim() || token.symbol;
                  const networkLabel = getNetworkLabel(network);
                  const shortAddress = getNamespaceUi(token.namespace).shortAddress(token.displayAddress);

                  return (
                    <li key={token.assetId}>
                      <button
                        ref={token.assetId === added ? addedRow : undefined}
                        type="button"
                        onClick={(event) => {
                          toast.dismiss();
                          focusOrigin.current = { element: event.currentTarget, index };
                          setSelectedId(token.assetId);
                        }}
                        className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <AssetAvatar name={name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm leading-5 font-semibold" title={name}>
                            {name}
                          </span>
                          <span
                            className="block truncate text-xs leading-4 text-muted-foreground"
                            title={`${token.symbol} · ${networkLabel} · ${token.displayAddress}`}
                          >
                            {token.symbol} · {networkLabel} · <span className="font-mono">{shortAddress}</span>
                          </span>
                        </span>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-placeholder" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </ListCard>
          )}

          {search && catalog.data && networks.data && matching.length === 0 && (
            <EmptyState title={t("noMatchingTokens")} />
          )}

          {catalog.data && <p className="px-1 text-xs text-muted-foreground">{t("zeroBalanceTokensKept")}</p>}
        </>
      )}

      {catalog.isError && (
        <InlineStatus tone="warning" className="px-1">
          {t("tokenCatalogUnavailable")}
        </InlineStatus>
      )}

      {networks.isError && (
        <InlineStatus tone="warning" className="px-1">
          {t("networks:networkListUnavailable")}
        </InlineStatus>
      )}

      {selected && (
        <TokenRemovalSheet
          key={selected.token.assetId}
          token={selected.token}
          network={selected.network}
          onRestoreFocus={restoreFocus}
          onClose={() => setSelectedId(undefined)}
        />
      )}
    </PageLayout>
  );
}
