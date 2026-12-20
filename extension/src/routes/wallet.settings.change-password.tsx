import { createFileRoute } from "@tanstack/react-router";
import { ChangePasswordPage } from "@/ui/pages/settings/ChangePasswordPage";

export const Route = createFileRoute("/wallet/settings/change-password")({ component: ChangePasswordPage });
