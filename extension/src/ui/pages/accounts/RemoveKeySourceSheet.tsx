import { type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ListCard, ListRow } from "@/ui/components/ListCard";
import { SheetHeader } from "@/ui/components/SheetHeader";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Sheet, SheetContent, SheetDescription, SheetTrigger } from "@/ui/components/ui/sheet";
import { Toaster } from "@/ui/components/ui/sonner";

export function RemoveKeySourceSheet({
  label,
  title,
  description,
  backupLabel,
  canRemove,
  isPending,
  leadingAction,
  onConfirm,
}: {
  label: string;
  title: string;
  description: string | undefined;
  backupLabel: string;
  canRemove: boolean | undefined;
  isPending: boolean;
  leadingAction?: ReactNode;
  onConfirm(): void;
}) {
  const { t } = useTranslation("wallet");
  const [open, setOpen] = useState(false);
  const [backedUp, setBackedUp] = useState(false);
  const helpId = useId();
  const checkboxId = useId();

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          if (isPending) return;
          toast.dismiss();
          if (nextOpen) setBackedUp(false);
          setOpen(nextOpen);
        }}
      >
        <ListCard>
          {leadingAction}
          <SheetTrigger asChild>
            <ListRow
              type="button"
              destructive
              disabled={canRemove !== true || isPending}
              aria-describedby={canRemove === false ? helpId : undefined}
            >
              {label}
            </ListRow>
          </SheetTrigger>
        </ListCard>
        <SheetContent className="gap-4" aria-busy={isPending}>
          <SheetHeader title={title} closeDisabled={isPending} />
          <SheetDescription className="px-1 leading-relaxed wrap-anywhere">{description}</SheetDescription>
          {canRemove === false && (
            <p id={helpId} className="px-1 text-xs leading-relaxed text-muted-foreground" aria-live="polite">
              {t("lastAccountRemoval")}
            </p>
          )}
          <label
            htmlFor={checkboxId}
            className="flex cursor-pointer items-start gap-2.5 px-1 text-sm font-medium wrap-anywhere"
          >
            <Checkbox
              id={checkboxId}
              checked={backedUp}
              disabled={isPending}
              onCheckedChange={(checked) => setBackedUp(checked === true)}
              className="mt-0.5"
            />
            <span>{backupLabel}</span>
          </label>
          <Button
            type="button"
            variant="destructive"
            className="w-full"
            disabled={!backedUp || canRemove !== true || isPending}
            loading={isPending}
            onClick={onConfirm}
          >
            {label}
          </Button>
          <div className="absolute">
            <Toaster id="key-source-removal" position="top-center" />
          </div>
        </SheetContent>
      </Sheet>
      {canRemove === false && !open && (
        <p id={helpId} className="px-1.5 text-xs leading-relaxed text-muted-foreground">
          {t("lastAccountRemoval")}
        </p>
      )}
    </>
  );
}
