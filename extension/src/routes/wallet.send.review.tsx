import type { AssetId } from "@arx/core/wallet";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { ReviewPage } from "@/ui/pages/send/ReviewPage";

export const Route = createFileRoute("/wallet/send/review")({
  validateSearch: z.object({
    assetId: z.string(),
    to: z.string(),
    amount: z.string().optional(),
    max: z.boolean().optional(),
  }),
  component: ReviewRoute,
});

function ReviewRoute() {
  const search = Route.useSearch();
  return <ReviewPage assetId={search.assetId as AssetId} to={search.to} amount={search.amount} max={search.max} />;
}
