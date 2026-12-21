import type { Network, Token } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ActivityList } from "@/ui/components/activity/ActivityList";
import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { TokenRemovalSheet } from "@/ui/components/assets/TokenRemovalSheet";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { formatDateTime } from "@/ui/utils/date";
import { formatBaseUnits } from "@/ui/utils/units";
import { getExplorerTokenLink } from "@/ui/utils/url";
import { useSelectedAccount } from "@/ui/wallet/accounts/accountQueries";
import { getAssetBalanceDisplay } from "@/ui/wallet/assets/assetBalanceDisplay";
import { assetBalancesQueryOptions } from "@/ui/wallet/assets/assetBalanceQueries";
import { findAsset, type ResolvedAsset } from "@/ui/wallet/assets/findAsset";
import { useTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";

export function AssetDetailPage({ assetId }: { assetId: string }) {
  const { t } = useTranslation("assets");
  const networks = useNetworks();
  const catalog = useTokens();
  const asset = findAsset(assetId, networks.data ?? [], catalog.data ?? []);

  if (networks.isSuccess && catalog.isSuccess && !asset) return <Navigate to="/wallet" replace />;

  return (
    <main className="flex h-full flex-col font-sans">
      {asset ? (
        <AssetDetailContent asset={asset} />
      ) : (
        <>
          <title>{`${t("assetDetails")} · ARX`}</title>
          <PageHeader title={t("assetDetails")} />
        </>
      )}
    </main>
  );
}

function AssetDetailContent({ asset }: { asset: ResolvedAsset }) {
  const { t, i18n } = useTranslation(["assets", "accounts", "transactions"]);
  const { client: wallet } = useWallet();
  const { data: accountGroup } = useSelectedAccount();
  const account = accountGroup?.accounts.find((candidate) => candidate.namespace === asset.network.namespace);
  const balances = useQuery(
    assetBalancesQueryOptions(
      wallet,
      account ? { accountId: account.accountId, chainRef: asset.network.chainRef } : undefined,
    ),
  );
  const { name, reading } = getAssetBalanceDisplay(
    asset.metadata,
    balances.data?.find((candidate) => candidate.assetId === asset.assetId),
  );
  const time = reading && reading.balance !== null ? formatDateTime(balances.dataUpdatedAt, i18n.language) : undefined;

  let status = "";
  if (balances.isFetching) status = t("updatingBalances");
  else if (balances.isError) status = time ? t("assetBalanceUpdateFailedAt", { time }) : t("assetBalanceUpdateFailed");
  else if (reading?.balance === null) status = t("tokenBalanceUnavailable");
  else if (time) status = t("balancesUpdatedAt", { time });

  return (
    <>
      <title>{`${name} · ARX`}</title>
      <PageHeader title={name} subtitle={getNetworkLabel(asset.network)} icon={<AssetAvatar name={name} />} />

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pb-3.5">
        <section
          aria-label={t("assetBalance")}
          aria-busy={balances.isFetching}
          className="shrink-0 rounded-2xl bg-card px-4 pt-3.5 pb-4 text-card-foreground shadow-[0_1px_3px_var(--shadow)]"
        >
          <div className="flex min-h-10 items-center">
            {reading && reading.balance !== null ? (
              <p dir="ltr" className="min-w-0 text-3xl leading-10 font-semibold wrap-anywhere">
                {formatBaseUnits(reading.balance, reading.decimals)} {reading.symbol}
              </p>
            ) : !reading && balances.isFetching ? (
              <span aria-hidden="true" className="h-8 w-40 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            ) : (
              <p className="text-3xl leading-10">—</p>
            )}
          </div>
          <p
            role="status"
            className={`min-h-4 text-xs wrap-anywhere ${balances.isError && !balances.isFetching ? "text-warning-foreground" : "text-muted-foreground"}`}
          >
            {status}
          </p>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            {accountGroup && account ? (
              <>
                <Button asChild variant="secondary" className="h-10">
                  <Link
                    to="/wallet/receive/$accountGroupId/$accountId"
                    params={{ accountGroupId: accountGroup.accountGroupId, accountId: account.accountId }}
                    search={{ chainRef: asset.network.chainRef }}
                  >
                    <ArrowDownLeft aria-hidden="true" />
                    {t("accounts:receive")}
                  </Link>
                </Button>
                <Button asChild variant="secondary" className="h-10">
                  <Link to="/wallet/send" search={{ assetId: asset.assetId }}>
                    <ArrowUpRight aria-hidden="true" />
                    {t("transactions:send")}
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="secondary" className="h-10" disabled>
                  <ArrowDownLeft aria-hidden="true" />
                  {t("accounts:receive")}
                </Button>
                <Button type="button" variant="secondary" className="h-10" disabled>
                  <ArrowUpRight aria-hidden="true" />
                  {t("transactions:send")}
                </Button>
              </>
            )}
          </div>
        </section>

        {asset.token && <TokenMetadataCard token={asset.token} network={asset.network} />}

        {account && (
          <ActivityList
            accountId={account.accountId}
            assetId={asset.assetId}
            networks={[asset.network]}
            showNetworkName={false}
            emptyMessage={t("transactions:noActivity")}
          />
        )}
      </div>
    </>
  );
}

function TokenMetadataCard({ token, network }: { token: Token; network: Network }) {
  const { t } = useTranslation(["assets", "networks", "common"]);
  const navigate = useNavigate();
  const clipboard = useCopyToClipboard();
  const [removalOpen, setRemovalOpen] = useState(false);
  const removeButton = useRef<HTMLButtonElement | null>(null);
  const { GroupedAddress } = getNamespaceUi(token.namespace);
  const explorerLink = getExplorerTokenLink(network, token.displayAddress);

  return (
    <>
      <section
        aria-label={t("tokenMetadata")}
        className="flex shrink-0 flex-col gap-3 rounded-2xl bg-card p-4 text-sm text-card-foreground shadow-[0_1px_3px_var(--shadow)]"
      >
        <dl className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-4">
            <dt className="shrink-0 text-muted-foreground">{t("tokenName")}</dt>
            <dd className="min-w-0 text-right wrap-anywhere">{token.name.trim() || token.symbol}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("tokenContractAddress")}</dt>
            <dd className="mt-3 flex min-h-10 items-center gap-2">
              <div dir="ltr" className="min-w-0 flex-1">
                <GroupedAddress address={token.displayAddress} />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="size-7 shrink-0 rounded-md bg-card text-foreground dark:bg-card"
                aria-label={t("copyTokenContract")}
                title={t(clipboard.copied ? "tokenContractCopied" : "copyTokenContract")}
                disabled={clipboard.isCopying}
                onClick={() => clipboard.copy(token.displayAddress)}
              >
                {clipboard.copied ? (
                  <Check aria-hidden="true" className="size-3.5" />
                ) : (
                  <Copy aria-hidden="true" className="size-3.5" />
                )}
              </Button>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">{t("networks:currencyDecimals")}</dt>
            <dd>{token.decimals}</dd>
          </div>
        </dl>
        <p role="status" className={clipboard.copyFailed ? "text-xs text-destructive-foreground" : "sr-only"}>
          {clipboard.copied ? t("tokenContractCopied") : clipboard.copyFailed ? t("common:copyAddressFailed") : ""}
        </p>
        {explorerLink && (
          <a
            href={explorerLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-fit items-center gap-1 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("viewInBlockExplorer")}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        )}
        <Button
          ref={removeButton}
          type="button"
          variant="destructive"
          className="h-11 w-full"
          onClick={() => {
            toast.dismiss();
            setRemovalOpen(true);
          }}
        >
          {t("removeTokenLabel")}
        </Button>
      </section>

      {removalOpen && (
        <TokenRemovalSheet
          key={token.assetId}
          token={token}
          network={network}
          onRestoreFocus={() => removeButton.current?.focus({ preventScroll: true })}
          onClose={() => setRemovalOpen(false)}
          onRemoved={() => void navigate({ to: "/wallet", replace: true })}
        />
      )}
    </>
  );
}
