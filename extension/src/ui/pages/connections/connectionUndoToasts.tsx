import type { AccountId, Permission } from "@arx/core/wallet";
import { Unlink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { parseOriginDisplay } from "@/ui/components/OriginDisplay";
import { Button } from "@/ui/primitives/button";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type ConnectionToastT = (
  key: "allSitesDisconnected" | "siteDisconnected" | "accountRemovedFromSite",
  options: { ns: "connections"; site?: string; accountName?: string },
) => string;

export const formatOriginHostname = (origin: string): string => {
  const { mutedPrefix, primary } = parseOriginDisplay(origin);
  return `${mutedPrefix}${primary}`;
};

export function showAllSitesDisconnectedToast(snapshot: readonly Permission[], t: ConnectionToastT) {
  const message = t("allSitesDisconnected", { ns: "connections" });
  const toastId = "connections:disconnect-all";
  toast.success(message, {
    id: toastId,
    icon: <Unlink aria-hidden="true" className="size-3.75" />,
    action: <UndoPermissionsButton snapshot={snapshot} toastId={toastId} message={message} />,
  });
}

export function showSiteDisconnectedToast(origin: string, snapshot: readonly Permission[], t: ConnectionToastT) {
  const message = t("siteDisconnected", { ns: "connections", site: formatOriginHostname(origin) });
  const toastId = `connections:disconnect:${origin}`;
  toast.success(message, {
    id: toastId,
    icon: <Unlink aria-hidden="true" className="size-3.75" />,
    action: <UndoPermissionsButton snapshot={snapshot} toastId={toastId} message={message} />,
  });
}

export function showAccountRemovedFromSiteToast(
  origin: string,
  accountName: string,
  snapshot: readonly Permission[],
  t: ConnectionToastT,
) {
  const message = t("accountRemovedFromSite", { ns: "connections", accountName });
  const toastId = `connections:remove-account:${origin}`;
  toast.success(message, {
    id: toastId,
    icon: <Unlink aria-hidden="true" className="size-3.75" />,
    action: <UndoPermissionsButton snapshot={snapshot} toastId={toastId} message={message} />,
  });
}

function UndoPermissionsButton({
  snapshot,
  toastId,
  message,
}: Readonly<{
  snapshot: readonly Permission[];
  toastId: string | number;
  message: string;
}>) {
  const { client: wallet } = useWallet();
  const { t } = useTranslation(["connections", "common"]);

  const restoreMutation = useWalletMutation({
    gcTime: 0,
    mutationFn: async () => {
      const groups = await wallet.accounts.listGroups();
      const visibleAccountIds = new Set<AccountId>(
        groups.filter((group) => !group.hidden).flatMap((group) => group.accounts.map((account) => account.accountId)),
      );

      let restored = 0;
      for (const permission of snapshot) {
        const accountIds = permission.accountIds.filter((accountId) => visibleAccountIds.has(accountId));
        if (accountIds.length === 0) continue;

        await wallet.permissions.setAccounts({
          origin: permission.origin,
          namespace: permission.namespace,
          accountIds: accountIds as [AccountId, ...AccountId[]],
        });
        restored += 1;
      }

      return restored;
    },
  });

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className="h-auto rounded-sm p-0 text-inherit hover:bg-transparent hover:text-inherit hover:underline"
      disabled={restoreMutation.isPending}
      aria-busy={restoreMutation.isPending}
      onClick={() => {
        toast.success(message, { id: toastId, duration: Infinity, dismissible: false });
        restoreMutation.mutate(undefined, {
          onSuccess: (restored) => {
            if (restored > 0) {
              toast.success(t("siteConnectionRestored"));
            }
          },
          onSettled: () => toast.dismiss(toastId),
        });
      }}
    >
      {t("common:undo")}
    </Button>
  );
}
