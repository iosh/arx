import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import type { ComponentProps } from "react";

export function Spinner({ className, ...props }: ComponentProps<"svg">) {
  return (
    <Loader2Icon
      role="status"
      aria-label="Loading"
      className={cn("size-4 motion-safe:animate-spin", className)}
      {...props}
    />
  );
}
