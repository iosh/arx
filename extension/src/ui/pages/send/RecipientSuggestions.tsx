import { useTranslation } from "react-i18next";

import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { Button } from "@/ui/components/ui/button";
import { formatDateTime } from "@/ui/utils/date";
import { formatShortHex } from "@/ui/utils/units";
import type { RecentRecipient } from "@/ui/wallet/transactions/useRecentRecipients";

export type OwnAccountItem = Readonly<{
  accountGroupId: string;
  name: string;
  canonicalAddress: string;
  displayAddress: string;
}>;

export function RecipientSuggestions({
  otherAccounts,
  recentRecipients,
  visibleRecentCount,
  onShowMoreRecent,
  onSelect,
}: Readonly<{
  otherAccounts: readonly OwnAccountItem[];
  recentRecipients: readonly RecentRecipient[];
  visibleRecentCount: number;
  onShowMoreRecent(): void;
  onSelect(canonicalAddress: string): void;
}>) {
  const { t, i18n } = useTranslation(["wallet", "common"]);
  const visibleRecent = recentRecipients.slice(0, visibleRecentCount);

  return (
    <>
      {otherAccounts.length > 0 && (
        <section aria-label={t("myAccounts")} className="flex flex-col gap-1.5">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("myAccounts")}</h2>
          <ul className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_var(--shadow)]">
            {otherAccounts.map((item) => (
              <li key={item.accountGroupId} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => onSelect(item.canonicalAddress)}
                  className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <AccountIdenticon seed={item.canonicalAddress} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{item.name}</span>
                    <span dir="ltr" className="block font-mono text-xs text-muted-foreground">
                      {formatShortHex(item.displayAddress)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visibleRecent.length > 0 && (
        <section aria-label={t("recentlyUsed")} className="flex flex-col gap-1.5">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("recentlyUsed")}</h2>
          <ul className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_var(--shadow)]">
            {visibleRecent.map((item) => (
              <li key={item.canonicalAddress} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => onSelect(item.canonicalAddress)}
                  className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <AccountIdenticon seed={item.canonicalAddress} size={36} />
                  <span className="min-w-0 flex-1">
                    <span dir="ltr" className="block font-mono text-sm font-semibold">
                      {formatShortHex(item.displayAddress)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatDateTime(item.lastSentAt, i18n.language)} · {t("sentTimes", { count: item.count })}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {recentRecipients.length > visibleRecentCount && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onShowMoreRecent}
              className="mx-auto text-xs text-muted-foreground"
            >
              {t("loadMore", { ns: "common" })}
            </Button>
          )}
        </section>
      )}
    </>
  );
}
