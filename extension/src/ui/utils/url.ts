import type { Network } from "@arx/core/wallet";

export function isHttpUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const protocol = new URL(value).protocol;
  return protocol === "http:" || protocol === "https:";
}

export function getExplorerTxLink(network: Network | undefined, hash: string | undefined) {
  const explorer = network?.blockExplorers?.[0];
  if (!explorer || !hash) return null;

  const url = new URL(explorer.url);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/tx/${hash}`;
  return { href: url.href, name: explorer.name?.trim() || url.hostname };
}

export function getExplorerTokenLink(network: Network | undefined, address: string | undefined) {
  const explorer = network?.blockExplorers?.[0];
  if (!explorer || !address) return null;

  const url = new URL(explorer.url);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/token/${address}`;
  return { href: url.href, name: explorer.name?.trim() || url.hostname };
}
