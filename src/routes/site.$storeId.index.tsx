import { createFileRoute } from "@tanstack/react-router";
import { EnsureStore } from "@/platform/chrome";
import { SiteView } from "@/platform/SiteView";

export const Route = createFileRoute("/site/$storeId/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { s?: string | undefined; preview?: string | undefined } => ({
    s: typeof search["s"] === "string" ? search["s"] : undefined,
    preview: typeof search["preview"] === "string" ? search["preview"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Store preview | Storefront Studio" }] }),
  component: function SiteIndex() {
    const { storeId } = Route.useParams();
    const { s, preview } = Route.useSearch();
    return (
      <EnsureStore id={storeId}>
        <SiteView storeId={storeId} splat="" query={s} preview={preview} />
      </EnsureStore>
    );
  },
});
