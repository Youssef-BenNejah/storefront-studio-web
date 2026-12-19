import { Suspense, lazy, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { apiEnabled } from "@/api/client";
import { usePublicStore } from "@/api/storefront";
import { ArrowLeft, LayoutDashboard, ShoppingBag } from "lucide-react";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import { Storefront } from "@/storefront/Storefront";
import { BrowserFrame, type Device } from "./BrowserFrame";
import { PlatformLogo } from "./chrome";

const AdminApp = lazy(() => import("@/admin/AdminApp"));

export function SiteView({
  storeId,
  splat,
  query,
  preview,
}: {
  storeId: string;
  splat: string;
  query?: string | undefined;
  /** E-07 token: shows the unpublished draft design (the server ignores a bad or expired token). */
  preview?: string | undefined;
}) {
  const hydrated = useHydrated();
  const localStore = useStudioStore((s) => s.stores.find((x) => x.id === storeId));
  const navigate = useNavigate();
  const client = useQueryClient();
  const isAdmin = splat === "admin" || splat.startsWith("admin/");
  // API mode: the shopper's site renders what the public API serves (real products, stock, prices).
  // A store that is not live yet answers 404 and falls back to the local preview (checkout is then unavailable).
  const publicStore = usePublicStore(storeId, apiEnabled() && !isAdmin, preview);
  const liveStore = isAdmin ? null : (publicStore.data ?? null);
  const store = liveStore ?? localStore;
  const [device, setDevice] = useState<Device>("desktop");
  if (!hydrated || (apiEnabled() && !isAdmin && publicStore.isPending))
    return <div className="min-h-screen grid place-items-center muted">Loading your store…</div>;
  if (!store) {
    return (
      <div className="min-h-screen grid place-items-center px-6 text-center">
        <div className="grid gap-4 justify-items-center">
          <h1 className="display-font text-4xl">This store doesn’t exist in this browser</h1>
          <p className="muted max-w-md">
            Stores are saved locally in the browser that created them. Create a new one or open your
            list.
          </p>
          <div className="flex gap-3">
            <Link to="/create" className="button button-primary button-md">
              Create a store
            </Link>
            <Link to="/stores" className="button button-outline button-md">
              My stores
            </Link>
          </div>
        </div>
      </div>
    );
  }
  const path = splat + (query ? `?${query}` : "");
  const go = (p: string) => {
    const [pathname = "", q = ""] = p.split("?");
    const clean = pathname.replace(/^\/+/, "");
    const search = { s: q || undefined };
    if (!clean) void navigate({ to: "/site/$storeId", params: { storeId }, search });
    else void navigate({ to: "/site/$storeId/$", params: { storeId, _splat: clean }, search });
  };
  return (
    <div
      className="grid gap-0 sv-wrap"
      style={{ height: "100dvh", gridTemplateRows: "auto 1fr", background: "var(--paper-deep)" }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 py-2 border-b"
        style={{ background: "var(--paper)" }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/stores"
            className="button button-ghost button-sm"
            aria-label="Back to my stores"
          >
            <ArrowLeft size={15} />
            Stores
          </Link>
          <PlatformLogo compact />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={`button button-sm ${!isAdmin ? "button-primary" : "button-outline"}`}
            onClick={() => go("")}
          >
            <ShoppingBag size={14} />
            Website
          </button>
          <button
            type="button"
            className={`button button-sm ${isAdmin ? "button-primary" : "button-outline"}`}
            onClick={() => go("admin")}
          >
            <LayoutDashboard size={14} />
            Admin
          </button>
        </div>
      </div>
      <div className="p-3 md:p-4 min-h-0 sv-pad">
        <BrowserFrame
          className="sv-bf"
          domain={store.domain.name}
          path={splat}
          title={isAdmin ? `${store.identity.name} · Admin` : store.identity.name}
          favicon={store.identity.logoDataUrl}
          height="100%"
          device={device}
          onDevice={setDevice}
          toolbar={!isAdmin}
        >
          {isAdmin ? (
            <Suspense
              fallback={
                <div className="grid h-full place-items-center muted">Loading dashboard…</div>
              }
            >
              <AdminApp
                storeId={storeId}
                path={splat.replace(/^admin\/?/, "")}
                onNavigate={(p) => go(p ? `admin/${p}` : "admin")}
              />
            </Suspense>
          ) : (
            <Storefront
              store={store}
              path={path}
              onNavigate={go}
              basePath={`/site/${storeId}/`}
              live={
                liveStore
                  ? {
                      onOrderPlaced: () =>
                        void client.invalidateQueries({ queryKey: ["public", storeId, "store"] }),
                    }
                  : undefined
              }
              demoPill
              manageHead={false}
            />
          )}
        </BrowserFrame>
      </div>
    </div>
  );
}
