import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCopyToClipboard } from "@/ui/hooks/useCopyToClipboard";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";

export function RawDataSheet({
  open,
  onOpenChange,
  title,
  content,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  content: string;
}>) {
  const { t } = useTranslation("approvals");
  const clipboard = useCopyToClipboard();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader title={title} />
        <pre
          dir="ltr"
          className="max-h-[60dvh] overflow-y-auto rounded-xl bg-secondary p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-foreground"
        >
          {content}
        </pre>
        <Button
          type="button"
          variant="secondary"
          className="h-10 w-full"
          disabled={clipboard.isCopying}
          onClick={() => void clipboard.copy(content)}
        >
          {clipboard.copied ? (
            <Check aria-hidden="true" className="size-4 text-success" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {clipboard.copied ? t("approvalRawDataCopied") : t("approvalCopyRawData")}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
