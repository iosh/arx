import { createFileRoute } from "@tanstack/react-router";

import { ManageTokensPage } from "@/ui/pages/tokens/ManageTokensPage";

export const Route = createFileRoute("/wallet/tokens/")({
  validateSearch: (search: Record<string, unknown>): { query?: string; added?: string } => ({
    query: typeof search.query === "string" && search.query ? search.query : undefined,
    added: typeof search.added === "string" && search.added ? search.added : undefined,
  }),

  component: ManageTokensRoute,
});

function ManageTokensRoute() {
  const search = Route.useSearch();

  return <ManageTokensPage query={search.query ?? ""} added={search.added} />;
}
