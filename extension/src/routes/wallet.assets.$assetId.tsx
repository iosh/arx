import { createFileRoute } from "@tanstack/react-router";
import { AssetDetailPage } from "@/ui/pages/assets/AssetDetailPage";

export const Route = createFileRoute("/wallet/assets/$assetId")({
  component: AssetDetailRoute,
  remountDeps: ({ params }) => params.assetId,
});

function AssetDetailRoute() {
  const { assetId } = Route.useParams();
  return <AssetDetailPage assetId={assetId} />;
}
