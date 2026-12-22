import type { AccountGroup, AccountId, KeySourceId } from "@arx/core/wallet";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { getAccountName } from "@/ui/components/accounts/getAccountName";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type CreationTarget = Readonly<{ keySourceId: KeySourceId; walletName: string }>;
type MoveCandidate = Readonly<{ accountGroup: AccountGroup; accountId: AccountId; target: CreationTarget }>;

export function useAccountCreation(onComplete?: () => void) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("accounts");
  const formatError = useWalletErrorMessage();
  const [moveError, setMoveError] = useState<string | null>(null);
  const creation = useWalletMutation({
    mutationFn: ({ keySourceId }: CreationTarget) => wallet.accounts.create(keySourceId),
  });
  const moving = useWalletMutation({
    mutationFn: wallet.accounts.move,
  });
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const candidate: MoveCandidate | null =
    creation.isSuccess && creation.data.status === "move-available"
      ? { accountGroup: creation.data.accountGroup, accountId: creation.data.accountId, target: creation.variables }
      : null;

  function complete() {
    setMoveError(null);
    creation.reset();
    onComplete?.();
  }

  function create(target: CreationTarget, button: HTMLElement) {
    returnFocusRef.current = button;
    setMoveError(null);
    toast.dismiss();
    creation.mutate(target, {
      onSuccess: (result) => {
        if (result.status === "created") {
          toast.success(t("accountCreated"));
          complete();
        }
      },
    });
  }

  function move({ accountId, target }: MoveCandidate) {
    setMoveError(null);
    moving.mutate(
      { accountId, keySourceId: target.keySourceId },
      {
        onSuccess: (movedGroup) => {
          toast.success(
            t("accountMoved", {
              accountName: getAccountName(movedGroup, t),
              walletName: target.walletName,
            }),
          );
          complete();
        },
        onError: (cause) => {
          const message = formatError(cause);
          if (message) setMoveError(message);
        },
      },
    );
  }

  function cancel() {
    setMoveError(null);
    creation.reset();
  }

  return {
    isPending: creation.isPending || moving.isPending,
    creatingSourceId: creation.isPending ? creation.variables.keySourceId : null,
    candidate,
    moveError,
    returnFocusRef,
    create,
    move,
    cancel,
  };
}
