import { cn } from "cn";
import { ArrowLeft } from "lucide-react";
import { Slot } from "radix-ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/ui/primitives/button";

export function OnboardingLayout({
  children,
  progress,
  onBack,
  backDisabled,
  headerAction,
  align,
}: Readonly<{
  children?: ReactNode;
  progress?: { current: number; total: number };
  onBack?: () => void;
  backDisabled?: boolean;
  headerAction?: ReactNode;
  align?: "center" | "start";
}>) {
  const { t } = useTranslation(["onboarding", "common"]);
  const resolvedAlign = align ?? (progress ? "start" : "center");

  return (
    <div className="flex min-h-dvh flex-col font-sans">
      <header className="flex h-16 shrink-0 items-center px-6 sm:px-10">
        <div className="flex flex-1 items-center gap-3">
          <span className="text-xl leading-tight font-bold text-brand">ARX</span>
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              onClick={onBack}
              disabled={backDisabled}
              aria-label={t("common:back")}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
            </Button>
          )}
        </div>

        {progress && (
          <div
            role="progressbar"
            aria-label={t("onboarding:progress", progress)}
            aria-valuemin={1}
            aria-valuemax={progress.total}
            aria-valuenow={progress.current}
            className="flex h-1 w-30 gap-1.5"
          >
            {Array.from({ length: progress.total }, (_, index) => index + 1).map((step) => (
              <span
                key={step}
                className={cn("h-1 flex-1 rounded-full", step <= progress.current ? "bg-brand" : "bg-border")}
              />
            ))}
          </div>
        )}

        <div className="flex flex-1 justify-end">{headerAction}</div>
      </header>

      <main
        className={cn(
          "flex flex-1 justify-center px-6 sm:px-10",
          resolvedAlign === "start" ? "items-start py-12" : "items-center pt-6 pb-16",
        )}
      >
        <div className="flex w-full max-w-onboarding flex-col items-center gap-6">{children}</div>
      </main>
    </div>
  );
}

export function OnboardingCard({
  title,
  description,
  children,
  asChild = false,
  className,
}: Readonly<{
  title: string;
  description?: string;
  children: ReactNode;
  asChild?: boolean;
  className?: string;
}>) {
  const Component = asChild ? Slot.Root : "section";

  return (
    <Component
      className={cn(
        "flex w-full max-w-onboarding flex-col gap-6 rounded-2xl bg-card p-8 text-card-foreground shadow-onboarding dark:border dark:border-border/60",
        className,
      )}
    >
      <title>{`${title} · ARX`}</title>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-snug font-semibold">{title}</h1>
        {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      <Slot.Slottable>{children}</Slot.Slottable>
    </Component>
  );
}
