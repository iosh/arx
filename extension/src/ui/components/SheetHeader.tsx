import { ArrowLeft, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/ui/components/ui/button";
import { SheetClose, SheetTitle } from "@/ui/components/ui/sheet";

export function SheetHeader({
  title,
  onBack,
  closeDisabled = false,
}: Readonly<{
  title: string;
  onBack?: () => void;
  closeDisabled?: boolean;
}>) {
  const { t } = useTranslation("common");

  return (
    <>
      <div aria-hidden="true" className="mx-auto h-1 w-9 shrink-0 rounded-full bg-border" />
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="size-7 shrink-0 rounded-full text-muted-foreground"
              aria-label={t("back")}
              onClick={onBack}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
            </Button>
          )}
          <SheetTitle className="truncate text-base font-semibold">{title}</SheetTitle>
        </div>

        <SheetClose asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-7 shrink-0 rounded-full text-muted-foreground"
            disabled={closeDisabled}
            aria-label={t("close")}
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </SheetClose>
      </div>
    </>
  );
}
