import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { AlertTriangle, CheckCircle2, CircleAlert, Info } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const calloutVariants = cva("flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-xs leading-relaxed font-medium", {
  variants: {
    tone: {
      info: "bg-brand-subtle text-brand-subtle-foreground",
      success: "bg-success-subtle text-success-foreground",
      warning: "bg-warning-subtle text-warning-foreground",
      destructive: "bg-destructive-subtle text-destructive-foreground",
    },
  },
  defaultVariants: {
    tone: "info",
  },
});

export type CalloutTone = NonNullable<VariantProps<typeof calloutVariants>["tone"]>;

function DefaultCalloutIcon({ tone }: { tone: CalloutTone }) {
  switch (tone) {
    case "info":
      return <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />;
    case "success":
      return <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />;
    case "warning":
      return <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />;
    case "destructive":
      return <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />;
  }
}

export type CalloutProps = Omit<ComponentProps<"div">, "children"> & {
  tone?: CalloutTone;
  /** Pass `null` to omit the leading icon. */
  icon?: ReactNode | null;
  action?: ReactNode;
  children: ReactNode;
};

export function Callout({ tone = "info", icon, action, className, role, children, ...props }: CalloutProps) {
  const defaultRole = tone === "destructive" || tone === "warning" ? "alert" : "status";

  return (
    <div data-slot="callout" role={role ?? defaultRole} className={cn(calloutVariants({ tone }), className)} {...props}>
      {icon !== null && (icon ?? <DefaultCalloutIcon tone={tone} />)}
      <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
