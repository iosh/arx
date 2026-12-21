import { type KeySource, type KeySourceId, KeySourceNotFoundError, WalletLockedError } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { Navigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { PasswordInput } from "@/ui/components/PasswordInput";
import { OnboardingCard, OnboardingLayout } from "@/ui/layout/OnboardingLayout";
import { Button } from "@/ui/primitives/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicWallet } from "@/ui/wallet/keyring/keySourceQueries";
import { useConfirmMnemonicBackup } from "@/ui/wallet/keyring/useConfirmMnemonicBackup";
import { MnemonicBackup } from "./mnemonic/MnemonicBackup";
import { MnemonicDisplay } from "./mnemonic/MnemonicDisplay";
import type { MnemonicWord } from "./mnemonic/mnemonic";

export function BackupMnemonicPage({ keySourceId }: { keySourceId: KeySourceId }) {
  const { status } = useWallet();
  const { t } = useTranslation(["onboarding", "accounts"]);
  const { data: mnemonicWallet } = useMnemonicWallet(keySourceId);

  if (status === "uninitialized") return <Navigate to="/onboarding" replace />;

  if (mnemonicWallet === null) {
    return (
      <OnboardingLayout>
        <OnboardingCard title={t("viewPhraseTitle")} description={t("viewPhraseDescription")}>
          <p className="text-sm text-muted-foreground">{t("accounts:walletUnavailable")}</p>
        </OnboardingCard>
      </OnboardingLayout>
    );
  }

  return <MnemonicWalletFlow keySourceId={keySourceId} source={mnemonicWallet} />;
}

function MnemonicWalletFlow({
  keySourceId,
  source,
}: {
  keySourceId: KeySourceId;
  source: Extract<KeySource, { type: "bip39" }> | undefined;
}) {
  const [words, setWords] = useState<readonly MnemonicWord[] | null>(null);
  const confirmBackup = useConfirmMnemonicBackup();

  function complete() {
    setWords(null);
    window.close();
  }

  if (!words || !source) {
    return (
      <OnboardingLayout>
        <RevealMnemonicForm
          keySourceId={keySourceId}
          walletName={source?.name}
          disabled={!source}
          onReveal={(mnemonic) => setWords(mnemonic.split(" ").map((word, index) => ({ position: index + 1, word })))}
        />
      </OnboardingLayout>
    );
  }

  if (source.backupStatus === "confirmed") {
    return (
      <OnboardingLayout>
        <MnemonicDisplay
          mode="view"
          words={words}
          walletName={source.name}
          pending={confirmBackup.isPending}
          onContinue={complete}
        />
      </OnboardingLayout>
    );
  }

  return (
    <MnemonicBackup
      words={words}
      walletName={source.name}
      totalSteps={2}
      pending={confirmBackup.isPending}
      onComplete={() => confirmBackup.mutate(keySourceId, { onSuccess: complete })}
    />
  );
}

function RevealMnemonicForm({
  keySourceId,
  onReveal,
  walletName,
  disabled,
}: {
  keySourceId: KeySourceId;
  onReveal: (mnemonic: string) => void;
  walletName?: string;
  disabled: boolean;
}) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("onboarding");
  const { t: walletText } = useTranslation("common");
  const id = useId();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting: pending, isValid },
  } = useForm({ defaultValues: { password: "" }, mode: "onChange" });
  const incorrect = errors.password?.type === "incorrectPassword";

  async function submit({ password }: { password: string }) {
    try {
      const unlocked = await wallet.unlock(password);
      if (!unlocked) {
        setError("password", { type: "incorrectPassword" });
        return;
      }

      const mnemonic = await wallet.keySources.exportMnemonic({ keySourceId, password });
      if (mnemonic === null) {
        setError("password", { type: "incorrectPassword" });
        return;
      }

      onReveal(mnemonic);
    } catch (error) {
      // The shared lock and source state determine the page after these refusals.
      if (isWalletApiError(error, WalletLockedError) || isWalletApiError(error, KeySourceNotFoundError)) return;
      throw error;
    }
  }

  return (
    <OnboardingCard asChild title={t("viewPhraseTitle")} description={t("viewPhraseDescription")}>
      <form aria-busy={pending} onSubmit={handleSubmit(submit)}>
        <p className="min-h-5 text-sm font-semibold wrap-anywhere">{walletName}</p>
        <Field>
          <FieldLabel htmlFor={id}>{walletText("unlockPassword")}</FieldLabel>
          <PasswordInput
            {...register("password", { required: true })}
            id={id}
            fieldLabel={walletText("unlockPassword")}
            placeholder={t("unlockPasswordPlaceholder")}
            autoComplete="current-password"
            disabled={pending || disabled}
            aria-invalid={incorrect}
            aria-describedby={`${id}-description`}
          />
          <FieldDescription id={`${id}-description`} aria-live="polite">
            {incorrect && <span className="text-destructive-foreground">{walletText("incorrectPassword")}</span>}
          </FieldDescription>
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={!isValid || pending || disabled} loading={pending}>
          {walletText("continue")}
        </Button>
      </form>
    </OnboardingCard>
  );
}
