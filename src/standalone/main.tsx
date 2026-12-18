/**
 * Standalone entry: boots a single store from ./store.config.json.
 * Used by the "Download website (.zip)" export. Plain static hosting, hash routing, localStorage only.
 */
import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import type { Store } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { Storefront } from "@/storefront/Storefront";
import "./fonts.css";
import "@/storefront/storefront.css";

const AdminApp = lazy(() => import("@/admin/AdminApp"));

function useHashPath() {
  const read = () => window.location.hash.replace(/^#\/?/, "");
  const [path, setPath] = useState(read);
  useEffect(() => {
    const h = () => setPath(read());
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  return [
    path,
    (p: string) => {
      window.location.hash = `#/${p.replace(/^\/+/, "")}`;
    },
  ] as const;
}

function App({ storeId }: { storeId: string }) {
  const [path, go] = useHashPath();
  const admin = path === "admin" || path.startsWith("admin/");
  const store = useStudioStore((s) => s.stores.find((x) => x.id === storeId));
  if (!store) return null;
  if (admin) {
    return (
      <div style={{ height: "100vh" }}>
        <Suspense fallback={<div style={{ padding: 24 }}>Loading dashboard…</div>}>
          <AdminApp
            storeId={storeId}
            path={path.replace(/^admin\/?/, "")}
            onNavigate={(p) => go(p ? `admin/${p}` : "admin")}
          />
        </Suspense>
      </div>
    );
  }
  return (
    <div style={{ height: "100vh" }}>
      <Storefront store={store} path={path} onNavigate={go} basePath="#/" manageHead />
    </div>
  );
}

async function boot() {
  const root = document.getElementById("root")!;
  try {
    const res = await fetch("./store.config.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`store.config.json not found (${res.status})`);
    const config = (await res.json()) as Store;
    await useStudioStore.persist.rehydrate();
    const state = useStudioStore.getState();
    // Keep the visitor's local orders; on the first visit seed from the config.
    if (!state.stores.some((s) => s.id === config.id)) state.createStore(config);
    else
      state.updateStore(config.id, (local) => ({
        ...config,
        orders: local.orders,
        customers: local.customers,
        catalog: local.catalog,
        design: local.design,
        settings: local.settings,
        admin: local.admin,
      }));
    createRoot(root).render(
      <StrictMode>
        <App storeId={config.id} />
        <Toaster position="bottom-right" />
      </StrictMode>,
    );
  } catch (e) {
    root.innerHTML = `<div style="padding:40px;font-family:system-ui"><h1>Could not load this store</h1><p>${(e as Error).message}</p><p>Serve this folder over HTTP (for example <code>npx serve .</code>), do not open index.html from the file system.</p></div>`;
  }
}
void boot();
