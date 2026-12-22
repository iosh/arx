import { createFileRoute } from "@tanstack/react-router";
import { NetworkDetailPage } from "@/ui/pages/settings/NetworkDetailPage";

export const Route = createFileRoute("/wallet/settings/networks/$chainRef")({
  component: NetworkDetailRoute,
  remountDeps: ({ params }) => params.chainRef,
});

function NetworkDetailRoute() {
  const { chainRef } = Route.useParams();
  return <NetworkDetailPage chainRef={chainRef} />;
}
