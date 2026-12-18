import { createFileRoute } from "@tanstack/react-router";
import { EnsureStore } from "@/platform/chrome";
import { SiteView } from "@/platform/SiteView";

export const Route = createFileRoute("/site/$storeId/$")({
  validateSearch: (search: Record<string, unknown>): { s?: string | undefined } => ({
    s: typeof search["s"] === "string" ? search["s"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Store preview | Storefront Studio" }] }),
  component: function SiteSplat() {
    const { storeId, _splat } = Route.useParams();
    const { s } = Route.useSearch();
    return (
      <EnsureStore id={storeId}>
        <SiteView storeId={storeId} splat={_splat ?? ""} query={s} />
      </EnsureStore>
    );
  },
});
