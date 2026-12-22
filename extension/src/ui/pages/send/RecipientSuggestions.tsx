import { useTranslation } from "react-i18next";

import { AccountIdenticon } from "@/ui/components/accounts/AccountIdenticon";
import { useInfiniteScroll } from "@/ui/hooks/useInfiniteScroll";
import { ListCard } from "@/ui/layout/ListCard";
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
  const { t, i18n } = useTranslation("transactions");
  const visibleRecent = recentRecipients.slice(0, visibleRecentCount);
  const loadMoreRef = useInfiniteScroll({
    enabled: recentRecipients.length > visibleRecentCount,
    onLoadMore: onShowMoreRecent,
  });

  return (
    <>
      {otherAccounts.length > 0 && (
        <section aria-label={t("myAccounts")} className="flex flex-col gap-1.5">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("myAccounts")}</h2>
          <ListCard>
            <ul>
              {otherAccounts.map((item) => (
                <li key={item.accountGroupId}>
                  <button
                    type="button"
                    onClick={() => onSelect(item.canonicalAddress)}
                    className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
          </ListCard>
        </section>
      )}

      {visibleRecent.length > 0 && (
        <section aria-label={t("recentlyUsed")} className="flex flex-col gap-1.5">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("recentlyUsed")}</h2>
          <ListCard>
            <ul>
              {visibleRecent.map((item) => (
                <li key={item.canonicalAddress}>
                  <button
                    type="button"
                    onClick={() => onSelect(item.canonicalAddress)}
                    className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <AccountIdenticon seed={item.canonicalAddress} size={36} />
                    <span className="min-w-0 flex-1">
                      <span dir="ltr" className="block font-mono text-sm font-semibold">
                        {formatShortHex(item.displayAddress)}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatDateTime(item.lastSentAt, i18n.language)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </ListCard>

          {recentRecipients.length > visibleRecentCount && (
            <div key={visibleRecentCount} ref={loadMoreRef} aria-hidden="true" className="h-px" />
          )}
        </section>
      )}
    </>
  );
}
