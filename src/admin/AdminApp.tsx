import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette as PaletteIcon,
  Percent,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Tags,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import { verifyPassword } from "@/lib/auth/password";
import { DEMO_EMAIL, DEMO_PASSWORD, isDemoStore } from "@/lib/seed/demo";
import { Skeleton, dateTimeFmt, type PageProps } from "./shared";
import "./admin.css";

const Overview = lazy(() => import("./Overview"));
const Orders = lazy(() => import("./Orders"));
const Products = lazy(() => import("./Products"));
const Appearance = lazy(() => import("./Appearance"));
const CategoriesPage = lazy(() => import("./Catalog").then((m) => ({ default: m.Categories })));
const CustomersPage = lazy(() => import("./Catalog").then((m) => ({ default: m.Customers })));
const DiscountsPage = lazy(() => import("./Catalog").then((m) => ({ default: m.Discounts })));
const DomainPage = lazy(() => import("./Settings").then((m) => ({ default: m.DomainPage })));
const SettingsPage = lazy(() => import("./Settings").then((m) => ({ default: m.SettingsPage })));

const NAV = [
  { id: "", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "products", label: "Products", icon: Package },
  { id: "categories", label: "Categories", icon: Tags },
  { id: "customers", label: "Customers", icon: Users },
  { id: "discounts", label: "Discounts", icon: Percent },
  { id: "appearance", label: "Appearance", icon: PaletteIcon },
  { id: "domain", label: "Domain", icon: Globe },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

function Login({ storeId }: { storeId: string }) {
  const store = useStudioStore((s) => s.stores.find((x) => x.id === storeId));
  const setSession = useStudioStore((s) => s.setAdminSession);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  if (!store) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    await new Promise((r) => window.setTimeout(r, 500));
    const ok =
      email.trim().toLowerCase() === store.admin.email.toLowerCase() &&
      (await verifyPassword(pw, store.admin.passwordHash));
    setBusy(false);
    if (ok) setSession(storeId, true);
    else setErr("Wrong email or password.");
  };
  return (
    <div className="ad" style={{ display: "block" }}>
      <div className="ad-login">
        <form onSubmit={(e) => void submit(e)} aria-label="Admin sign in">
          <div className="ad-brand" style={{ padding: 0 }}>
            {store.identity.logoDataUrl ? <img src={store.identity.logoDataUrl} alt="" /> : null}
            <span>{store.identity.name}</span>
          </div>
          <div>
            <h1 className="ad-h1">Sign in to your dashboard</h1>
            <p className="ad-sub">Use the admin email and password you created.</p>
          </div>
          <label className="ad-field">
            <span>Email</span>
            <input
              className="ad-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </label>
          <label className="ad-field">
            <span>Password</span>
            <input
              className="ad-input"
              type="password"
              autoComplete="current-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              required
            />
          </label>
          {isDemoStore(store) ? (
            <div
              className="ad-sub"
              role="note"
              style={{
                border: "1px dashed var(--ad-border, #ccc)",
                borderRadius: 10,
                padding: "10px 12px",
                display: "grid",
                gap: 6,
              }}
            >
              <strong>Demo access</strong>
              <span>
                {DEMO_EMAIL} · {DEMO_PASSWORD}
              </span>
              <button
                type="button"
                className="ad-btn"
                onClick={() => {
                  setEmail(DEMO_EMAIL);
                  setPw(DEMO_PASSWORD);
                }}
              >
                Fill demo credentials
              </button>
            </div>
          ) : null}
          {err ? (
            <span className="ad-err" role="alert">
              {err}
            </span>
          ) : null}
          <button
            className="ad-btn primary"
            disabled={busy}
            type="submit"
            style={{ minHeight: 42 }}
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <button
            type="button"
            style={{ background: "none", border: 0, color: "var(--ad-accent)", fontSize: 13 }}
            onClick={() => setForgot(true)}
          >
            Forgot your password?
          </button>
          {forgot ? (
            <span className="ad-sub" role="status">
              This is a demo, so no email is sent. Use the credentials shown when you created the
              store. If you lost them, create a new store.
            </span>
          ) : null}
        </form>
      </div>
    </div>
  );
}

export default function AdminApp({
  storeId,
  path,
  onNavigate,
  compact = false,
}: {
  storeId: string;
  path: string;
  onNavigate: (p: string) => void;
  compact?: boolean;
}) {
  const hydrated = useHydrated();
  const store = useStudioStore((s) => s.stores.find((x) => x.id === storeId));
  const session = useStudioStore((s) => Boolean(s.adminSessions[storeId]));
  const setSession = useStudioStore((s) => s.setAdminSession);
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pal, setPal] = useState(false);
  const [bell, setBell] = useState(false);
  const clean = path.replace(/^\/+|\/+$/g, "");
  const [page = "", ...rest] = clean.split("/");
  const sub = rest.join("/");
  const go = (p: string) => {
    onNavigate(p);
    setOpen(false);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPal(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const pending = store?.orders.filter((o) => o.status === "pending").length ?? 0;
  const page0 = page.split("?")[0] ?? "";
  if (!hydrated)
    return (
      <div className="ad" style={{ display: "grid", placeItems: "center" }}>
        <span className="ad-sub">Loading dashboard…</span>
      </div>
    );
  if (!store)
    return (
      <div className="ad" style={{ display: "grid", placeItems: "center" }}>
        <span>Store not found.</span>
      </div>
    );
  if (!session) return <Login storeId={storeId} />;
  const props: PageProps = { store, storeId, go, compact };
  const body = () => {
    switch (page0) {
      case "":
        return <Overview {...props} />;
      case "orders":
        return (
          <Orders
            {...props}
            sub={
              clean.includes("?") && !sub
                ? clean.slice(clean.indexOf("?") - 0).replace(/^orders/, "")
                : sub
            }
          />
        );
      case "products":
        return <Products {...props} />;
      case "categories":
        return <CategoriesPage {...props} />;
      case "customers":
        return <CustomersPage {...props} sub={sub} />;
      case "discounts":
        return <DiscountsPage {...props} />;
      case "appearance":
        return <Appearance {...props} />;
      case "domain":
        return <DomainPage {...props} />;
      case "settings":
        return <SettingsPage {...props} />;
      default:
        return (
          <div className="ad-page">
            <div className="ad-empty">
              <b style={{ fontSize: 18, color: "var(--ad-text)" }}>Page not found</b>
              <button type="button" className="ad-btn primary" onClick={() => go("")}>
                Back to overview
              </button>
            </div>
          </div>
        );
    }
  };
  return (
    <div className="ad-cq">
      <div
        className="ad"
        data-theme={dark ? "dark" : "light"}
        data-collapsed={collapsed}
        data-open={open}
      >
        <aside className="ad-side" aria-label="Admin navigation">
          <div className="ad-brand">
            {store.identity.logoDataUrl ? <img src={store.identity.logoDataUrl} alt="" /> : null}
            <span>{store.identity.name}</span>
          </div>
          <nav style={{ display: "grid", gap: 2 }}>
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                className="ad-nav"
                aria-current={page0 === n.id ? "page" : undefined}
                onClick={() => go(n.id)}
              >
                <n.icon size={18} />
                <span>{n.label}</span>
                {n.id === "orders" && pending ? <b className="count">{pending}</b> : null}
              </button>
            ))}
          </nav>
          <div style={{ marginTop: "auto", display: "grid", gap: 2 }}>
            <button
              type="button"
              className="ad-nav"
              onClick={() => window.open(`/site/${storeId}`, "_blank")}
            >
              <ExternalLink size={18} />
              <span>View store</span>
            </button>
            <button
              type="button"
              className="ad-nav ad-hide-sm"
              onClick={() => setCollapsed(!collapsed)}
            >
              <BarChart3 size={18} style={{ transform: "rotate(90deg)" }} />
              <span>Collapse</span>
            </button>
            <button
              type="button"
              className="ad-nav"
              onClick={() => {
                setSession(storeId, false);
                toast.success("Signed out");
              }}
            >
              <LogOut size={18} />
              <span>Sign out</span>
            </button>
          </div>
        </aside>
        {open ? (
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            style={{
              position: "absolute",
              inset: 0,
              background: "rgb(0 0 0 / .4)",
              zIndex: 65,
              border: 0,
            }}
          />
        ) : null}
        <div className="ad-main">
          <header className="ad-top">
            <button
              type="button"
              className="ad-ic ad-show-sm"
              aria-label="Open menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={18} />
            </button>
            <button type="button" className="ad-search" onClick={() => setPal(true)}>
              <Search size={15} />
              <span>Search or jump to…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <div
              style={{ marginInlineStart: "auto", display: "flex", gap: 4, position: "relative" }}
            >
              <button
                type="button"
                className="ad-ic"
                aria-label="Notifications"
                onClick={() => setBell(!bell)}
              >
                <Bell size={17} />
                {pending ? (
                  <i
                    style={{
                      position: "absolute",
                      top: 6,
                      insetInlineEnd: 6,
                      width: 8,
                      height: 8,
                      borderRadius: 9,
                      background: "#ef4444",
                    }}
                  />
                ) : null}
              </button>
              <button
                type="button"
                className="ad-ic"
                aria-label={dark ? "Light mode" : "Dark mode"}
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              {bell ? (
                <div className="ad-menu" role="menu">
                  <b style={{ padding: "6px 10px" }}>Notifications</b>
                  {store.orders.slice(0, 4).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setBell(false);
                        go(`orders/${o.id}`);
                      }}
                    >
                      <span>
                        <b>{o.number}</b> from {o.customerName}
                        <br />
                        <span className="ad-sub">
                          {dateTimeFmt(o.createdAt)} · {o.status}
                        </span>
                      </span>
                    </button>
                  ))}
                  {store.orders.length === 0 ? (
                    <span className="ad-sub" style={{ padding: 10 }}>
                      Nothing new.
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </header>
          <Suspense
            fallback={
              <div className="ad-page">
                <Skeleton />
              </div>
            }
          >
            <div key={clean} style={{ minHeight: 0, overflow: "hidden", display: "grid" }}>
              {body()}
            </div>
          </Suspense>
        </div>
        {pal ? (
          <Palette
            store={store}
            go={(p) => {
              setPal(false);
              go(p);
            }}
            onClose={() => setPal(false)}
          />
        ) : null}
      </div>
    </div>
  );
}

function Palette({
  store,
  go,
  onClose,
}: {
  store: NonNullable<ReturnType<typeof useStudioStore.getState>["stores"][number]>;
  go: (p: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const items = useMemo(() => {
    const all = [
      ...NAV.map((n) => ({ key: `n-${n.id}`, label: `Go to ${n.label}`, hint: "Page", to: n.id })),
      ...store.orders.slice(0, 40).map((o) => ({
        key: o.id,
        label: `${o.number} · ${o.customerName}`,
        hint: "Order",
        to: `orders/${o.id}`,
      })),
      ...store.catalog.products.map((p) => ({
        key: p.id,
        label: p.title,
        hint: "Product",
        to: "products",
      })),
      ...store.customers.map((c) => ({
        key: c.id,
        label: c.name,
        hint: "Customer",
        to: `customers/${c.id}`,
      })),
    ];
    const t = q.trim().toLowerCase();
    return (t ? all.filter((x) => x.label.toLowerCase().includes(t)) : all.slice(0, 9)).slice(
      0,
      12,
    );
  }, [q, store]);
  return (
    <div
      className="ad-overlay"
      style={{ alignItems: "start", justifyContent: "center", paddingTop: 70 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ad-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        style={{ margin: 0, padding: 12, width: "min(94%, 560px)" }}
      >
        <input
          ref={ref}
          className="ad-input"
          placeholder="Search orders, products, customers, pages…"
          aria-label="Command search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setI(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setI(Math.min(i + 1, items.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setI(Math.max(i - 1, 0));
            }
            if (e.key === "Enter" && items[i]) go(items[i]!.to);
          }}
        />
        <div role="listbox" style={{ display: "grid", gap: 2, maxHeight: 320, overflow: "auto" }}>
          {items.map((it, n) => (
            <button
              key={it.key}
              type="button"
              role="option"
              aria-selected={n === i}
              onMouseEnter={() => setI(n)}
              onClick={() => go(it.to)}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "9px 10px",
                borderRadius: 8,
                border: 0,
                background: n === i ? "var(--ad-soft)" : "transparent",
                textAlign: "start",
              }}
            >
              <span>{it.label}</span>
              <span className="ad-sub">{it.hint}</span>
            </button>
          ))}
          {items.length === 0 ? (
            <span className="ad-sub" style={{ padding: 12 }}>
              No results
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="ad-ic"
          style={{ position: "absolute", top: 6, insetInlineEnd: 6, display: "none" }}
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
