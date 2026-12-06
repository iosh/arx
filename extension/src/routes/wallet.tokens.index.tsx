import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { ManageTokensPage } from "@/ui/pages/tokens/ManageTokensPage";

export const Route = createFileRoute("/wallet/tokens/")({
  validateSearch: z.object({
    query: z.string().optional(),
    added: z.string().optional(),
  }),

  component: ManageTokensRoute,
});

function ManageTokensRoute() {
  const search = Route.useSearch();

  return <ManageTokensPage query={search.query ?? ""} added={search.added} />;
}
