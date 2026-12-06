import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AddTokenPage } from "@/ui/pages/tokens/AddTokenPage";

export const Route = createFileRoute("/wallet/tokens/add")({
  validateSearch: z.object({ chainRef: z.string().optional() }),

  component: AddTokenRoute,
});

function AddTokenRoute() {
  const search = Route.useSearch();

  return <AddTokenPage initialChainRef={search.chainRef} />;
}
