import { Lottie, type LottieName } from "@/components/lottie/Lottie";
import { platformApi } from "@/api/platformExtras";
import { useQuery } from "@tanstack/react-query";
import { shopperApi } from "@/api/shopper";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { z } from "zod";
import type { Order, Product } from "@/types/store";
import { ApiError, toEpochMs } from "@/api/client";
import { describeCheckoutError, publicApi, type PublicOrder } from "@/api/storefront";
import { artUrl, heroUrl, useSf } from "./ctx";
import { ProductCard, ProductGrid, ProductImg, Price, Stars, WishButton } from "./cards";
import { HeroImg, Img, SIZES_HALF } from "./Img";
import { FaqList, NewsletterForm, SecHead } from "./sections";
import { navLabels, story, testimonials } from "./content";
import { l3 } from "./strings";
import { LiveAccount, LiveReviews, ShareButton, StockAlert } from "./Engagement";
import { engagementApi, shopperMessage } from "@/api/shopper";
import {
  useAvailability,
  storeExtraApi,
  useCheckoutConfig,
  useProductDetail,
  usePublicPage,
  useRecentlyViewed,
  useRelated,
  useServerSearchResults,
  useShippingQuote,
} from "@/api/storeExtras";

const parse = (path: string) => {
  const [pathname = "", query = ""] = path.split("?");
  return { parts: pathname.split("/").filter(Boolean), q: new URLSearchParams(query) };
};

function Crumbs({ items }: { items: { label: string; path?: string }[] }) {
  const { go, t } = useSf();
  return (
    <nav className="sf-crumbs" aria-label="Breadcrumb">
      <button type="button" onClick={() => go("")}>
        {t.home}
      </button>
      {items.map((i) => (
        <span key={i.label} style={{ display: "inline-flex", gap: 8 }}>
          <span aria-hidden="true">/</span>
          {i.path ? (
            <button type="button" onClick={() => go(i.path!)}>
              {i.label}
            </button>
          ) : (
            <span aria-current="page">{i.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

function Empty({
  title,
  text,
  action,
  art = "empty-box",
}: {
  title: string;
  text?: string;
  action?: ReactNode;
  art?: LottieName;
}) {
  return (
    <div className="sf-empty">
      <Lottie name={art} width={130} />
      <strong className="sf-h" style={{ color: "var(--store-text)", fontSize: "1.4em" }}>
        {title}
      </strong>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

/* ---------- Collection ---------- */
export function CollectionPage({ slug, query }: { slug: string; query: URLSearchParams }) {
  const { store, t, products, money, live } = useSf();
  const seed = store.design.seed;
  const filterMode = (["side", "top", "drawer"] as const)[seed % 3]!;
  const pageMode = (["pages", "more", "infinite"] as const)[Math.floor(seed / 3) % 3]!;
  const cat = store.catalog.categories.find((c) => c.slug === slug);
  const [sort, setSort] = useState("featured");
  const [maxPrice, setMaxPrice] = useState(Infinity);
  const [opt, setOpt] = useState<string>("");
  const [catFilter, setCatFilter] = useState<string>(cat?.id ?? "");
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    setCatFilter(cat?.id ?? "");
    setPage(1);
  }, [cat?.id]);
  const q = query.get("q")?.toLowerCase() ?? "";
  const serverHits = useServerSearchResults(store.id, q, Boolean(live) && q.length > 0);
  const top = Math.max(1, ...products.map((p) => Math.ceil(p.price)));
  const options = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.variants.forEach((v) => v.options.forEach((o) => set.add(o))));
    return [...set].slice(0, 10);
  }, [products]);
  const list = useMemo(() => {
    let out = products.filter(
      (p) =>
        (!catFilter || p.categoryId === catFilter) &&
        p.price <= maxPrice &&
        (!opt || p.variants.some((v) => v.options.includes(opt))) &&
        (!q ||
          (serverHits.data
            ? serverHits.data.items.some((h) => h.id === p.id)
            : `${p.title} ${p.tags.join(" ")}`.toLowerCase().includes(q))),
    );
    if (sort === "low") out = [...out].sort((a, b) => a.price - b.price);
    if (sort === "high") out = [...out].sort((a, b) => b.price - a.price);
    if (sort === "rated") out = [...out].sort((a, b) => b.rating - a.rating);
    if (sort === "new") out = [...out].reverse();
    return out;
  }, [products, catFilter, maxPrice, opt, q, sort]);
  const size = 8;
  const pages = Math.max(1, Math.ceil(list.length / size));
  const shown =
    pageMode === "pages" ? list.slice((page - 1) * size, page * size) : list.slice(0, page * size);

  const filters = (
    <div className={`sf-filters${filterMode === "top" ? " bar" : ""}`}>
      <div>
        <h4>{t.category}</h4>
        <div
          className="sf-chip-row"
          style={filterMode === "top" ? { flexWrap: "nowrap" } : undefined}
        >
          <button
            type="button"
            className={`sf-chip${!catFilter ? " on" : ""}`}
            onClick={() => {
              setCatFilter("");
              setPage(1);
            }}
          >
            {t.all}
          </button>
          {store.catalog.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`sf-chip${catFilter === c.id ? " on" : ""}`}
              onClick={() => {
                setCatFilter(c.id);
                setPage(1);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
      <div style={{ minWidth: 180 }}>
        <h4>
          {t.price}: {t.maxPrice} {money(Number.isFinite(maxPrice) ? maxPrice : top)}
        </h4>
        <input
          className="sf-range"
          type="range"
          min={0}
          max={top}
          step={1}
          value={Number.isFinite(maxPrice) ? maxPrice : top}
          aria-label={t.price}
          onChange={(e) => {
            setMaxPrice(Number(e.target.value) >= top ? Infinity : Number(e.target.value));
            setPage(1);
          }}
        />
      </div>
      {options.length ? (
        <div>
          <h4>{t.option}</h4>
          <div className="sf-chip-row">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                className={`sf-chip${opt === o ? " on" : ""}`}
                onClick={() => {
                  setOpt(opt === o ? "" : o);
                  setPage(1);
                }}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {catFilter || opt || Number.isFinite(maxPrice) ? (
        <button
          type="button"
          className="sf-link"
          onClick={() => {
            setCatFilter("");
            setOpt("");
            setMaxPrice(Infinity);
          }}
        >
          {t.clear}
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="sf-wrap sf-page">
      <Crumbs
        items={[{ label: t.shop, path: "collections/all" }, ...(cat ? [{ label: cat.name }] : [])]}
      />
      <SecHead
        title={q ? `${t.searchFor} “${query.get("q")}”` : (cat?.name ?? t.all)}
        text={cat?.description}
      />
      {filterMode === "top" ? filters : null}
      <div
        className={`sf-collection${filterMode === "top" ? " top" : ""}${filterMode === "drawer" ? " top" : ""}`}
        style={filterMode === "drawer" ? { gridTemplateColumns: "1fr" } : undefined}
      >
        {filterMode === "side" ? (
          <aside className="sf-filter-side" aria-label={t.filters}>
            {filters}
          </aside>
        ) : null}
        <div>
          <div className="sf-toolbar">
            <span className="sf-muted">
              {list.length} {t.results}
            </span>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {filterMode !== "top" ? (
                <button
                  type="button"
                  className={`sf-btn sf-btn-alt${filterMode === "side" ? " sf-filter-btn" : ""}`}
                  style={{ ["--btn-pad" as string]: "9px 14px" }}
                  onClick={() => setDrawer(true)}
                >
                  <SlidersHorizontal size={16} />
                  {t.filters}
                </button>
              ) : null}
              <label className="sf-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="sf-hide-sm">{t.sortBy}</span>
                <select
                  className="sf-input"
                  style={{ width: "auto", minHeight: 40, paddingBlock: 8 }}
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="featured">{t.featuredSort}</option>
                  <option value="low">{t.priceLow}</option>
                  <option value="high">{t.priceHigh}</option>
                  <option value="new">{t.newest}</option>
                  <option value="rated">{t.bestRated}</option>
                </select>
              </label>
            </div>
          </div>
          {shown.length ? (
            <ProductGrid
              items={shown}
              layout={
                store.design.layout.grid === "carousel" ? "uniform" : store.design.layout.grid
              }
              cols={filterMode === "side" ? 3 : 4}
            />
          ) : (
            <Empty
              art="no-results"
              title={t.noResults}
              action={
                <button
                  type="button"
                  className="sf-btn"
                  onClick={() => {
                    setCatFilter("");
                    setOpt("");
                    setMaxPrice(Infinity);
                  }}
                >
                  {t.clear}
                </button>
              }
            />
          )}
          {pageMode === "pages" && pages > 1 ? (
            <nav
              className="sf-actions"
              style={{ justifyContent: "center", marginTop: 36 }}
              aria-label={t.page}
            >
              <button
                type="button"
                className="sf-icon-btn"
                disabled={page === 1}
                aria-label={t.back}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              {Array.from({ length: pages }, (_, n) => (
                <button
                  key={n}
                  type="button"
                  className={`sf-chip${page === n + 1 ? " on" : ""}`}
                  aria-current={page === n + 1 ? "page" : undefined}
                  onClick={() => setPage(n + 1)}
                >
                  {n + 1}
                </button>
              ))}
              <button
                type="button"
                className="sf-icon-btn"
                disabled={page === pages}
                aria-label={t.next}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </nav>
          ) : null}
          {pageMode !== "pages" && shown.length < list.length ? (
            <div style={{ textAlign: "center", marginTop: 36 }}>
              <button type="button" className="sf-btn sf-btn-alt" onClick={() => setPage(page + 1)}>
                {t.loadMore}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {drawer ? (
        <div className="sf-overlay" onClick={() => setDrawer(false)}>
          <div
            className="sf-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t.filters}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sf-pane-head">
              <strong>{t.filters}</strong>
              <button
                type="button"
                className="sf-icon-btn"
                aria-label={t.close}
                onClick={() => setDrawer(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="sf-pane-body">{filters}</div>
            <div className="sf-pane-foot">
              <button
                type="button"
                className="sf-btn sf-btn-block"
                onClick={() => setDrawer(false)}
              >
                {list.length} {t.results}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Product ---------- */
export function VariantPicker({
  product,
  value,
  onChange,
  style,
}: {
  product: Product;
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
  style: number;
}) {
  return (
    <>
      {product.variants.map((v) => (
        <div key={v.id} style={{ display: "grid", gap: 8 }} role="group" aria-label={v.name}>
          <strong style={{ fontSize: ".9em" }}>
            {v.name}: <span className="sf-muted">{value[v.id] ?? v.options[0]}</span>
          </strong>
          {style === 2 ? (
            <select
              className="sf-input"
              value={value[v.id] ?? v.options[0]}
              onChange={(e) => onChange({ ...value, [v.id]: e.target.value })}
            >
              {v.options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ) : (
            <div className="sf-chip-row">
              {v.options.map((o) => {
                const on = (value[v.id] ?? v.options[0]) === o;
                return (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={on}
                    className={`sf-opt${on ? " on" : ""}`}
                    onClick={() => onChange({ ...value, [v.id]: o })}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </>
  );
}

export function ProductPage({ slug }: { slug: string }) {
  const { store, t, products, go, addToCart, pushRecent, recent, money, setCartOpen, live } =
    useSf();
  const product = store.catalog.products.find((p) => p.slug === slug);
  const [sel, setSel] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    if (product) pushRecent(product.id);
    setSel({});
    setQty(1);
    setImg(0);
    // keyed on the product id on purpose: reset the picker only when another product opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);
  const isLive = Boolean(live);
  const detailQ = useProductDetail(store.id, product?.slug, isLive);
  const relatedQ = useRelated(store.id, product?.slug, isLive);
  const availQ = useAvailability(store.id, product?.slug, sel, isLive);
  const recentIds = recent.filter((id) => id !== product?.id).slice(0, 4);
  const recentQ = useRecentlyViewed(store.id, recentIds, isLive);
  if (!product || product.status !== "active") return <NotFound />;
  const seed = store.design.seed;
  const gallery = (["left", "bottom", "stacked", "slider"] as const)[seed % 4]!;
  const pickerStyle = Math.floor(seed / 7) % 3;
  const cat = store.catalog.categories.find((c) => c.id === product.categoryId);
  const byServer = (hits?: { id: string }[]) =>
    (hits ?? []).map((h) => products.find((p) => p.id === h.id)).filter((p): p is Product => !!p);
  const serverRelated = byServer(relatedQ.data);
  const related = serverRelated.length
    ? serverRelated
    : products
        .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
        .concat(products.filter((p) => p.id !== product.id && p.categoryId !== product.categoryId))
        .slice(0, 4);
  const serverSeen = byServer(recentQ.data);
  const seen = serverSeen.length
    ? serverSeen
    : recent
        .filter((id) => id !== product.id)
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 4);
  const avail = availQ.data;
  const jsonLd = detailQ.data?.jsonLd;
  const maxQty = avail ? Math.max(1, avail.maxQuantity) : product.stock || 1;
  const reviews = testimonials(store.identity.language, store.identity.name).slice(0, 4);
  const stockText = avail
    ? avail.stockState === "out-of-stock" || !avail.available
      ? t.outStock
      : avail.stockState === "low-stock"
        ? t.lowStock
        : t.inStock
    : product.stock === 0
      ? t.outStock
      : product.stock < 8
        ? t.lowStock
        : t.inStock;
  const add = () => addToCart(product, qty, sel);
  const big = (
    <div
      className="sf-img"
      style={{ aspectRatio: store.design.surface.imageShape === "circle" ? "1" : undefined }}
    >
      <Img
        art={product.images[img] ?? product.images[0]!}
        alt={product.title}
        size={760}
        sizes={SIZES_HALF}
        priority
      />
    </div>
  );
  const thumbs = (
    <div className={`sf-thumbs thumbs`}>
      {product.images.map((a, n) => (
        <button
          key={n}
          type="button"
          className={`sf-thumb${n === img ? " on" : ""}`}
          aria-label={`${product.title} ${n + 1}`}
          aria-pressed={n === img}
          onClick={() => setImg(n)}
        >
          <Img art={a} size={160} sizes="96px" />
        </button>
      ))}
    </div>
  );
  return (
    <div className="sf-wrap sf-page">
      {jsonLd ? (
        <script type="application/ld+json">
          {JSON.stringify(jsonLd).replace(/</g, "\\u003c")}
        </script>
      ) : null}
      <Crumbs
        items={[
          { label: t.shop, path: "collections/all" },
          ...(cat ? [{ label: cat.name, path: `collections/${cat.slug}` }] : []),
          { label: product.title },
        ]}
      />
      <div className="sf-pdp">
        {gallery === "stacked" ? (
          <div className="sf-stack">
            {product.images.map((a, n) => (
              <div key={n} className="sf-img">
                <Img
                  art={a}
                  size={760}
                  sizes={SIZES_HALF}
                  alt={`${product.title} ${n + 1}`}
                  priority={n === 0}
                />
              </div>
            ))}
          </div>
        ) : gallery === "slider" ? (
          <div className="sf-gallery" style={{ position: "relative" }}>
            {big}
            <button
              type="button"
              className="sf-arrow prev"
              aria-label="Previous"
              onClick={() => setImg((img + 2) % 3)}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="sf-arrow next"
              aria-label="Next"
              onClick={() => setImg((img + 1) % 3)}
            >
              <ChevronRight size={20} />
            </button>
            <div className="sf-dots">
              {product.images.map((_, n) => (
                <button
                  key={n}
                  type="button"
                  className={`sf-dot${n === img ? " on" : ""}`}
                  aria-label={`Image ${n + 1}`}
                  onClick={() => setImg(n)}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className={`sf-gallery ${gallery}`}>
            {big}
            {thumbs}
          </div>
        )}
        <div className="sf-buy">
          <div style={{ display: "grid", gap: 10 }}>
            <span className="sf-eyebrow">{cat?.name}</span>
            <h1 className="sf-h">{product.title}</h1>
            <Stars rating={product.rating} count={product.reviewCount} />
          </div>
          <div className="price">
            <Price product={product} />
            {product.compareAtPrice ? (
              <span className="sf-badge">
                {t.save} {Math.round(100 - (product.price / product.compareAtPrice) * 100)}%
              </span>
            ) : null}
          </div>
          <p className="sf-muted">{product.description}</p>
          <VariantPicker product={product} value={sel} onChange={setSel} style={pickerStyle} />
          {store.identity.businessType === "fashion" ? (
            <button
              type="button"
              className="sf-link"
              style={{ justifySelf: "start" }}
              onClick={() => setGuide(true)}
            >
              {t.sizeGuide}
            </button>
          ) : null}
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div className="sf-qty" role="group" aria-label={t.qty}>
              <button type="button" aria-label="-" onClick={() => setQty(Math.max(1, qty - 1))}>
                <Minus size={16} />
              </button>
              <span aria-live="polite">{qty}</span>
              <button
                type="button"
                aria-label="+"
                onClick={() => setQty(Math.min(maxQty, qty + 1))}
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              type="button"
              className="sf-btn"
              style={{ flex: 1, minWidth: 180 }}
              disabled={product.stock === 0}
              onClick={add}
            >
              <ShoppingBag size={18} />
              {product.stock === 0 ? t.outStock : t.add}
            </button>
            <WishButtonInline product={product} />
            {live ? <ShareButton product={product} /> : null}
          </div>
          {live && product.stock === 0 ? <StockAlert product={product} /> : null}
          <span
            style={{
              color: product.stock < 8 ? "var(--store-warning, #a15c08)" : "var(--store-success)",
              fontWeight: 600,
              fontSize: ".9em",
            }}
          >
            ● {stockText}
          </span>
          <div className="sf-acc">
            <details open>
              <summary>
                {t.details}
                <Plus size={16} />
              </summary>
              <p>
                {t.detailsText} SKU {product.sku}.
              </p>
            </details>
            <details>
              <summary>
                {t.shippingInfo}
                <Plus size={16} />
              </summary>
              <p>{t.shipText}</p>
            </details>
            <details>
              <summary>
                {t.returnsInfo}
                <Plus size={16} />
              </summary>
              <p>{t.returnText}</p>
            </details>
          </div>
        </div>
      </div>
      {live ? (
        <LiveReviews product={product} />
      ) : (
        <section style={{ marginTop: 72 }}>
          <SecHead
            title={t.reviewsTitle}
            text={`${product.rating.toFixed(1)} / 5 · ${product.reviewCount}`}
          />
          {reviews.map((r) => (
            <div key={r.name} className="sf-review">
              <Stars rating={r.rating} />
              <p>{r.text}</p>
              <span className="sf-muted">
                {r.name} · {t.verified}
              </span>
            </div>
          ))}
        </section>
      )}
      {related.length ? (
        <section style={{ marginTop: 72 }}>
          <SecHead title={t.related} />
          <ProductGrid items={related} layout="uniform" />
        </section>
      ) : null}
      {seen.length ? (
        <section style={{ marginTop: 72 }}>
          <SecHead title={t.recent} />
          <ProductGrid items={seen} layout="uniform" />
        </section>
      ) : null}
      <div className="sf-sticky-atc">
        <div>
          <strong>{money(product.price)}</strong>
          <br />
          <span className="sf-muted" style={{ fontSize: ".8em" }}>
            {product.title}
          </span>
        </div>
        <button
          type="button"
          className="sf-btn"
          disabled={product.stock === 0}
          onClick={() => {
            add();
            setCartOpen(true);
          }}
        >
          {t.add}
        </button>
      </div>
      {guide ? (
        <div className="sf-overlay" onClick={() => setGuide(false)}>
          <div
            className="sf-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t.sizeGuide}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sf-pane-head">
              <strong>{t.sizeGuide}</strong>
              <button
                type="button"
                className="sf-icon-btn"
                aria-label={t.close}
                onClick={() => setGuide(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="sf-pane-body">
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "center" }}>
                <thead>
                  <tr>
                    {["", "XS", "S", "M", "L", "XL"].map((h) => (
                      <th key={h} style={{ padding: 8 }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Chest (cm)", 84, 90, 96, 102, 110],
                    ["Waist (cm)", 66, 72, 78, 86, 94],
                    ["Hips (cm)", 90, 96, 102, 108, 116],
                  ].map((r) => (
                    <tr key={String(r[0])} style={{ borderTop: "1px solid var(--store-border)" }}>
                      {r.map((c, n) => (
                        <td key={n} style={{ padding: 10, fontWeight: n === 0 ? 700 : 400 }}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
      <span hidden>{go.length}</span>
    </div>
  );
}

function WishButtonInline({ product }: { product: Product }) {
  return (
    <div style={{ position: "relative", width: 44, height: 44 }}>
      <div style={{ position: "absolute", inset: 0 }}>
        <WishButton product={product} />
      </div>
    </div>
  );
}

/* ---------- Cart ---------- */
export function CartBody({ compact = false }: { compact?: boolean }) {
  const {
    store,
    t,
    cart,
    totals,
    setQty,
    removeLine,
    go,
    money,
    applyCoupon,
    coupon,
    setCartOpen,
  } = useSf();
  const [code, setCode] = useState("");
  const pct =
    store.settings.freeShippingOver > 0
      ? Math.min(100, ((totals.subtotal - totals.discount) / store.settings.freeShippingOver) * 100)
      : 100;
  if (!cart.length)
    return (
      <Empty
        art="empty-cart"
        title={t.emptyCart}
        action={
          <button
            type="button"
            className="sf-btn"
            onClick={() => {
              setCartOpen(false);
              go("collections/all");
            }}
          >
            {t.continue}
          </button>
        }
      />
    );
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <div
          className="sf-progress"
          role="progressbar"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${pct}%` }} />
        </div>
        <p className="sf-muted" style={{ fontSize: ".85em", marginTop: 6 }}>
          {totals.freeShippingRemaining > 0
            ? `${money(totals.freeShippingRemaining)} ${t.freeShipLeft}`
            : t.freeShipDone}
        </p>
      </div>
      {cart.map((line, index) => {
        const p = store.catalog.products.find((x) => x.id === line.productId);
        if (!p) return null;
        return (
          <div key={`${line.productId}-${index}`} className="sf-line">
            <div className="sf-free-img">
              <Img art={p.images[0]!} size={160} sizes="96px" alt={p.title} />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <button
                type="button"
                className="name"
                style={{
                  background: "none",
                  border: 0,
                  padding: 0,
                  textAlign: "start",
                  fontWeight: 600,
                }}
                onClick={() => go(`products/${p.slug}`)}
              >
                {p.title}
              </button>
              <span className="sf-muted" style={{ fontSize: ".82em" }}>
                {Object.values(line.selections).join(" · ")}
              </span>
              <div className="sf-qty" style={{ justifySelf: "start" }}>
                <button
                  type="button"
                  aria-label="-"
                  onClick={() => setQty(index, line.quantity - 1)}
                >
                  <Minus size={14} />
                </button>
                <span>{line.quantity}</span>
                <button
                  type="button"
                  aria-label="+"
                  onClick={() => setQty(index, Math.min(p.stock, line.quantity + 1))}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
            <div style={{ textAlign: "end", display: "grid", gap: 6 }}>
              <strong>{money(p.price * line.quantity)}</strong>
              <button
                type="button"
                className="sf-link"
                style={{ fontWeight: 400, fontSize: ".82em" }}
                onClick={() => removeLine(index)}
              >
                {t.remove}
              </button>
            </div>
          </div>
        );
      })}
      {/* a <div>, not a <form>: this panel also sits inside the checkout <form>, and forms cannot nest */}
      <div
        style={{ display: "flex", gap: 8 }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            // Enter here applies the code; it must not place the order
            e.preventDefault();
            e.stopPropagation();
            if (code) applyCoupon(code);
          }
        }}
      >
        <input
          className="sf-input"
          aria-label={t.coupon}
          placeholder={`${t.coupon} (WELCOME10)`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button
          type="button"
          className="sf-btn sf-btn-alt"
          onClick={() => code && applyCoupon(code)}
        >
          {t.apply}
        </button>
      </div>
      <div className="sf-sum">
        <div>
          <span>{t.subtotal}</span>
          <span>{money(totals.subtotal)}</span>
        </div>
        {totals.discount > 0 ? (
          <div>
            <span>
              {t.discount} {coupon?.code}
            </span>
            <span>-{money(totals.discount)}</span>
          </div>
        ) : null}
        <div>
          <span>{t.shipping}</span>
          <span>{totals.shipping ? money(totals.shipping) : t.free}</span>
        </div>
        <div>
          <span>{t.tax}</span>
          <span>{money(totals.tax)}</span>
        </div>
        <div className="tot">
          <span>{t.total}</span>
          <span>{money(totals.total)}</span>
        </div>
      </div>
      {compact ? null : null}
    </div>
  );
}

export function CartPage() {
  const { t, go, cart } = useSf();
  return (
    <div className="sf-wrap sf-page" style={{ maxWidth: 820 }}>
      <Crumbs items={[{ label: t.cart }]} />
      <SecHead title={t.cart} />
      <div className="sf-panel">
        <CartBody />
      </div>
      {cart.length ? (
        <div className="sf-actions" style={{ marginTop: 20, justifyContent: "space-between" }}>
          <button type="button" className="sf-btn sf-btn-alt" onClick={() => go("collections/all")}>
            {t.continue}
          </button>
          <button type="button" className="sf-btn" onClick={() => go("checkout")}>
            {t.checkout}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Checkout ---------- */
export function CheckoutPage() {
  const { store, t, cart, totals, money, placeOrder, submitOrder, live, go, account } = useSf();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const checkoutCfg = useCheckoutConfig(store.id, Boolean(live));
  const quote = useShippingQuote(store.id, store.identity.country, totals.subtotal, Boolean(live));
  const methods = store.settings.paymentMethods.length
    ? store.settings.paymentMethods
    : ["Cash on delivery"];
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: account?.name ?? "",
    email: account?.email ?? "",
    phone: "",
    address: "",
    city: "",
    postalCode: "",
    payment: methods[0]!,
    delivery: "standard" as "standard" | "pickup",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // signed-in shopper (API mode): the address book fills the empty address fields once, and can be switched
  const book = useQuery({
    queryKey: ["shopper-addresses", store.id],
    queryFn: () => shopperApi.addresses(store.id),
    enabled: Boolean(live && account),
  });
  const me = useQuery({
    queryKey: ["shopper-me", store.id],
    queryFn: () => shopperApi.me(store.id),
    enabled: Boolean(live && account),
  });
  useEffect(() => {
    if (!me.data) return;
    const p = me.data;
    setForm((f) => ({
      ...f,
      name: f.name || p.name,
      email: f.email || p.email,
      phone: f.phone || (p.phone ?? ""),
    }));
  }, [me.data]);
  const prefilled = useRef(false);
  const fromBook = (a: NonNullable<typeof book.data>[number]) =>
    setForm((f) => ({
      ...f,
      name: a.name || f.name,
      phone: a.phone ?? f.phone,
      address: a.address,
      city: a.city,
      postalCode: a.postalCode ?? "",
    }));
  useEffect(() => {
    if (prefilled.current || !book.data?.length) return;
    prefilled.current = true;
    const a = book.data.find((x) => x.default) ?? book.data[0]!;
    setForm((f) =>
      f.address || f.city
        ? f
        : {
            ...f,
            name: f.name || a.name,
            phone: f.phone || (a.phone ?? ""),
            address: a.address,
            city: a.city,
            postalCode: a.postalCode ?? "",
          },
    );
  }, [book.data]);
  const three = store.settings.checkoutStyle === "three-step";
  const schema = z.object({
    name: z.string().trim().min(2, t.required),
    email: z.string().email(t.invalidEmail),
    phone: z.string().trim().min(6, t.required),
    address: z.string().trim().min(4, t.required),
    city: z.string().trim().min(2, t.required),
    postalCode: z.string().trim().min(2, t.required),
  });
  const validate = (keys: string[]) => {
    const result = schema.safeParse(form);
    const next: Record<string, string> = {};
    if (!result.success)
      for (const issue of result.error.issues) {
        const k = String(issue.path[0]);
        if (keys.includes(k) && !next[k]) next[k] = issue.message;
      }
    setErrors(next);
    return Object.keys(next).length === 0;
  };
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const field = (
    k: "name" | "email" | "phone" | "address" | "city" | "postalCode",
    label: string,
    type = "text",
  ) => (
    <label className="sf-field">
      <span>{label}</span>
      <input
        className="sf-input"
        type={type}
        value={form[k]}
        aria-invalid={Boolean(errors[k])}
        onChange={(e) => set(k, e.target.value)}
        autoComplete={k === "postalCode" ? "postal-code" : k}
      />
      {errors[k] ? (
        <span className="sf-error" role="alert">
          {errors[k]}
        </span>
      ) : null}
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (three && step < 2) {
      if (validate(step === 0 ? ["name", "email", "phone"] : ["address", "city", "postalCode"]))
        setStep(step + 1);
      return;
    }
    if (!validate(["name", "email", "phone", "address", "city", "postalCode"])) {
      if (three) setStep(0);
      return;
    }
    if (live) {
      if (submitting) return;
      setSubmitting(true);
      setServerError(null);
      void submitOrder(form).then((res) => {
        setSubmitting(false);
        if (res.ok) go(`order/${res.number.replace("#", "")}`);
        else setServerError(res.message);
      });
      return;
    }
    const order = placeOrder(form);
    if (order) go(`order/${order.id}`);
  };
  if (!cart.length)
    return (
      <div className="sf-wrap sf-page">
        <Empty
          art="empty-cart"
          title={t.emptyCart}
          action={
            <button type="button" className="sf-btn" onClick={() => go("collections/all")}>
              {t.continue}
            </button>
          }
        />
      </div>
    );
  const shipping = form.delivery === "pickup" ? 0 : totals.shipping;
  const contact = (
    <div className="sf-form">
      <h3 className="sf-h">{t.contactInfo}</h3>
      {field("name", t.fullName)}
      <div className="two">
        {field("email", t.email, "email")}
        {field("phone", t.phone, "tel")}
      </div>
    </div>
  );
  const ship = (
    <div className="sf-form">
      <h3 className="sf-h">{t.delivery}</h3>
      {live && account && (book.data?.length ?? 0) > 1 ? (
        <label className="sf-field">
          <span>{t.useAddress}</span>
          <select
            className="sf-input"
            defaultValue=""
            onChange={(e) => {
              const a = book.data?.find((x) => x.id === e.target.value);
              if (a) fromBook(a);
            }}
          >
            <option value="">{t.savedAddress}</option>
            {book.data!.map((a) => (
              <option key={a.id} value={a.id}>
                {a.address}, {a.city}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {field("address", t.address)}
      <div className="two">
        {field("city", t.city)}
        {field("postalCode", t.postal)}
      </div>
      <div className="sf-radio on" role="radiogroup" style={{ display: "none" }} />
      {[
        ["standard", t.standardShip, totals.shipping ? money(totals.shipping) : t.free] as const,
        ...(store.settings.pickupEnabled ? [["pickup", t.pickup, t.free] as const] : []),
      ].map(([id, label, price]) => (
        <label key={id} className={`sf-radio${form.delivery === id ? " on" : ""}`}>
          <input
            type="radio"
            name="delivery"
            checked={form.delivery === id}
            onChange={() => set("delivery", id)}
          />
          <span style={{ flex: 1 }}>
            {label}
            {quote.data?.find((q) => q.id === id)?.eta ? (
              <small className="sf-muted" style={{ display: "block" }}>
                {quote.data.find((q) => q.id === id)?.eta}
              </small>
            ) : null}
          </span>
          <strong>{price}</strong>
        </label>
      ))}
      {checkoutCfg.data?.freeShippingOver ? (
        <small className="sf-muted">
          {t.standardShip}: {t.free} ≥ {money(checkoutCfg.data.freeShippingOver)}
        </small>
      ) : null}
    </div>
  );
  const pay = (
    <div className="sf-form">
      <h3 className="sf-h">{t.payment}</h3>
      {methods.map((m) => (
        <label key={m} className={`sf-radio${form.payment === m ? " on" : ""}`}>
          <input
            type="radio"
            name="payment"
            checked={form.payment === m}
            onChange={() => set("payment", m)}
          />
          <span>{m}</span>
        </label>
      ))}
    </div>
  );
  return (
    <div className="sf-wrap sf-page">
      <Crumbs items={[{ label: t.cart, path: "cart" }, { label: t.checkout }]} />
      {three ? (
        <div className="sf-steps">
          {[t.stepContact, t.stepShipping, t.stepPayment].map((s, n) => (
            <span key={s} className={n <= step ? "on" : ""}>
              {n + 1}. {s}
            </span>
          ))}
        </div>
      ) : null}
      <form className="sf-checkout" onSubmit={submit} noValidate>
        <div className="sf-panel" style={{ display: "grid", gap: 28 }}>
          {!three || step === 0 ? contact : null}
          {!three || step === 1 ? ship : null}
          {!three || step === 2 ? pay : null}
          {serverError ? (
            <p className="sf-error" role="alert" style={{ margin: 0 }}>
              {serverError}
            </p>
          ) : null}
          <div className="sf-actions" style={{ justifyContent: "space-between" }}>
            {three && step > 0 ? (
              <button type="button" className="sf-btn sf-btn-alt" onClick={() => setStep(step - 1)}>
                {t.back}
              </button>
            ) : (
              <button type="button" className="sf-btn sf-btn-alt" onClick={() => go("cart")}>
                {t.cart}
              </button>
            )}
            <button type="submit" className="sf-btn" disabled={submitting}>
              {submitting
                ? "…"
                : three && step < 2
                  ? t.next
                  : `${t.placeOrder} · ${money(totals.total - totals.shipping + shipping)}`}
            </button>
          </div>
        </div>
        <aside className="sf-panel" aria-label={t.cart} style={{ position: "sticky", top: 96 }}>
          <CartBody />
        </aside>
      </form>
    </div>
  );
}

export function OrderPage({ id, query = "" }: { id: string; query?: string }) {
  const { store, live } = useSf();
  if (live) return <LiveOrderPage number={id} query={query} />;
  const order = store.orders.find((o) => o.id === id);
  if (!order) return <NotFound />;
  return <OrderView order={order} />;
}

/** API mode: T-31. The e-mail used at checkout proves the order is yours; the checkout keeps it for this tab. */
function LiveOrderPage({ number, query }: { number: string; query: string }) {
  const { store, t, go } = useSf();
  // T-32: the e-mailed link carries a signed ?token=, which opens the order without asking for the e-mail
  const linkToken = new URLSearchParams(query).get("token");
  const lang = store.identity.language;
  const key = `sf-order-${store.id}-${number}`;
  const remembered = (() => {
    try {
      return sessionStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  })();
  const [email, setEmail] = useState(remembered);
  const [draft, setDraft] = useState("");
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "missing" | "error">(
    remembered || linkToken ? "loading" : "idle",
  );
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!email && !linkToken) return;
    let stale = false;
    setState("loading");
    (linkToken
      ? (platformApi.orderByToken(store.id, linkToken) as unknown as Promise<PublicOrder>)
      : publicApi.order(store.id, number, email)
    )
      .then((o) => {
        if (stale) return;
        setOrder(o);
        setState("idle");
      })
      .catch((err: unknown) => {
        if (!stale) setState(err instanceof ApiError && err.status === 404 ? "missing" : "error");
      });
    return () => {
      stale = true;
    };
  }, [email, number, store.id, linkToken]);
  // T-34: only a demo-mode server answers; anywhere else the route 404s and the panel stays hidden
  const [demoPay, setDemoPay] = useState(false);
  const orderId = order?.orderId;
  const needsPay = order?.paymentMethod === "Card" && order.paymentStatus === "pending";
  useEffect(() => {
    setDemoPay(false);
    if (!orderId || !needsPay) return;
    let stale = false;
    storeExtraApi
      .paymentIntent(store.id, orderId)
      .then(() => !stale && setDemoPay(true))
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [orderId, needsPay, store.id]);
  if (!order) {
    return (
      <div className="sf-wrap sf-page">
        <form
          className="sf-panel"
          style={{ display: "grid", gap: 14, maxWidth: 460, margin: "0 auto" }}
          onSubmit={(e) => {
            e.preventDefault();
            const value = draft.trim();
            if (!value) return;
            try {
              sessionStorage.setItem(key, value);
            } catch {
              /* storage unavailable */
            }
            setEmail(value);
          }}
        >
          <h1 className="sf-h">
            {t.trackOrder} #{number}
          </h1>
          <p className="sf-muted" style={{ margin: 0 }}>
            {state === "loading" ? (
              <span
                role="status"
                aria-label="…"
                style={{ display: "grid", justifyItems: "center" }}
              >
                <Lottie name="dots" width={72} />
              </span>
            ) : (
              l3(
                lang,
                "Enter the e-mail address you used at checkout to see this order.",
                "Saisissez l’e-mail utilisé à la commande pour voir cette commande.",
                "أدخل البريد الإلكتروني الذي استخدمته عند الطلب لعرض هذا الطلب.",
              )
            )}
          </p>
          {state === "missing" || state === "error" ? (
            <p className="sf-error" role="alert" style={{ margin: 0 }}>
              {state === "missing"
                ? l3(
                    lang,
                    "We couldn’t find an order with this number and e-mail.",
                    "Aucune commande ne correspond à ce numéro et cet e-mail.",
                    "لم نعثر على طلب بهذا الرقم والبريد.",
                  )
                : "Something went wrong. Please try again."}
            </p>
          ) : null}
          <label className="sf-field">
            <span>{t.email}</span>
            <input
              className="sf-input"
              type="email"
              autoComplete="email"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <button type="submit" className="sf-btn" disabled={state === "loading"}>
            {t.trackOrder}
          </button>
          <button type="button" className="sf-link" onClick={() => go("collections/all")}>
            {t.continue}
          </button>
        </form>
      </div>
    );
  }
  const view: Order = {
    id: order.orderId,
    number: order.number,
    createdAt: toEpochMs(order.placedAt) ?? Date.now(),
    customerId: "",
    customerName: order.customerName,
    email: order.email,
    phone: "",
    lines: order.lines.map((l) => ({
      productId: l.productId,
      title: l.title,
      price: Number(l.price),
      quantity: l.quantity,
      selections: l.selections ?? {},
    })),
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus as Order["paymentStatus"],
    shippingAddress: order.shippingAddress,
    subtotal: Number(order.subtotal),
    discount: Number(order.discount),
    shipping: Number(order.shipping),
    tax: Number(order.tax),
    total: Number(order.total),
    timeline: [],
    internalNote: "",
  };
  return (
    <OrderView
      order={view}
      extra={
        <>
          {order.trackingNumber ? (
            <span className="sf-muted">
              {order.carrier ? `${order.carrier} · ` : ""}
              {order.trackingNumber}
            </span>
          ) : null}
          {note ? (
            <p role="status" className="sf-muted" style={{ margin: 0 }}>
              {note}
            </p>
          ) : null}
          {demoPay ? (
            <div className="sf-panel" style={{ display: "grid", gap: 8 }}>
              <strong>Demo payment</strong>
              <span className="sf-muted">
                This store runs in demo mode: pick the outcome of a simulated card payment.
              </span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(["paid", "failed"] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    className="sf-btn sf-btn-alt"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      storeExtraApi
                        .paymentSimulate(store.id, order.orderId, o)
                        .then((fresh) => {
                          // the server answers with the refreshed order; a magic-link visit has no e-mail to re-fetch with
                          setOrder(fresh);
                          setNote(
                            o === "paid" ? "Payment received." : "Payment failed. Try again.",
                          );
                        })
                        .catch((err: unknown) => setNote(describeCheckoutError(err)))
                        .finally(() => setBusy(false));
                    }}
                  >
                    {o === "paid" ? "Simulate successful payment" : "Simulate failed payment"}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {order.cancellable ? (
            <button
              type="button"
              className="sf-btn sf-btn-alt"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                publicApi
                  .cancel(store.id, number, email || order.email)
                  .then((o) => {
                    setOrder(o);
                    setNote(
                      l3(
                        lang,
                        "Your order was cancelled.",
                        "Votre commande a été annulée.",
                        "تم إلغاء طلبك.",
                      ),
                    );
                  })
                  .catch((err: unknown) => setNote(describeCheckoutError(err)))
                  .finally(() => setBusy(false));
              }}
            >
              {l3(lang, "Cancel this order", "Annuler la commande", "إلغاء الطلب")}
            </button>
          ) : null}
        </>
      }
    />
  );
}

function OrderView({ order, extra }: { order: Order; extra?: ReactNode }) {
  const { store, t, money, go } = useSf();
  const eta = new Date(order.createdAt + 4 * 86400000).toLocaleDateString(
    l3(store.identity.language, "en-GB", "fr-FR", "ar-TN"),
    { weekday: "long", day: "numeric", month: "long" },
  );
  const steps = ["pending", "confirmed", "shipped", "delivered"] as const;
  const at = Math.max(0, steps.indexOf(order.status as (typeof steps)[number]));
  return (
    <div className="sf-wrap sf-page">
      <div className="sf-order-ok">
        <Lottie
          key={order.paymentStatus}
          name={order.paymentStatus === "paid" ? "payment-success" : "success"}
          width={110}
        />
        <h1 className="sf-h">{t.orderThanks}</h1>
        <p className="sf-muted">
          {t.orderNumber} <strong>{order.number}</strong> · {t.eta}: <strong>{eta}</strong>
        </p>
        <div
          className="sf-panel"
          style={{ width: "100%", textAlign: "start", display: "grid", gap: 14 }}
        >
          <strong>
            {t.trackOrder}: {order.status}
          </strong>
          <div className="sf-steps" style={{ flexWrap: "wrap" }}>
            {steps.map((s, n) => (
              <span key={s} className={n <= at ? "on" : ""}>
                {s}
              </span>
            ))}
          </div>
          {order.lines.map((l, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between" }}>
              <span>
                {l.quantity} × {l.title}
              </span>
              <span>{money(l.price * l.quantity)}</span>
            </div>
          ))}
          <div className="sf-sum">
            <div>
              <span>{t.subtotal}</span>
              <span>{money(order.subtotal)}</span>
            </div>
            {order.discount ? (
              <div>
                <span>{t.discount}</span>
                <span>-{money(order.discount)}</span>
              </div>
            ) : null}
            <div>
              <span>{t.shipping}</span>
              <span>{order.shipping ? money(order.shipping) : t.free}</span>
            </div>
            <div className="tot">
              <span>{t.total}</span>
              <span>{money(order.total)}</span>
            </div>
          </div>
          <span className="sf-muted">
            {order.shippingAddress.address}, {order.shippingAddress.city} · {order.paymentMethod}
          </span>
        </div>
        {extra}
        <button type="button" className="sf-btn" onClick={() => go("collections/all")}>
          {t.continue}
        </button>
      </div>
    </div>
  );
}

/* ---------- Account / search / static ---------- */
export function AccountPage({ query }: { query: URLSearchParams }) {
  const { live } = useSf();
  return live ? <LiveAccount query={query} /> : <LocalAccountPage query={query} />;
}

function LocalAccountPage({ query }: { query: URLSearchParams }) {
  const { store, t, account, setAccount, go, wishlist, money, products } = useSf();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ name: "", email: "" });
  const [error, setError] = useState("");
  const tab = query.get("tab") ?? "orders";
  if (!account) {
    return (
      <div className="sf-wrap sf-page" style={{ maxWidth: 480 }}>
        <SecHead title={mode === "login" ? t.login : t.register} />
        <form
          className="sf-panel sf-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^\S+@\S+\.\S+$/.test(form.email)) {
              setError(t.invalidEmail);
              return;
            }
            setAccount({ name: form.name || form.email.split("@")[0]!, email: form.email });
          }}
        >
          {mode === "register" ? (
            <label className="sf-field">
              <span>{t.fullName}</span>
              <input
                className="sf-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
          ) : null}
          <label className="sf-field">
            <span>{t.email}</span>
            <input
              className="sf-input"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            {error ? (
              <span className="sf-error" role="alert">
                {error}
              </span>
            ) : null}
          </label>
          <button type="submit" className="sf-btn">
            {mode === "login" ? t.login : t.register}
          </button>
          <button
            type="button"
            className="sf-link"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? t.register : t.login}
          </button>
        </form>
      </div>
    );
  }
  const mine = store.orders.filter((o) => o.id.startsWith("order-web-"));
  const saved = wishlist
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));
  return (
    <div className="sf-wrap sf-page">
      <SecHead
        title={`${account.name}`}
        text={account.email}
        action={
          <button type="button" className="sf-btn sf-btn-alt" onClick={() => setAccount(null)}>
            {t.logout}
          </button>
        }
      />
      <div className="sf-tabs">
        <button
          type="button"
          className={`sf-chip${tab === "orders" ? " on" : ""}`}
          onClick={() => go("account?tab=orders")}
        >
          {t.myOrders}
        </button>
        <button
          type="button"
          className={`sf-chip${tab === "wishlist" ? " on" : ""}`}
          onClick={() => go("account?tab=wishlist")}
        >
          {t.wishlist} ({saved.length})
        </button>
      </div>
      {tab === "wishlist" ? (
        saved.length ? (
          <ProductGrid items={saved} layout="uniform" />
        ) : (
          <Empty title={t.wishlist} text={t.wishlistEmpty} />
        )
      ) : mine.length ? (
        <div style={{ display: "grid", gap: 12 }}>
          {mine.map((o) => (
            <button
              key={o.id}
              type="button"
              className="sf-panel"
              style={{
                textAlign: "start",
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                color: "inherit",
              }}
              onClick={() => go(`order/${o.id}`)}
            >
              <span>
                <strong>{o.number}</strong>
                <br />
                <span className="sf-muted">
                  {new Date(o.createdAt).toLocaleDateString()} · {o.status}
                </span>
              </span>
              <strong>{money(o.total)}</strong>
            </button>
          ))}
        </div>
      ) : (
        <Empty
          title={t.myOrders}
          text={t.noOrders}
          action={
            <button type="button" className="sf-btn" onClick={() => go("collections/all")}>
              {t.continue}
            </button>
          }
        />
      )}
    </div>
  );
}

export function StaticPage({ id }: { id: string }) {
  const { store, t, toast, go, live } = useSf();
  const labels = navLabels(store.identity.language);
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // T-03: the policy pages are stored by the server; the local text is only the fallback
  const policy = usePublicPage(
    store.id,
    id,
    Boolean(live) && ["shipping", "returns", "privacy", "terms"].includes(id),
  );
  if (!store.settings.pages.map((p) => p.toLowerCase()).includes(id)) return <NotFound />;
  const title = labels[id as keyof typeof labels] ?? id;
  const s = story(store);
  let body: ReactNode;
  if (id === "faq") body = <FaqList />;
  else if (id === "contact") {
    body = (
      <div className="sf-checkout" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <form
          className="sf-panel sf-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const next: Record<string, string> = {};
            if (form.name.trim().length < 2) next["name"] = t.required;
            if (!/^\S+@\S+\.\S+$/.test(form.email)) next["email"] = t.invalidEmail;
            if (form.message.trim().length < 5) next["message"] = t.required;
            setErrors(next);
            if (!Object.keys(next).length) {
              const done = () => {
                setSent(true);
                toast(t.sent);
                setForm({ name: "", email: "", message: "" });
              };
              if (!live) return done();
              // T-52: the hidden field is the honeypot; a person never fills it
              const hp =
                (e.currentTarget.elements.namedItem("website") as HTMLInputElement | null)?.value ??
                "";
              engagementApi
                .contact(store.id, { ...form, name: form.name.trim(), honeypot: hp })
                .then(done)
                .catch((err) => setErrors({ message: shopperMessage(err, t) }));
            }
          }}
        >
          {sent ? (
            <p role="status" style={{ color: "var(--store-success)", fontWeight: 600 }}>
              {t.sent}
            </p>
          ) : null}
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
          />
          {(["name", "email", "message"] as const).map((k) => (
            <label key={k} className="sf-field">
              <span>{k === "name" ? t.fullName : k === "email" ? t.email : t.message}</span>
              {k === "message" ? (
                <textarea
                  className="sf-input"
                  rows={5}
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              ) : (
                <input
                  className="sf-input"
                  type={k === "email" ? "email" : "text"}
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              )}
              {errors[k] ? (
                <span className="sf-error" role="alert">
                  {errors[k]}
                </span>
              ) : null}
            </label>
          ))}
          <button type="submit" className="sf-btn">
            {t.send}
          </button>
        </form>
        <div className="sf-panel" style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <strong>{store.identity.name}</strong>
          <span>{store.identity.email}</span>
          <span>{store.identity.phone}</span>
          <span className="sf-muted">{store.identity.country}</span>
          <p className="sf-muted">{t.sent.split(",")[1] ?? ""}</p>
        </div>
      </div>
    );
  } else if (id === "about")
    body = (
      <>
        <p>{store.identity.description}</p>
        <p className="sf-muted">{s.more}</p>
        <div className="sf-stats">
          {s.stats.map((x) => (
            <div key={x.l}>
              <b>{x.n}</b>
              <span className="sf-muted">{x.l}</span>
            </div>
          ))}
        </div>
        <div className="sf-img" style={{ aspectRatio: "16 / 9" }}>
          <HeroImg seed={5} mode={1} />
        </div>
      </>
    );
  else body = <p>{policy.data?.body ?? store.settings.legal[id] ?? t.detailsText}</p>;
  return (
    <div className="sf-wrap sf-page">
      <Crumbs items={[{ label: title }]} />
      <div className="sf-static">
        <h1 className="sf-h">{title}</h1>
        {body}
      </div>
      <span hidden>{String(go.length)}</span>
    </div>
  );
}

export function SearchResults({ query }: { query: URLSearchParams }) {
  return <CollectionPage slug="all" query={query} />;
}

export function NotFound() {
  const { t, go } = useSf();
  return (
    <div className="sf-wrap sf-404">
      <b>404</b>
      <h1 className="sf-h">{t.notFound}</h1>
      <p className="sf-muted">{t.notFoundText}</p>
      <button type="button" className="sf-btn" onClick={() => go("")}>
        {t.backHome}
      </button>
    </div>
  );
}

export { parse, NewsletterForm, ProductCard, ProductImg };
