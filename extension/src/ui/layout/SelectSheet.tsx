import { cn } from "cn";
import { Check, Search } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";

import { Callout } from "@/ui/layout/Callout";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";
import { SheetHeader } from "./SheetHeader";

export type SelectSheetOption<T extends string | number> = Readonly<{
  value: T;
  label: string;
  description?: string;
  group?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  badge?: ReactNode;
  lang?: string;
  keywords?: string;
  disabled?: boolean;
}>;

export type SelectSheetProps<T extends string | number> = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  options: readonly SelectSheetOption<T>[];
  value?: T;
  onSelect: (value: T) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  footer?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
}>;

export function SelectSheet<T extends string | number>({
  open,
  onOpenChange,
  disabled = false,
  ...bodyProps
}: SelectSheetProps<T>) {
  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && disabled) return;
    onOpenChange(nextOpen);
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent aria-describedby={undefined} aria-busy={disabled || undefined}>
        <SelectSheetBody disabled={disabled} {...bodyProps} />
      </SheetContent>
    </Sheet>
  );
}

function SelectSheetBody<T extends string | number>({
  title,
  options,
  value,
  onSelect,
  searchable = false,
  searchPlaceholder,
  emptyMessage,
  footer,
  error,
  disabled,
}: Omit<SelectSheetProps<T>, "open" | "onOpenChange"> & Readonly<{ disabled: boolean }>) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();

  const filteredOptions =
    searchable && normalizedQuery
      ? options.filter((option) => {
          const searchableText = [option.label, option.description, option.group, option.keywords]
            .filter(Boolean)
            .join(" ");
          return searchableText.toLowerCase().includes(normalizedQuery);
        })
      : options;

  return (
    <>
      <SheetHeader title={title} closeDisabled={disabled} />

      {searchable && (
        <InputGroup className="h-10">
          <InputGroupAddon>
            <Search aria-hidden="true" className="size-4" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            disabled={disabled}
          />
        </InputGroup>
      )}

      {filteredOptions.length === 0 ? (
        emptyMessage ? (
          <p className="py-6 text-center text-xs text-muted-foreground">{emptyMessage}</p>
        ) : null
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {filteredOptions.map((option, index) => {
            const isSelected = option.value === value;
            const hasDescription = Boolean(option.description);
            const showGroupHeader = option.group !== undefined && option.group !== filteredOptions[index - 1]?.group;

            return (
              <Fragment key={String(option.value)}>
                {showGroupHeader && (
                  <li
                    role="presentation"
                    className="truncate px-2.5 pt-2.5 pb-1 text-xs font-medium text-muted-foreground first:pt-1"
                  >
                    {option.group}
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    disabled={disabled || option.disabled}
                    lang={option.lang}
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => onSelect(option.value)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45",
                      hasDescription ? "min-h-14" : "min-h-12",
                    )}
                  >
                    {option.leading && <span className="shrink-0">{option.leading}</span>}

                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{option.label}</span>
                        {option.badge}
                      </span>
                      {option.description && (
                        <span className="truncate text-xs text-muted-foreground">{option.description}</span>
                      )}
                    </span>

                    {option.trailing && <span className="shrink-0">{option.trailing}</span>}

                    {isSelected && <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />}
                  </button>
                </li>
              </Fragment>
            );
          })}
        </ul>
      )}

      {error && <Callout tone="destructive">{error}</Callout>}

      {footer && <div className="shrink-0">{footer}</div>}
    </>
  );
}
