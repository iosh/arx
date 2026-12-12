import type { AssetId } from "@arx/core/wallet";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { RecipientPage } from "@/ui/pages/send/RecipientPage";

export const Route = createFileRoute("/wallet/send/recipient")({
  validateSearch: z.object({
    assetId: z.string(),
    to: z.string().optional(),
  }),
  component: RecipientRoute,
});

function RecipientRoute() {
  const search = Route.useSearch();
  return <RecipientPage assetId={search.assetId as AssetId} initialTo={search.to} />;
}
