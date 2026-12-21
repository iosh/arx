import type { AccountGroupId } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "@tanstack/react-router";
import { Check, Copy, Info } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useTranslation } from "react-i18next";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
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
  const unavailable = accountGroups && !account ? t("accountUnavailable") : undefined;

  if (isFixedNetwork && networks.isSuccess && !networks.isFetching && !network) {
    return <Navigate to="/wallet" replace />;
  }

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("receive")} · ARX`}</title>
      <PageHeader title={t("receive")} subtitle={subtitle} subtitleSpace />
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pt-17.5 pb-3.5">
        <section
          aria-label={t("accountAddress")}
          className="flex flex-col items-center gap-4 rounded-2xl bg-card px-5 pt-6 pb-5 text-card-foreground shadow-[0_1px_3px_var(--shadow)]"
        >
          <div className="flex h-7 items-center">
            {networkLabel && (
              <div className="flex h-7 max-w-full items-center gap-1.5 rounded-full bg-secondary px-2.5 text-xs text-secondary-foreground">
                {!isFixedNetwork && namespaceUi && <namespaceUi.Icon compact />}
                <span className="truncate" title={networkLabel}>
                  {networkLabel}
                </span>
                {network?.isTestnet && <span className="shrink-0 text-muted-foreground">{t("common:testnet")}</span>}
              </div>
            )}
          </div>
          <div
            aria-busy={readingAccounts}
            className="flex size-49 shrink-0 items-center justify-center bg-white text-center text-sm text-neutral-600"
          >
            {address ? (
              <QRCodeSVG
                value={address}
                size={196}
                level="M"
                marginSize={4}
                title={t("addressQrCode")}
                role="img"
                aria-label={t("addressQrCode")}
              />
            ) : (
              unavailable && <p role="status">{unavailable}</p>
            )}
          </div>
          <div className="flex min-h-10.75 items-center justify-center">
            {address && namespaceUi && <namespaceUi.GroupedAddress address={address} />}
          </div>
          <CopyAddressButton key={address} address={address} />
        </section>
        {network && (
          <p className="mt-2.5 flex items-start gap-2 px-1.5 text-xs leading-4 text-muted-foreground">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{t("fixedNetworkReceiveNote", { network: network.name })}</span>
          </p>
        )}
        {isFixedNetwork && networks.isError && (
          <p role="status" className="mt-2.5 text-xs text-muted-foreground">
            {t("networks:networkListUnavailable")}
          </p>
        )}
      </div>
    </main>
  );
}

function CopyAddressButton({ address }: { address?: string }) {
  const { t } = useTranslation("common");
  const { copy, isCopying, copied, copyFailed } = useCopyToClipboard();

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="h-10 w-full"
        disabled={address === undefined || isCopying}
        aria-busy={isCopying}
        onClick={address === undefined ? undefined : () => copy(address)}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {t("copyAddress")}
      </Button>
      <p role="status" className={copyFailed ? "self-start text-xs text-destructive-foreground" : "sr-only"}>
        {copied ? t("addressCopied") : copyFailed ? t("copyAddressFailed") : ""}
      </p>
    </>
  );
}
