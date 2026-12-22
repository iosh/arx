import { createFileRoute } from "@tanstack/react-router";
import { WalletDetailPage } from "@/ui/pages/accounts/WalletDetailPage";

export const Route = createFileRoute("/wallet/wallets/$keySourceId")({
  component: WalletDetailRoute,
  remountDeps: ({ params }) => params.keySourceId,
});

function WalletDetailRoute() {
  const { keySourceId } = Route.useParams();
  return <WalletDetailPage keySourceId={keySourceId} />;
}
