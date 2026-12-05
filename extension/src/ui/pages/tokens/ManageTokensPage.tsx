import { type AssetId, TokenNotFoundError } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/components/ui/input-group";
import { removeTokenCache, useTokens } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { useWalletError } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

import { TokenManagementSheet } from "./TokenManagementSheet";

export function ManageTokensPage({ query, added }: { query: string; added?: string }) {
  const { t } = useTranslation("wallet");
  const { client: wallet } = useWallet();
  const catalog = useTokens();
  const networks = useNetworks();

  const queryClient = useQueryClient();
  const reportError = useWalletError();
  const navigate = useNavigate();
  const toasterId = useId();

  const [selectedId, setSelectedId] = useState<AssetId>();
  const addedRow = useRef<HTMLButtonElement | null>(null);
  const tokenList = useRef<HTMLUListElement | null>(null);
  const addTokenLink = useRef<HTMLAnchorElement | null>(null);
  const focusOrigin = useRef<{ element: HTMLButtonElement; index: number } | null>(null);

  const removing = useWalletMutation({
    mutationFn: wallet.assets.removeToken,
    gcTime: 0,
  });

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
  const pending = removing.isPending;

  useBlocker({ shouldBlockFn: () => pending, enableBeforeUnload: false });

  useEffect(() => {
    if (selectedId && catalog.data && networks.data && !selected) setSelectedId(undefined);
  }, [selectedId, catalog.data, networks.data, selected]);

  useEffect(() => {
    if (!added || !listReady) return;

    addedRow.current?.scrollIntoView({ block: "nearest" });
    addedRow.current?.focus({ preventScroll: true });

    void navigate({
      to: "/wallet/tokens",
      search: { query: query || undefined },
      replace: true,
      resetScroll: false,
    });
  }, [added, listReady, navigate, query]);

  function setQuery(value: string) {
    void navigate({
      to: "/wallet/tokens",
      search: { query: value || undefined },
      replace: true,
      resetScroll: false,
    });
  }

  function restoreFocus() {
    const origin = focusOrigin.current;

    if (origin?.element.isConnected && !origin.element.disabled) {
      origin.element.focus({ preventScroll: true });
      return;
    }

    const buttons = tokenList.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    const neighbor = buttons?.item(Math.min(origin?.index ?? 0, buttons.length - 1));
    const target = neighbor ?? addTokenLink.current;

    if (target?.isConnected) target.focus({ preventScroll: true });
  }

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("manageTokens")} · ARX`}</title>
      <PageHeader
        title={t("manageTokens")}
        backTo="/wallet"
        backLabel={t("backToHome")}
        backDisabled={pending}
        action={
          !empty && (
            <Button
              asChild
              variant="ghost"
              size="icon-sm"
              className="size-7.5 rounded-md text-muted-foreground aria-disabled:pointer-events-none aria-disabled:opacity-45"
              disabled={pending}
            >
              <Link ref={addTokenLink} to="/wallet/tokens/add" aria-label={t("addToken")}>
                <Plus aria-hidden="true" className="size-4.5" />
              </Link>
            </Button>
          )
        }
      />

      {empty ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-3.5 pb-14">
          <p className="text-sm text-muted-foreground">{t("noAddedTokens")}</p>
          <Button asChild className="w-40">
            <Link ref={addTokenLink} to="/wallet/tokens/add">
              {t("addToken")}
            </Link>
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
          <InputGroup className="h-10 shrink-0 rounded-2xl bg-card">
            <InputGroupAddon>
              <Search aria-hidden="true" className="size-4" />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t("searchTokens")}
              placeholder={t("searchTokens")}
              value={query}
              readOnly={pending}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
            {query && (
              <InputGroupAddon align="inline-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-7 rounded-md"
                  aria-label={t("clearTokenSearch")}
                  disabled={pending}
                  onClick={() => setQuery("")}
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              </InputGroupAddon>
            )}
          </InputGroup>

          {catalog.data && <p className="text-xs text-muted-foreground">{t("sharedTokenList")}</p>}

          {matching.length > 0 && (
            <ul ref={tokenList} className="shrink-0 overflow-hidden rounded-2xl bg-card text-card-foreground">
              {matching.map(({ token, network }, index) => {
                const name = token.name.trim() || token.symbol;
                const networkLabel = getNetworkLabel(network);

                return (
                  <li key={token.assetId} className="border-b border-border last:border-b-0">
                    <button
                      ref={token.assetId === added ? addedRow : undefined}
                      type="button"
                      disabled={pending}
                      onClick={(event) => {
                        toast.dismiss();
                        focusOrigin.current = { element: event.currentTarget, index };
                        setSelectedId(token.assetId);
                      }}
                      className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-45"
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
                          {token.symbol} · {networkLabel} · {token.displayAddress.slice(0, 6)}…
                          {token.displayAddress.slice(-4)}
                        </span>
                      </span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {search && catalog.data && networks.data && matching.length === 0 && (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">
              {t("noMatchingTokens")}
            </p>
          )}

          {catalog.data && <p className="text-xs text-muted-foreground">{t("zeroBalanceTokensKept")}</p>}
        </div>
      )}

      {catalog.isError && (
        <p role="status" className="shrink-0 px-3.5 pb-3.5 text-xs text-muted-foreground">
          {t("tokenCatalogUnavailable")}
        </p>
      )}

      {networks.isError && (
        <p role="status" className="shrink-0 px-3.5 pb-3.5 text-xs text-muted-foreground">
          {t("networkListUnavailable")}
        </p>
      )}

      {selected && (
        <TokenManagementSheet
          key={selected.token.assetId}
          token={selected.token}
          network={selected.network}
          pending={pending}
          toasterId={toasterId}
          onRestoreFocus={restoreFocus}
          onClose={() => {
            if (!pending) setSelectedId(undefined);
          }}
          onRemove={() => {
            const { assetId } = selected.token;
            removing.mutate(
              { assetId },
              {
                onSuccess: async () => {
                  await removeTokenCache(queryClient, assetId);
                  setSelectedId(undefined);
                },
                onError: async (error) => {
                  if (isWalletApiError(error, TokenNotFoundError)) {
                    await removeTokenCache(queryClient, assetId);
                    setSelectedId(undefined);
                    return;
                  }

                  reportError(error, toasterId);
                },
              },
            );
          }}
        />
      )}
    </main>
  );
}
