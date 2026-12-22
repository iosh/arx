import { useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/ui/primitives/button";

export function PageHeader({
  title,
  showBack = true,
  onBack,
  backLabel,
  icon,
  subtitle,
  subtitleSpace = false,
  action,
  className,
}: Readonly<{
  title: ReactNode;
  showBack?: boolean;
  onBack?: () => void;
  backLabel?: string;
  icon?: ReactNode;
  subtitle?: string;
  subtitleSpace?: boolean;
  action?: ReactNode;
  className?: string;
}>) {
  const router = useRouter({ warn: false });
  const { t } = useTranslation("common");
  const handleBack = onBack ?? (() => router?.history.back());

  return (
    <header className={cn("flex h-14 shrink-0 items-center gap-2 px-4", className)}>
      {showBack && (
        <Button
          type="button"
          onClick={handleBack}
          aria-label={backLabel ?? t("back")}
          variant="ghost"
          size="icon-sm"
          className="-ml-1.5 text-muted-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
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
