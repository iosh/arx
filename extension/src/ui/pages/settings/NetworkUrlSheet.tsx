import {
  NetworkBlockExplorerExistsError,
  NetworkConfigurationChangedError,
  type NetworkUrlUpdate,
} from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { NetworkFormInput } from "@/ui/components/networks/NetworkFormInput";
import { getNetworkRpcError } from "@/ui/components/networks/networkRpcError";
import { Callout } from "@/ui/layout/Callout";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";
import { isHttpUrl } from "@/ui/utils/url";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export type NetworkUrlTarget = Readonly<{ index: number; url: string }>;

export function NetworkUrlSheet({
  title,
  label,
  networkName,
  requiredMessage,
  target,
  onSave,
  loading = false,
  onCloseAutoFocus,
  onClose,
}: Readonly<{
  title: string;
  label: string;
  networkName: string;
  requiredMessage: string;
  target: NetworkUrlTarget | null;
  onSave: (update: NetworkUrlUpdate) => Promise<void>;
  loading?: boolean;
  onCloseAutoFocus: (event: Event) => void;
  onClose: () => void;
}>) {
  const { t } = useTranslation(["networks", "common"]);
  const formatError = useWalletErrorMessage();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const saving = useWalletMutation({
    mutationFn: onSave,
    gcTime: 0,
  });
  const {
    register,
    handleSubmit,
    setFocus,
    setError,
    clearErrors,
    formState: { errors, dirtyFields, isValid },
  } = useForm({ defaultValues: { url: target?.url ?? "" }, mode: "onChange" });

  return (
    <Sheet
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saving.isPending) onClose();
      }}
    >
      <SheetContent
        className="gap-4"
        aria-describedby={undefined}
        aria-busy={saving.isPending || undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          setFocus("url", { shouldSelect: true });
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader title={title} closeDisabled={saving.isPending} />

        <form
          noValidate
          className="flex flex-col gap-3"
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
          }}
          onSubmit={handleSubmit((values) => {
            const url = values.url.trim();
            if (!dirtyFields.url || url === target?.url) {
              onClose();
              return;
            }
            setSubmitError(null);
            saving.mutate(
              target ? { type: "replace", index: target.index, expectedUrl: target.url, url } : { type: "add", url },
              {
                onSuccess: () => onClose(),
                onError: (error) => {
                  const rpcError = getNetworkRpcError(error, networkName, t);
                  const message =
                    rpcError?.message ??
                    (isWalletApiError(error, NetworkConfigurationChangedError)
                      ? t("networkConfigurationChanged")
                      : isWalletApiError(error, NetworkBlockExplorerExistsError)
                        ? t("blockExplorerAlreadyExists")
                        : undefined);
                  if (message) {
                    setError("url", { type: "network", message }, { shouldFocus: true });
                    return;
                  }
                  const fallback = formatError(error);
                  if (fallback) setSubmitError(fallback);
                },
              },
            );
          })}
        >
          <NetworkFormInput
            {...register("url", {
              validate: (value) => {
                const text = value.trim();
                if (!text) return requiredMessage;
                return isHttpUrl(text) || t("rpcUrlInvalid");
              },
              onChange: () => {
                clearErrors("url");
                setSubmitError(null);
              },
            })}
            label={label}
            error={errors.url?.message}
            type="url"
            dir="ltr"
            placeholder="https://"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            readOnly={saving.isPending}
            className="text-sm"
          />

          {submitError && <Callout tone="destructive">{submitError}</Callout>}

          <Button
            type="submit"
            className="w-full"
            disabled={!isValid || saving.isPending}
            loading={loading && saving.isPending}
          >
            {t("common:saveName")}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
