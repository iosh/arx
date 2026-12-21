import { cn } from "cn";
import { Eye, EyeOff } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Callout } from "@/ui/layout/Callout";
import { OnboardingCard } from "@/ui/layout/OnboardingLayout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/primitives/alert-dialog";
import { Button } from "@/ui/primitives/button";
import type { MnemonicWord } from "./mnemonic";

export function MnemonicDisplay({
  mode = "backup",
  words,
  walletName,
  pending,
  loading = false,
  deferDisabled = false,
  deferError,
  onClearDeferError,
  onContinue,
  onDefer,
}: {
  mode?: "backup" | "view";
  words: readonly MnemonicWord[] | undefined;
  walletName?: string;
  pending: boolean;
  loading?: boolean;
  deferDisabled?: boolean;
  deferError?: string | null;
  onClearDeferError?: () => void;
  onContinue: () => void;
  onDefer?: (returnFocusElement: HTMLButtonElement | null) => boolean | Promise<boolean>;
}) {
  const { t } = useTranslation(["onboarding", "common"]);
  const [visible, setVisible] = useState(false);
  const [hasRevealed, setHasRevealed] = useState(false);
  const hintId = useId();
  const viewing = mode === "view";
  const blocked = pending || !words;

  return (
    <OnboardingCard
      title={t(viewing ? "viewPhraseTitle" : "backupTitle")}
      description={viewing ? words && t("viewPhraseWordsDescription", { count: words.length }) : t("backupDescription")}
    >
      {walletName && <p className="text-sm font-semibold wrap-anywhere">{walletName}</p>}
      <div className="relative flex min-h-50 flex-col gap-2 rounded-xl bg-background px-4 py-3">
        <div className="flex h-7 items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            {words && t("phraseWordCount", { count: words.length })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={
              visible
                ? "h-7 gap-1.5 rounded-lg px-1.5 text-xs font-medium text-muted-foreground"
                : "absolute inset-0 z-10 h-full w-full flex-col gap-1.5 rounded-xl bg-scrim p-4 hover:bg-scrim"
            }
            aria-label={visible ? t("hidePhrase") : t("showPhrase")}
            aria-describedby={visible ? undefined : hintId}
            disabled={blocked}
            onClick={() => {
              setVisible((current) => !current);
              setHasRevealed(true);
            }}
          >
            {visible ? (
              <>
                <EyeOff aria-hidden="true" className="size-3.5" />
                {t("hidePhraseAction")}
              </>
            ) : (
              <>
                <span className="flex items-center gap-2 text-sm font-semibold text-brand">
                  <Eye aria-hidden="true" className="size-4" />
                  {t("showPhrase")}
                </span>
                <span id={hintId} className="text-xs font-normal text-muted-foreground">
                  {t("showPhraseHint")}
                </span>
              </>
            )}
          </Button>
        </div>
        <ol
          className={cn(
            "grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-4 gap-y-1 font-mono",
            !visible && "blur-[5px]",
          )}
          aria-hidden={!visible}
        >
          {words?.map(({ position, word }) => (
            <li key={position} className="flex h-8 min-w-0 items-center gap-2">
              <span className="w-5 shrink-0 select-none text-right text-xs text-muted-foreground tabular-nums">
                {position}
              </span>
              <span lang="en" className="text-base leading-6 font-medium">
                {visible ? word : "••••••"}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <Callout tone="warning">{t("phraseWarning")}</Callout>
      <div className="flex flex-col items-center gap-2.5">
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={blocked || (!viewing && !hasRevealed)}
          onClick={onContinue}
        >
          {t(viewing ? "complete" : "common:continue")}
        </Button>
        {onDefer && (
          <DeferBackupDialog
            onConfirm={onDefer}
            onOpen={() => {
              setVisible(false);
              onClearDeferError?.();
            }}
            onClose={() => onClearDeferError?.()}
            error={deferError}
            pending={pending}
            loading={loading}
            disabled={deferDisabled || !words}
          />
        )}
      </div>
    </OnboardingCard>
  );
}

function DeferBackupDialog({
  onConfirm,
  onOpen,
  onClose,
  error,
  pending,
  loading,
  disabled,
}: {
  onConfirm: (returnFocusElement: HTMLButtonElement | null) => boolean | Promise<boolean>;
  onOpen: () => void;
  onClose: () => void;
  error?: string | null;
  pending: boolean;
  loading: boolean;
  disabled: boolean;
}) {
  const { t } = useTranslation("onboarding");
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const blocked = pending || disabled;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (pending) return;
        if (nextOpen) onOpen();
        else onClose();
        setOpen(nextOpen);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="sm"
          className="font-normal text-muted-foreground"
          disabled={blocked}
        >
          {t("deferBackup")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent aria-busy={pending}>
        <div className="flex flex-col gap-2">
          <AlertDialogTitle>{t("deferBackupTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("deferBackupDescription")}</AlertDialogDescription>
        </div>
        {error && <Callout tone="destructive">{error}</Callout>}
        <div className="flex flex-wrap justify-end gap-2.5">
          <AlertDialogAction asChild>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-10 font-medium"
              disabled={blocked}
              loading={loading && pending}
              onClick={async (event) => {
                event.preventDefault();
                const shouldClose = await onConfirm(triggerRef.current);
                if (shouldClose) setOpen(false);
              }}
            >
              {t("enterWallet")}
            </Button>
          </AlertDialogAction>
          <AlertDialogCancel asChild>
            <Button type="button" size="sm" className="h-10" disabled={pending}>
              {t("continueBackup")}
            </Button>
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
