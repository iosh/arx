import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { UI_LANGUAGES, type UiLanguage } from "./languages";
import { readUiLanguage, writeUiLanguage } from "./preferences";
import { I18N_NAMESPACES, resources } from "./resources";

export const i18n = createInstance();

i18n.use(initReactI18next).init({
  lng: readUiLanguage(),
  supportedLngs: [...UI_LANGUAGES],
  load: "currentOnly",
  fallbackLng: false,
  resources,
  defaultNS: "common",
  ns: [...I18N_NAMESPACES],
  initAsync: false,
  returnNull: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export function setUiLanguage(language: UiLanguage): void {
  writeUiLanguage(language);
  void i18n.changeLanguage(language);
}
