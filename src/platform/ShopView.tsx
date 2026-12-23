import { ErrorLottie, PageLoader } from "@/components/lottie/Lottie";
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { apiEnabled } from "@/api/client";
import { usePublicStore } from "@/api/storefront";
import { currentShopHost, studioUrl } from "@/lib/domain/shopHost";
import { useHydrated } from "@/store/useHydrated";
import { useStudioStore } from "@/store/useStudioStore";
import { Storefront } from "@/storefront/Storefront";

export interface ShopSearch {
  s?: string | undefined;
  token?: string | undefined;
}
export const shopSearch = (search: Record<string, unknown>): ShopSearch => ({
  s: typeof search["s"] === "string" ? search["s"] : undefined,
  token: typeof search["token"] === "string" ? search["token"] : undefined,
});

/** The store on its own page, as shoppers see it: no studio bar and no browser frame (compare `SiteView`). */
export function ShopView({
  storeId,
  splat,
  search,
}: {
  storeId: string;
  splat: string;
  search: ShopSearch;
}) {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const client = useQueryClient();
  const api = apiEnabled();
  const localStore = useStudioStore((s) => s.stores.find((x) => x.id === storeId));
  const publicStore = usePublicStore(storeId, api);
  const store = api ? publicStore.data : localStore;

  // the admin lives in the studio, also when the owner types it after their own domain
  const admin = splat === "admin" || splat.startsWith("admin/");
  const adminOf = store?.id;
  useEffect(() => {
    if (admin && adminOf) window.location.replace(studioUrl(`/site/${adminOf}/${splat}`));
  }, [admin, adminOf, splat]);

  if (!hydrated || (admin && store) || (api && publicStore.isPending))
    return <PageLoader label="Loading the store…" />;
  if (!store)
    return (
      <div className="min-h-screen grid place-items-center px-6 text-center">
        <div className="grid gap-4 justify-items-center">
          <ErrorLottie />
          <h1 className="display-font text-4xl">This store isn’t available</h1>
          <p className="muted max-w-md">It may not be live yet, or the connection failed.</p>
          <button
            type="button"
            className="button button-primary button-md"
            onClick={() => (api ? void publicStore.refetch() : window.location.reload())}
          >
            Try again
          </button>
        </div>
      </div>
    );

  const query = search.s ?? (search.token ? `token=${encodeURIComponent(search.token)}` : "");
  const go = (p: string) => {
    const [pathname = "", q = ""] = p.split("?");
    const clean = pathname.replace(/^\/+/, "");
    const next = { s: q || undefined };
    if (clean === "admin" || clean.startsWith("admin/"))
      window.location.assign(studioUrl(`/site/${store.id}/${clean}`));
    else if (!clean) void navigate({ to: "/shop/$storeId", params: { storeId }, search: next });
    else
      void navigate({ to: "/shop/$storeId/$", params: { storeId, _splat: clean }, search: next });
  };
  return (
    <div style={{ height: "100dvh" }}>
      <Storefront
        store={store}
        path={splat + (query ? `?${query}` : "")}
        onNavigate={go}
        basePath={currentShopHost() ? "/" : `/shop/${storeId}/`}
        live={
          api
            ? {
                onOrderPlaced: () =>
                  void client.invalidateQueries({ queryKey: ["public", storeId, "store"] }),
              }
            : undefined
        }
        demoPill={!api}
        manageHead
      />
    </div>
  );
}
