import { createFileRoute } from "@tanstack/react-router";
import VerifyEmail from "@/platform/VerifyEmail";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search["token"] === "string" && search["token"] ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Verify your email | Storefront Studio" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: function VerifyEmailRoute() {
    const { token } = Route.useSearch();
    return <VerifyEmail token={token} />;
  },
});
