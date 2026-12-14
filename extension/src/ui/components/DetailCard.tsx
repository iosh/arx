import type { ReactNode } from "react";

export function DetailCard({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <section className="flex shrink-0 flex-col rounded-2xl bg-card px-4 py-1 text-sm shadow-[0_1px_3px_var(--shadow)]">
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export function DetailRow({
  label,
  children,
  align = "center",
}: Readonly<{
  label: string;
  children: ReactNode;
  align?: "center" | "start";
}>) {
  return (
    <div className={`flex justify-between gap-4 py-3 ${align === "start" ? "items-start" : "items-center"}`}>
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium">{children}</span>
    </div>
  );
}
