import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { Button, type ButtonProps } from "@/ui/primitives/button";

export type CopyButtonProps = Omit<ButtonProps, "onClick" | "children"> &
  Readonly<{
    value: string;
    label: string;
    copiedLabel: string;
    failedLabel?: string;
    children?: ReactNode;
    copiedChildren?: ReactNode;
  }>;

export function CopyButton({
  value,
  label,
  copiedLabel,
  failedLabel,
  variant = "ghost",
  size,
  children,
  copiedChildren,
  disabled,
  ...props
}: CopyButtonProps) {
  const { copy, isCopying, copied } = useCopyToClipboard();
  const isIconOnly = children === undefined;
  const resolvedSize = size ?? (isIconOnly ? "icon-sm" : "default");

  function handleCopy() {
    copy(value, failedLabel ? () => toast.error(failedLabel) : undefined);
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={resolvedSize}
      aria-label={isIconOnly ? (copied ? copiedLabel : label) : undefined}
      title={copied ? copiedLabel : label}
      disabled={disabled || isCopying}
      onClick={handleCopy}
      {...props}
    >
      {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
      {!isIconOnly && (copied ? (copiedChildren ?? copiedLabel) : children)}
    </Button>
  );
}
