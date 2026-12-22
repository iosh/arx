import { getVaultPasswordLength, VAULT_PASSWORD_MIN_LENGTH } from "@arx/core/wallet";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PasswordInput } from "@/ui/components/PasswordInput";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type ChangePasswordFormValues = {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
};

export function ChangePasswordPage() {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["settings", "onboarding", "common"]);
  const navigate = useNavigate();
  const id = useId();
  const formId = `${id}-form`;
  const currentId = `${id}-current`;
  const newId = `${id}-new`;
  const confirmId = `${id}-confirm`;

  const {
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    reset,
    formState: { errors, isValid },
  } = useForm<ChangePasswordFormValues>({
    defaultValues: { currentPassword: "", newPassword: "", confirmNewPassword: "" },
    mode: "onChange",
  });

  const changePassword = useWalletMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      wallet.changePassword({ currentPassword, newPassword }),
    gcTime: 0,
  });

  const pending = changePassword.isPending;
  const newPassword = useWatch({ control, name: "newPassword" });
  const newPasswordLength = getVaultPasswordLength(newPassword);
  const incorrectCurrent = errors.currentPassword?.type === "incorrectPassword";
  const confirmMismatch = errors.confirmNewPassword?.type === "validate";

  useBlocker({ shouldBlockFn: () => pending, enableBeforeUnload: false });

  const newPasswordHelper =
    newPasswordLength > 0 && newPasswordLength < VAULT_PASSWORD_MIN_LENGTH
      ? t("onboarding:passwordRemaining", { count: VAULT_PASSWORD_MIN_LENGTH - newPasswordLength })
      : t("onboarding:passwordMinimum", { count: VAULT_PASSWORD_MIN_LENGTH });

  function submit({ currentPassword, newPassword: nextPassword }: ChangePasswordFormValues) {
    changePassword.mutate(
      { currentPassword, newPassword: nextPassword },
      {
        onSuccess: (updated) => {
          if (!updated) {
            setError("currentPassword", { type: "incorrectPassword" });
            setFocus("currentPassword");
            return;
          }
          reset();
          toast.success(t("passwordChanged"));
          void navigate({ to: "/wallet/settings", replace: true, ignoreBlocker: true });
        },
        onSettled: () => changePassword.reset(),
      },
    );
  }

  return (
    <PageLayout
      title={t("changeUnlockPassword")}
      header={
        <PageHeader
          title={t("changeUnlockPassword")}
          onBack={() => void navigate({ to: "/wallet/settings", replace: true })}
          backLabel={t("backToSettings")}
        />
      }
      footer={
        <Button type="submit" form={formId} className="w-full" disabled={!isValid || pending} loading={pending}>
          {t("changeUnlockPassword")}
        </Button>
      }
    >
      <form id={formId} onSubmit={handleSubmit(submit)} aria-busy={pending} className="flex flex-col gap-4">
        <Field className="gap-2">
          <FieldLabel htmlFor={currentId} className="px-1 text-xs text-muted-foreground">
            {t("currentPassword")}
          </FieldLabel>
          <PasswordInput
            {...register("currentPassword", { required: true })}
            id={currentId}
            fieldLabel={t("currentPassword")}
            autoComplete="current-password"
            disabled={pending}
            aria-invalid={incorrectCurrent}
            aria-describedby={incorrectCurrent ? `${currentId}-error` : undefined}
          />
          {incorrectCurrent && (
            <InlineStatus id={`${currentId}-error`} tone="destructive" className="px-1">
              {t("common:incorrectPassword")}
            </InlineStatus>
          )}
        </Field>

        <Field className="gap-2">
          <FieldLabel htmlFor={newId} className="px-1 text-xs text-muted-foreground">
            {t("newPassword")}
          </FieldLabel>
          <PasswordInput
            {...register("newPassword", {
              validate: (value) => getVaultPasswordLength(value) >= VAULT_PASSWORD_MIN_LENGTH,
              deps: ["confirmNewPassword"],
            })}
            id={newId}
            fieldLabel={t("newPassword")}
            autoComplete="new-password"
            disabled={pending}
            aria-describedby={`${newId}-description`}
          />
          <FieldDescription id={`${newId}-description`} aria-live="polite" className="px-1">
            {newPasswordHelper}
          </FieldDescription>
        </Field>

        <Field className="gap-2">
          <FieldLabel htmlFor={confirmId} className="px-1 text-xs text-muted-foreground">
            {t("confirmNewPassword")}
          </FieldLabel>
          <PasswordInput
            {...register("confirmNewPassword", {
              required: true,
              validate: (value, values) => value === values.newPassword,
            })}
            id={confirmId}
            fieldLabel={t("confirmNewPassword")}
            autoComplete="new-password"
            disabled={pending}
            aria-invalid={confirmMismatch}
            aria-describedby={confirmMismatch ? `${confirmId}-error` : undefined}
          />
          {confirmMismatch && (
            <InlineStatus id={`${confirmId}-error`} tone="destructive" className="px-1">
              {t("onboarding:passwordMismatch")}
            </InlineStatus>
          )}
        </Field>
      </form>
    </PageLayout>
  );
}
