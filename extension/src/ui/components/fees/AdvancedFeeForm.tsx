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

const getExtraFeeReserve = (feeQuote: Eip155FeeQuote): bigint => {
  const maxPrice =
    feeQuote.feeMarket === "eip1559" ? BigInt(feeQuote.selected.maxFeePerGas) : BigInt(feeQuote.selected.gasPrice);
  const executionReserve = BigInt(feeQuote.selected.gasLimit) * maxPrice;
  const totalReserve = BigInt(feeQuote.selected.feeReserve);
  return totalReserve > executionReserve ? totalReserve - executionReserve : 0n;
};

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
  if (feeQuote) {
    const extraFeeReserve = getExtraFeeReserve(feeQuote);
    if (feeQuote.feeMarket === "eip1559") {
      const recommended =
        feeQuote.options.find((option) => option.level === feeQuote.recommendedLevel) ?? feeQuote.options[0];
      return (
        <Eip1559FeeForm
          initialMaxFee={formatGwei(feeQuote.selected.maxFeePerGas)}
          initialPriorityFee={formatGwei(feeQuote.selected.maxPriorityFeePerGas)}
          initialGasLimit={feeQuote.selected.gasLimit}
          baseFeePerGas={feeQuote.baseFeePerGas}
          suggestedPriorityFee={recommended?.maxPriorityFeePerGas}
          estimatedGasLimit={hideEstimatedGas ? undefined : feeQuote.estimatedGasLimit}
          extraFeeReserve={extraFeeReserve}
          symbol={symbol}
          decimals={decimals}
          onBack={onBack}
          onApply={onApply}
        />
      );
    }

    const recommended =
      feeQuote.options.find((option) => option.level === feeQuote.recommendedLevel) ?? feeQuote.options[0];
    return (
      <LegacyFeeForm
        initialGasPrice={formatGwei(feeQuote.selected.gasPrice)}
        initialGasLimit={feeQuote.selected.gasLimit}
        suggestedGasPrice={recommended?.gasPrice}
        estimatedGasLimit={hideEstimatedGas ? undefined : feeQuote.estimatedGasLimit}
        extraFeeReserve={extraFeeReserve}
        symbol={symbol}
        decimals={decimals}
        onBack={onBack}
        onApply={onApply}
      />
    );
  }

  if (!feeMarket) return null;

  if (feeMarket.feeMarket === "eip1559") {
    return (
      <Eip1559FeeForm
        initialMaxFee={formatGwei(feeMarket.maxFeePerGas)}
        initialPriorityFee={formatGwei(feeMarket.maxPriorityFeePerGas)}
        initialGasLimit=""
        baseFeePerGas={feeMarket.baseFeePerGas}
        suggestedPriorityFee={feeMarket.maxPriorityFeePerGas}
        extraFeeReserve={0n}
        symbol={symbol}
        decimals={decimals}
        onBack={onBack}
        onApply={onApply}
      />
    );
  }

  return (
    <LegacyFeeForm
      initialGasPrice={formatGwei(feeMarket.gasPrice)}
      initialGasLimit=""
      suggestedGasPrice={feeMarket.gasPrice}
      extraFeeReserve={0n}
      symbol={symbol}
      decimals={decimals}
      onBack={onBack}
      onApply={onApply}
    />
  );
}

function Eip1559FeeForm({
  initialMaxFee,
  initialPriorityFee,
  initialGasLimit,
  baseFeePerGas,
  suggestedPriorityFee,
  estimatedGasLimit,
  extraFeeReserve,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  initialMaxFee: string;
  initialPriorityFee: string;
  initialGasLimit: string;
  baseFeePerGas: string;
  suggestedPriorityFee?: string;
  estimatedGasLimit?: string;
  extraFeeReserve: bigint;
  symbol: string;
  decimals: number;
  onBack?: () => void;
  onApply(fee: Extract<Eip155FeeInput, { type: "custom"; feeMarket: "eip1559" }>): void;
}>) {
  const { t, i18n } = useTranslation(["transactions", "common"]);
  const {
    control,
    watch,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm({
    defaultValues: {
      maxFee: initialMaxFee,
      priorityFee: initialPriorityFee,
      gasLimit: initialGasLimit,
    },
    mode: "onChange",
  });

  const [maxFeeValue, gasLimitValue] = watch(["maxFee", "gasLimit"]);
  const maxFeeWei = parseGwei(maxFeeValue);
  const gasLimit = parseGasLimit(gasLimitValue);
  const maxFeeTotal =
    maxFeeWei !== null && gasLimit !== null ? (gasLimit * maxFeeWei + extraFeeReserve).toString() : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={handleSubmit((values) => {
        const nextMaxFee = parseGwei(values.maxFee);
        const nextPriority = parseGwei(values.priorityFee);
        const nextGasLimit = parseGasLimit(values.gasLimit);
        if (nextMaxFee === null || nextPriority === null || nextGasLimit === null) return;

        onApply({
          type: "custom",
          feeMarket: "eip1559",
          maxFeePerGas: nextMaxFee.toString(),
          maxPriorityFeePerGas: nextPriority.toString(),
          gasLimit: nextGasLimit.toString(),
        });
      })}
    >
      <SheetHeader title={t("advancedFeeSettings")} onBack={onBack} />

      <Controller
        control={control}
        name="maxFee"
        rules={{
          deps: ["priorityFee"],
          validate: (value) => parseGwei(value) !== null || t("feeInputInvalid"),
        }}
        render={({ field }) => (
          <FeeField
            {...field}
            id="send-max-fee"
            label="Max Fee"
            reference={t("baseFeeReference", { value: formatGwei(baseFeePerGas) })}
            unit="Gwei"
            maxDecimals={GWEI_DECIMALS}
            description={t("maxFeeDescription")}
            error={errors.maxFee?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="priorityFee"
        rules={{
          validate: (value, allValues) => {
            const priority = parseGwei(value);
            if (priority === null) return t("feeInputInvalid");
            const maxFee = parseGwei(allValues.maxFee);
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
              suggestedPriorityFee ? t("suggestedFeeReference", { value: formatGwei(suggestedPriorityFee) }) : undefined
            }
            unit="Gwei"
            maxDecimals={GWEI_DECIMALS}
            description={t("priorityFeeDescription")}
            error={errors.priorityFee?.message}
          />
        )}
      />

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
              estimatedGasLimit
                ? t("estimatedGasReference", { value: formatIntegerGrouping(estimatedGasLimit, i18n.language) })
                : undefined
            }
            maxDecimals={0}
            description={t("gasLimitDescription")}
            error={errors.gasLimit?.message}
          />
        )}
      />

      <FormFooter maxFeeTotal={maxFeeTotal} symbol={symbol} decimals={decimals} disabled={!isValid} />
    </form>
  );
}

function LegacyFeeForm({
  initialGasPrice,
  initialGasLimit,
  suggestedGasPrice,
  estimatedGasLimit,
  extraFeeReserve,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  initialGasPrice: string;
  initialGasLimit: string;
  suggestedGasPrice?: string;
  estimatedGasLimit?: string;
  extraFeeReserve: bigint;
  symbol: string;
  decimals: number;
  onBack?: () => void;
  onApply(fee: Extract<Eip155FeeInput, { type: "custom"; feeMarket: "legacy" }>): void;
}>) {
  const { t, i18n } = useTranslation(["transactions", "common"]);
  const {
    control,
    watch,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm({
    defaultValues: {
      gasPrice: initialGasPrice,
      gasLimit: initialGasLimit,
    },
    mode: "onChange",
  });

  const [gasPriceValue, gasLimitValue] = watch(["gasPrice", "gasLimit"]);
  const gasPriceWei = parseGwei(gasPriceValue);
  const gasLimit = parseGasLimit(gasLimitValue);
  const maxFeeTotal =
    gasPriceWei !== null && gasLimit !== null ? (gasLimit * gasPriceWei + extraFeeReserve).toString() : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={handleSubmit((values) => {
        const nextGasPrice = parseGwei(values.gasPrice);
        const nextGasLimit = parseGasLimit(values.gasLimit);
        if (nextGasPrice === null || nextGasLimit === null) return;

        onApply({
          type: "custom",
          feeMarket: "legacy",
          gasPrice: nextGasPrice.toString(),
          gasLimit: nextGasLimit.toString(),
        });
      })}
    >
      <SheetHeader title={t("advancedFeeSettings")} onBack={onBack} />

      <Controller
        control={control}
        name="gasPrice"
        rules={{
          validate: (value) => parseGwei(value) !== null || t("feeInputInvalid"),
        }}
        render={({ field }) => (
          <FeeField
            {...field}
            id="send-gas-price"
            label="Gas Price"
            reference={
              suggestedGasPrice ? t("suggestedFeeReference", { value: formatGwei(suggestedGasPrice) }) : undefined
            }
            unit="Gwei"
            maxDecimals={GWEI_DECIMALS}
            description={t("gasPriceDescription")}
            error={errors.gasPrice?.message}
          />
        )}
      />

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
              estimatedGasLimit
                ? t("estimatedGasReference", { value: formatIntegerGrouping(estimatedGasLimit, i18n.language) })
                : undefined
            }
            maxDecimals={0}
            description={t("gasLimitDescription")}
            error={errors.gasLimit?.message}
          />
        )}
      />

      <FormFooter maxFeeTotal={maxFeeTotal} symbol={symbol} decimals={decimals} disabled={!isValid} />
    </form>
  );
}

function FormFooter({
  maxFeeTotal,
  symbol,
  decimals,
  disabled,
}: Readonly<{
  maxFeeTotal: string | null;
  symbol: string;
  decimals: number;
  disabled: boolean;
}>) {
  const { t } = useTranslation(["transactions", "common"]);

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
        <span className="text-muted-foreground">{t("maxNetworkFee")}</span>
        <span dir="ltr" className="font-semibold">
          {maxFeeTotal !== null ? `${formatBaseUnits(maxFeeTotal, decimals)} ${symbol}` : "—"}
        </span>
      </div>

      <Button type="submit" className="h-11 w-full" disabled={disabled}>
        {t("apply", { ns: "common" })}
      </Button>
    </>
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
        {reference && <span className="text-xs text-muted-foreground">{reference}</span>}
      </div>

      <InputGroup className="h-11 rounded-xl bg-background">
        <InputGroupInput
          id={id}
          type="text"
          dir="ltr"
          inputMode={maxDecimals === 0 ? "numeric" : "decimal"}
          aria-invalid={error ? true : undefined}
          className="text-sm font-medium"
          {...inputProps}
          onChange={(event) => {
            if (isDecimalInput(event.target.value, maxDecimals)) onChange?.(event);
          }}
        />
        {unit && (
          <InputGroupAddon align="inline-end" className="text-xs font-medium text-muted-foreground">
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
