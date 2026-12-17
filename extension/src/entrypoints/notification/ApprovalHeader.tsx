import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";

export function ApprovalHeader({ origin, subtitle }: Readonly<{ origin: string; subtitle: string }>) {
  return (
    <>
      <title>{`${subtitle} · ARX`}</title>
      <header className="flex h-14 shrink-0 items-center gap-2.5 px-4">
        <SiteIcon origin={origin} className="size-7 rounded-lg border-0 bg-card text-xs" />
        <div className="min-w-0 flex-1">
          <OriginDisplay origin={origin} className="block text-[15px] leading-tight font-semibold text-foreground" />
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </header>
    </>
  );
}
