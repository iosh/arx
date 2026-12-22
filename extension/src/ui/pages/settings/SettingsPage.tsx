import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import browser from "webextension-polyfill";
import { setUiLanguage } from "@/ui/i18n/i18n";
import { UI_LANGUAGE_NAMES, UI_LANGUAGES, type UiLanguage } from "@/ui/i18n/languages";
import { ListCard, ListRow, ListRowValue } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { SelectSheet } from "@/ui/layout/SelectSheet";
import { readTheme, setTheme, UI_THEMES, type UiTheme } from "@/ui/theme/theme";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useAutoLockDuration } from "@/ui/wallet/settings/settingsQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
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
    <PageLayout
      title={t("settings")}
      header={
        <PageHeader
          title={t("settings")}
          onBack={() => void navigate({ to: "/wallet", replace: true })}
          backLabel={t("common:backToWallet")}
        />
      }
    >
      <ListCard>
        <ListRow onClick={() => setActiveSheet("autoLock")}>
          <span>{t("autoLock")}</span>
          <ListRowValue chevron>
            {autoLockDuration !== undefined && <span className="tabular-nums">{formatAutoLock(autoLockDuration)}</span>}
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

      <AutoLockSheet
        open={activeSheet === "autoLock"}
        selected={autoLockDuration}
        onOpenChange={(open) => setActiveSheet(open ? "autoLock" : null)}
      />

      <SelectSheet
        open={activeSheet === "language"}
        onOpenChange={(open) => setActiveSheet(open ? "language" : null)}
        title={t("common:language")}
        value={currentLanguage}
        options={UI_LANGUAGES.map((value) => ({
          value,
          label: UI_LANGUAGE_NAMES[value],
          lang: value,
        }))}
        onSelect={handleSelectLanguage}
      />

      <SelectSheet
        open={activeSheet === "appearance"}
        onOpenChange={(open) => setActiveSheet(open ? "appearance" : null)}
        title={t("appearance")}
        value={theme}
        options={UI_THEMES.map((value) => ({
          value,
          label: t(THEME_LABEL_KEYS[value]),
        }))}
        onSelect={handleSelectTheme}
      />

      <ResetWalletSheet open={activeSheet === "reset"} onOpenChange={(open) => setActiveSheet(open ? "reset" : null)} />
    </PageLayout>
  );
}

function AutoLockSheet({
  open,
  selected,
  onOpenChange,
}: Readonly<{ open: boolean; selected: number | undefined; onOpenChange: (open: boolean) => void }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("settings");
  const formatAutoLock = useFormatAutoLock();
  const formatError = useWalletErrorMessage();
  const [error, setError] = useState<string | null>(null);

  const updateDuration = useWalletMutation({
    mutationFn: (durationMs: number) => wallet.setAutoLockDuration(durationMs),
  });

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) setError(null);
    onOpenChange(nextOpen);
  }

  function handleSelect(durationMs: number) {
    if (durationMs === selected) {
      handleOpenChange(false);
      return;
    }
    setError(null);
    updateDuration.mutate(durationMs, {
      onSuccess: () => handleOpenChange(false),
      onError: (cause) => {
        const message = formatError(cause);
        if (message) setError(message);
      },
    });
  }

  return (
    <SelectSheet
      open={open}
      onOpenChange={handleOpenChange}
      title={t("autoLock")}
      value={selected}
      disabled={updateDuration.isPending}
      error={error}
      options={AUTO_LOCK_DURATIONS.map((durationMs) => ({
        value: durationMs,
        label: formatAutoLock(durationMs),
      }))}
      onSelect={handleSelect}
      footer={<p className="px-1 text-xs leading-relaxed text-muted-foreground">{t("autoLockNotice")}</p>}
    />
  );
}
