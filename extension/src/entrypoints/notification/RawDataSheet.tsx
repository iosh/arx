import { SheetHeader } from "@/ui/components/SheetHeader";
import { Sheet, SheetContent } from "@/ui/components/ui/sheet";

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
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader title={title} />
        <pre
          dir="ltr"
          className="max-h-[65dvh] overflow-y-auto rounded-xl bg-secondary p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-foreground"
        >
          {content}
        </pre>
      </SheetContent>
    </Sheet>
  );
}
