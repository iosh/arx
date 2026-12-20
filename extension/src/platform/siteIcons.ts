import browser from "webextension-polyfill";

const SITE_ICONS_STORAGE_KEY = "arx:site-icons";
const MAX_STORED_SITE_ICONS = 50;

type SiteIconMap = Record<string, string>;

const isSafeIconUrl = (url: string): boolean => {
  if (url.startsWith("https://") || url.startsWith("http://")) return true;
  if (url.startsWith("data:image/")) {
    return !/^data:image\/svg/i.test(url);
  }
  return false;
};

export const readSiteIcons = async (): Promise<Readonly<SiteIconMap>> => {
  const stored = await browser.storage.local.get(SITE_ICONS_STORAGE_KEY);
  return (stored[SITE_ICONS_STORAGE_KEY] as SiteIconMap | undefined) ?? {};
};

export const saveSiteIcon = async (origin: string, favIconUrl: string | undefined): Promise<void> => {
  if (!favIconUrl || !isSafeIconUrl(favIconUrl)) return;

  const current = await readSiteIcons();
  const entries = Object.entries(current);
  const last = entries[entries.length - 1];
  if (last?.[0] === origin && last[1] === favIconUrl) return;

  // Move the active origin to the tail so the least recently used entry is evicted first.
  const next = entries.filter(([key]) => key !== origin);
  next.push([origin, favIconUrl]);

  await browser.storage.local.set({
    [SITE_ICONS_STORAGE_KEY]: Object.fromEntries(next.slice(-MAX_STORED_SITE_ICONS)),
  });
};

export const clearSiteIcons = async (): Promise<void> => {
  await browser.storage.local.remove(SITE_ICONS_STORAGE_KEY);
};
