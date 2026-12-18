import { Outlet, createFileRoute, useMatches } from "@tanstack/react-router";
import Wizard from "@/platform/wizard/Wizard";
import { RequireAuth } from "@/platform/chrome";

export const Route = createFileRoute("/create")({
  head: () => ({ meta: [{ title: "Create your store | Storefront Studio" }] }),
  component: function CreateLayout() {
    const matches = useMatches();
    const child = matches.some((m) => m.routeId.startsWith("/create/"));
    return <RequireAuth>{child ? <Outlet /> : <Wizard />}</RequireAuth>;
  },
});
