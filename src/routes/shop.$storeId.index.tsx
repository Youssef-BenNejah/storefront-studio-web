import { createFileRoute } from "@tanstack/react-router";
import { ShopView, shopSearch } from "@/platform/ShopView";

export const Route = createFileRoute("/shop/$storeId/")({
  validateSearch: shopSearch,
  head: () => ({ meta: [{ title: "Store" }] }),
  component: function ShopIndex() {
    const { storeId } = Route.useParams();
    return <ShopView storeId={storeId} splat={""} search={Route.useSearch()} />;
  },
});
