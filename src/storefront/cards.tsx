import type { ReactNode } from "react";
import { Eye, Heart, Plus, ShoppingBag, Star } from "lucide-react";
import type { Product } from "@/types/store";
import { artUrl, useSf } from "./ctx";

export function ProductImg({
  product,
  hover = true,
  size = 520,
  view = 0,
}: {
  product: Product;
  hover?: boolean;
  size?: number;
  view?: number;
}) {
  const { store } = useSf();
  const imgs = product.images;
  return (
    <div className="sf-img">
      <img
        src={artUrl(imgs[view] ?? imgs[0]!, store.design, size)}
        alt={product.title}
        loading="lazy"
        width={size}
        height={size}
      />
      {hover && imgs[1] && store.design.surface.imageHover === "swap" ? (
        <img src={artUrl(imgs[1], store.design, size)} alt="" aria-hidden="true" loading="lazy" />
      ) : null}
    </div>
  );
}

export function Stars({ rating, count }: { rating: number; count?: number }) {
  return (
    <span className="sf-stars" aria-label={`${rating} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={13} style={{ opacity: n <= Math.round(rating) ? 1 : 0.25 }} />
      ))}
      <span>
        {rating.toFixed(1)}
        {count !== undefined ? ` (${count})` : ""}
      </span>
    </span>
  );
}

export function Price({ product }: { product: Product }) {
  const { money } = useSf();
  return (
    <span className="price">
      <span>{money(product.price)}</span>
      {product.compareAtPrice ? <s>{money(product.compareAtPrice)}</s> : null}
    </span>
  );
}

export function WishButton({ product }: { product: Product }) {
  const { wishlist, toggleWish, store } = useSf();
  const on = wishlist.includes(product.id);
  return (
    <button
      type="button"
      className={`sf-heart${on ? " on" : ""}`}
      aria-pressed={on}
      aria-label={`${store.identity.language === "fr" ? "Favori" : store.identity.language === "ar" ? "مفضلة" : "Wishlist"}: ${product.title}`}
      onClick={() => toggleWish(product.id)}
    >
      <Heart size={18} />
    </button>
  );
}

export function Flags({ product }: { product: Product }) {
  const { t, store } = useSf();
  if (!store.design.components.productCard.badge) return null;
  const sale = product.compareAtPrice && product.compareAtPrice > product.price;
  const fresh = product.tags.includes("new");
  if (!sale && !fresh && product.stock > 0) return null;
  return (
    <div className="flags">
      {product.stock === 0 ? (
        <span className="sf-badge">{t.outStock}</span>
      ) : sale ? (
        <span className="sf-badge">{t.sale}</span>
      ) : fresh ? (
        <span className="sf-badge">{t.newBadge}</span>
      ) : null}
    </div>
  );
}

function Swatches() {
  const { store } = useSf();
  const p = store.design.palette;
  return (
    <span className="sf-swatches" aria-hidden="true">
      {[p.primary, p.accent, p.secondary].map((c) => (
        <i key={c} className="sf-swatch" style={{ background: c }} />
      ))}
    </span>
  );
}

export function QuickActions({ product, full }: { product: Product; full?: boolean }) {
  const { t, addToCart, setQuickView, store } = useSf();
  if (!store.design.components.productCard.quickAdd) return null;
  const simple = product.variants.length === 0;
  return (
    <div style={{ display: "flex", gap: 8, minWidth: 0 }}>
      <button
        type="button"
        aria-label={`${full ? t.add : t.quickAdd}: ${product.title}`}
        className="sf-btn sf-quick"
        style={{ ["--btn-pad" as string]: "9px 14px" }}
        disabled={product.stock === 0}
        onClick={() => (simple ? addToCart(product) : setQuickView(product))}
      >
        <ShoppingBag size={15} />
        <span className="lbl">{full ? t.add : t.quickAdd}</span>
      </button>
      <button
        type="button"
        className="sf-icon-btn"
        aria-label={`${t.quickView}: ${product.title}`}
        onClick={() => setQuickView(product)}
      >
        <Eye size={18} />
      </button>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { store, go, products } = useSf();
  const cfg = store.design.components.productCard;
  const category = store.catalog.categories.find((c) => c.id === product.categoryId);
  const open = () => go(`products/${product.slug}`);
  const nameBtn = (
    <button type="button" className="name" onClick={open}>
      {product.title}
    </button>
  );
  const imgBtn = (
    <button type="button" className="img-btn" onClick={open} aria-label={product.title}>
      <ProductImg product={product} />
    </button>
  );
  const rating = cfg.showRating ? (
    <Stars rating={product.rating} count={product.reviewCount} />
  ) : null;
  const heart = cfg.wishlist ? <WishButton product={product} /> : null;
  const sw = cfg.swatches ? <Swatches /> : null;
  const priceOverlay = cfg.pricePosition === "overlay";
  const priceBeside = cfg.pricePosition === "beside";
  void products;

  let body: ReactNode;
  switch (cfg.variant) {
    case 2:
      body = (
        <>
          <Flags product={product} />
          {heart}
          {imgBtn}
          <div className="over">
            {nameBtn}
            <Price product={product} />
            {rating}
          </div>
        </>
      );
      break;
    case 3:
      body = (
        <>
          <Flags product={product} />
          {heart}
          {imgBtn}
          <div className="info" style={{ display: "grid", gap: 6 }}>
            {nameBtn}
            {rating}
            <Price product={product} />
            {sw}
            <QuickActions product={product} />
          </div>
        </>
      );
      break;
    case 4:
      body = (
        <>
          <Flags product={product} />
          {heart}
          {imgBtn}
          <div className="info">
            <span className="cat">{category?.name}</span>
            {nameBtn}
            <hr />
            <div className="row">
              {rating ?? <span />}
              <Price product={product} />
            </div>
            {sw}
          </div>
        </>
      );
      break;
    case 5:
      body = (
        <>
          <Flags product={product} />
          {heart}
          {imgBtn}
          <div style={{ display: "grid", gap: 8 }}>
            <span className="cat">{category?.name}</span>
            {nameBtn}
            {rating}
            <Price product={product} />
            {sw}
            <QuickActions product={product} />
          </div>
        </>
      );
      break;
    case 6:
      body = (
        <>
          <Flags product={product} />
          {heart}
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: "var(--store-radius)",
            }}
          >
            {imgBtn}
            <div className="reveal">
              {nameBtn}
              <Price product={product} />
              <QuickActions product={product} full />
            </div>
          </div>
          <div className="info" style={{ display: "grid", gap: 4 }}>
            {nameBtn}
          </div>
        </>
      );
      break;
    case 7:
      body = (
        <>
          <Flags product={product} />
          {heart}
          {imgBtn}
          <div className="info">
            {nameBtn}
            <Price product={product} />
            {rating}
          </div>
        </>
      );
      break;
    case 8:
      body = (
        <>
          {product.compareAtPrice ? (
            <span className="ribbon">
              -{Math.round(100 - (product.price / product.compareAtPrice) * 100)}%
            </span>
          ) : null}
          {heart}
          {imgBtn}
          <div style={{ display: "grid", gap: 8 }}>
            <span className="cat">{category?.name}</span>
            {nameBtn}
            <Stars rating={product.rating} count={product.reviewCount} />
            <Price product={product} />
            <Swatches />
            <QuickActions product={product} full />
          </div>
        </>
      );
      break;
    default:
      body = (
        <>
          <Flags product={product} />
          {heart}
          <div style={{ position: "relative" }}>
            {imgBtn}
            {priceOverlay ? (
              <span
                className="sf-badge"
                style={{
                  position: "absolute",
                  bottom: 10,
                  insetInlineEnd: 10,
                  background: "var(--store-surface)",
                }}
              >
                <Price product={product} />
              </span>
            ) : null}
          </div>
          <div
            className="info"
            style={
              priceBeside
                ? {
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    alignItems: "baseline",
                  }
                : undefined
            }
          >
            {nameBtn}
            {priceOverlay ? null : <Price product={product} />}
          </div>
          {rating}
          {sw}
          <QuickActions product={product} />
        </>
      );
  }
  return <article className={`sf-card sf-card-${cfg.variant}`}>{body}</article>;
}

export function ProductGrid({
  items,
  layout,
  cols,
}: {
  items: Product[];
  layout?: "uniform" | "masonry" | "featured" | "carousel";
  cols?: number;
}) {
  const { store } = useSf();
  const kind = layout ?? store.design.layout.grid;
  const list = kind === "featured" ? items : items;
  return (
    <div
      className={`sf-grid ${kind}`}
      style={{ ["--cols" as string]: cols ?? (kind === "featured" ? 4 : 4) }}
    >
      {list.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}

export { Plus };
