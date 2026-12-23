import { Lottie } from "@/components/lottie/Lottie";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity as ActivityIcon,
  BarChart3,
  Images,
  Bell,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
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
  Webhook,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import { apiEnabled } from "@/api/client";
import { storeApi } from "@/api/stores";
import {
  useDebounced,
  useNotificationActions,
  useNotificationStream,
  useNotifications,
  useSearch,
  type ApiNotification,
} from "@/api/admin";
import { orderFromApi, useOrderList, useOrderStats } from "@/api/storefront";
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
const InboxPage = lazy(() => import("./Inbox"));
const WebhooksPage = lazy(() => import("./Webhooks"));
const MediaPage = lazy(() => import("./Extras").then((m) => ({ default: m.MediaPage })));
const AnalyticsPage = lazy(() => import("./Extras").then((m) => ({ default: m.AnalyticsPage })));
const ActivityPage = lazy(() => import("./Extras").then((m) => ({ default: m.ActivityPage })));
const SettingsPage = lazy(() => import("./Settings").then((m) => ({ default: m.SettingsPage })));

function LocalOnly({ name }: { name: string }) {
  return (
    <div className="ad-page">
      <div className="ad-empty">
        <b style={{ fontSize: 18, color: "var(--ad-text)" }}>{name} needs the server</b>
        <span>
          Reviews, subscribers, messages and webhooks are stored by the API. Connect this app to the
          API to use it.
        </span>
      </div>
    </div>
  );
}

const NAV = [
  { id: "", label: "Overview", icon: LayoutDashboard },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "products", label: "Products", icon: Package },
  { id: "categories", label: "Categories", icon: Tags },
  { id: "customers", label: "Customers", icon: Users },
  { id: "discounts", label: "Discounts", icon: Percent },
  { id: "media", label: "Media", icon: Images },
  { id: "inbox", label: "Inbox", icon: MessageSquare },
  { id: "webhooks", label: "Webhooks", icon: Webhook },
  { id: "appearance", label: "Appearance", icon: PaletteIcon },
  { id: "domain", label: "Domain", icon: Globe },
  { id: "activity", label: "Activity", icon: ActivityIcon },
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
  // API mode: the platform session is the sign-in. If the server lets this user open the store (F-03 answers
  // 200 for team members only, 404 otherwise), the local password gate is skipped.
  useEffect(() => {
    if (!apiEnabled()) return;
    let stale = false;
    void storeApi
      .get(storeId)
      .then(() => !stale && setSession(storeId, true))
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [storeId, setSession]);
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
  // API mode: the counters and the bell come from the order desk (L-12 / L-01), not the local seed
  const apiOrders = apiEnabled();
  const stats = useOrderStats(storeId);
  const recent = useOrderList(storeId, { page: 1, pageSize: 4, sort: "date", dir: "desc" });
  const notices = apiOrders
    ? (recent.data?.items ?? []).map(orderFromApi)
    : (store?.orders.slice(0, 4) ?? []);
  const pending = apiOrders
    ? (stats.data?.pending ?? 0)
    : (store?.orders.filter((o) => o.status === "pending").length ?? 0);
  const page0 = page.split("?")[0] ?? "";
  const live = apiOrders && Boolean(store) && session;
  const queryClient = useQueryClient();
  const bellList = useNotifications(storeId);
  const bellActions = useNotificationActions(storeId);
  const unread = apiOrders ? (bellList.data?.unread ?? 0) : pending;
  // S-04: a new order lands in the bell, the counters and the overview without a reload
  useNotificationStream(storeId, live, (n: ApiNotification) => {
    void queryClient.invalidateQueries({ queryKey: ["admin", storeId, "notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", storeId, "dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", storeId, "category-sales"] });
    void queryClient.invalidateQueries({ queryKey: ["orders", storeId] });
    toast(n.title, { description: n.body ?? undefined });
  });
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
      case "analytics":
        return <AnalyticsPage {...props} />;
      case "media":
        return <MediaPage {...props} />;
      case "activity":
        return <ActivityPage {...props} />;
      case "inbox":
        return apiEnabled() ? <InboxPage {...props} /> : <LocalOnly name="Inbox" />;
      case "webhooks":
        return apiEnabled() ? <WebhooksPage {...props} /> : <LocalOnly name="Webhooks" />;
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
              <Lottie name="not-found" width={240} />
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
                {unread ? (
                  <i
                    data-testid="bell-dot"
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
                  <b
                    style={{
                      padding: "6px 10px",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    Notifications
                    {apiOrders && unread > 0 ? (
                      <button
                        type="button"
                        className="ad-btn sm"
                        onClick={() => bellActions.readAll.mutate()}
                      >
                        Mark all read
                      </button>
                    ) : null}
                  </b>
                  {apiOrders
                    ? (bellList.data?.items ?? []).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          role="menuitem"
                          style={n.read ? { opacity: 0.65 } : undefined}
                          onClick={() => {
                            setBell(false);
                            if (!n.read) bellActions.read.mutate(n.id);
                            if (n.link) go(n.link.replace(/^\/+/, ""));
                          }}
                        >
                          <span>
                            <b>{n.title}</b>
                            {n.body ? (
                              <>
                                <br />
                                <span className="ad-sub">{n.body}</span>
                              </>
                            ) : null}
                            <br />
                            <span className="ad-sub">
                              {dateTimeFmt(Date.parse(n.createdAt))}
                              {n.read ? "" : " · new"}
                            </span>
                          </span>
                        </button>
                      ))
                    : notices.map((o) => (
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
                  {(apiOrders ? (bellList.data?.items.length ?? 0) : notices.length) === 0 ? (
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
            storeId={storeId}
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
  storeId,
  go,
  onClose,
}: {
  store: NonNullable<ReturnType<typeof useStudioStore.getState>["stores"][number]>;
  storeId: string;
  go: (p: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  // API mode: S-05, after a 250 ms pause in typing; the page shortcuts stay instant
  const term = useDebounced(q.trim(), 250);
  const remote = useSearch(storeId, term);
  const apiItems = useMemo(() => {
    if (!apiEnabled()) return null;
    const pages = NAV.map((n) => ({
      key: `n-${n.id}`,
      label: `Go to ${n.label}`,
      hint: "Page",
      to: n.id,
    }));
    const t = q.trim().toLowerCase();
    const local = (t ? pages.filter((x) => x.label.toLowerCase().includes(t)) : pages).slice(0, 9);
    const r = term && remote.data ? remote.data : null;
    const found = r
      ? [
          ...r.orders.map((o) => ({
            key: `o-${o.id}`,
            label: `${o.number} · ${o.customerName}`,
            hint: "Order",
            to: `orders/${o.id}`,
          })),
          ...r.products.map((p) => ({
            key: `p-${p.id}`,
            label: `${p.title} · ${p.sku}`,
            hint: "Product",
            to: "products",
          })),
          ...r.customers.map((c) => ({
            key: `c-${c.id}`,
            label: `${c.name} · ${c.email}`,
            hint: "Customer",
            to: `customers/${c.id}`,
          })),
        ]
      : [];
    return [...found, ...local].slice(0, 14);
  }, [q, term, remote.data]);
  const items = useMemo(() => {
    if (apiItems) return apiItems;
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
  }, [q, store, apiItems]);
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
