import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { ActivityDetailPage } from "@/ui/pages/activity/ActivityDetailPage";

export const Route = createFileRoute("/wallet/activity/$transactionId")({
  validateSearch: z.object({
    broadcastUnknown: z.boolean().optional(),
  }),
  component: ActivityDetailRoute,
  remountDeps: ({ params }) => params.transactionId,
});

function ActivityDetailRoute() {
  const { transactionId } = Route.useParams();
  const search = Route.useSearch();

  return <ActivityDetailPage transactionId={transactionId} broadcastUnknown={search.broadcastUnknown} />;
}
