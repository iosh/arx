import type { AssetId } from "@arx/core/wallet";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AmountPage } from "@/ui/pages/send/AmountPage";

export const Route = createFileRoute("/wallet/send/amount")({
  validateSearch: z.object({
    assetId: z.string(),
    to: z.string(),
    amount: z.string().optional(),
    max: z.boolean().optional(),
  }),
  component: AmountRoute,
});

function AmountRoute() {
  const search = Route.useSearch();
  return (
    <AmountPage
      assetId={search.assetId as AssetId}
      to={search.to}
      initialAmount={search.amount}
      initialMax={search.max}
    />
  );
}
