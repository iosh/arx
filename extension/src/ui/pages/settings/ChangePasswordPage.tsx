import { getVaultPasswordLength, VAULT_PASSWORD_MIN_LENGTH } from "@arx/core/wallet";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PageHeader } from "@/ui/components/PageHeader";
import { PasswordInput } from "@/ui/components/PasswordInput";
import { Button } from "@/ui/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/components/ui/field";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type ChangePasswordFormValues = {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
};

const inputGroupClassName =
  "border-border bg-card [&_[data-slot=input-group-addon]]:pr-2 [&_button]:size-7 [&_button]:rounded-md";

export function ChangePasswordPage() {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["wallet", "onboarding"]);
  const navigate = useNavigate();
  const id = useId();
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
    <main className="flex h-full flex-col font-sans">
      <title>{`${t("changeUnlockPassword")} · ARX`}</title>
      <PageHeader
        title={t("changeUnlockPassword")}
        onBack={() => void navigate({ to: "/wallet/settings", replace: true })}
        backLabel={t("backToSettings")}
      />

      <form onSubmit={handleSubmit(submit)} aria-busy={pending} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3.5 pt-1 pb-3.5">
          <Field className="gap-2">
            <FieldLabel htmlFor={currentId} className="px-1 text-xs text-muted-foreground">
              {t("currentPassword")}
            </FieldLabel>
            <PasswordInput
              {...register("currentPassword", { required: true })}
              id={currentId}
              fieldLabel={t("currentPassword")}
              groupClassName={inputGroupClassName}
              autoComplete="current-password"
              disabled={pending}
              aria-invalid={incorrectCurrent}
              aria-describedby={incorrectCurrent ? `${currentId}-error` : undefined}
            />
            {incorrectCurrent && (
              <FieldDescription
                id={`${currentId}-error`}
                role="alert"
                className="flex items-center gap-1.5 px-1 text-destructive-foreground"
              >
                <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
                {t("incorrectPassword")}
              </FieldDescription>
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
              groupClassName={inputGroupClassName}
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
              groupClassName={inputGroupClassName}
              autoComplete="new-password"
              disabled={pending}
              aria-invalid={confirmMismatch}
              aria-describedby={confirmMismatch ? `${confirmId}-error` : undefined}
            />
            {confirmMismatch && (
              <FieldDescription
                id={`${confirmId}-error`}
                aria-live="polite"
                className="px-1 text-destructive-foreground"
              >
                {t("onboarding:passwordMismatch")}
              </FieldDescription>
            )}
          </Field>
        </div>

        <footer className="shrink-0 px-3.5 pt-2 pb-3.5">
          <Button
            type="submit"
            className="w-full aria-busy:opacity-70"
            disabled={!isValid || pending}
            loading={pending}
          >
            {t("changeUnlockPassword")}
          </Button>
        </footer>
      </form>
    </main>
  );
}
