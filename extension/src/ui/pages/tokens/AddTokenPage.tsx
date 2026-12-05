import {
  ChainJsonRpcResponseError,
  ChainJsonRpcUnavailableError,
  Eip155TokenMetadataUnavailableError,
  NetworkNotFoundError,
  TokenAlreadyAddedError,
  type TokenInput,
} from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker, useNavigate, useRouter } from "@tanstack/react-router";
import { Address } from "ox";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { PageHeader } from "@/ui/components/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/components/ui/field";
import { Input } from "@/ui/components/ui/input";
import { Spinner } from "@/ui/components/ui/spinner";
import { refreshTokens, tokenPreviewQueryOptions, upsertTokenCache, useTokens } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/useNetworks";
import { useWalletError } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

import { NetworkSelector } from "./NetworkSelector";

type AddressFeedback =
  | { kind: "error"; message: string; canRetry: false }
  | { kind: "info"; message: string; canRetry: boolean };

export function AddTokenPage({ initialChainRef }: { initialChainRef?: string }) {
  const { t } = useTranslation(["wallet", "common"]);
  const { client: wallet } = useWallet();
  const networkQuery = useNetworks();
  const networks = networkQuery.data ?? [];
  const catalog = useTokens();

  const queryClient = useQueryClient();
  const reportError = useWalletError();
  const navigate = useNavigate();
  const router = useRouter();
  const id = useId();

  const [chainRef, setChainRef] = useState(initialChainRef ?? "");
  const [addressInput, setAddressInput] = useState("");
  const [addressTouched, setAddressTouched] = useState(false);
  const [networkRemoved, setNetworkRemoved] = useState(false);
  const [networkRequired, setNetworkRequired] = useState(false);

  const network = networks.find((candidate) => candidate.chainRef === chainRef);
  const address = addressInput.trim().toLowerCase();
  const validAddress = Address.validate(address, { strict: false });
  const existing =
    network && validAddress
      ? catalog.data?.find((token) => token.chainRef === network.chainRef && token.address === address)
      : undefined;

  const target: TokenInput | undefined =
    network && validAddress && catalog.data && !existing
      ? { namespace: network.namespace, chainRef: network.chainRef, address }
      : undefined;

  const preview = useQuery(tokenPreviewQueryOptions(wallet, target));
  const saving = useWalletMutation({ mutationFn: wallet.assets.addToken, gcTime: 0 });
  const pending = saving.isPending;

  useBlocker({ shouldBlockFn: () => pending, enableBeforeUnload: false });

  useEffect(() => {
    if (chainRef && networkQuery.isSuccess && !network && !pending) {
      setChainRef("");
      setNetworkRemoved(true);
    }
  }, [chainRef, networkQuery.isSuccess, network, pending]);

  const networkUnavailable = networkRemoved || isWalletApiError(preview.error, NetworkNotFoundError);
  const networkError = networkUnavailable
    ? t("tokenNetworkRemoved")
    : networkRequired && !network
      ? t("tokenNetworkRequired")
      : undefined;

  function getAddressFeedback(): AddressFeedback | null {
    if (!validAddress) {
      return addressTouched ? { kind: "error", message: t("tokenAddressInvalid"), canRetry: false } : null;
    }

    if (existing !== undefined || isWalletApiError(saving.error, TokenAlreadyAddedError)) {
      return { kind: "error", message: t("tokenAlreadyAdded"), canRetry: false };
    }

    if (
      isWalletApiError(preview.error, Eip155TokenMetadataUnavailableError) ||
      isWalletApiError(saving.error, Eip155TokenMetadataUnavailableError)
    ) {
      return { kind: "error", message: t("tokenMetadataUnavailable"), canRetry: false };
    }

    if (networkUnavailable || !preview.isError) return null;

    const canRetry =
      isWalletApiError(preview.error, ChainJsonRpcUnavailableError) ||
      isWalletApiError(preview.error, ChainJsonRpcResponseError);

    return { kind: "info", message: t("tokenReadUnavailable"), canRetry };
  }

  const addressFeedback = getAddressFeedback();
  const token = existing ?? preview.data;
  const canAdd =
    !pending &&
    network !== undefined &&
    validAddress &&
    catalog.data !== undefined &&
    preview.data !== undefined &&
    existing === undefined &&
    addressFeedback?.kind !== "error" &&
    !networkUnavailable;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    if (!network) setNetworkRequired(true);
    if (!validAddress) setAddressTouched(true);
    if (!canAdd || !network) return;

    saving.mutate(
      { namespace: network.namespace, chainRef: network.chainRef, address },
      {
        onSuccess: async (saved) => {
          await upsertTokenCache(queryClient, saved);
          void navigate({
            to: "/wallet/tokens",
            search: { added: saved.assetId },
            replace: true,
            ignoreBlocker: true,
          });
        },
        onError: (error) => {
          if (isWalletApiError(error, TokenAlreadyAddedError)) {
            refreshTokens(queryClient);
            return;
          }

          if (isWalletApiError(error, Eip155TokenMetadataUnavailableError)) return;

          if (isWalletApiError(error, NetworkNotFoundError)) {
            setChainRef("");
            setNetworkRemoved(true);
            return;
          }

          reportError(error);
        },
      },
    );
  }

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("addToken")} · ARX`}</title>
      <PageHeader
        title={t("addToken")}
        onBack={() => {
          if (router.history.canGoBack()) router.history.back();
          else void navigate({ to: "/wallet", replace: true });
        }}
        backLabel={t("common:back")}
        backDisabled={pending}
      />

      <form
        noValidate
        autoComplete="off"
        aria-busy={pending}
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={handleSubmit}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-network`} className="px-1 text-xs font-normal text-muted-foreground">
              {t("networks")}
            </FieldLabel>

            <NetworkSelector
              id={`${id}-network`}
              networks={networks}
              selected={network}
              disabled={pending}
              invalid={Boolean(networkError)}
              describedBy={networkError ? `${id}-network-error` : undefined}
              onSelect={(value) => {
                setChainRef(value);
                setNetworkRemoved(false);
                setNetworkRequired(false);
                saving.reset();
              }}
            />

            {networkError && (
              <FieldDescription
                id={`${id}-network-error`}
                aria-live="polite"
                className="px-1 text-destructive-foreground"
              >
                {networkError}
              </FieldDescription>
            )}
          </Field>

          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-address`} className="px-1 text-xs font-normal text-muted-foreground">
              {t("tokenContractAddress")}
            </FieldLabel>

            <div className="relative">
              <Input
                id={`${id}-address`}
                value={addressInput}
                onChange={(event) => {
                  setAddressInput(event.currentTarget.value);
                  saving.reset();
                }}
                onBlur={() => setAddressTouched(true)}
                dir="ltr"
                className={`bg-card font-mono text-sm ${preview.isFetching ? "pr-10" : ""}`}
                readOnly={pending}
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                aria-invalid={addressFeedback?.kind === "error"}
                aria-describedby={addressFeedback ? `${id}-address-help` : undefined}
              />

              {preview.isFetching && (
                <Spinner
                  aria-label={t("readingTokenMetadata")}
                  className="absolute top-4 right-3 size-4 text-muted-foreground"
                />
              )}
            </div>

            {addressFeedback && (
              <div className="flex items-center gap-2 px-1">
                <FieldDescription
                  id={`${id}-address-help`}
                  aria-live="polite"
                  className={`min-w-0 flex-1 ${addressFeedback.kind === "error" ? "text-destructive-foreground" : ""}`}
                >
                  {addressFeedback.message}
                </FieldDescription>

                {addressFeedback.canRetry && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-2 text-foreground"
                    disabled={pending || preview.isFetching}
                    onClick={() => {
                      saving.reset();
                      void preview.refetch();
                    }}
                  >
                    {t("retryTokenRead")}
                  </Button>
                )}
              </div>
            )}
          </Field>

          {token && network && validAddress && (
            <section
              aria-label={t("tokenMetadata")}
              className="shrink-0 rounded-2xl bg-card px-4 py-4 text-card-foreground"
            >
              <h2 className="text-base font-semibold wrap-anywhere">{token.name.trim() || token.symbol}</h2>
              <dl className="mt-3.5 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("tokenSymbol")}</dt>
                  <dd dir="ltr" className="mt-1 text-sm font-semibold wrap-anywhere">
                    {token.symbol}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("currencyDecimals")}</dt>
                  <dd className="mt-1 text-sm font-semibold">{token.decimals}</dd>
                </div>
              </dl>
            </section>
          )}

          {catalog.isError && (
            <p role="status" className="px-1 text-xs text-muted-foreground">
              {t("tokenCatalogUnavailable")}
            </p>
          )}

          {networkQuery.isError && (
            <p role="status" className="px-1 text-xs text-muted-foreground">
              {t("networkListUnavailable")}
            </p>
          )}
        </div>

        <footer className="shrink-0 px-3.5 pt-2 pb-3.5">
          <Button type="submit" className="w-full aria-busy:opacity-70" disabled={!canAdd} loading={pending}>
            {t("addToken")}
          </Button>
        </footer>
      </form>
    </main>
  );
}
