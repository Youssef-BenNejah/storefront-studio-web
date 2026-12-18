import { createFileRoute } from "@tanstack/react-router";
import Stores from "@/platform/Stores";
import { RequireAuth } from "@/platform/chrome";

export const Route = createFileRoute("/stores")({
  head: () => ({ meta: [{ title: "My stores | Storefront Studio" }] }),
  component: () => (
    <RequireAuth>
      <Stores />
    </RequireAuth>
  ),
});
