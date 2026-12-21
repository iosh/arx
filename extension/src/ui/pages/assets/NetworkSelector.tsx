import { type ChainRef, chainIdFromChainRef, type Network } from "@arx/core/wallet";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getNetworkLabel } from "@/ui/components/networks/getNetworkLabel";
import { Button } from "@/ui/primitives/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/ui/primitives/input-group";

export function NetworkSelector({
  id,
  networks,
  selected,
  disabled,
  invalid,
  describedBy,
  onSelect,
}: {
  id: string;
  networks: readonly Network[];
  selected: Network | undefined;
  disabled: boolean;
  invalid: boolean;
  describedBy: string | undefined;
  onSelect(chainRef: ChainRef): void;
}) {
  const { t } = useTranslation(["networks", "assets", "common"]);
  const listId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const selectedOptionRef = useRef<HTMLButtonElement | null>(null);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);

  const searchText = search.trim().toLocaleLowerCase();
  const candidates = networks.filter((network) => getNetworkLabel(network).toLocaleLowerCase().includes(searchText));
  const activeIndex = candidates.length > 0 ? Math.min(active, candidates.length - 1) : -1;

  useEffect(() => {
    if (!open || disabled) return;

    searchInputRef.current?.focus();
    selectedOptionRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, disabled]);

  function openMenu() {
    if (disabled) return;

    const selectedIndex = selected ? networks.findIndex((network) => network.chainRef === selected.chainRef) : -1;
    setSearch("");
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function closeMenu(returnFocus: boolean) {
    setOpen(false);
    setSearch("");
    if (returnFocus) triggerRef.current?.focus();
  }

  function choose(network: Network) {
    onSelect(network.chainRef);
    closeMenu(true);
  }

  function handleBlur(relatedTarget: EventTarget | null) {
    if (open && !containerRef.current?.contains(relatedTarget as Node | null)) closeMenu(false);
  }

  const triggerLabel = selected ? getNetworkLabel(selected) : t("assets:selectTokenNetwork");

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        title={selected ? triggerLabel : undefined}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onBlur={(event) => handleBlur(event.relatedTarget)}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMenu();
          }
        }}
        className="flex h-12 w-full items-center gap-2 rounded-xl border border-input bg-card px-3 text-left text-sm outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40"
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? "text-foreground" : "text-muted-foreground"}`}>
          {triggerLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && !disabled && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 flex max-h-64 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-md">
          <div className="shrink-0 border-b border-border p-2">
            <InputGroup className="h-9 rounded-xl bg-background">
              <InputGroupAddon>
                <Search aria-hidden="true" className="size-4" />
              </InputGroupAddon>
              <InputGroupInput
                ref={searchInputRef}
                role="combobox"
                aria-label={t("searchNetworks")}
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                placeholder={t("searchNetworks")}
                value={search}
                autoComplete="off"
                onChange={(event) => {
                  setSearch(event.currentTarget.value);
                  setActive(0);
                }}
                onBlur={(event) => handleBlur(event.relatedTarget)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) {
                    if (event.key === "Enter") event.preventDefault();
                    return;
                  }

                  if (event.key === "Escape") {
                    event.preventDefault();
                    closeMenu(true);
                  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    if (candidates.length === 0) return;

                    const delta = event.key === "ArrowDown" ? 1 : -1;
                    const next = (activeIndex + delta + candidates.length) % candidates.length;
                    setActive(next);
                    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    const candidate = candidates[activeIndex];
                    if (candidate) choose(candidate);
                  }
                }}
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <Button
                    type="button"
                    tabIndex={-1}
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("clearNetworkSearch")}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setSearch("");
                      setActive(0);
                      searchInputRef.current?.focus();
                    }}
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </Button>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>

          <div
            id={listId}
            role="listbox"
            aria-label={t("assets:selectTokenNetwork")}
            className="min-h-0 flex-1 overflow-y-auto p-1"
          >
            {candidates.map((network, index) => {
              const isSelected = selected?.chainRef === network.chainRef;

              return (
                <button
                  ref={isSelected ? selectedOptionRef : undefined}
                  type="button"
                  tabIndex={-1}
                  key={network.chainRef}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-sm ${index === activeIndex ? "bg-accent" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(network)}
                >
                  <span className="min-w-0 flex-1 truncate" title={getNetworkLabel(network)}>
                    {network.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {String(chainIdFromChainRef(network.chainRef))}
                  </span>
                  {network.isTestnet && (
                    <span className="shrink-0 rounded bg-secondary px-1 text-xs leading-4 text-muted-foreground">
                      {t("common:testnet")}
                    </span>
                  )}
                  {isSelected && <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />}
                </button>
              );
            })}

            {candidates.length === 0 && (
              <p className="flex min-h-20 items-center justify-center text-sm text-muted-foreground">
                {t("noMatchingNetworks")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
