import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NetworkAvatar } from "@/ui/components/networks/NetworkAvatar";
import { ListCard } from "@/ui/layout/ListCard";
import { PageHeader } from "@/ui/layout/PageHeader";
import { PageLayout } from "@/ui/layout/PageLayout";
import { Badge } from "@/ui/primitives/badge";
import { Button } from "@/ui/primitives/button";
import { useNetworks } from "@/ui/wallet/networks/networkQueries";

export function NetworksPage() {
  const { t } = useTranslation(["networks", "settings", "common"]);
  const navigate = useNavigate();
  const { data: networks } = useNetworks();

  return (
    <PageLayout
      title={t("networks")}
      header={
        <PageHeader
          title={t("networks")}
          onBack={() => void navigate({ to: "/wallet/settings", replace: true })}
          backLabel={t("settings:backToSettings")}
          action={
            <Button asChild variant="ghost" size="icon-sm" className="-mr-1.5 text-muted-foreground">
              <Link to="/wallet/settings/networks/add" aria-label={t("addNetwork")}>
                <Plus aria-hidden="true" className="size-4" />
              </Link>
            </Button>
          }
        />
      }
    >
      <ListCard className="min-h-14">
        <ul>
          {networks?.map((network) => (
            <li key={network.chainRef}>
              <Link
                to="/wallet/settings/networks/$chainRef"
                params={{ chainRef: network.chainRef }}
                className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <NetworkAvatar name={network.name} />
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 wrap-anywhere">{network.name}</span>
                  {network.source === "custom" && <Badge>{t("customNetwork")}</Badge>}
                  {network.isTestnet && <Badge>{t("common:testnet")}</Badge>}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-placeholder" />
              </Link>
            </li>
          ))}
        </ul>
      </ListCard>
    </PageLayout>
  );
}
