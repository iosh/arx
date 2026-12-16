import browser from "webextension-polyfill";

export const readActiveTabOrigin = async (): Promise<string | null> => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return null;

  const url = URL.parse(tab.url);
  return url && (url.protocol === "http:" || url.protocol === "https:") ? url.origin : null;
};
