import { createFileRoute } from "@tanstack/react-router";
import AdminPlatform from "@/platform/AdminPlatform";
import { RequireAuth } from "@/platform/chrome";

export const Route = createFileRoute("/admin-platform")({
  head: () => ({ meta: [{ title: "Platform admin | Storefront Studio" }] }),
  component: () => (
    <RequireAuth>
      <AdminPlatform />
    </RequireAuth>
  ),
});
