import { useState } from "react";
import { useTranslation } from "react-i18next";
import { UnlockForm } from "@/ui/components/unlock-form/UnlockForm";
import { ForgotPasswordScreen } from "@/ui/pages/unlock/ForgotPasswordScreen";
import { Button } from "@/ui/primitives/button";

export function UnlockScreen({ focusPassword }: { focusPassword: boolean }) {
  const { t } = useTranslation(["accounts", "common"]);
  const [forgotPassword, setForgotPassword] = useState(false);

  if (forgotPassword) {
    return <ForgotPasswordScreen onBack={() => setForgotPassword(false)} />;
  }

  return (
    <main className="flex h-full flex-col items-center gap-10 px-6 pt-35 pb-6 font-sans">
      <title>{`${t("common:unlock")} · ARX`}</title>
      <h1 className="text-3xl leading-tight font-bold text-brand">ARX</h1>
      <div className="flex w-full flex-col items-center gap-3">
        <UnlockForm focusPassword={focusPassword} />
        <Button type="button" variant="link" size="sm" onClick={() => setForgotPassword(true)}>
          {t("forgotPassword")}
        </Button>
      </div>
    </main>
  );
}
