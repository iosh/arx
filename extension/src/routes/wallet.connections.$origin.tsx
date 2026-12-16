import { createFileRoute } from "@tanstack/react-router";
import { ConnectionDetailPage } from "@/ui/pages/connections/ConnectionDetailPage";

export const Route = createFileRoute("/wallet/connections/$origin")({
  component: ConnectionDetailRoute,
  remountDeps: ({ params }) => params.origin,
});

function ConnectionDetailRoute() {
  const { origin } = Route.useParams();
  return <ConnectionDetailPage origin={origin} />;
}
