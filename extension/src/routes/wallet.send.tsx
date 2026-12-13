import type { AssetId, ChainRef } from "@arx/core/wallet";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { SendPage } from "@/ui/pages/send/SendPage";

export const Route = createFileRoute("/wallet/send")({
  validateSearch: z.object({
    chainRef: z.string().optional(),
    assetId: z.string().optional(),
  }),
  component: SendRoute,
});

function SendRoute() {
  const search = Route.useSearch();
  return (
    <SendPage
      initialChainRef={search.chainRef as ChainRef | undefined}
      initialAssetId={search.assetId as AssetId | undefined}
    />
  );
}
