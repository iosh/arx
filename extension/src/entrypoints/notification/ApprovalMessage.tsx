import { AlertTriangle, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Spinner } from "@/ui/components/ui/spinner";

type ApprovalMessageTone = "warning" | "error" | "loading";

const TONE_TEXT_CLASS: Record<ApprovalMessageTone, string> = {
  warning: "text-warning-foreground",
  error: "text-destructive-foreground",
  loading: "text-muted-foreground",
};

function ApprovalMessageIcon({ tone }: { tone: ApprovalMessageTone }) {
  switch (tone) {
    case "warning":
      return <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />;
    case "error":
      return <XCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />;
    case "loading":
      return <Spinner className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />;
  }
}

export function ApprovalMessage({
  tone,
  children,
  action,
}: Readonly<{
  tone: ApprovalMessageTone;
  children: ReactNode;
  action?: ReactNode;
}>) {
  return (
    <div
      role={tone === "loading" ? "status" : "alert"}
      className={`flex items-start gap-2 px-1.5 text-xs leading-relaxed font-medium ${TONE_TEXT_CLASS[tone]}`}
    >
      <ApprovalMessageIcon tone={tone} />
      <p className="min-w-0 flex-1 wrap-anywhere">
        {children}
        {action && <span className="ml-1.5 inline-flex align-baseline">{action}</span>}
      </p>
    </div>
  );
}
