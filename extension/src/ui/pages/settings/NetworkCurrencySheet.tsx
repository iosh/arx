import type { CustomNetworkUpdate, Network } from "@arx/core/wallet";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { NetworkFormInput } from "@/ui/components/networks/NetworkFormInput";
import { Callout } from "@/ui/layout/Callout";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { refreshNetworks } from "@/ui/wallet/networks/networkQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function NetworkCurrencySheet({
  open,
  onOpenChange,
  network,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  network: Network;
}>) {
  const { client: wallet } = useWallet();
  const queryClient = useQueryClient();
  const formatError = useWalletErrorMessage();
  const [error, setError] = useState<string | null>(null);

  const saving = useWalletMutation({
    mutationFn: async (nativeCurrency: NonNullable<CustomNetworkUpdate["changes"]["nativeCurrency"]>) => {
      await wallet.networks.updateCustom({ chainRef: network.chainRef, changes: { nativeCurrency } });
      await refreshNetworks(queryClient);
    },
    gcTime: 0,
  });

  function handleOpenChange(nextOpen: boolean) {
    if (saving.isPending) return;
    setError(null);
    onOpenChange(nextOpen);
  }

  function handleSave(nativeCurrency: NonNullable<CustomNetworkUpdate["changes"]["nativeCurrency"]>) {
    setError(null);
    saving.mutate(nativeCurrency, {
      onSuccess: () => handleOpenChange(false),
      onError: (cause) => {
        const message = formatError(cause);
        if (message) setError(message);
      },
    });
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      {open && (
        <NetworkCurrencyForm
          network={network}
          pending={saving.isPending}
          error={error}
          onClearError={() => setError(null)}
          onClose={() => handleOpenChange(false)}
          onSave={handleSave}
        />
      )}
    </Sheet>
  );
}

function NetworkCurrencyForm({
  network,
  pending,
  error,
  onClearError,
  onClose,
  onSave,
}: Readonly<{
  network: Network;
  pending: boolean;
  error: string | null;
  onClearError: () => void;
  onClose: () => void;
  onSave: (nativeCurrency: NonNullable<CustomNetworkUpdate["changes"]["nativeCurrency"]>) => void;
}>) {
  const { t } = useTranslation(["networks", "common"]);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, dirtyFields, isValid },
  } = useForm({
    defaultValues: { symbol: network.nativeCurrency.symbol, decimals: String(network.nativeCurrency.decimals) },
    mode: "onChange",
  });

  return (
    <SheetContent
      className="gap-4"
      aria-describedby={undefined}
      aria-busy={pending || undefined}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        setFocus("symbol", { shouldSelect: true });
      }}
    >
      <SheetHeader title={t("networkCurrency")} closeDisabled={pending} />

      <form
        noValidate
        className="flex flex-col gap-3"
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
        }}
        onSubmit={handleSubmit((values) => {
          const symbol = values.symbol.trim();
          const decimals = Number(values.decimals);
          const symbolChanged = dirtyFields.symbol && symbol !== network.nativeCurrency.symbol;
          const decimalsChanged = dirtyFields.decimals && decimals !== network.nativeCurrency.decimals;
          if (!symbolChanged && !decimalsChanged) {
            onClose();
            return;
          }
          onSave({ ...(symbolChanged ? { symbol } : {}), ...(decimalsChanged ? { decimals } : {}) });
        })}
      >
        <div className="grid grid-cols-2 gap-3">
          <NetworkFormInput
            {...register("symbol", {
              validate: (value) => value.trim().length > 0 || t("currencySymbolRequired"),
              onChange: onClearError,
            })}
            label={t("nativeCurrencySymbol")}
            error={errors.symbol?.message}
            dir="ltr"
            spellCheck={false}
            readOnly={pending}
            className="text-sm"
          />
          <NetworkFormInput
            {...register("decimals", {
              validate: (value) =>
                (value.trim() !== "" && Number.isSafeInteger(Number(value)) && Number(value) >= 0) ||
                t("currencyDecimalsInvalid"),
              onChange: onClearError,
            })}
            label={t("currencyDecimals")}
            error={errors.decimals?.message}
            type="number"
            min={0}
            step={1}
            dir="ltr"
            readOnly={pending}
            className="text-sm tabular-nums"
          />
        </div>

        {error && <Callout tone="destructive">{error}</Callout>}

        <Button type="submit" className="w-full" disabled={!isValid || pending} loading={pending}>
          {t("common:saveName")}
        </Button>
      </form>
    </SheetContent>
  );
}
