import { createFileRoute } from "@tanstack/react-router";
import { ShopView, shopSearch } from "@/platform/ShopView";

export const Route = createFileRoute("/shop/$storeId/$")({
  validateSearch: shopSearch,
  head: () => ({ meta: [{ title: "Store" }] }),
  component: function ShopSplat() {
    const { storeId, _splat } = Route.useParams();
    return <ShopView storeId={storeId} splat={_splat ?? ""} search={Route.useSearch()} />;
  },
});
