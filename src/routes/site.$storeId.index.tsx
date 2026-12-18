import { createFileRoute } from "@tanstack/react-router";
import { SiteView } from "@/platform/SiteView";

export const Route = createFileRoute("/site/$storeId/")({
  validateSearch: (search: Record<string, unknown>): { s?: string | undefined } => ({
    s: typeof search["s"] === "string" ? search["s"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Store preview | Storefront Studio" }] }),
  component: function SiteIndex() {
    const { storeId } = Route.useParams();
    const { s } = Route.useSearch();
    return <SiteView storeId={storeId} splat="" query={s} />;
  },
});
