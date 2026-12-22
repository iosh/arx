import { EIP155_NAMESPACE } from "@arx/core/wallet";
import { useNavigate } from "@tanstack/react-router";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { PrivateKeyAddressPreview, PrivateKeyInput } from "@/ui/components/accounts/PrivateKeyImport";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { getNamespaceUi } from "@/ui/namespaces";
import { Button } from "@/ui/primitives/button";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { usePrivateKeyAccountPreview } from "@/ui/wallet/accounts/usePrivateKeyAccountPreview";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export function ImportPrivateKeyPage() {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["onboarding", "accounts"]);
  const navigate = useNavigate();
  const id = useId();
  const formId = `${id}-form`;
  const namespaceUi = getNamespaceUi(EIP155_NAMESPACE);

  const {
    register,
    control,
    handleSubmit,
    formState: { isSubmitting: pending },
  } = useForm({ defaultValues: { privateKey: "" } });

  const privateKey = useWatch({ control, name: "privateKey" }).trim();
  const { account, invalid } = usePrivateKeyAccountPreview({ privateKey, namespace: EIP155_NAMESPACE });
  const {
    mutateAsync: importPrivateKey,
    data: importResult,
    reset: resetImport,
  } = useWalletMutation({ mutationFn: wallet.keySources.importPrivateKey, gcTime: 0 });

  const duplicateGroup = importResult?.status === "duplicate" ? importResult.accountGroup : undefined;
  let fieldError: string | undefined;
  if (duplicateGroup) {
    fieldError = t("accounts:privateKeyAlreadyImported", { accountName: getAccountName(duplicateGroup, t) });
  } else if (invalid) {
    fieldError = t("onboarding:privateKeyIncorrect");
  }

  async function importAccount(preview: NonNullable<typeof account>) {
    const result = await importPrivateKey(
      { privateKey, namespace: preview.namespace },
      {
        onSuccess: (result) => {
          if (result.status === "added") void navigate({ to: "/wallet/accounts", replace: true });
        },
      },
    ).catch(() => undefined);
    if (result?.status !== "duplicate") resetImport();
  }

  return (
    <PageLayout
      title={t("onboarding:importPrivateKey")}
      header={<PageHeader title={t("onboarding:importPrivateKey")} />}
      footer={
        <Button
          type="submit"
          form={formId}
          className="w-full"
          disabled={!account || Boolean(duplicateGroup) || pending}
          loading={pending}
        >
          {t("onboarding:importPrivateKeyAction")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={account && !duplicateGroup ? handleSubmit(() => importAccount(account)) : undefined}
        autoComplete="off"
        aria-busy={pending}
        className="flex flex-col gap-3"
      >
        <Field className="gap-2">
          <FieldLabel htmlFor={id} className="px-1 text-xs text-muted-foreground">
            {t("accounts:privateKey")}
          </FieldLabel>
          <PrivateKeyInput
            {...register("privateKey", { onChange: resetImport })}
            id={id}
            surface="popup"
            disabled={pending}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={`${id}-description`}
          />
          {fieldError ? (
            <InlineStatus id={`${id}-description`} tone="destructive" className="px-1">
              {fieldError}
            </InlineStatus>
          ) : (
            <FieldDescription id={`${id}-description`} aria-live="polite" className="px-1">
              {t(namespaceUi.privateKeyImport.formatHintKey)}
            </FieldDescription>
          )}
        </Field>

        {account && (
          <PrivateKeyAddressPreview
            account={account}
            className="rounded-2xl bg-card text-card-foreground dark:border dark:border-border/60"
          />
        )}
      </form>
    </PageLayout>
  );
}
