import { Link, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import browser from "webextension-polyfill";
import { setUiLanguage } from "@/ui/i18n/i18n";
import { UI_LANGUAGE_NAMES, UI_LANGUAGES, type UiLanguage } from "@/ui/i18n/languages";
import { ListCard, ListRow, ListRowValue } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";
import { readTheme, setTheme, UI_THEMES, type UiTheme } from "@/ui/theme/theme";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useAutoLockDuration } from "@/ui/wallet/settings/settingsQueries";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { ResetWalletSheet } from "./ResetWalletSheet";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const AUTO_LOCK_DURATIONS = [1 * MINUTE_MS, 5 * MINUTE_MS, 15 * MINUTE_MS, 30 * MINUTE_MS, 1 * HOUR_MS] as const;

type ActiveSheet = "autoLock" | "language" | "appearance" | "reset" | null;

const THEME_LABEL_KEYS = {
  system: "themeSystem",
  light: "themeLight",
  dark: "themeDark",
} as const satisfies Record<UiTheme, string>;

function useFormatAutoLock() {
  const { t } = useTranslation("settings");
  return (durationMs: number) =>
    durationMs % HOUR_MS === 0
      ? t("autoLockHours", { count: durationMs / HOUR_MS })
      : t("autoLockMinutes", { count: Math.round(durationMs / MINUTE_MS) });
}

export function SettingsPage() {
  const { t, i18n } = useTranslation(["settings", "networks", "common"]);
  const navigate = useNavigate();
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);

  const { data: autoLockDuration } = useAutoLockDuration();
  const formatAutoLock = useFormatAutoLock();
  const [theme, setThemeState] = useState<UiTheme>(readTheme);
  const currentLanguage = (i18n.resolvedLanguage ?? "en") as UiLanguage;
  const version = browser.runtime.getManifest().version;

  function handleSelectLanguage(next: UiLanguage) {
    setUiLanguage(next);
    setActiveSheet(null);
  }

  function handleSelectTheme(next: UiTheme) {
    setTheme(next);
    setThemeState(next);
    setActiveSheet(null);
  }

  return (
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("settings")} · ARX`}</title>
      <PageHeader
        title={t("settings")}
        onBack={() => void navigate({ to: "/wallet", replace: true })}
        backLabel={t("common:backToWallet")}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pt-1 pb-3.5">
        <ListCard>
          <ListRow onClick={() => setActiveSheet("autoLock")}>
            <span>{t("autoLock")}</span>
            <ListRowValue chevron>
              {autoLockDuration !== undefined && <span>{formatAutoLock(autoLockDuration)}</span>}
            </ListRowValue>
          </ListRow>

          <ListRow asChild>
            <Link to="/wallet/settings/change-password">
              <span>{t("changeUnlockPassword")}</span>
              <ListRowValue chevron />
            </Link>
          </ListRow>
        </ListCard>

        <ListCard>
          <ListRow asChild>
            <Link to="/wallet/settings/networks">
              <span>{t("networks:networks")}</span>
              <ListRowValue chevron />
            </Link>
          </ListRow>

          <ListRow onClick={() => setActiveSheet("language")}>
            <span>{t("common:language")}</span>
            <ListRowValue chevron>
              <span lang={currentLanguage}>{UI_LANGUAGE_NAMES[currentLanguage]}</span>
            </ListRowValue>
          </ListRow>

          <ListRow onClick={() => setActiveSheet("appearance")}>
            <span>{t("appearance")}</span>
            <ListRowValue chevron>
              <span>{t(THEME_LABEL_KEYS[theme])}</span>
            </ListRowValue>
          </ListRow>
        </ListCard>

        <ListCard>
          <ListRow>
            <span>{t("version")}</span>
            <ListRowValue className="tabular-nums">{version}</ListRowValue>
          </ListRow>
        </ListCard>

        <ListCard>
          <ListRow destructive onClick={() => setActiveSheet("reset")}>
            {t("resetWallet")}
          </ListRow>
        </ListCard>
      </div>

      <AutoLockSheet
        open={activeSheet === "autoLock"}
        selected={autoLockDuration}
        onClose={() => setActiveSheet(null)}
      />
      <OptionSheet
        open={activeSheet === "language"}
        title={t("common:language")}
        onClose={() => setActiveSheet(null)}
        options={UI_LANGUAGES.map((value) => ({
          value,
          label: UI_LANGUAGE_NAMES[value],
          lang: value,
          selected: value === currentLanguage,
        }))}
        onSelect={handleSelectLanguage}
      />
      <OptionSheet
        open={activeSheet === "appearance"}
        title={t("appearance")}
        onClose={() => setActiveSheet(null)}
        options={UI_THEMES.map((value) => ({
          value,
          label: t(THEME_LABEL_KEYS[value]),
          selected: value === theme,
        }))}
        onSelect={handleSelectTheme}
      />
      <ResetWalletSheet open={activeSheet === "reset"} onClose={() => setActiveSheet(null)} />
    </main>
  );
}

function AutoLockSheet({
  open,
  selected,
  onClose,
}: Readonly<{ open: boolean; selected: number | undefined; onClose: () => void }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("settings");
  const formatAutoLock = useFormatAutoLock();

  const updateDuration = useWalletMutation({
    mutationFn: (durationMs: number) => wallet.setAutoLockDuration(durationMs),
  });

  function handleSelect(durationMs: number) {
    if (durationMs === selected) {
      onClose();
      return;
    }
    updateDuration.mutate(durationMs, { onSuccess: onClose });
  }

  return (
    <OptionSheet
      open={open}
      title={t("autoLock")}
      footer={t("autoLockNotice")}
      disabled={updateDuration.isPending}
      onClose={onClose}
      options={AUTO_LOCK_DURATIONS.map((durationMs) => ({
        value: durationMs,
        label: formatAutoLock(durationMs),
        selected: durationMs === selected,
      }))}
      onSelect={handleSelect}
    />
  );
}

function OptionSheet<T extends string | number>({
  open,
  title,
  options,
  footer,
  disabled = false,
  onSelect,
  onClose,
}: Readonly<{
  open: boolean;
  title: string;
  options: readonly Readonly<{ value: T; label: string; lang?: string; selected: boolean }>[];
  footer?: string;
  disabled?: boolean;
  onSelect: (value: T) => void;
  onClose: () => void;
}>) {
  return (
    <Sheet open={open} onOpenChange={(nextOpen) => (!nextOpen && !disabled ? onClose() : undefined)}>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader title={title} closeDisabled={disabled} />

        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {options.map((option) => (
            <li key={String(option.value)}>
              <button
                type="button"
                disabled={disabled}
                lang={option.lang}
                onClick={() => onSelect(option.value)}
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
              >
                <span>{option.label}</span>
                {option.selected && <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />}
              </button>
            </li>
          ))}
        </ul>

        {footer && <p className="px-1 text-xs leading-relaxed text-muted-foreground">{footer}</p>}
      </SheetContent>
    </Sheet>
  );
}
