import { CircleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/ui/primitives/button";
import type { AppSurface } from "./AppLoadingScreen";
import { OnboardingLayout } from "./OnboardingLayout";

export function AppErrorScreen({ surface = "popup" }: Readonly<{ surface?: AppSurface }>) {
  const { t } = useTranslation("common");

  if (surface === "onboarding") {
    return (
      <OnboardingLayout>
        <div role="alert" className="flex w-full flex-col items-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <CircleAlert aria-hidden="true" className="size-5" />
          </div>
          <h1 className="mt-1 text-3xl leading-snug font-semibold">{t("pageUnavailable")}</h1>
        </div>
        <Button type="button" onClick={() => location.reload()} size="lg" className="w-full">
          {t("reload")}
        </Button>
      </OnboardingLayout>
    );
  }

  return (
    <main className="flex h-full flex-col font-sans">
      <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 px-6 pb-8 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <CircleAlert aria-hidden="true" className="size-5" />
        </div>
        <h1 className="mt-1 text-lg font-semibold">{t("pageUnavailable")}</h1>
      </div>
      <footer className="shrink-0 border-t border-border/60 px-4 py-3.5">
        <Button type="button" onClick={() => location.reload()} className="w-full">
          {t("reload")}
        </Button>
      </footer>
    </main>
  );
}
