import type { AccountGroup, AccountId, AddMnemonicSourceInput } from "@arx/core/wallet";
import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useMnemonicSources } from "@/ui/wallet/keyring/keySourceQueries";
import { useWalletErrorMessage } from "@/ui/wallet/useWalletError";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

export type AddMnemonicWalletInput = Pick<AddMnemonicSourceInput, "mnemonic" | "backupStatus">;
export type AddMnemonicWalletContext = Readonly<{
  onAdded(): void;
}>;

type AdditionOptions = {
  onDuplicate?(walletName: string): void;
  onError?(error: unknown): void;
  returnFocusElement?: HTMLElement | null | undefined;
};

type MoveCandidate = Readonly<{ accountGroup: AccountGroup; accountId: AccountId; input: AddMnemonicSourceInput }>;

export function useAddMnemonicWallet({ onAdded }: AddMnemonicWalletContext) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation("accounts");
  const { data: sources } = useMnemonicSources();
  const formatError = useWalletErrorMessage();
  const [moveError, setMoveError] = useState<string | null>(null);
  const addition = useWalletMutation({
    mutationFn: wallet.keySources.addMnemonic,
    gcTime: 0,
  });
  const confirmation = useWalletMutation({
    mutationFn: wallet.keySources.addMnemonicAndMoveAccount,
    gcTime: 0,
  });
  const returnFocusRef = useRef<HTMLElement | null>(null);
  useBlocker({ shouldBlockFn: () => confirmation.isPending, enableBeforeUnload: false });

  // False keeps the caller's form or deferred-backup confirmation open.
  async function add({ mnemonic, backupStatus }: AddMnemonicWalletInput, options: AdditionOptions) {
    if (!sources) return false;
    returnFocusRef.current =
      options.returnFocusElement ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    let number = sources.length + 1;
    let name = t("defaultWalletName", { number });
    while (sources.some((source) => source.name === name)) name = t("defaultWalletName", { number: ++number });

    const result = await addition.mutateAsync(
      { mnemonic, backupStatus, name },
      {
        onError: options.onError,
        onSuccess: (result) => {
          if (result.status === "added") onAdded();
          else if (result.status === "duplicate") options.onDuplicate?.(result.walletName);
        },
        onSettled: (result) => {
          if (result?.status !== "move-available") addition.reset();
        },
      },
    );
    return result.status === "added" || result.status === "move-available";
  }

  const candidate: MoveCandidate | null =
    addition.isSuccess && addition.data.status === "move-available"
      ? { accountGroup: addition.data.accountGroup, accountId: addition.data.accountId, input: addition.variables }
      : null;

  function confirmMove({ accountId, input }: MoveCandidate) {
    setMoveError(null);
    confirmation.mutate(
      { ...input, accountId },
      {
        onSuccess: onAdded,
        onError: (cause) => {
          const message = formatError(cause);
          if (message) setMoveError(message);
        },
        onSettled: confirmation.reset,
      },
    );
  }

  function cancelMove() {
    setMoveError(null);
    addition.reset();
    confirmation.reset();
  }

  const move = candidate
    ? {
        accountGroup: candidate.accountGroup,
        accountId: candidate.accountId,
        walletName: candidate.input.name,
        isPending: confirmation.isPending,
        error: moveError,
        confirm: () => confirmMove(candidate),
        cancel: cancelMove,
      }
    : null;

  return { add, canAdd: Boolean(sources) && !candidate, isAdding: addition.isPending, move, returnFocusRef };
}
