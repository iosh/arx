import { useTranslation } from "react-i18next";

import { CopyButton } from "@/ui/layout/CopyButton";
import { SheetHeader } from "@/ui/layout/SheetHeader";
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
        <CopyButton
          value={content}
          variant="secondary"
          className="w-full"
          label={t("approvalCopyRawData")}
          copiedLabel={t("approvalRawDataCopied")}
        >
          {t("approvalCopyRawData")}
        </CopyButton>
      </SheetContent>
    </Sheet>
  );
}
