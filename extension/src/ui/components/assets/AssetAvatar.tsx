export function AssetAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-muted-foreground"
    >
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  );
}
