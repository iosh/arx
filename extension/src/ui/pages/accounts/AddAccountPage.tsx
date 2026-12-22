import { Link, useRouter } from "@tanstack/react-router";
import { ChevronRight, Download, ExternalLink, Key, Plus, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import browser from "webextension-polyfill";
import { ConfirmAccountMoveSheet } from "@/ui/components/accounts/ConfirmAccountMoveSheet";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Spinner } from "@/ui/primitives/spinner";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useAccountCreation } from "./useAccountCreation";

const actionRowClassName =
  "flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45";

export function AddAccountPage() {
  const { t } = useTranslation(["accounts", "onboarding", "common"]);
  const router = useRouter();
  const createPath = router.buildLocation({ to: "/onboarding/add-wallet/create" }).href;
  const importPath = router.buildLocation({ to: "/onboarding/add-wallet/import" }).href;
  const { data: targets } = useMnemonicSources();
  const creation = useAccountCreation(() => router.history.back());
  const { candidate } = creation;

  return (
    <PageLayout title={t("common:add")} header={<PageHeader title={t("common:add")} />}>
      <ListCard className="min-h-16">
        {targets?.length === 0 ? (
          <p className="flex min-h-14 items-center px-4 text-sm text-muted-foreground">{t("noHdWallet")}</p>
        ) : (
          targets?.map((source) => (
            <button
              key={source.keySourceId}
              type="button"
              disabled={creation.isPending}
              className={actionRowClassName}
              onClick={(event) =>
                creation.create({ keySourceId: source.keySourceId, walletName: source.name }, event.currentTarget)
              }
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                {creation.creatingSourceId === source.keySourceId ? (
                  <Spinner aria-label={t("creatingAccount")} />
                ) : (
                  <Plus aria-hidden="true" className="size-4" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold">{t("createAccount")}</span>
                <span className="text-xs text-muted-foreground wrap-anywhere">
                  {t("addToWallet", { walletName: source.name })}
                </span>
              </span>
            </button>
          ))
        )}
      </ListCard>

      <ListCard>
        <a
          href={`${browser.runtime.getURL("/onboarding.html")}#${createPath}`}
          target="_blank"
          rel="noopener noreferrer"
          className={actionRowClassName}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
            <Wallet aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">{t("onboarding:createWallet")}</span>
            <span className="text-xs text-muted-foreground wrap-anywhere">
              {t("onboarding:createWalletDescription")}
            </span>
          </span>
          <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-placeholder" />
        </a>

        <a
          href={`${browser.runtime.getURL("/onboarding.html")}#${importPath}`}
          target="_blank"
          rel="noopener noreferrer"
          className={actionRowClassName}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
            <Download aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">{t("onboarding:importRecoveryPhrase")}</span>
            <span className="text-xs text-muted-foreground wrap-anywhere">
              {t("onboarding:importRecoveryPhraseDescription")}
            </span>
          </span>
          <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-placeholder" />
        </a>
      </ListCard>

      <ListCard>
        <Link to="/wallet/accounts/import-private-key" className={actionRowClassName}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
            <Key aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">{t("onboarding:importPrivateKey")}</span>
            <span className="text-xs text-muted-foreground wrap-anywhere">{t("privateKeyImportDescription")}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-placeholder" />
        </Link>
      </ListCard>

      {candidate && (
        <ConfirmAccountMoveSheet
          accountGroup={candidate.accountGroup}
          accountId={candidate.accountId}
          walletName={candidate.target.walletName}
          isPending={creation.isPending}
          error={creation.moveError}
          onCancel={creation.cancel}
          onConfirm={() => creation.move(candidate)}
          returnFocusRef={creation.returnFocusRef}
        />
      )}
    </PageLayout>
  );
}
