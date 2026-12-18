import { createFileRoute } from "@tanstack/react-router";
import { EnsureStore } from "@/platform/chrome";
import Provisioning from "@/platform/Provisioning";

export const Route = createFileRoute("/create/provisioning/$id")({
  head: () => ({ meta: [{ title: "Building your store | Storefront Studio" }] }),
  component: function ProvisioningRoute() {
    const { id } = Route.useParams();
    return (
      <EnsureStore id={id}>
        <Provisioning id={id} />
      </EnsureStore>
    );
  },
});
