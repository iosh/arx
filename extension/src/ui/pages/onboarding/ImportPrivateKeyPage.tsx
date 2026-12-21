import { type CreateFromPrivateKeyInput, EIP155_NAMESPACE } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { Navigate, useBlocker } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { PrivateKeyAddressPreview, PrivateKeyInput } from "@/ui/components/accounts/PrivateKeyImport";
import { OnboardingCard, OnboardingLayout } from "@/ui/layout/OnboardingLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { usePrivateKeyAccountPreview } from "@/ui/wallet/accounts/usePrivateKeyAccountPreview";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { CreatePasswordForm } from "./CreatePasswordForm";

export function ImportPrivateKeyPage() {
  const [password, setPassword] = useState<string | null>(null);

  return password === null ? (
    <CreatePasswordForm totalSteps={2} onSubmit={setPassword} />
  ) : (
    <PrivateKeyForm password={password} onBack={() => setPassword(null)} />
  );
}

type PrivateKeyAccount = NonNullable<Awaited<ReturnType<WalletClient["accounts"]["previewPrivateKeyAccount"]>>>;

function PrivateKeyForm({ password, onBack }: { password: string; onBack: () => void }) {
  const { client: wallet, status } = useWallet();
  const { t } = useTranslation(["onboarding", "accounts"]);
  const namespaceUi = getNamespaceUi(EIP155_NAMESPACE);
  const id = useId();
  const { mutateAsync: createWallet, reset: resetImport } = useWalletMutation({
    mutationFn: (input: CreateFromPrivateKeyInput) => wallet.createFromPrivateKey(input),
    gcTime: 0,
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { isSubmitting: pending },
  } = useForm({ defaultValues: { privateKey: "" } });
  const privateKey = useWatch({ control, name: "privateKey" }).trim();
  const { account, invalid } = usePrivateKeyAccountPreview({ privateKey, namespace: EIP155_NAMESPACE });

  useBlocker({ shouldBlockFn: () => pending, enableBeforeUnload: false });

  async function importWallet(account: PrivateKeyAccount) {
    await createWallet({ password, privateKey, namespace: account.namespace }).catch(() => undefined);
    resetImport();
  }

  // Initialization is published before the response; exit only after this submission settles.
  // The previous render's submission blocker is still installed until its effect updates.
  if (status !== "uninitialized" && !pending) return <Navigate to="/onboarding" replace ignoreBlocker />;

  return (
    <OnboardingLayout progress={{ current: 2, total: 2 }} onBack={onBack} backDisabled={pending}>
      <OnboardingCard
        asChild
        title={t("importPrivateKey")}
        description={t(namespaceUi.privateKeyImport.descriptionKey)}
      >
        <form
          onSubmit={account ? handleSubmit(() => importWallet(account)) : undefined}
          autoComplete="off"
          aria-busy={pending}
        >
          <Field>
            <FieldLabel htmlFor={id}>{t("accounts:privateKey")}</FieldLabel>
            <PrivateKeyInput
              {...register("privateKey")}
              id={id}
              disabled={pending}
              aria-invalid={invalid}
              aria-describedby={`${id}-description`}
            />
            <FieldDescription id={`${id}-description`} aria-live="polite">
              {invalid ? (
                <span className="text-destructive-foreground">{t("privateKeyIncorrect")}</span>
              ) : (
                t(namespaceUi.privateKeyImport.formatHintKey)
              )}
            </FieldDescription>
          </Field>
          {account && <PrivateKeyAddressPreview account={account} />}
          <Button type="submit" size="lg" className="w-full" disabled={!account || pending} loading={pending}>
            {t("importPrivateKeyAction")}
          </Button>
        </form>
      </OnboardingCard>
    </OnboardingLayout>
  );
}
