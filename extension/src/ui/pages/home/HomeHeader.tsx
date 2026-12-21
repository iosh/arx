import type { AccountGroup } from "@arx/core/wallet";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Ellipsis, Link2, Lock, Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SiteIcon } from "@/ui/components/OriginDisplay";
import { Button } from "@/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useActiveTabOrigin, usePermissions } from "@/ui/wallet/dappConnections/dappConnectionQueries";
import { AccountSwitcher } from "./AccountSwitcher";

export function HomeHeader({ accountGroup }: { accountGroup: AccountGroup | undefined }) {
  const { t } = useTranslation(["connections", "settings", "common"]);
  const { client: wallet } = useWallet();
  const [menuOpen, setMenuOpen] = useState(false);
  const { mutate: lockWallet, isPending: isLocking } = useMutation({ mutationFn: () => wallet.lock() });
  const { data: activeTabOrigin } = useActiveTabOrigin();
  const { data: permissions } = usePermissions();

  const connectedOrigin =
    activeTabOrigin && permissions?.some((permission) => permission.origin === activeTabOrigin)
      ? activeTabOrigin
      : null;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 px-1.5 py-1">
      <AccountSwitcher selectedGroup={accountGroup} />
      {connectedOrigin && (
        <Link
          to="/wallet/connections/$origin"
          params={{ origin: connectedOrigin }}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-card pr-2.5 pl-1.5 text-xs font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="relative flex size-5 shrink-0 items-center justify-center">
            <SiteIcon origin={connectedOrigin} className="size-4.5 rounded-full border-0 bg-secondary text-[11px]" />
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-success ring-2 ring-card"
            />
          </span>
          <span>{t("connected")}</span>
        </Link>
      )}
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-7.5 rounded-md text-muted-foreground"
            aria-label={t("common:moreMenu")}
            disabled={isLocking}
          >
            <Ellipsis aria-hidden="true" className="size-4.5" />
          </Button>
        </DropdownMenuTrigger>
        {menuOpen && (
          <DropdownMenuPortal>
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 bg-overlay" />
          </DropdownMenuPortal>
        )}
        <DropdownMenuContent
          align="end"
          sideOffset={7}
          alignOffset={-6}
          className="w-50 rounded-2xl border-0 bg-card p-1 text-card-foreground"
        >
          <DropdownMenuItem asChild className="h-11 gap-2.5 px-3 text-sm font-medium">
            <Link to="/wallet/connections">
              <Link2 aria-hidden="true" />
              {t("connectedSites")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="h-11 gap-2.5 px-3 text-sm font-medium">
            <Link to="/wallet/settings">
              <Settings aria-hidden="true" />
              {t("settings:settings")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem className="h-11 gap-2.5 px-3 text-sm font-medium" onSelect={() => lockWallet()}>
            <Lock aria-hidden="true" />
            {t("common:lockWallet")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
