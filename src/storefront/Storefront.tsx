import { platformApi } from "@/api/platformExtras";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Search, X } from "lucide-react";
import type { Store } from "@/types/store";
import { designTokens } from "@/lib/design/tokens";
import { SfProvider, artFallbacks, artUrl, useSf } from "./ctx";
import { Img } from "./Img";
import { Announcement, Header, Rail, useNavItems } from "./headers";
import { Footer, HomePage } from "./sections";
import { NewsletterLanding, ResetPassword, ShareRedirect } from "./Engagement";
import {
  AccountPage,
  CartBody,
  CartPage,
  CheckoutPage,
  CollectionPage,
  NotFound,
  OrderPage,
  ProductPage,
  SearchResults,
  StaticPage,
  VariantPicker,
  parse,
} from "./pages";
import { Price } from "./cards";
import { useServerSearch } from "@/api/storeExtras";
import "./storefront.css";

function Routes() {
  const { path, store, live } = useSf();
  const { parts, q } = parse(path);
  const [first, second] = parts;
  if (!first) return <HomePage />;
  if (first === "collections") return <CollectionPage slug={second ?? "all"} query={q} />;
  if (first === "products" && second) return <ProductPage slug={second} />;
  if (first === "cart") return <CartPage />;
  if (first === "checkout") return <CheckoutPage />;
  if (first === "order" && second) return <OrderPage id={second} query={q.toString()} />;
  if (first === "account" && second === "reset" && live) return <ResetPassword query={q} />;
  if (first === "s" && second && live) return <ShareRedirect code={second} />;
  if (first === "newsletter" && live) return <NewsletterLanding action={second} query={q} />;
  if (first === "account") return <AccountPage query={q} />;
  if (first === "search") return <SearchResults query={q} />;
  if (first === "pages" && second) return <StaticPage id={second} />;
  void store;
  return <NotFound />;
}

function SearchOverlay() {
  const { t, products, go, setSearchOpen, store, live } = useSf();
  const [value, setValue] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const h = window.setTimeout(() => setDebounced(value), 250);
    return () => window.clearTimeout(h);
  }, [value]);
  const server = useServerSearch(store.id, debounced, Boolean(live));
  const local =
    value.trim().length > 0
      ? products.filter((p) => p.title.toLowerCase().includes(value.toLowerCase())).slice(0, 6)
      : [];
  const fromServer = (server.data?.products ?? [])
    .map((h) => products.find((p) => p.id === h.id))
    .filter((p): p is (typeof products)[number] => Boolean(p));
  const hits = live && debounced === value && server.data ? fromServer : local;
  return (
    <div
      className="sf-overlay"
      style={{ alignItems: "flex-start" }}
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="sf-modal"
        style={{ marginTop: 70, width: "min(94%, 680px)", overflow: "visible" }}
        role="dialog"
        aria-modal="true"
        aria-label={t.search}
        onClick={(e) => e.stopPropagation()}
      >
        <form
          style={{ position: "relative", padding: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) go(`search?q=${encodeURIComponent(value.trim())}`);
          }}
        >
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Search size={20} />
            <input
              autoFocus
              className="sf-input"
              style={{ border: 0, background: "transparent", fontSize: "1.1em" }}
              placeholder={t.search2}
              aria-label={t.search}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <button
              type="button"
              className="sf-icon-btn"
              aria-label={t.close}
              onClick={() => setSearchOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          {hits.length ? (
            <div
              className="sf-search-pop"
              style={{ position: "static", marginTop: 8, border: 0, boxShadow: "none" }}
            >
              {hits.map((p) => (
                <button key={p.id} type="button" onClick={() => go(`products/${p.slug}`)}>
                  <Img art={p.images[0]!} size={96} sizes="48px" />
                  <span>{p.title}</span>
                  <Price product={p} />
                </button>
              ))}
            </div>
          ) : value ? (
            <p className="sf-muted" style={{ padding: 12 }}>
              {t.noResults}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}

function CartPane() {
  const { t, setCartOpen, go, cart, store } = useSf();
  const modal = store.design.components.cart === "modal";
  return (
    <div className="sf-overlay" onClick={() => setCartOpen(false)}>
      <div
        className={modal ? "sf-modal" : "sf-drawer"}
        style={modal ? { display: "flex", flexDirection: "column" } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={t.cart}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sf-pane-head">
          <strong className="sf-h">{t.cart}</strong>
          <button
            type="button"
            className="sf-icon-btn"
            aria-label={t.close}
            onClick={() => setCartOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="sf-pane-body">
          <CartBody compact />
        </div>
        {cart.length ? (
          <div className="sf-pane-foot">
            <button type="button" className="sf-btn sf-btn-block" onClick={() => go("checkout")}>
              {t.checkout}
            </button>
            <button type="button" className="sf-link" onClick={() => go("cart")}>
              {t.viewCart}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function QuickView() {
  const { quickView: p, setQuickView, t, store, addToCart, go } = useSf();
  const [sel, setSel] = useState<Record<string, string>>({});
  if (!p) return null;
  return (
    <div className="sf-overlay" onClick={() => setQuickView(null)}>
      <div
        className="sf-modal wide"
        role="dialog"
        aria-modal="true"
        aria-label={p.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sf-pane-head">
          <strong>{t.quickView}</strong>
          <button
            type="button"
            className="sf-icon-btn"
            aria-label={t.close}
            onClick={() => setQuickView(null)}
          >
            <X size={20} />
          </button>
        </div>
        <div
          className="sf-pane-body sf-grid-2"
          style={{ gridTemplateColumns: "1fr 1fr", display: "grid", gap: 28 }}
        >
          <div className="sf-img">
            <Img
              art={p.images[0]!}
              size={520}
              sizes="(min-width: 640px) 40vw, 90vw"
              alt={p.title}
            />
          </div>
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <h2 className="sf-h" style={{ fontSize: "1.8em" }}>
              {p.title}
            </h2>
            <div className="sf-buy" style={{ position: "static" }}>
              <div className="price">
                <Price product={p} />
              </div>
            </div>
            <p className="sf-muted">{p.description}</p>
            <VariantPicker product={p} value={sel} onChange={setSel} style={0} />
            <div className="sf-actions">
              <button
                type="button"
                className="sf-btn"
                disabled={p.stock === 0}
                onClick={() => {
                  addToCart(p, 1, sel);
                  setQuickView(null);
                }}
              >
                {t.add}
              </button>
              <button
                type="button"
                className="sf-btn sf-btn-alt"
                onClick={() => go(`products/${p.slug}`)}
              >
                {t.details}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MenuOverlay() {
  const { setMenuOpen, go, t } = useSf();
  const items = useNavItems();
  return (
    <div className="sf-overlay-nav" role="dialog" aria-modal="true" aria-label={t.menu}>
      <button
        type="button"
        className="sf-icon-btn"
        style={{ position: "absolute", top: 18, insetInlineEnd: 18 }}
        aria-label={t.close}
        onClick={() => setMenuOpen(false)}
      >
        <X size={26} />
      </button>
      {items.map((i) => (
        <button key={i.path} type="button" className="big" onClick={() => go(i.path)}>
          {i.label}
        </button>
      ))}
      <button type="button" className="big" onClick={() => go("account")}>
        {t.account}
      </button>
    </div>
  );
}

function Cookie() {
  const { t, store } = useSf();
  const key = `sf-cookie-${store.id}`;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setOpen(!localStorage.getItem(key));
    } catch {
      setOpen(false);
    }
  }, [key]);
  if (!open) return null;
  const close = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  };
  return (
    <div className="sf-cookie" role="dialog" aria-label="Cookies">
      <span>{t.cookieText}</span>
      <span className="sf-actions">
        <button type="button" className="sf-btn sf-btn-alt" onClick={close}>
          {t.decline}
        </button>
        <button type="button" className="sf-btn" onClick={close}>
          {t.accept}
        </button>
      </span>
    </div>
  );
}

function Shell({
  interactive,
  demoPill,
  manageHead,
  cookie,
}: {
  interactive: boolean;
  demoPill: boolean;
  manageHead: boolean;
  cookie: boolean;
}) {
  const {
    store,
    dark,
    rtl,
    cartOpen,
    searchOpen,
    menuOpen,
    quickView,
    registerScroller,
    path,
    t,
    live,
  } = useSf();
  const [pill, setPill] = useState(true);
  const d = store.design;
  const style = useMemo(() => designTokens(d, dark) as CSSProperties, [d, dark]);
  const section = (id: string) => d.sections.find((s) => s.id === id);
  const titles = useMemo(() => {
    const { parts } = parse(path);
    const prod = store.catalog.products.find((p) => p.slug === parts[1]);
    const label =
      parts[0] === "products" && prod
        ? prod.title
        : parts[0] === "collections"
          ? (store.catalog.categories.find((c) => c.slug === parts[1])?.name ?? t.all)
          : parts[0]
            ? (parts[1] ?? parts[0])
            : store.identity.slogan || t.home;
    return {
      title: `${label} | ${store.identity.name}`,
      desc: prod?.seoDescription || store.identity.description,
    };
  }, [path, store, t]);
  useEffect(() => {
    if (!manageHead) return;
    document.title = titles.title;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = titles.desc.slice(0, 160);
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    if (store.identity.logoDataUrl) icon.href = store.identity.logoDataUrl;
  }, [manageHead, titles, store.identity.logoDataUrl]);
  // T-06: an installable-app manifest made by the server from this store's identity and palette
  useEffect(() => {
    if (!live) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const created = !link;
    if (!link) {
      link = document.createElement("link");
      link.rel = "manifest";
      document.head.appendChild(link);
    }
    link.href = platformApi.manifestUrl(store.id);
    return () => {
      if (created) link?.remove();
    };
  }, [live, store.id]);
  const font = `"${d.typography.bodyFont} Variable", "${d.typography.bodyFont}", system-ui, sans-serif`;
  return (
    <div
      className={`sf${d.components.nav === "header-5" ? " has-rail" : ""}`}
      dir={rtl ? "rtl" : "ltr"}
      lang={store.identity.language}
      data-texture={d.surface.texture}
      data-container={d.layout.container}
      data-btn-shape={d.components.button.shape}
      data-btn-fill={d.components.button.fill}
      data-btn-size={d.components.button.size}
      data-btn-hover={d.components.button.hover}
      data-btn-case={d.components.button.case}
      data-input={d.components.input}
      data-badge={d.components.badge}
      data-imgshape={d.surface.imageShape}
      data-imghover={d.surface.imageHover}
      data-icons={d.surface.icons}
      data-motion={d.motion}
      data-hcase={d.typography.headingCase}
      data-dark={dark}
      style={{ ...style, fontFamily: font, ["--store-body" as string]: font }}
      {...(!interactive ? { inert: true } : {})}
    >
      <Rail />
      <div className="sf-scroll" ref={(el) => registerScroller(el)}>
        {section("announcement")?.enabled ? (
          <Announcement variant={section("announcement")?.variant ?? 1} />
        ) : null}
        <Header />
        <main id="main">
          <Routes />
        </main>
        {section("footer")?.enabled !== false ? (
          <Footer variant={section("footer")?.variant ?? 1} />
        ) : null}
      </div>
      {interactive && cartOpen && d.components.cart !== "page" ? <CartPane /> : null}
      {interactive && searchOpen ? <SearchOverlay /> : null}
      {interactive && menuOpen ? <MenuOverlay /> : null}
      {interactive && quickView ? <QuickView /> : null}
      {interactive && !demoPill && cookie ? <Cookie /> : null}
      {demoPill && pill ? (
        <div className="sf-demo-pill">
          Demo mode · This site is simulated
          <button type="button" aria-label="Dismiss" onClick={() => setPill(false)}>
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

export interface StorefrontProps {
  store: Store;
  path: string;
  onNavigate: (path: string) => void;
  basePath?: string;
  /** Show the cookie banner (off inside editors and thumbnails). */
  cookie?: boolean;
  interactive?: boolean;
  demoPill?: boolean;
  manageHead?: boolean;
  /** API mode: prices, coupons and orders go through the public API (see `SfProvider`). */
  live?: { onOrderPlaced?: () => void } | undefined;
}

export function Storefront({
  store,
  path,
  onNavigate,
  basePath = "/",
  interactive = true,
  demoPill = false,
  manageHead = false,
  cookie = true,
  live,
}: StorefrontProps) {
  return (
    <SfProvider
      store={store}
      path={path}
      onNavigate={onNavigate}
      interactive={interactive}
      basePath={basePath}
      live={live}
    >
      <Shell
        interactive={interactive}
        demoPill={demoPill}
        manageHead={manageHead}
        cookie={cookie}
      />
    </SfProvider>
  );
}

/** Self-contained storefront with local navigation, used for previews and thumbnails. */
export function StorefrontPreview({
  store,
  initialPath = "",
  interactive = true,
  path: controlled,
}: {
  store: Store;
  initialPath?: string;
  interactive?: boolean;
  path?: string;
}) {
  const [path, setPath] = useState(initialPath);
  useEffect(() => {
    if (controlled !== undefined) setPath(controlled);
  }, [controlled]);
  return (
    <Storefront
      store={store}
      path={path}
      onNavigate={setPath}
      basePath="#"
      interactive={interactive}
      cookie={false}
    />
  );
}
