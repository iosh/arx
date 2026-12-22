import { Link } from "@tanstack/react-router";
import { Plus, RefreshCw, X } from "lucide-react";
import { useId } from "react";
import { Controller, useFieldArray } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { NetworkFormInput } from "@/ui/components/networks/NetworkFormInput";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { Checkbox } from "@/ui/primitives/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";
import { Spinner } from "@/ui/primitives/spinner";
import { isHttpUrl } from "@/ui/utils/url";
import { useAddEvmNetworkForm } from "./useAddEvmNetworkForm";

export function AddEvmNetworkPage() {
  const { t } = useTranslation("networks");
  const id = useId();
  const formId = `${id}-form`;
  const testnetId = `${id}-testnet`;
  const network = useAddEvmNetworkForm();
  const { form, pending } = network;
  const { fields: rpcFields, append, remove } = useFieldArray({ control: form.control, name: "nodes" });
  const { errors } = form.formState;

  return (
    <PageLayout
      title={t("addNetwork")}
      header={<PageHeader title={t("addNetwork")} />}
      footer={
        <Button
          type="submit"
          form={formId}
          disabled={network.metadataReadOnly}
          loading={network.saving}
          className="w-full"
        >
          {t("addNetwork")}
        </Button>
      }
    >
      <form id={formId} noValidate aria-busy={pending} className="flex flex-col gap-4" onSubmit={network.submit}>
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="sr-only">{t("rpcNodes")}</legend>
          {rpcFields.map((field, index) => {
            const inputId = `${id}-${field.id}`;
            const name = `nodes.${index}.url` as const;
            const input = form.register(name, {
              validate: (value) =>
                !value.trim() ? t("rpcUrlRequired") : isHttpUrl(value.trim()) || t("rpcUrlInvalid"),
              onChange: () => form.clearErrors(name),
            });
            const error = errors.nodes?.[index]?.url;
            return (
              <Field key={field.id} className="gap-1.5">
                <FieldLabel htmlFor={inputId} className="px-1 text-xs text-muted-foreground">
                  {t("rpcUrlLabel", { number: index + 1 })}
                </FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    {...input}
                    id={inputId}
                    type="url"
                    dir="ltr"
                    placeholder="https://"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    readOnly={pending}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${inputId}-error` : undefined}
                  />
                  <InputGroupAddon align="inline-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="text-muted-foreground"
                      disabled={pending || rpcFields.length === 1}
                      aria-label={t("removeRpcNode", { number: index + 1 })}
                      onClick={() => remove(index)}
                    >
                      <X aria-hidden="true" className="size-4" />
                    </Button>
                  </InputGroupAddon>
                </InputGroup>
                {error && (
                  <FieldDescription
                    id={`${inputId}-error`}
                    aria-live="polite"
                    className="px-1 text-destructive-foreground"
                  >
                    {error.message}
                  </FieldDescription>
                )}
              </Field>
            );
          })}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="self-start"
            disabled={pending}
            onClick={() => append({ url: "" })}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t("addRpcNode")}
          </Button>
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("rpcNodeOrder")}</p>
        </fieldset>

        <Field className="gap-1.5">
          <FieldLabel htmlFor={`${id}-chainId`} className="px-1 text-xs text-muted-foreground">
            Chain ID
          </FieldLabel>
          <InputGroup
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) network.confirmChainId();
            }}
          >
            <Controller
              control={form.control}
              name="chainId"
              rules={{ validate: network.validateChainId }}
              render={({ field }) => (
                <InputGroupInput
                  {...field}
                  onChange={(event) => {
                    form.clearErrors("chainId");
                    field.onChange(event.currentTarget.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
                  }}
                  id={`${id}-chainId`}
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  className="tabular-nums"
                  readOnly={pending}
                  aria-invalid={Boolean(errors.chainId)}
                  aria-describedby={`${id}-chainId-help`}
                />
              )}
            />
            <InputGroupAddon align="inline-end">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                title={t("readChainIdFromRpc")}
                aria-label={t("readChainIdFromRpc")}
                disabled={pending}
                onClick={network.readFromFirstRpc}
              >
                {network.loading ? (
                  <Spinner aria-label={t("loadingNetworkMetadata")} />
                ) : (
                  <RefreshCw aria-hidden="true" className="size-4" />
                )}
              </Button>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription
            id={`${id}-chainId-help`}
            aria-live="polite"
            className={`px-1 ${errors.chainId ? "text-destructive-foreground" : ""}`}
          >
            {errors.chainId?.message ?? t("chainIdHint")}
          </FieldDescription>
          {network.existingNetwork && !pending && (
            <Link
              to="/wallet/settings/networks/$chainRef"
              params={{ chainRef: network.existingNetwork.chainRef }}
              className="px-1 text-xs text-brand underline-offset-4 hover:underline"
            >
              {t("manageExistingNetwork", { networkName: network.existingNetwork.name })}
            </Link>
          )}
        </Field>

        <NetworkFormInput
          {...form.register("name", {
            validate: (value) => value.trim().length > 0 || t("networkNameRequired"),
          })}
          label={t("networkName")}
          error={errors.name?.message}
          readOnly={network.metadataReadOnly}
          description={network.metadataMessage}
        />

        <div className="grid grid-cols-2 gap-3">
          <NetworkFormInput
            {...form.register("symbol", {
              validate: (value) => value.trim().length > 0 || t("currencySymbolRequired"),
            })}
            label={t("nativeCurrencySymbol")}
            error={errors.symbol?.message}
            dir="ltr"
            readOnly={network.metadataReadOnly}
            spellCheck={false}
          />
          <NetworkFormInput
            {...form.register("decimals", {
              validate: (value) =>
                (value.trim() !== "" && Number.isSafeInteger(Number(value)) && Number(value) >= 0) ||
                t("currencyDecimalsInvalid"),
            })}
            label={t("currencyDecimals")}
            error={errors.decimals?.message}
            type="number"
            min={0}
            step={1}
            dir="ltr"
            className="tabular-nums"
            readOnly={network.metadataReadOnly}
          />
        </div>

        <NetworkFormInput
          {...form.register("explorer", {
            validate: (value) => !value.trim() || isHttpUrl(value.trim()) || t("rpcUrlInvalid"),
          })}
          label={t("optionalBlockExplorer")}
          error={errors.explorer?.message}
          type="url"
          dir="ltr"
          placeholder="https://"
          readOnly={network.metadataReadOnly}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />

        <Controller
          control={form.control}
          name="isTestnet"
          render={({ field }) => (
            <label
              htmlFor={testnetId}
              className="flex min-h-10 cursor-pointer items-center gap-2.5 px-1 text-sm font-medium"
            >
              <Checkbox
                id={testnetId}
                checked={field.value}
                disabled={network.metadataReadOnly}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
              <span>{t("testNetwork")}</span>
            </label>
          )}
        />

        <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("rpcPrivacyNotice")}</p>
      </form>
    </PageLayout>
  );
}
