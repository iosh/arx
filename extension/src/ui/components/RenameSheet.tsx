import { CircleX } from "lucide-react";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Callout } from "@/ui/layout/Callout";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";
import { Sheet, SheetContent, SheetDescription } from "@/ui/primitives/sheet";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function RenameSheet({
  open,
  onOpenChange,
  label,
  name,
  onRename,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  name: string | undefined;
  onRename: (name: string) => Promise<void>;
}>) {
  const formatError = useWalletErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const saving = useWalletMutation({ mutationFn: onRename, gcTime: 0 });

  function handleOpenChange(nextOpen: boolean) {
    if (saving.isPending) return;
    setError(null);
    onOpenChange(nextOpen);
  }

  function handleSave(nextName: string) {
    setError(null);
    saving.mutate(nextName, {
      onSuccess: () => {
        setError(null);
        onOpenChange(false);
      },
      onError: (cause) => {
        const message = formatError(cause);
        if (message) setError(message);
      },
    });
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      {open && name !== undefined && (
        <RenameForm
          label={label}
          name={name}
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

function RenameForm({
  label,
  name,
  pending,
  error,
  onClearError,
  onSave,
  onClose,
}: Readonly<{
  label: string;
  name: string;
  pending: boolean;
  error: string | null;
  onClearError: () => void;
  onSave: (name: string) => void;
  onClose: () => void;
}>) {
  const { t } = useTranslation("common");
  const errorId = useId();
  const {
    register,
    handleSubmit,
    setFocus,
    setValue,
    formState: { errors, dirtyFields, isValid },
  } = useForm({ defaultValues: { name }, mode: "onChange" });

  function submit({ name: inputName }: { name: string }) {
    const nextName = inputName.trim();
    if (!dirtyFields.name || nextName === name) {
      onClose();
      return;
    }
    onSave(nextName);
  }

  return (
    <SheetContent
      className="gap-4"
      aria-busy={pending || undefined}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        setFocus("name", { shouldSelect: true });
      }}
    >
      <SheetHeader title={label} closeDisabled={pending} />

      <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-3">
        <InputGroup className="h-11">
          <InputGroupInput
            {...register("name", {
              validate: (value) => value.trim().length > 0,
              onChange: onClearError,
            })}
            aria-label={label}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? errorId : undefined}
            autoComplete="off"
            className="px-3.5 font-semibold"
            disabled={pending}
            onKeyDown={(event) => {
              if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
            }}
          />
          <InputGroupAddon align="inline-end">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="rounded-full text-placeholder"
              aria-label={t("clearName")}
              disabled={pending}
              onClick={() => {
                onClearError();
                setValue("name", "", { shouldDirty: true, shouldValidate: true });
                setFocus("name");
              }}
            >
              <CircleX aria-hidden="true" className="size-4" />
            </Button>
          </InputGroupAddon>
        </InputGroup>

        {errors.name && (
          <p id={errorId} className="px-1 text-xs text-destructive-foreground" aria-live="polite">
            {t("nameRequired")}
          </p>
        )}

        <SheetDescription>{t("namePrivacy")}</SheetDescription>

        {error && <Callout tone="destructive">{error}</Callout>}

        <Button type="submit" className="w-full" disabled={!isValid || pending} loading={pending}>
          {t("saveName")}
        </Button>
      </form>
    </SheetContent>
  );
}
