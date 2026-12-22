import { cn } from "cn";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { Callout } from "@/ui/layout/Callout";
import { Button } from "@/ui/primitives/button";
import { Checkbox } from "@/ui/primitives/checkbox";
import { Sheet, SheetContent, SheetDescription } from "@/ui/primitives/sheet";
import { SheetHeader } from "./SheetHeader";

export type ConfirmSheetProps = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  checkboxLabel?: string;
  error?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: "default" | "destructive";
  confirmDisabled?: boolean;
  pending?: boolean;
  contentClassName?: string;
  onConfirm: () => void;
  onCloseAutoFocus?: ComponentProps<typeof SheetContent>["onCloseAutoFocus"];
}>;

export function ConfirmSheet({
  open,
  onOpenChange,
  description,
  pending = false,
  contentClassName,
  onCloseAutoFocus,
  ...bodyProps
}: ConfirmSheetProps) {
  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && pending) return;
    onOpenChange(nextOpen);
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        className={cn("gap-4", contentClassName)}
        aria-busy={pending || undefined}
        {...(description ? {} : { "aria-describedby": undefined })}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <ConfirmSheetBody
          description={description}
          pending={pending}
          onCancel={() => handleOpenChange(false)}
          {...bodyProps}
        />
      </SheetContent>
    </Sheet>
  );
}

function ConfirmSheetBody({
  title,
  description,
  children,
  checkboxLabel,
  error,
  confirmLabel,
  cancelLabel,
  confirmVariant = "default",
  confirmDisabled = false,
  pending,
  onCancel,
  onConfirm,
}: Omit<ConfirmSheetProps, "open" | "onOpenChange" | "contentClassName" | "onCloseAutoFocus"> &
  Readonly<{ pending: boolean; onCancel: () => void }>) {
  const checkboxId = useId();
  const [checked, setChecked] = useState(false);
  const canConfirm = !confirmDisabled && (!checkboxLabel || checked);

  return (
    <>
      <SheetHeader title={title} closeDisabled={pending} />

      {description && <SheetDescription>{description}</SheetDescription>}

      {children}

      {checkboxLabel && (
        <label htmlFor={checkboxId} className="flex cursor-pointer items-start gap-2.5 text-sm font-medium">
          <Checkbox
            id={checkboxId}
            checked={checked}
            disabled={pending}
            onCheckedChange={(next) => setChecked(next === true)}
            className="mt-0.5"
          />
          <span>{checkboxLabel}</span>
        </label>
      )}

      {error && <Callout tone="destructive">{error}</Callout>}

      {cancelLabel ? (
        <div className="flex shrink-0 gap-2.5">
          <Button type="button" variant="secondary" className="flex-1" disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            className="flex-1"
            disabled={!canConfirm}
            loading={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant={confirmVariant}
          className="w-full"
          disabled={!canConfirm}
          loading={pending}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      )}
    </>
  );
}
