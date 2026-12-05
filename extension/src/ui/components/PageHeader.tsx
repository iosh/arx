import { Link, type LinkProps } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "./ui/button";

export function PageHeader({
  title,
  backTo,
  onBack,
  backLabel,
  backDisabled = false,
  icon,
  subtitle,
  subtitleSpace = false,
  action,
}: Readonly<
  {
    title: string;
    backLabel: string;
    backDisabled?: boolean;
    icon?: ReactNode;
    subtitle?: string;
    subtitleSpace?: boolean;
    action?: ReactNode;
  } & ({ backTo: NonNullable<LinkProps["to"]>; onBack?: never } | { onBack(): void; backTo?: never })
>) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 px-1.5">
      <Button
        asChild={!onBack}
        type={onBack ? "button" : undefined}
        onClick={onBack}
        aria-label={backLabel}
        variant="ghost"
        size="icon-sm"
        disabled={backDisabled}
        className="size-7.5 rounded-md text-muted-foreground aria-disabled:pointer-events-none aria-disabled:opacity-45"
      >
        {onBack ? (
          <ArrowLeft aria-hidden="true" className="size-4.5" />
        ) : (
          <Link to={backTo}>
            <ArrowLeft aria-hidden="true" className="size-4.5" />
          </Link>
        )}
      </Button>

      {icon}

      <div className={cn("min-w-0 flex-1", subtitleSpace && "min-h-10")}>
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </div>

      {action}
    </header>
  );
}
