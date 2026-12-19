import { createFileRoute } from "@tanstack/react-router";
import AcceptInvitation from "@/platform/AcceptInvitation";

export const Route = createFileRoute("/accept-invitation")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search["token"] === "string" && search["token"] ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Join a store | Storefront Studio" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: function AcceptInvitationRoute() {
    const { token } = Route.useSearch();
    return <AcceptInvitation token={token} />;
  },
});
