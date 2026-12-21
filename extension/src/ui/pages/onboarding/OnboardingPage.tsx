import { Link } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import browser from "webextension-polyfill";
import { LanguageMenu } from "@/ui/i18n/LanguageMenu";
import { OnboardingCard, OnboardingLayout } from "@/ui/layout/OnboardingLayout";
import { Button } from "@/ui/primitives/button";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

export function OnboardingPage() {
  const { status } = useWallet();
  return status === "uninitialized" ? <WelcomeScreen /> : <OpenWalletScreen />;
}

function WelcomeScreen() {
  const { t } = useTranslation("onboarding");

  return (
    <OnboardingLayout headerAction={<LanguageMenu />}>
      <OnboardingCard title={t("welcomeTitle")}>
        <Button asChild size="lg" className="w-full">
          <Link to="/onboarding/create-wallet">{t("createWallet")}</Link>
        </Button>
        <div className="flex flex-col gap-3">
          <h2 className="text-xs text-muted-foreground">{t("existingWallet")}</h2>
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link to="/onboarding/import-mnemonic">{t("importRecoveryPhrase")}</Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link to="/onboarding/import-private-key">{t("importPrivateKey")}</Link>
          </Button>
        </div>
      </OnboardingCard>
    </OnboardingLayout>
  );
}

function OpenWalletScreen() {
  const { t } = useTranslation("onboarding");

  return (
    <OnboardingLayout>
      <OnboardingCard title={t("walletReadyTitle")} description={t("openWalletDescription")}>
        <Button type="button" size="lg" className="w-full" onClick={() => browser.action.openPopup()}>
          <Wallet aria-hidden="true" />
          {t("openWallet")}
        </Button>
      </OnboardingCard>
    </OnboardingLayout>
  );
}
