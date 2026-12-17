import { differenceInCalendarDays, intlFormat } from "date-fns";

export function formatDateTime(timestamp: number, locale: string) {
  return intlFormat(timestamp, { dateStyle: "short", timeStyle: "short" }, { locale });
}

export function formatTime(timestamp: number, locale: string) {
  return intlFormat(timestamp, { timeStyle: "short" }, { locale });
}

export function formatShortDate(timestamp: number, locale: string) {
  return intlFormat(timestamp, { month: "short", day: "numeric" }, { locale });
}

export function formatShortDateTime(timestamp: number, locale: string) {
  return intlFormat(timestamp, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }, { locale });
}

export function getRemainingDays(targetTimestamp: number, now = Date.now()) {
  return differenceInCalendarDays(targetTimestamp, now);
}
