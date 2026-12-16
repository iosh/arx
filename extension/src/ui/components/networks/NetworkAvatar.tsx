import { cn } from "cn";

export function NetworkAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-muted-foreground",
        className,
      )}
    >
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  );
}
