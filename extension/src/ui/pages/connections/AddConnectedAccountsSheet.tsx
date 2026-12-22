import type { AccountGroup, AccountGroupId, KeySource, Namespace } from "@arx/core/wallet";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountSelectList } from "@/ui/components/accounts/AccountSelectList";
import { Callout } from "@/ui/layout/Callout";
import { SheetHeader } from "@/ui/layout/SheetHeader";
import { Button } from "@/ui/primitives/button";
import { Sheet, SheetContent } from "@/ui/primitives/sheet";
import { orderAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";

type MnemonicSource = Extract<KeySource, { type: "bip39" }>;

type SheetBodyProps = Readonly<{
  availableGroups: readonly AccountGroup[];
  wallets: readonly MnemonicSource[] | undefined;
  namespaces: readonly Namespace[];
  submitting: boolean;
  error?: string | null;
  onConfirm: (groupIds: readonly AccountGroupId[]) => void;
}>;

function AddConnectedAccountsSheetBody({
  availableGroups,
  wallets,
  namespaces,
  submitting,
  error,
  onConfirm,
}: SheetBodyProps) {
  const { t } = useTranslation("connections");
  const [selectedGroupIds, setSelectedGroupIds] = useState<ReadonlySet<AccountGroupId>>(() => new Set());

  const toggle = (accountGroupId: AccountGroupId) => {
    const next = new Set(selectedGroupIds);
    if (next.has(accountGroupId)) {
      next.delete(accountGroupId);
    } else {
      next.add(accountGroupId);
    }
    setSelectedGroupIds(next);
  };

  const handleConfirm = () => {
    const orderedIds = orderAccountsBySource(availableGroups, wallets)
      .map((group) => group.accountGroupId)
      .filter((id) => selectedGroupIds.has(id));
    if (orderedIds.length > 0) {
      onConfirm(orderedIds);
    }
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        <AccountSelectList
          idPrefix="add-connected-account"
          accountGroups={availableGroups}
          wallets={wallets}
          namespaces={namespaces}
          selectedGroupIds={selectedGroupIds}
          disabled={submitting}
          variant="sheet"
          onToggle={toggle}
        />
      </div>

      {error && <Callout tone="destructive">{error}</Callout>}

      <Button
        type="button"
        disabled={submitting || selectedGroupIds.size === 0}
        loading={submitting}
        onClick={handleConfirm}
        className="w-full"
      >
        {t("connectAccountsCount", { count: selectedGroupIds.size })}
      </Button>
    </>
  );
}

export function AddConnectedAccountsSheet({
  open,
  onOpenChange,
  ...bodyProps
}: Readonly<
  SheetBodyProps & {
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }
>) {
  const { t } = useTranslation("accounts");

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && bodyProps.submitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <SheetContent aria-describedby={undefined} aria-busy={bodyProps.submitting || undefined}>
        <SheetHeader title={t("addAccount")} closeDisabled={bodyProps.submitting} />
        {open && <AddConnectedAccountsSheetBody {...bodyProps} />}
      </SheetContent>
    </Sheet>
  );
}
