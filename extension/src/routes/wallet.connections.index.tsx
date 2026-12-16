import { createFileRoute } from "@tanstack/react-router";
import { ConnectedSitesPage } from "@/ui/pages/connections/ConnectedSitesPage";

export const Route = createFileRoute("/wallet/connections/")({
  component: ConnectedSitesPage,
});
