export const UI_THEMES = ["system", "light", "dark"] as const;
export type UiTheme = (typeof UI_THEMES)[number];

const STORAGE_KEY = "arx.ui.theme";
const darkMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

export function readTheme(): UiTheme {
  const value = localStorage.getItem(STORAGE_KEY);
  return value === "light" || value === "dark" ? value : "system";
}

function applyTheme(theme: UiTheme) {
  const isDark = theme === "dark" || (theme === "system" && darkMediaQuery.matches);
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
}

export function initTheme() {
  applyTheme(readTheme());
  darkMediaQuery.addEventListener("change", () => {
    if (readTheme() === "system") applyTheme("system");
  });
}

export function setTheme(theme: UiTheme) {
  localStorage.setItem(STORAGE_KEY, theme);
  applyTheme(theme);
}
