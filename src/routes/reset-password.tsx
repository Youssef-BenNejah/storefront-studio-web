import { createFileRoute } from "@tanstack/react-router";
import ResetPassword from "@/platform/ResetPassword";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search["token"] === "string" && search["token"] ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Reset your password | Storefront Studio" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: function ResetPasswordRoute() {
    const { token } = Route.useSearch();
    return <ResetPassword token={token} />;
  },
});
