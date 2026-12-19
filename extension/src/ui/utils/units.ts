import { Value } from "ox";

const DECIMAL_INPUT = /^\d*(?:\.\d*)?$/;

export function isDecimalInput(raw: string, decimals: number): boolean {
  if (!DECIMAL_INPUT.test(raw)) return false;

  const dotIndex = raw.indexOf(".");
  if (dotIndex === -1) return true;

  return decimals > 0 && raw.length - dotIndex - 1 <= decimals;
}

export function parseDecimal(raw: string, decimals: number): bigint | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "." || !isDecimalInput(trimmed, decimals)) return null;

  return Value.from(trimmed, decimals);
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
