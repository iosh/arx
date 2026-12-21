import type { AccountGroupId } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useTranslation } from "react-i18next";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { CopyButton } from "@/ui/layout/CopyButton";
import { EmptyState } from "@/ui/layout/EmptyState";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { Badge } from "@/ui/primitives/badge";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSource } from "@/ui/wallet/keyring/keySourceQueries";
import { networksQueryOptions } from "@/ui/wallet/networks/networkQueries";

export function ReceivePage({
  accountGroupId,
  accountId,
  chainRef,
}: {
  accountGroupId: AccountGroupId;
  accountId: string;
  chainRef?: string;
}) {
  const { t } = useTranslation(["accounts", "networks", "common"]);
  const { client: wallet } = useWallet();
  const isFixedNetwork = chainRef !== undefined;
  const networks = useQuery({ ...networksQueryOptions(wallet), enabled: isFixedNetwork });
  const { data: accountGroups, isFetching: readingAccounts } = useVisibleAccounts();
  const accountGroup = accountGroups?.find((candidate) => candidate.accountGroupId === accountGroupId);
  const account = accountGroup?.accounts.find((candidate) => candidate.accountId === accountId);
  const { data: source } = useMnemonicSource(accountGroup);

  const network = networks.data?.find((candidate) => candidate.chainRef === chainRef);
  const address = account?.defaultAddress;
  const namespaceUi = account && getNamespaceUi(account.namespace);
  const networkLabel = isFixedNetwork ? network?.name : namespaceUi && t(namespaceUi.labelKey);
  const name = accountGroup ? getAccountName(accountGroup, t) : undefined;
  const subtitle = source && name ? `${source.name} · ${name}` : name;

  const missingNetwork = isFixedNetwork && networks.isSuccess && !networks.isFetching && !network;
  const missingAccount = accountGroups !== undefined && !account;
  const missingTitle = missingNetwork
    ? t("networks:networkUnavailable")
    : missingAccount
      ? t("accountUnavailable")
      : null;

  return (
    <PageLayout title={t("receive")} header={<PageHeader title={t("receive")} subtitle={subtitle} subtitleSpace />}>
      <div className="my-auto flex flex-col gap-3">
        {missingTitle ? (
          <EmptyState
            icon={<CircleAlert aria-hidden="true" className="size-5" />}
            title={missingTitle}
            action={
              <Button asChild variant="secondary">
                <Link to="/wallet">{t("common:backToHome")}</Link>
              </Button>
            }
          />
        ) : (
          <>
            <Card aria-label={t("accountAddress")} className="items-center gap-4 px-5 pt-6 pb-5">
              <div className="flex h-7 items-center">
                {networkLabel && (
                  <Badge shape="pill" className="h-7 max-w-full gap-1.5 px-2.5 text-secondary-foreground">
                    {!isFixedNetwork && namespaceUi && <namespaceUi.Icon compact />}
                    <span className="truncate" title={networkLabel}>
                      {networkLabel}
                    </span>
                    {network?.isTestnet && (
                      <span className="shrink-0 text-muted-foreground">{t("common:testnet")}</span>
                    )}
                  </Badge>
                )}
              </div>

              <div
                aria-busy={readingAccounts}
                className="flex size-52 shrink-0 items-center justify-center rounded-xl bg-white p-2"
              >
                {address && (
                  <QRCodeSVG
                    value={address}
                    size={192}
                    level="M"
                    marginSize={2}
                    title={t("addressQrCode")}
                    role="img"
                    aria-label={t("addressQrCode")}
                  />
                )}
              </div>

              <div className="flex min-h-11 items-center justify-center">
                {address && namespaceUi && <namespaceUi.GroupedAddress address={address} />}
              </div>

              <CopyButton
                key={address}
                variant="secondary"
                className="h-10 w-full"
                value={address ?? ""}
                disabled={address === undefined}
                label={t("common:copyAddress")}
                copiedLabel={t("common:addressCopied")}
                failedLabel={t("common:copyAddressFailed")}
              >
                {t("common:copyAddress")}
              </CopyButton>
            </Card>

            {network && (
              <InlineStatus tone="info" className="px-1">
                {t("fixedNetworkReceiveNote", { network: network.name })}
              </InlineStatus>
            )}

            {isFixedNetwork && networks.isError && (
              <InlineStatus tone="warning" className="px-1">
                {t("networks:networkListUnavailable")}
              </InlineStatus>
            )}
          </>
        )}
      </div>
    </PageLayout>
  );
}
