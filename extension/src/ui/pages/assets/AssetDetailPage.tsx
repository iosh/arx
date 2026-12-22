import type { Network, Token } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, CircleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ActivityList } from "@/ui/components/activity/ActivityList";
import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { TokenRemovalSheet } from "@/ui/components/assets/TokenRemovalSheet";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { CopyButton } from "@/ui/layout/CopyButton";
import { EmptyState } from "@/ui/layout/EmptyState";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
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

export function AssetDetailPage({ assetId }: Readonly<{ assetId: string }>) {
  const { t } = useTranslation(["assets", "common"]);
  const networks = useNetworks();
  const catalog = useTokens();
  const asset = findAsset(assetId, networks.data ?? [], catalog.data ?? []);
  const missing = networks.isSuccess && catalog.isSuccess && !asset;

  if (asset) return <AssetDetailContent asset={asset} />;

  return (
    <PageLayout title={t("assetDetails")} header={<PageHeader title={t("assetDetails")} />}>
      {missing && (
        <EmptyState
          className="my-auto"
          icon={<CircleAlert aria-hidden="true" className="size-5" />}
          title={t("assetUnavailable")}
          action={
            <Button asChild variant="secondary">
              <Link to="/wallet">{t("common:backToHome")}</Link>
            </Button>
          }
        />
      )}
    </PageLayout>
  );
}

function AssetDetailContent({ asset }: Readonly<{ asset: ResolvedAsset }>) {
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
    <PageLayout
      title={name}
      header={<PageHeader title={name} subtitle={getNetworkLabel(asset.network)} icon={<AssetAvatar name={name} />} />}
    >
      <Card aria-label={t("assetBalance")} aria-busy={balances.isFetching} className="gap-1 p-4">
        <div className="flex min-h-10 items-center">
          {reading && reading.balance !== null ? (
            <p dir="ltr" className="min-w-0 text-3xl leading-10 font-semibold tabular-nums wrap-anywhere">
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
          className={`min-h-4 text-xs tabular-nums wrap-anywhere ${balances.isError && !balances.isFetching ? "text-warning-foreground" : "text-muted-foreground"}`}
        >
          {status}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {accountGroup && account ? (
            <>
              <Button asChild className="h-10">
                <Link to="/wallet/send" search={{ assetId: asset.assetId }}>
                  <ArrowUpRight aria-hidden="true" />
                  {t("transactions:send")}
                </Link>
              </Button>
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
            </>
          ) : (
            <>
              <Button type="button" className="h-10" disabled>
                <ArrowUpRight aria-hidden="true" />
                {t("transactions:send")}
              </Button>
              <Button type="button" variant="secondary" className="h-10" disabled>
                <ArrowDownLeft aria-hidden="true" />
                {t("accounts:receive")}
              </Button>
            </>
          )}
        </div>
      </Card>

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
    </PageLayout>
  );
}

function TokenMetadataCard({ token, network }: Readonly<{ token: Token; network: Network }>) {
  const { t } = useTranslation(["assets", "networks", "common"]);
  const navigate = useNavigate();
  const [removalOpen, setRemovalOpen] = useState(false);
  const removeButton = useRef<HTMLButtonElement | null>(null);
  const { GroupedAddress } = getNamespaceUi(token.namespace);
  const explorerLink = getExplorerTokenLink(network, token.displayAddress);

  return (
    <>
      <Card aria-label={t("tokenMetadata")} className="gap-3 p-4 text-sm">
        <dl className="divide-y divide-border">
          <div className="flex items-start justify-between gap-4 pb-3">
            <dt className="shrink-0 text-muted-foreground">{t("tokenName")}</dt>
            <dd className="min-w-0 text-right font-medium wrap-anywhere">{token.name.trim() || token.symbol}</dd>
          </div>
          <div className="py-3">
            <dt className="text-muted-foreground">{t("tokenContractAddress")}</dt>
            <dd className="mt-2 flex min-h-10 items-center gap-2">
              <div dir="ltr" className="min-w-0 flex-1">
                <GroupedAddress address={token.displayAddress} />
              </div>
              <CopyButton
                variant="secondary"
                value={token.displayAddress}
                label={t("copyTokenContract")}
                copiedLabel={t("tokenContractCopied")}
                failedLabel={t("common:copyAddressFailed")}
              />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 pt-3">
            <dt className="text-muted-foreground">{t("networks:currencyDecimals")}</dt>
            <dd className="font-medium tabular-nums">{token.decimals}</dd>
          </div>
        </dl>

        {explorerLink && (
          <a
            href={explorerLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-fit items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("viewInBlockExplorer")}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        )}

        <Button
          ref={removeButton}
          type="button"
          variant="destructive"
          className="w-full"
          onClick={() => {
            toast.dismiss();
            setRemovalOpen(true);
          }}
        >
          {t("removeTokenLabel")}
        </Button>
      </Card>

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
