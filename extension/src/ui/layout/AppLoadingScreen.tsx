import { useTranslation } from "react-i18next";

import { Spinner } from "@/ui/primitives/spinner";
import { OnboardingLayout } from "./OnboardingLayout";

export type AppSurface = "popup" | "onboarding";

export function AppLoadingScreen({ surface = "popup" }: Readonly<{ surface?: AppSurface }>) {
  const { t } = useTranslation("common");

  if (surface === "onboarding") {
    return (
      <OnboardingLayout>
        <Spinner aria-label={t("starting")} className="size-5 text-muted-foreground" />
      </OnboardingLayout>
    );
  }

  return (
    <main className="flex h-full flex-col items-center justify-center gap-6 px-4 py-6 font-sans">
      <div className="text-3xl leading-tight font-bold text-brand">ARX</div>
      <Spinner aria-label={t("starting")} className="size-5 text-muted-foreground" />
    </main>
  );
}
