import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ReceivePage } from "@/ui/pages/receive/ReceivePage";

export const Route = createFileRoute("/wallet/receive/$accountGroupId/$accountId")({
  validateSearch: z.object({ chainRef: z.string().optional() }),
  component: ReceiveRoute,
  remountDeps: ({ params, search }) => [params.accountGroupId, params.accountId, search.chainRef],
});

function ReceiveRoute() {
  const { accountGroupId, accountId } = Route.useParams();
  const { chainRef } = Route.useSearch();
  return <ReceivePage accountGroupId={accountGroupId} accountId={accountId} chainRef={chainRef} />;
}
