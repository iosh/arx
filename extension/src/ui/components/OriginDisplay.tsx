import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { useState } from "react";
import { parse } from "tldts";
import { readSiteIcons } from "@/platform/siteIcons";

type OriginParts = Readonly<{
  mutedPrefix: string;
  primary: string;
}>;

export const parseOriginDisplay = (origin: string): OriginParts => {
  try {
    const url = new URL(origin);
    const portSuffix = url.port ? `:${url.port}` : "";
    const parsed = parse(url.hostname);

    if (parsed.domain && parsed.subdomain) {
      return {
        mutedPrefix: `${parsed.subdomain}.`,
        primary: `${parsed.domain}${portSuffix}`,
      };
    }

    return {
      mutedPrefix: "",
      primary: `${url.hostname}${portSuffix}`,
    };
  } catch {
    return { mutedPrefix: "", primary: origin };
  }
};

export function OriginDisplay({ origin, className }: { origin: string; className?: string }) {
  const { mutedPrefix, primary } = parseOriginDisplay(origin);

  return (
    <span className={cn("truncate", className)} title={origin}>
      {mutedPrefix && <span className="text-muted-foreground">{mutedPrefix}</span>}
      <span>{primary}</span>
    </span>
  );
}

const getFallbackInitial = (origin: string): string => {
  const { primary } = parseOriginDisplay(origin);
  const firstChar = primary.trim().charAt(0).toUpperCase();
  return firstChar || "?";
};

export function SiteIcon({ origin, className }: { origin: string; className?: string }) {
  const { data: icons } = useQuery({
    queryKey: ["platform", "siteIcons"],
    queryFn: readSiteIcons,
    staleTime: 60_000,
  });
  const src = icons?.[origin];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={cn("size-9 shrink-0 rounded-full border border-border bg-card object-cover", className)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-sm font-semibold text-muted-foreground select-none",
        className,
      )}
    >
      {getFallbackInitial(origin)}
    </span>
  );
}
