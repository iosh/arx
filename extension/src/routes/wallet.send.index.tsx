import type { ChainRef } from "@arx/core/wallet";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { SelectAssetPage } from "@/ui/pages/send/SelectAssetPage";

export const Route = createFileRoute("/wallet/send/")({
  validateSearch: z.object({ chainRef: z.string().optional() }),
  component: SelectAssetRoute,
});

function SelectAssetRoute() {
  const search = Route.useSearch();
  return <SelectAssetPage initialChainRef={search.chainRef as ChainRef | undefined} />;
}
