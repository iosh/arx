import { useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "./ui/button";

export function PageHeader({
  title,
  showBack = true,
  onBack,
  backLabel,
  icon,
  subtitle,
  subtitleSpace = false,
  action,
}: Readonly<{
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  backLabel?: string;
  icon?: ReactNode;
  subtitle?: string;
  subtitleSpace?: boolean;
  action?: ReactNode;
}>) {
  const router = useRouter();
  const { t } = useTranslation("common");
  const handleBack = onBack ?? (() => router.history.back());

  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 px-1.5">
      {showBack && (
        <Button
          type="button"
          onClick={handleBack}
          aria-label={backLabel ?? t("back")}
          variant="ghost"
          size="icon-sm"
          className="size-7.5 rounded-md text-muted-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4.5" />
        </Button>
      )}

      {icon}

      <div className={cn("min-w-0 flex-1", subtitleSpace && "min-h-10")}>
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </div>

      {action}
    </header>
  );
}
