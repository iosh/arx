import { Slot } from "radix-ui";
import type { ReactNode } from "react";

export function OnboardingCard({
  title,
  description,
  children,
  asChild = false,
}: Readonly<{
  title: string;
  description?: string;
  children: ReactNode;
  asChild?: boolean;
}>) {
  const Component = asChild ? Slot.Root : "section";

  return (
    <Component className="flex w-full max-w-onboarding flex-col gap-6 rounded-xl bg-card p-8 text-card-foreground shadow-onboarding">
      <title>{title} · ARX</title>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-snug font-semibold">{title}</h1>
        {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      <Slot.Slottable>{children}</Slot.Slottable>
    </Component>
  );
}
