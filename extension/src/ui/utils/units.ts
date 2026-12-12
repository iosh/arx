import { Value } from "ox";

const UNSIGNED_DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export function parseDecimalToBaseUnits(raw: string, decimals: number): string | null {
  const trimmed = raw.trim();
  if (!trimmed || !UNSIGNED_DECIMAL.test(trimmed)) return null;

  const [wholePart = "0", fractionalPart = ""] = trimmed.split(".");
  if (fractionalPart.length > decimals) return null;

  const combined = `${wholePart}${fractionalPart.padEnd(decimals, "0")}`.replace(/^0+(?=\d)/, "");
  return combined || "0";
}

export function formatBaseUnits(value: string, decimals: number): string {
  return Value.format(BigInt(value), decimals);
}

export function formatIntegerGrouping(value: string, locale: string): string {
  return new Intl.NumberFormat(locale).format(BigInt(value));
}

export function formatShortHex(value: string): string {
  if (value.length <= 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}
