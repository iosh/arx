import type { Network, Token } from "@arx/core/wallet";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { ConfirmSheet } from "@/ui/layout/ConfirmSheet";
import { CopyButton } from "@/ui/layout/CopyButton";
import { getNamespaceUi } from "@/ui/namespaces";
import { refreshTokens } from "@/ui/wallet/assets/tokenQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function TokenRemovalSheet({
  token,
  network,
  onClose,
  onRemoved,
  onRestoreFocus,
}: Readonly<{
  token: Token;
  network: Network;
  onClose: () => void;
  onRemoved?: () => void;
  onRestoreFocus: () => void;
}>) {
  const { t } = useTranslation(["assets", "common"]);
  const { client: wallet } = useWallet();
  const queryClient = useQueryClient();
  const formatError = useWalletErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const removing = useWalletMutation({
    mutationFn: async () => {
      await wallet.assets.removeToken(token.assetId);
      await refreshTokens(queryClient);
    },
    gcTime: 0,
  });

  const name = token.name.trim() || token.symbol;
  const { GroupedAddress } = getNamespaceUi(token.namespace);

  function removeToken() {
    setError(null);
    removing.mutate(undefined, {
      onSuccess: () => {
        onClose();
        onRemoved?.();
      },
      onError: (cause) => {
        const message = formatError(cause);
        if (message) setError(message);
      },
    });
  }

  return (
    <ConfirmSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("manageTokenTitle", { symbol: token.symbol })}
      description={t("removeTokenDescription")}
      cancelLabel={t("common:cancel")}
      confirmLabel={t("removeToken")}
      confirmVariant="destructive"
      pending={removing.isPending}
      error={error}
      onConfirm={removeToken}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        onRestoreFocus();
      }}
    >
      <div className="flex min-h-14 items-center gap-3 rounded-xl bg-secondary px-3 py-2">
        <AssetAvatar name={name} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold wrap-anywhere">{name}</p>
          <p className="text-xs text-muted-foreground wrap-anywhere">
            {token.symbol} · {getNetworkLabel(network)}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-xl bg-secondary p-3">
        <p className="text-xs text-muted-foreground">{t("tokenContractAddress")}</p>
        <div className="flex min-h-8 items-center gap-2">
          <div dir="ltr" className="min-w-0 flex-1">
            <GroupedAddress address={token.displayAddress} />
          </div>
          <CopyButton
            value={token.displayAddress}
            label={t("copyTokenContract")}
            copiedLabel={t("tokenContractCopied")}
            failedLabel={t("common:copyAddressFailed")}
          />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("tokenDecimalsDetails", { decimals: token.decimals })}
        </p>
      </div>
    </ConfirmSheet>
  );
}
