import { intlFormat } from "date-fns";

export function formatDateTime(timestamp: number, locale: string) {
  return intlFormat(timestamp, { dateStyle: "short", timeStyle: "short" }, { locale });
}
