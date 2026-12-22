import { type AccountGroup, type AccountGroupId, type AccountId, AccountNotFoundError } from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { PasswordInput } from "@/ui/components/PasswordInput";
import { Callout } from "@/ui/layout/Callout";
import { CopyButton } from "@/ui/layout/CopyButton";
import { EmptyState } from "@/ui/layout/EmptyState";
import { InlineStatus } from "@/ui/layout/InlineStatus";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Button } from "@/ui/primitives/button";
import { Card } from "@/ui/primitives/card";
import { Field, FieldLabel } from "@/ui/primitives/field";
import { useVisibleAccounts } from "@/ui/wallet/accounts/accountQueries";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletError } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";
import { AccountAddressCard } from "./AccountAddressCard";

type ExportTarget = Readonly<{
  accountGroup: AccountGroup;
  accountId: AccountId;
}>;

export function ExportPrivateKeyPage({
  accountGroupId,
  accountId,
}: Readonly<{
  accountGroupId: AccountGroupId;
  accountId: string;
}>) {
  const { t } = useTranslation("accounts");
  const navigate = useNavigate();
  const { data: accountGroups } = useVisibleAccounts();
  const accountGroup = accountGroups?.find((candidate) => candidate.accountGroupId === accountGroupId);

  const account = accountGroup?.accounts.find((candidate) => candidate.accountId === accountId);
  const target: ExportTarget | undefined =
    accountGroup && account ? { accountGroup, accountId: account.accountId } : undefined;

  if (!accountGroups || target) return <ExportPrivateKeyFlow target={target} />;

  return (
    <PageLayout
      title={t("exportPrivateKey")}
      header={
        <PageHeader
          title={t("exportPrivateKey")}
          onBack={() => void navigate({ to: "/wallet/accounts", replace: true })}
          backLabel={t("backToAccounts")}
          subtitleSpace
        />
      }
    >
      <EmptyState
        className="my-auto"
        icon={<CircleAlert aria-hidden="true" className="size-5" />}
        title={t("accountUnavailable")}
        action={
          <Button asChild variant="secondary">
            <Link to="/wallet/accounts">{t("backToAccounts")}</Link>
          </Button>
        }
      />
    </PageLayout>
  );
}

function ExportPrivateKeyFlow({ target }: Readonly<{ target: ExportTarget | undefined }>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["accounts", "onboarding", "common"]);
  const router = useRouter();
  const reportError = useWalletError();
  const id = useId();
  const formId = `${id}-form`;
  const [privateKey, setPrivateKey] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isValid },
  } = useForm({ defaultValues: { password: "" }, mode: "onChange" });
  const incorrect = errors.password?.type === "incorrectPassword";
  const reveal = useWalletMutation({
    mutationFn: wallet.accounts.exportPrivateKey,
    gcTime: 0,
  });
  const pending = reveal.isPending;

  function submit({ password }: { password: string }, accountId: AccountId) {
    reveal.mutate(
      { accountId, password },
      {
        onSuccess: (exportedKey) => {
          if (exportedKey === null) {
            setError("password", { type: "incorrectPassword" });
            return;
          }
          reset();
          setPrivateKey(exportedKey);
        },
        onError: (error) => {
          // The shared account query removes this flow when the target disappears.
          if (isWalletApiError(error, AccountNotFoundError)) return;
          reportError(error);
        },
        onSettled: () => reveal.reset(),
      },
    );
  }

  function complete() {
    setPrivateKey(null);
    router.history.back();
  }

  return (
    <PageLayout
      title={t("exportPrivateKey")}
      header={
        <PageHeader
          title={t("exportPrivateKey")}
          subtitle={target ? getAccountName(target.accountGroup, t) : undefined}
          subtitleSpace
        />
      }
      footer={
        privateKey === null ? (
          <Button
            type="submit"
            form={formId}
            className="w-full"
            disabled={!isValid || pending || !target}
            loading={pending}
          >
            {t("showPrivateKey")}
          </Button>
        ) : (
          <Button type="button" className="w-full" onClick={complete}>
            {t("onboarding:complete")}
          </Button>
        )
      }
    >
      <form
        id={formId}
        onSubmit={
          target && privateKey === null ? handleSubmit((values) => submit(values, target.accountId)) : undefined
        }
        aria-busy={pending}
        className="flex flex-col gap-3"
      >
        <Callout tone="warning">{t("privateKeyWarning")}</Callout>

        <AccountAddressCard accountGroup={target?.accountGroup} accountId={target?.accountId} copyable={false} />

        {privateKey === null ? (
          <Field className="gap-2">
            <FieldLabel htmlFor={id} className="px-1 text-xs text-muted-foreground">
              {t("common:unlockPassword")}
            </FieldLabel>
            <PasswordInput
              {...register("password", { required: true })}
              id={id}
              fieldLabel={t("common:unlockPassword")}
              placeholder={t("onboarding:unlockPasswordPlaceholder")}
              autoComplete="current-password"
              className="pl-3.5 font-semibold"
              disabled={pending || !target}
              aria-invalid={incorrect}
              aria-describedby={incorrect ? `${id}-description` : undefined}
            />
            {incorrect && (
              <InlineStatus id={`${id}-description`} tone="destructive" className="px-1">
                {t("common:incorrectPassword")}
              </InlineStatus>
            )}
          </Field>
        ) : (
          <PrivateKeyCard privateKey={privateKey} />
        )}
      </form>
    </PageLayout>
  );
}

function PrivateKeyCard({ privateKey }: Readonly<{ privateKey: string }>) {
  const { t } = useTranslation("accounts");

  return (
    <Card aria-label={t("privateKey")} className="gap-3 p-4">
      <p dir="ltr" className="font-mono text-sm leading-relaxed font-medium break-all">
        {privateKey}
      </p>
      <CopyButton
        variant="secondary"
        size="sm"
        className="w-fit"
        value={privateKey}
        label={t("copyPrivateKey")}
        copiedLabel={t("privateKeyCopied")}
        failedLabel={t("copyPrivateKeyFailed")}
      >
        {t("copyPrivateKey")}
      </CopyButton>
    </Card>
  );
}
