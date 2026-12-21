import { createFileRoute } from "@tanstack/react-router";
import { SetupPrivateKeyPage } from "@/ui/pages/onboarding/SetupPrivateKeyPage";

export const Route = createFileRoute("/onboarding/import-private-key")({ component: SetupPrivateKeyPage });
