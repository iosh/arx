import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

const interactiveRowClassName =
  "cursor-pointer outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45";

export function ListCard({ className, children }: Readonly<{ className?: string; children: ReactNode }>) {
  return (
    <section
      className={cn(
        "shrink-0 overflow-hidden rounded-2xl bg-card py-1 text-card-foreground dark:border dark:border-border/60",
        className,
      )}
    >
      {children}
    </section>
  );
}

type ListRowProps = ComponentProps<"button"> &
  Readonly<{
    asChild?: boolean;
    destructive?: boolean;
  }>;

export function ListRow({ asChild = false, destructive = false, className, onClick, ...props }: ListRowProps) {
  const baseClassName = cn(
    "flex min-h-12 w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm font-medium",
    destructive && "text-destructive-foreground",
  );

  if (asChild) {
    return <Slot.Root className={cn(baseClassName, interactiveRowClassName, className)} {...props} />;
  }

  if (onClick || props.type) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(baseClassName, interactiveRowClassName, className)}
        {...props}
      />
    );
  }

  return <div className={cn(baseClassName, className)}>{props.children}</div>;
}

export function ListRowValue({
  chevron = false,
  className,
  children,
}: Readonly<{ chevron?: boolean; className?: string; children?: ReactNode }>) {
  return (
    <span className={cn("flex items-center gap-1.5 font-normal text-muted-foreground", className)}>
      {children}
      {chevron && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-placeholder" />}
    </span>
  );
}
