import { createFileRoute } from "@tanstack/react-router";

import { AddTokenPage } from "@/ui/pages/tokens/AddTokenPage";

export const Route = createFileRoute("/wallet/tokens/add")({
  validateSearch: (search: Record<string, unknown>): { chainRef?: string } => ({
    chainRef: typeof search.chainRef === "string" && search.chainRef ? search.chainRef : undefined,
  }),

  component: AddTokenRoute,
});

function AddTokenRoute() {
  const search = Route.useSearch();

  return <AddTokenPage initialChainRef={search.chainRef} />;
}
