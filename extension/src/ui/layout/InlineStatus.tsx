import { cn } from "cn";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Spinner } from "@/ui/primitives/spinner";

export type InlineStatusTone = "loading" | "info" | "success" | "warning" | "destructive";

const TONE_TEXT_CLASS: Record<InlineStatusTone, string> = {
  loading: "text-muted-foreground",
  info: "text-muted-foreground",
  success: "text-success-foreground",
  warning: "text-warning-foreground",
  destructive: "text-destructive-foreground",
};

function InlineStatusIcon({ tone }: { tone: InlineStatusTone }) {
  switch (tone) {
    case "loading":
      return <Spinner className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />;
    case "info":
      return <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand" />;
    case "success":
      return <CheckCircle2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-success" />;
    case "warning":
      return <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />;
    case "destructive":
      return <XCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />;
  }
}

export function InlineStatus({
  id,
  tone,
  children,
  action,
  className,
}: Readonly<{
  id?: string;
  tone: InlineStatusTone;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}>) {
  const role = tone === "destructive" || tone === "warning" ? "alert" : "status";

  return (
    <div
      id={id}
      data-slot="inline-status"
      role={role}
      className={cn("flex items-start gap-2 text-xs leading-relaxed font-medium", TONE_TEXT_CLASS[tone], className)}
    >
      <InlineStatusIcon tone={tone} />
      <div className="min-w-0 flex-1 wrap-anywhere">
        {children}
        {action && <span className="ml-1.5 inline-flex align-baseline">{action}</span>}
      </div>
    </div>
  );
}
