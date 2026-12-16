import type { AccountGroup, AccountGroupId, KeySource, Namespace } from "@arx/core/wallet";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountSelectList } from "@/ui/components/accounts/AccountSelectList";
import { SheetHeader } from "@/ui/components/SheetHeader";
import { Button } from "@/ui/components/ui/button";
import { Sheet, SheetContent } from "@/ui/components/ui/sheet";
import { orderAccountsBySource } from "@/ui/wallet/accounts/groupAccountsBySource";

type MnemonicSource = Extract<KeySource, { type: "bip39" }>;

type SheetBodyProps = Readonly<{
  availableGroups: readonly AccountGroup[];
  wallets: readonly MnemonicSource[] | undefined;
  namespaces: readonly Namespace[];
  submitting: boolean;
  onConfirm: (groupIds: readonly AccountGroupId[]) => void;
}>;

function AddConnectedAccountsSheetBody({
  availableGroups,
  wallets,
  namespaces,
  submitting,
  onConfirm,
}: SheetBodyProps) {
  const { t } = useTranslation("wallet");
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
  const { t } = useTranslation("wallet");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader title={t("addAccount")} closeDisabled={bodyProps.submitting} />
        {open && <AddConnectedAccountsSheetBody {...bodyProps} />}
      </SheetContent>
    </Sheet>
  );
}
