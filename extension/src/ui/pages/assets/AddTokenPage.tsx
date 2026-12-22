import {
  type ChainRef,
  chainIdFromChainRef,
  Eip155TokenMetadataUnavailableError,
  NetworkNotFoundError,
  parseAddress,
  type Token,
  TokenAlreadyAddedError,
  type TokenInput,
} from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { NetworkAvatar } from "@/ui/components/networks/NetworkAvatar";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { SelectSheet, type SelectSheetOption } from "@/ui/layout/SelectSheet";
import { Badge } from "@/ui/primitives/badge";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { Field, FieldLabel } from "@/ui/primitives/field";
import { Input } from "@/ui/primitives/input";
import { Spinner } from "@/ui/primitives/spinner";
import { refreshTokens, tokenPreviewQueryOptions, useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";
import { useWalletError } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { getAddTokenAddressFeedback, getAddTokenNetworkError } from "./addTokenState";

export function AddTokenPage({ initialChainRef }: Readonly<{ initialChainRef?: string }>) {
  const { t } = useTranslation(["assets", "networks", "common"]);
  const { client: wallet } = useWallet();
  const networkQuery = useNetworks();
  const networks = networkQuery.data ?? [];
  const catalog = useTokens();

  const queryClient = useQueryClient();
  const reportError = useWalletError();
  const navigate = useNavigate();
  const router = useRouter();
  const id = useId();
  const formId = `${id}-form`;

  const [chainRef, setChainRef] = useState(initialChainRef ?? "");
  const [networkSheetOpen, setNetworkSheetOpen] = useState(false);
  const [addressInput, setAddressInput] = useState("");
  const [addressTouched, setAddressTouched] = useState(false);
  const [networkRemoved, setNetworkRemoved] = useState(false);
  const [networkRequired, setNetworkRequired] = useState(false);

  const network = networks.find((candidate) => candidate.chainRef === chainRef);
  const parsedAddress = parseAddress({ namespace: network?.namespace ?? "eip155", address: addressInput });
  const address = parsedAddress?.canonicalAddress ?? "";
  const validAddress = parsedAddress !== null;
  const existing =
    network && validAddress
      ? catalog.data?.find((token) => token.chainRef === network.chainRef && token.address === address)
      : undefined;

  const target: TokenInput | undefined =
    network && validAddress && catalog.data && !existing
      ? { namespace: network.namespace, chainRef: network.chainRef, address }
      : undefined;

  const preview = useQuery(tokenPreviewQueryOptions(wallet, target));
  const saving = useWalletMutation({
    mutationFn: async (input: TokenInput) => {
      const saved = await wallet.assets.addToken(input);
      await refreshTokens(queryClient);
      return saved;
    },
    gcTime: 0,
  });
  const pending = saving.isPending;

  useEffect(() => {
    if (chainRef && networkQuery.isSuccess && !network && !pending) {
      setChainRef("");
      setNetworkRemoved(true);
    }
  }, [chainRef, networkQuery.isSuccess, network, pending]);

  const { unavailable: networkUnavailable, message: networkError } = getAddTokenNetworkError(
    { network, networkRemoved, networkRequired, previewError: preview.error },
    t,
  );
  const addressFeedback = getAddTokenAddressFeedback(
    {
      validAddress,
      addressTouched,
      existing,
      networkUnavailable,
      previewIsError: preview.isError,
      previewError: preview.error,
      savingError: saving.error,
    },
    t,
  );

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

  const networkOptions: SelectSheetOption<ChainRef>[] = networks.map((item) => ({
    value: item.chainRef,
    label: item.name,
    leading: <NetworkAvatar name={item.name} />,
    badge: item.isTestnet ? <Badge>{t("common:testnet")}</Badge> : undefined,
    trailing: (
      <span className="text-xs text-muted-foreground tabular-nums">{String(chainIdFromChainRef(item.chainRef))}</span>
    ),
    keywords: `${getNetworkLabel(item)} ${chainIdFromChainRef(item.chainRef)}`,
  }));

  function handleSelectNetwork(nextChainRef: ChainRef) {
    setChainRef(nextChainRef);
    setNetworkRemoved(false);
    setNetworkRequired(false);
    saving.reset();
    setNetworkSheetOpen(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    if (!network) setNetworkRequired(true);
    if (!validAddress) setAddressTouched(true);
    if (!canAdd || !network) return;

    saving.mutate(
      { namespace: network.namespace, chainRef: network.chainRef, address },
      {
        onSuccess: (saved) => {
          void navigate({
            to: "/wallet/assets/manage",
            search: { added: saved.assetId },
            replace: true,
          });
        },
        onError: (error) => {
          if (isWalletApiError(error, TokenAlreadyAddedError)) {
            void refreshTokens(queryClient);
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

  const triggerLabel = network ? getNetworkLabel(network) : t("selectTokenNetwork");

  return (
    <PageLayout
      title={t("addToken")}
      header={
        <PageHeader
          title={t("addToken")}
          onBack={() => {
            if (router.history.canGoBack()) router.history.back();
            else void navigate({ to: "/wallet", replace: true });
          }}
        />
      }
      footer={
        <Button type="submit" form={formId} className="w-full" disabled={!canAdd} loading={pending}>
          {t("addToken")}
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        autoComplete="off"
        aria-busy={pending}
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
      >
        <Field className="gap-1.5">
          <FieldLabel htmlFor={`${id}-network`} className="px-1 text-xs font-normal text-muted-foreground">
            {t("networks:networks")}
          </FieldLabel>

          <button
            id={`${id}-network`}
            type="button"
            disabled={pending}
            aria-invalid={Boolean(networkError)}
            aria-describedby={networkError ? `${id}-network-error` : undefined}
            title={network ? triggerLabel : undefined}
            onClick={() => setNetworkSheetOpen(true)}
            className="flex h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-input bg-card px-3 text-left text-sm transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40"
          >
            {network && <NetworkAvatar name={network.name} />}
            <span className={`min-w-0 flex-1 truncate ${network ? "text-foreground" : "text-muted-foreground"}`}>
              {triggerLabel}
            </span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>

          {networkError && (
            <InlineStatus id={`${id}-network-error`} tone="destructive" className="px-1">
              {networkError}
            </InlineStatus>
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
              className={`font-mono text-sm ${preview.isFetching ? "pr-10" : ""}`}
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
            <InlineStatus
              id={`${id}-address-help`}
              tone={addressFeedback.kind === "error" ? "destructive" : "warning"}
              className="px-1"
              action={
                addressFeedback.canRetry && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto px-0 text-xs text-foreground"
                    disabled={pending || preview.isFetching}
                    onClick={() => {
                      saving.reset();
                      void preview.refetch();
                    }}
                  >
                    {t("retryTokenRead")}
                  </Button>
                )
              }
            >
              {addressFeedback.message}
            </InlineStatus>
          )}
        </Field>

        {token && network && validAddress && <TokenPreviewCard token={token} />}

        {catalog.isError && (
          <InlineStatus tone="warning" className="px-1">
            {t("tokenCatalogUnavailable")}
          </InlineStatus>
        )}

        {networkQuery.isError && (
          <InlineStatus tone="warning" className="px-1">
            {t("networks:networkListUnavailable")}
          </InlineStatus>
        )}
      </form>

      <SelectSheet
        open={networkSheetOpen}
        onOpenChange={setNetworkSheetOpen}
        title={t("selectTokenNetwork")}
        options={networkOptions}
        value={network?.chainRef}
        onSelect={handleSelectNetwork}
        searchable={networks.length > 5}
        searchPlaceholder={t("networks:searchNetworks")}
        emptyMessage={t("networks:noMatchingNetworks")}
        disabled={pending}
      />
    </PageLayout>
  );
}

function TokenPreviewCard({ token }: Readonly<{ token: Pick<Token, "name" | "symbol" | "decimals"> }>) {
  const { t } = useTranslation(["assets", "networks"]);

  return (
    <Card aria-label={t("tokenMetadata")} className="gap-3.5 p-4">
      <h2 className="text-base font-semibold wrap-anywhere">{token.name.trim() || token.symbol}</h2>
      <dl className="grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-muted-foreground">{t("tokenSymbol")}</dt>
          <dd dir="ltr" className="mt-1 text-sm font-semibold wrap-anywhere">
            {token.symbol}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("networks:currencyDecimals")}</dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">{token.decimals}</dd>
        </div>
      </dl>
    </Card>
  );
}
