import { cn } from "cn";
import type { ReactNode } from "react";

export function PageLayout({
  title,
  header,
  footer,
  children,
  className,
  contentClassName,
  footerClassName,
}: Readonly<{
  title?: string;
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  footerClassName?: string;
}>) {
  return (
    <main className={cn("flex h-full flex-col font-sans", className)}>
      {title && <title>{`${title} · ARX`}</title>}
      {header}
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4", contentClassName)}>
        {children}
      </div>
      {footer && (
        <footer className={cn("shrink-0 border-t border-border/60 px-4 py-3.5", footerClassName)}>{footer}</footer>
      )}
    </main>
  );
}
