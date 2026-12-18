import { createFileRoute } from "@tanstack/react-router";
import Success from "@/platform/Success";

export const Route = createFileRoute("/create/done/$id")({
  head: () => ({ meta: [{ title: "Your store is live | Storefront Studio" }] }),
  component: function DoneRoute() {
    const { id } = Route.useParams();
    return <Success id={id} />;
  },
});
