import type { Eip155TransferFeeInput, Eip155TransferFeeQuote } from "@arx/core/wallet";
import { ArrowLeft, X } from "lucide-react";
import { Value } from "ox";
import type { InputHTMLAttributes } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Button } from "@/ui/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/components/ui/input-group";
import { SheetClose, SheetTitle } from "@/ui/components/ui/sheet";
import { formatBaseUnits, formatIntegerGrouping } from "@/ui/utils/units";

const UNSIGNED_DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

const formatGwei = (wei: string) => Value.formatGwei(BigInt(wei));
const parseGweiToWei = (raw: string) => {
  const trimmed = raw.trim();
  if (!UNSIGNED_DECIMAL.test(trimmed)) return null;
  if ((trimmed.split(".")[1]?.length ?? 0) > 9) return null;
  return Value.fromGwei(trimmed).toString();
};
const parseGasLimit = (raw: string) => {
  const trimmed = raw.trim();
  return POSITIVE_INTEGER.test(trimmed) ? trimmed : null;
};

export function AdvancedFeeForm({
  feeQuote,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  feeQuote: Eip155TransferFeeQuote;
  symbol: string;
  decimals: number;
  onBack(): void;
  onApply(fee: Extract<Eip155TransferFeeInput, { type: "custom" }>): void;
}>) {
  if (feeQuote.feeMarket === "eip1559") {
    return <Eip1559FeeForm feeQuote={feeQuote} symbol={symbol} decimals={decimals} onBack={onBack} onApply={onApply} />;
  }

  return <LegacyFeeForm feeQuote={feeQuote} symbol={symbol} decimals={decimals} onBack={onBack} onApply={onApply} />;
}

function Eip1559FeeForm({
  feeQuote,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  feeQuote: Extract<Eip155TransferFeeQuote, { feeMarket: "eip1559" }>;
  symbol: string;
  decimals: number;
  onBack(): void;
  onApply(fee: Extract<Eip155TransferFeeInput, { type: "custom"; feeMarket: "eip1559" }>): void;
}>) {
  const { t, i18n } = useTranslation(["wallet", "common"]);
  const recommended =
    feeQuote.options.find((option) => option.level === feeQuote.recommendedLevel) ?? feeQuote.options[0];

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm({
    defaultValues: {
      maxFee: formatGwei(feeQuote.selected.maxFeePerGas),
      priorityFee: formatGwei(feeQuote.selected.maxPriorityFeePerGas),
      gasLimit: feeQuote.selected.gasLimit,
    },
    mode: "onChange",
  });

  const [maxFeeValue, gasLimitValue] = watch(["maxFee", "gasLimit"]);
  const maxFeeWei = parseGweiToWei(maxFeeValue);
  const gasLimit = parseGasLimit(gasLimitValue);
  const maxFeeTotal =
    maxFeeWei !== null && gasLimit !== null ? (BigInt(gasLimit) * BigInt(maxFeeWei)).toString() : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={handleSubmit((values) => {
        const nextMaxFee = parseGweiToWei(values.maxFee);
        const nextPriority = parseGweiToWei(values.priorityFee);
        const nextGasLimit = parseGasLimit(values.gasLimit);
        if (nextMaxFee === null || nextPriority === null || nextGasLimit === null) return;

        onApply({
          type: "custom",
          feeMarket: "eip1559",
          maxFeePerGas: nextMaxFee,
          maxPriorityFeePerGas: nextPriority,
          gasLimit: nextGasLimit,
        });
      })}
    >
      <FormHeader onBack={onBack} />

      <FeeField
        id="send-max-fee"
        label="Max Fee"
        reference={t("baseFeeReference", { value: formatGwei(feeQuote.baseFeePerGas) })}
        unit="Gwei"
        inputMode="decimal"
        description={t("maxFeeDescription")}
        error={errors.maxFee?.message}
        {...register("maxFee", {
          deps: ["priorityFee"],
          validate: (value) => parseGweiToWei(value) !== null || t("feeInputInvalid"),
        })}
      />

      <FeeField
        id="send-priority-fee"
        label="Priority Fee"
        reference={
          recommended ? t("suggestedFeeReference", { value: formatGwei(recommended.maxPriorityFeePerGas) }) : undefined
        }
        unit="Gwei"
        inputMode="decimal"
        description={t("priorityFeeDescription")}
        error={errors.priorityFee?.message}
        {...register("priorityFee", {
          validate: (value, allValues) => {
            const priority = parseGweiToWei(value);
            if (priority === null) return t("feeInputInvalid");
            const maxFee = parseGweiToWei(allValues.maxFee);
            if (maxFee !== null && BigInt(priority) > BigInt(maxFee)) return t("priorityFeeExceedsMaxFee");
            return true;
          },
        })}
      />

      <FeeField
        id="send-gas-limit"
        label="Gas Limit"
        reference={t("estimatedGasReference", {
          value: formatIntegerGrouping(feeQuote.estimatedGasLimit, i18n.language),
        })}
        inputMode="numeric"
        description={t("gasLimitDescription")}
        error={errors.gasLimit?.message}
        {...register("gasLimit", {
          validate: (value) => parseGasLimit(value) !== null || t("gasLimitInvalid"),
        })}
      />

      <FormFooter maxFeeTotal={maxFeeTotal} symbol={symbol} decimals={decimals} disabled={!isValid} />
    </form>
  );
}

function LegacyFeeForm({
  feeQuote,
  symbol,
  decimals,
  onBack,
  onApply,
}: Readonly<{
  feeQuote: Extract<Eip155TransferFeeQuote, { feeMarket: "legacy" }>;
  symbol: string;
  decimals: number;
  onBack(): void;
  onApply(fee: Extract<Eip155TransferFeeInput, { type: "custom"; feeMarket: "legacy" }>): void;
}>) {
  const { t, i18n } = useTranslation(["wallet", "common"]);
  const recommended =
    feeQuote.options.find((option) => option.level === feeQuote.recommendedLevel) ?? feeQuote.options[0];

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm({
    defaultValues: {
      gasPrice: formatGwei(feeQuote.selected.gasPrice),
      gasLimit: feeQuote.selected.gasLimit,
    },
    mode: "onChange",
  });

  const [gasPriceValue, gasLimitValue] = watch(["gasPrice", "gasLimit"]);
  const gasPriceWei = parseGweiToWei(gasPriceValue);
  const gasLimit = parseGasLimit(gasLimitValue);
  const maxFeeTotal =
    gasPriceWei !== null && gasLimit !== null ? (BigInt(gasLimit) * BigInt(gasPriceWei)).toString() : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={handleSubmit((values) => {
        const nextGasPrice = parseGweiToWei(values.gasPrice);
        const nextGasLimit = parseGasLimit(values.gasLimit);
        if (nextGasPrice === null || nextGasLimit === null) return;

        onApply({
          type: "custom",
          feeMarket: "legacy",
          gasPrice: nextGasPrice,
          gasLimit: nextGasLimit,
        });
      })}
    >
      <FormHeader onBack={onBack} />

      <FeeField
        id="send-gas-price"
        label="Gas Price"
        reference={recommended ? t("suggestedFeeReference", { value: formatGwei(recommended.gasPrice) }) : undefined}
        unit="Gwei"
        inputMode="decimal"
        description={t("gasPriceDescription")}
        error={errors.gasPrice?.message}
        {...register("gasPrice", {
          validate: (value) => parseGweiToWei(value) !== null || t("feeInputInvalid"),
        })}
      />

      <FeeField
        id="send-gas-limit"
        label="Gas Limit"
        reference={t("estimatedGasReference", {
          value: formatIntegerGrouping(feeQuote.estimatedGasLimit, i18n.language),
        })}
        inputMode="numeric"
        description={t("gasLimitDescription")}
        error={errors.gasLimit?.message}
        {...register("gasLimit", {
          validate: (value) => parseGasLimit(value) !== null || t("gasLimitInvalid"),
        })}
      />

      <FormFooter maxFeeTotal={maxFeeTotal} symbol={symbol} decimals={decimals} disabled={!isValid} />
    </form>
  );
}

function FormHeader({ onBack }: Readonly<{ onBack(): void }>) {
  const { t } = useTranslation(["wallet", "common"]);

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-7 rounded-full text-muted-foreground"
          aria-label={t("back", { ns: "common" })}
          onClick={onBack}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Button>
        <SheetTitle>{t("advancedFeeSettings")}</SheetTitle>
      </div>

      <SheetClose asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t("close", { ns: "common" })}
          className="size-7 rounded-full text-muted-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </Button>
      </SheetClose>
    </div>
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
  const { t } = useTranslation(["wallet", "common"]);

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
  description,
  error,
  ...inputProps
}: Readonly<
  {
    id: string;
    label: string;
    reference?: string;
    unit?: string;
    description: string;
    error?: string;
  } & InputHTMLAttributes<HTMLInputElement>
>) {
  return (
    <Field className="gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <FieldLabel htmlFor={id} className="text-xs font-semibold">
          {label}
        </FieldLabel>
        {reference && <span className="text-muted-foreground">{reference}</span>}
      </div>

      <InputGroup className="h-10 rounded-xl bg-background">
        <InputGroupInput
          id={id}
          type="text"
          dir="ltr"
          aria-invalid={error ? "true" : undefined}
          className="font-mono text-sm"
          {...inputProps}
        />
        {unit && <InputGroupAddon align="inline-end">{unit}</InputGroupAddon>}
      </InputGroup>

      {error ? (
        <p role="alert" className="text-xs text-destructive-foreground">
          {error}
        </p>
      ) : (
        <FieldDescription className="text-xs leading-4">{description}</FieldDescription>
      )}
    </Field>
  );
}
