import { createFileRoute } from "@tanstack/react-router";
import { AddEvmNetworkPage } from "@/ui/namespaces/eip155/networks/AddEvmNetworkPage";

export const Route = createFileRoute("/wallet/settings/networks/add")({ component: AddEvmNetworkPage });
