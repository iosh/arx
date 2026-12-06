import type { Network, Token } from "@arx/core/wallet";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, X } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import { AssetAvatar } from "@/ui/components/assets/AssetAvatar";
import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { Button } from "@/ui/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/ui/components/ui/sheet";
import { Toaster } from "@/ui/components/ui/sonner";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { getNamespaceUi } from "@/ui/namespaces";
import { removeTokenCache } from "@/ui/wallet/assets/useTokens";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function TokenRemovalSheet({
  token,
  network,
  onClose,
  onRemoved,
  onRestoreFocus,
}: {
  token: Token;
  network: Network;
  onClose(): void;
  onRemoved?(): void;
  onRestoreFocus(): void;
}) {
  const { t } = useTranslation(["wallet", "common"]);
  const { client: wallet } = useWallet();
  const queryClient = useQueryClient();
  const toasterId = useId();
  const removing = useWalletMutation({
    mutationFn: async () => {
      await wallet.assets.removeToken({ assetId: token.assetId });
      await removeTokenCache(queryClient, token.assetId);
    },
    gcTime: 0,
    toasterId,
  });
  const clipboard = useCopyToClipboard();
  const name = token.name.trim() || token.symbol;
  const { GroupedAddress } = getNamespaceUi(token.namespace);
  const pending = removing.isPending;

  function removeToken() {
    removing.mutate(undefined, {
      onSuccess: () => {
        onClose();
        onRemoved?.();
      },
    });
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <SheetContent
        className="gap-3 bg-background"
        aria-busy={pending}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}
      >
        <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 px-1">
          <SheetTitle className="min-w-0 wrap-anywhere">{t("manageTokenTitle", { symbol: token.symbol })}</SheetTitle>
          <SheetClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-7.5 rounded-full text-muted-foreground"
              aria-label={t("common:close")}
              disabled={pending}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </SheetClose>
        </div>

        <div className="flex min-h-14 shrink-0 items-center gap-3 rounded-2xl bg-card px-5 py-2 text-card-foreground">
          <AssetAvatar name={name} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold wrap-anywhere">{name}</p>
            <p className="text-xs text-muted-foreground wrap-anywhere">
              {token.symbol} · {getNetworkLabel(network)}
            </p>
          </div>
        </div>

        <div className="shrink-0 rounded-2xl bg-card p-3 text-card-foreground">
          <p className="text-xs text-muted-foreground">{t("tokenContractAddress")}</p>
          <div className="my-2 flex min-h-8 items-center gap-2">
            <div dir="ltr" className="min-w-0 flex-1">
              <GroupedAddress address={token.displayAddress} />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("copyTokenContract")}
              title={t(clipboard.copied ? "tokenContractCopied" : "copyTokenContract")}
              disabled={clipboard.isCopying}
              onClick={() => clipboard.copy(token.displayAddress)}
            >
              {clipboard.copied ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Copy aria-hidden="true" className="size-4" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("tokenDecimalsDetails", { decimals: token.decimals })}</p>
          <p role="status" className={clipboard.copyFailed ? "mt-2 text-xs text-destructive-foreground" : "sr-only"}>
            {clipboard.copied ? t("tokenContractCopied") : clipboard.copyFailed ? t("copyAddressFailed") : ""}
          </p>
        </div>

        <SheetDescription className="px-0 font-normal leading-4">{t("removeTokenDescription")}</SheetDescription>

        <div className="flex shrink-0 gap-3">
          <Button type="button" variant="outline" className="h-11 flex-1" disabled={pending} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-11 flex-1"
            disabled={pending}
            loading={pending}
            onClick={removeToken}
          >
            {t("removeToken")}
          </Button>
        </div>

        <div className="absolute">
          <Toaster id={toasterId} position="top-center" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
