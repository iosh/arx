import { Value } from "ox";

const UNSIGNED_DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export type ParsedDecimal =
  | Readonly<{ value: bigint; error: null }>
  | Readonly<{ value: null; error: "empty" | "invalid" | "too_many_decimals" }>;

export function parseDecimal(raw: string, decimals: number): ParsedDecimal {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, error: "empty" };
  if (!UNSIGNED_DECIMAL.test(trimmed)) return { value: null, error: "invalid" };

  const fractional = trimmed.split(".")[1] ?? "";
  if (fractional.length > decimals) return { value: null, error: "too_many_decimals" };

  return { value: Value.from(trimmed, decimals), error: null };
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
