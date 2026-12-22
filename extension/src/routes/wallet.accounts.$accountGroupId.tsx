import { createFileRoute } from "@tanstack/react-router";
import { AccountDetailPage } from "@/ui/pages/accounts/AccountDetailPage";

export const Route = createFileRoute("/wallet/accounts/$accountGroupId")({
  component: AccountDetailRoute,
  remountDeps: ({ params }) => params.accountGroupId,
});

function AccountDetailRoute() {
  const { accountGroupId } = Route.useParams();
  return <AccountDetailPage accountGroupId={accountGroupId} />;
}
