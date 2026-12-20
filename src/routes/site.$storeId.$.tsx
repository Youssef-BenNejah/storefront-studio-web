import { createFileRoute } from "@tanstack/react-router";
import { EnsureStore } from "@/platform/chrome";
import { SiteView } from "@/platform/SiteView";

export const Route = createFileRoute("/site/$storeId/$")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { s?: string | undefined; preview?: string | undefined; token?: string | undefined } => ({
    s: typeof search["s"] === "string" ? search["s"] : undefined,
    preview: typeof search["preview"] === "string" ? search["preview"] : undefined,
    // links in e-mails (password reset, newsletter confirm/unsubscribe) carry `?token=`; the store sees it as its own query
    token: typeof search["token"] === "string" ? search["token"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Store preview | Storefront Studio" }] }),
  component: function SiteSplat() {
    const { storeId, _splat } = Route.useParams();
    const { s, preview, token } = Route.useSearch();
    return (
      <EnsureStore id={storeId}>
        <SiteView
          storeId={storeId}
          splat={_splat ?? ""}
          query={s ?? (token ? `token=${encodeURIComponent(token)}` : undefined)}
          preview={preview}
        />
      </EnsureStore>
    );
  },
});
