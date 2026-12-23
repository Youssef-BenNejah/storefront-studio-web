import { ErrorLottie, Lottie, preloadLottie } from "@/components/lottie/Lottie";
import { ImpersonationBanner } from "@/platform/ImpersonationBanner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { seedDemoStores } from "@/lib/seed/demo";
import { apiEnabled } from "@/api/client";
import { onAccountChange } from "@/lib/auth/session";
import { useStudioStore } from "../store/useStudioStore";
import { Toaster } from "sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="flex justify-center">
          <Lottie name="not-found" width={320} />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-foreground">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link to="/" className="button button-primary button-md">
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="mb-4 flex justify-center">
          <ErrorLottie />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="button button-primary button-md"
          >
            Try again
          </button>
          <a href="/" className="button button-outline button-md">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Storefront Studio — launch a store on your own domain" },
      {
        name: "description",
        content:
          "Generate a complete e-commerce website and admin dashboard on your own domain, from one creation form.",
      },
      { name: "author", content: "Storefront Studio" },
      { property: "og:title", content: "Storefront Studio" },
      {
        property: "og:description",
        content: "Generate a complete store and admin dashboard on your own domain.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // API mode: server data cached for one account must never be shown to the next one
  useEffect(() => onAccountChange(() => queryClient.clear()), [queryClient]);
  useEffect(() => {
    void Promise.resolve(useStudioStore.persist.rehydrate()).then(async () => {
      // API mode: stores come from the server, so the browser-only demo stores are not seeded
      if (!apiEnabled()) await seedDemoStores();
    });
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => preloadLottie("offline", "error"), 4000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <ImpersonationBanner />
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
