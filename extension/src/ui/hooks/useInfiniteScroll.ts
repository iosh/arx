import { useEffect, useRef, useState } from "react";

export function useInfiniteScroll({
  enabled,
  onLoadMore,
  rootMargin = "120px",
}: Readonly<{
  enabled: boolean;
  onLoadMore: () => void;
  rootMargin?: string;
}>) {
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  useEffect(() => {
    if (!enabled || !sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreRef.current();
        }
      },
      { rootMargin },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [enabled, sentinel, rootMargin]);

  return setSentinel;
}
