import { cn } from "cn";
import type { ReactNode } from "react";

export function DetailCard({ className, children }: Readonly<{ className?: string; children: ReactNode }>) {
  return (
    <section
      className={cn(
        "flex shrink-0 flex-col rounded-2xl bg-card px-4 py-1 text-sm text-card-foreground dark:border dark:border-border/60",
        className,
      )}
    >
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export function DetailRow({
  label,
  children,
  align = "center",
  className,
}: Readonly<{
  label: string;
  children: ReactNode;
  align?: "center" | "start";
  className?: string;
}>) {
  return (
    <div
      className={cn("flex justify-between gap-4 py-3", align === "start" ? "items-start" : "items-center", className)}
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium">{children}</span>
    </div>
  );
}
