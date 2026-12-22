import type { Eip155FeeInput, Eip155FeeQuote, Eip155SuggestedFeeMarket } from "@arx/core/wallet";
import { Value } from "ox";
import type { InputHTMLAttributes } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";
import { formatBaseUnits, formatIntegerGrouping, isDecimalInput, parseDecimal } from "@/ui/utils/units";

const POSITIVE_INTEGER = /^[1-9]\d*$/;
const GWEI_DECIMALS = 9;

const formatGwei = (wei: string) => Value.formatGwei(BigInt(wei));
const parseGwei = (raw: string) => parseDecimal(raw, GWEI_DECIMALS);
const parseGasLimit = (raw: string) => {
  const trimmed = raw.trim();
  return POSITIVE_INTEGER.test(trimmed) ? BigInt(trimmed) : null;
};

type FeeFormConfig = Readonly<{
  feeMarket: "eip1559" | "legacy";
  initialPrimaryPrice: string;
  initialPriorityFee: string;
  initialGasLimit: string;
  baseFeePerGas?: string;
  suggestedFee?: string;
  estimatedGasLimit?: string;
  extraFeeReserve: bigint;
}>;

function getExtraFeeReserve(feeQuote: Eip155FeeQuote): bigint {
  const maxPrice =
    feeQuote.feeMarket === "eip1559" ? BigInt(feeQuote.selected.maxFeePerGas) : BigInt(feeQuote.selected.gasPrice);
  const executionReserve = BigInt(feeQuote.selected.gasLimit) * maxPrice;
  const totalReserve = BigInt(feeQuote.selected.feeReserve);
  return totalReserve > executionReserve ? totalReserve - executionReserve : 0n;
}

function resolveFeeFormConfig(
  feeQuote: Eip155FeeQuote | undefined,
  feeMarket: Eip155SuggestedFeeMarket | undefined,
  hideEstimatedGas: boolean,
): FeeFormConfig | null {
  if (feeQuote) {
    const extraFeeReserve = getExtraFeeReserve(feeQuote);
    const estimatedGasLimit = hideEstimatedGas ? undefined : feeQuote.estimatedGasLimit;

    if (feeQuote.feeMarket === "eip1559") {
      const recommended =
        feeQuote.options.find((option) => option.level === feeQuote.recommendedLevel) ?? feeQuote.options[0];
      return {
        feeMarket: "eip1559",
        initialPrimaryPrice: formatGwei(feeQuote.selected.maxFeePerGas),
        initialPriorityFee: formatGwei(feeQuote.selected.maxPriorityFeePerGas),
        initialGasLimit: feeQuote.selected.gasLimit,
        baseFeePerGas: feeQuote.baseFeePerGas,
        suggestedFee: recommended?.maxPriorityFeePerGas,
        estimatedGasLimit,
        extraFeeReserve,
      };
    }

    const recommended =
      feeQuote.options.find((option) => option.level === feeQuote.recommendedLevel) ?? feeQuote.options[0];
    return {
      feeMarket: "legacy",
      initialPrimaryPrice: formatGwei(feeQuote.selected.gasPrice),
      initialPriorityFee: "",
      initialGasLimit: feeQuote.selected.gasLimit,
      suggestedFee: recommended?.gasPrice,
      estimatedGasLimit,
      extraFeeReserve,
    };
  }

  if (!feeMarket) return null;

  if (feeMarket.feeMarket === "eip1559") {
    return {
      feeMarket: "eip1559",
      initialPrimaryPrice: formatGwei(feeMarket.maxFeePerGas),
      initialPriorityFee: formatGwei(feeMarket.maxPriorityFeePerGas),
      initialGasLimit: "",
      baseFeePerGas: feeMarket.baseFeePerGas,
      suggestedFee: feeMarket.maxPriorityFeePerGas,
      extraFeeReserve: 0n,
    };
  }

  return {
    feeMarket: "legacy",
    initialPrimaryPrice: formatGwei(feeMarket.gasPrice),
    initialPriorityFee: "",
    initialGasLimit: "",
    suggestedFee: feeMarket.gasPrice,
    extraFeeReserve: 0n,
  };
}

export function AdvancedFeeForm({
  feeQuote,
  feeMarket,
  hideEstimatedGas = false,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  feeQuote?: Eip155FeeQuote;
  feeMarket?: Eip155SuggestedFeeMarket;
  hideEstimatedGas?: boolean;
  symbol: string;
  decimals: number;
  onBack?: () => void;
  onApply(fee: Extract<Eip155FeeInput, { type: "custom" }>): void;
}>) {
  const config = resolveFeeFormConfig(feeQuote, feeMarket, hideEstimatedGas);
  if (!config) return null;

  return (
    <AdvancedFeeFormInner
      key={config.feeMarket}
      config={config}
      symbol={symbol}
      decimals={decimals}
      onBack={onBack}
      onApply={onApply}
    />
  );
}

function AdvancedFeeFormInner({
  config,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  config: FeeFormConfig;
  symbol: string;
  decimals: number;
  onBack?: () => void;
  onApply(fee: Extract<Eip155FeeInput, { type: "custom" }>): void;
}>) {
  const { t, i18n } = useTranslation(["transactions", "common"]);
  const isEip1559 = config.feeMarket === "eip1559";

  const {
    control,
    watch,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm({
    defaultValues: {
      primaryPrice: config.initialPrimaryPrice,
      priorityFee: config.initialPriorityFee,
      gasLimit: config.initialGasLimit,
    },
    mode: "onChange",
  });

  const [primaryPriceValue, gasLimitValue] = watch(["primaryPrice", "gasLimit"]);
  const primaryPriceWei = parseGwei(primaryPriceValue);
  const gasLimit = parseGasLimit(gasLimitValue);
  const maxFeeTotal =
    primaryPriceWei !== null && gasLimit !== null
      ? (gasLimit * primaryPriceWei + config.extraFeeReserve).toString()
      : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={handleSubmit((values) => {
        const nextPrimaryPrice = parseGwei(values.primaryPrice);
        const nextGasLimit = parseGasLimit(values.gasLimit);
        if (nextPrimaryPrice === null || nextGasLimit === null) return;

        if (isEip1559) {
          const nextPriority = parseGwei(values.priorityFee);
          if (nextPriority === null) return;
          onApply({
            type: "custom",
            feeMarket: "eip1559",
            maxFeePerGas: nextPrimaryPrice.toString(),
            maxPriorityFeePerGas: nextPriority.toString(),
            gasLimit: nextGasLimit.toString(),
          });
          return;
        }

        onApply({
          type: "custom",
          feeMarket: "legacy",
          gasPrice: nextPrimaryPrice.toString(),
          gasLimit: nextGasLimit.toString(),
        });
      })}
    >
      <SheetHeader title={t("advancedFeeSettings")} onBack={onBack} />

      <Controller
        control={control}
        name="primaryPrice"
        rules={{
          ...(isEip1559 ? { deps: ["priorityFee"] } : {}),
          validate: (value) => parseGwei(value) !== null || t("feeInputInvalid"),
        }}
        render={({ field }) => (
          <FeeField
            {...field}
            id={isEip1559 ? "send-max-fee" : "send-gas-price"}
            label={isEip1559 ? "Max Fee" : "Gas Price"}
            reference={
              isEip1559
                ? config.baseFeePerGas
                  ? t("baseFeeReference", { value: formatGwei(config.baseFeePerGas) })
                  : undefined
                : config.suggestedFee
                  ? t("suggestedFeeReference", { value: formatGwei(config.suggestedFee) })
                  : undefined
            }
            unit="Gwei"
            maxDecimals={GWEI_DECIMALS}
            description={isEip1559 ? t("maxFeeDescription") : t("gasPriceDescription")}
            error={errors.primaryPrice?.message}
          />
        )}
      />

      {isEip1559 && (
        <Controller
          control={control}
          name="priorityFee"
          rules={{
            validate: (value, allValues) => {
              const priority = parseGwei(value);
              if (priority === null) return t("feeInputInvalid");
              const maxFee = parseGwei(allValues.primaryPrice);
              if (maxFee !== null && priority > maxFee) return t("priorityFeeExceedsMaxFee");
              return true;
            },
          }}
          render={({ field }) => (
            <FeeField
              {...field}
              id="send-priority-fee"
              label="Priority Fee"
              reference={
                config.suggestedFee ? t("suggestedFeeReference", { value: formatGwei(config.suggestedFee) }) : undefined
              }
              unit="Gwei"
              maxDecimals={GWEI_DECIMALS}
              description={t("priorityFeeDescription")}
              error={errors.priorityFee?.message}
            />
          )}
        />
      )}

      <Controller
        control={control}
        name="gasLimit"
        rules={{
          validate: (value) => parseGasLimit(value) !== null || t("gasLimitInvalid"),
        }}
        render={({ field }) => (
          <FeeField
            {...field}
            id="send-gas-limit"
            label="Gas Limit"
            reference={
              config.estimatedGasLimit
                ? t("estimatedGasReference", { value: formatIntegerGrouping(config.estimatedGasLimit, i18n.language) })
                : undefined
            }
            maxDecimals={0}
            description={t("gasLimitDescription")}
            error={errors.gasLimit?.message}
          />
        )}
      />

      <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
        <span className="text-muted-foreground">{t("maxNetworkFee")}</span>
        <span dir="ltr" className="font-semibold tabular-nums">
          {maxFeeTotal !== null ? `${formatBaseUnits(maxFeeTotal, decimals)} ${symbol}` : "—"}
        </span>
      </div>

      <Button type="submit" className="w-full" disabled={!isValid}>
        {t("apply", { ns: "common" })}
      </Button>
    </form>
  );
}

function FeeField({
  id,
  label,
  reference,
  unit,
  maxDecimals,
  description,
  error,
  onChange,
  ...inputProps
}: Readonly<
  {
    id: string;
    label: string;
    reference?: string;
    unit?: string;
    maxDecimals: number;
    description: string;
    error?: string;
  } & Omit<InputHTMLAttributes<HTMLInputElement>, "id">
>) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <div className="flex items-baseline justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {reference && <span className="text-xs tabular-nums text-muted-foreground">{reference}</span>}
      </div>

      <InputGroup className="h-11">
        <InputGroupInput
          id={id}
          type="text"
          dir="ltr"
          inputMode={maxDecimals === 0 ? "numeric" : "decimal"}
          aria-invalid={error ? true : undefined}
          className="text-sm font-medium tabular-nums"
          {...inputProps}
          onChange={(event) => {
            if (isDecimalInput(event.target.value, maxDecimals)) onChange?.(event);
          }}
        />
        {unit && (
          <InputGroupAddon align="inline-end" className="pr-3 text-xs font-medium text-muted-foreground">
            {unit}
          </InputGroupAddon>
        )}
      </InputGroup>

      <FieldDescription
        role={error ? "alert" : undefined}
        className={error ? "text-xs text-destructive-foreground" : "text-xs"}
      >
        {error ?? description}
      </FieldDescription>
    </Field>
  );
}
