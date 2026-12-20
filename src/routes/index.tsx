import { createFileRoute } from "@tanstack/react-router";
import Auth from "@/platform/Auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in | Storefront Studio" },
      {
        name: "description",
        content: "Sign in to Storefront Studio to create and manage your stores.",
      },
    ],
  }),
  component: Auth,
});
