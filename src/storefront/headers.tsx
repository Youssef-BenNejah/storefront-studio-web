import { useEffect, useRef, useState } from "react";
import {
  Heart,
  Home,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  User,
  Store as StoreIcon,
} from "lucide-react";
import { useSf } from "./ctx";
import { navLabels } from "./content";

export function useNavItems() {
  const { store, t } = useSf();
  const labels = navLabels(store.identity.language);
  const pages = store.settings.pages.map((p) => p.toLowerCase());
  const items = [{ label: t.shop, path: "collections/all" }];
  for (const cat of store.catalog.categories.slice(0, 2))
    items.push({ label: cat.name, path: `collections/${cat.slug}` });
  if (pages.includes("about")) items.push({ label: labels.about, path: "pages/about" });
  if (pages.includes("contact")) items.push({ label: labels.contact, path: "pages/contact" });
  return items;
}

export function Logo() {
  const { store, go, href } = useSf();
  return (
    <a
      className="sf-logo"
      href={href("")}
      onClick={(e) => {
        e.preventDefault();
        go("");
      }}
      aria-label={store.identity.name}
    >
      {store.identity.logoDataUrl && store.identity.logoMode !== "generated-wordmark" ? (
        <img src={store.identity.logoDataUrl} alt="" />
      ) : null}
      {store.identity.logoMode === "generated-wordmark" && store.identity.logoDataUrl ? (
        <img src={store.identity.logoDataUrl} alt="" style={{ height: 34 }} />
      ) : (
        <span>{store.identity.name}</span>
      )}
    </a>
  );
}

export function Tools({ skip = [] as string[] }: { skip?: string[] }) {
  const { t, cartCount, setCartOpen, setSearchOpen, go, dark, setDark, store, wishlist } = useSf();
  const both = store.design.darkMode === "both";
  const openCart = () => (store.design.components.cart === "page" ? go("cart") : setCartOpen(true));
  return (
    <div className="sf-tools">
      {skip.includes("search") ? null : (
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.search}
          onClick={() => setSearchOpen(true)}
        >
          <Search size={20} />
        </button>
      )}
      {both ? (
        <button
          type="button"
          className="sf-icon-btn sf-hide-sm"
          aria-label={t.darkMode}
          aria-pressed={dark}
          onClick={() => setDark(!dark)}
        >
          {dark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      ) : null}
      <button
        type="button"
        className="sf-icon-btn sf-hide-sm"
        aria-label={t.wishlist}
        onClick={() => go("account?tab=wishlist")}
      >
        <Heart size={20} />
        {wishlist.length ? <span className="sf-count">{wishlist.length}</span> : null}
      </button>
      <button
        type="button"
        className="sf-icon-btn"
        aria-label={t.account}
        onClick={() => go("account")}
      >
        <User size={20} />
      </button>
      <button
        type="button"
        className="sf-icon-btn"
        aria-label={`${t.cart} (${cartCount})`}
        onClick={openCart}
      >
        <ShoppingBag size={20} />
        {cartCount ? <span className="sf-count">{cartCount}</span> : null}
      </button>
    </div>
  );
}

function NavLinks({ className = "" }: { className?: string }) {
  const { go, path } = useSf();
  const items = useNavItems();
  return (
    <nav className={`sf-nav desk ${className}`} aria-label="Primary">
      {items.map((i) => (
        <button
          key={i.path}
          type="button"
          aria-current={path === i.path ? "page" : undefined}
          onClick={() => go(i.path)}
        >
          {i.label}
        </button>
      ))}
    </nav>
  );
}

function BurgerBtn({ always = false }: { always?: boolean }) {
  const { setMenuOpen, t } = useSf();
  return (
    <button
      type="button"
      className={`sf-icon-btn${always ? "" : " sf-burger-only"}`}
      aria-label={t.menu}
      onClick={() => setMenuOpen(true)}
    >
      <Menu size={22} />
    </button>
  );
}

export function Header() {
  const { store } = useSf();
  const ref = useRef<HTMLElement | null>(null);
  const [shrink, setShrink] = useState(false);
  const nav = store.design.components.nav;
  useEffect(() => {
    if (nav !== "header-4") return;
    const el = ref.current?.closest(".sf-scroll");
    if (!el) return;
    const on = () => setShrink(el.scrollTop > 40);
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [nav]);

  if (nav === "header-5") return null;
  if (nav === "header-2") {
    return (
      <header ref={ref} className="sf-header sf-header-centered">
        <div className="sf-wrap" style={{ position: "relative" }}>
          <div className="sf-edge" style={{ insetInlineStart: 0 }}>
            <BurgerBtn />
          </div>
          <div className="sf-logo-row">
            <Logo />
          </div>
          <div className="sf-edge" style={{ insetInlineEnd: 0 }}>
            <Tools />
          </div>
          <NavLinks />
        </div>
      </header>
    );
  }
  if (nav === "header-3") {
    return (
      <header ref={ref} className="sf-header">
        <div className="sf-wrap sf-header-row">
          <Logo />
          <div className="sf-tools">
            <Tools />
            <BurgerBtn always />
          </div>
        </div>
      </header>
    );
  }
  if (nav === "header-4") {
    return (
      <header ref={ref} className={`sf-header${shrink ? " shrink" : ""}`} data-shrink={shrink}>
        <div
          className="sf-wrap sf-header-row"
          style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BurgerBtn />
            <NavLinks />
          </div>
          <div style={{ transform: shrink ? "scale(.82)" : "none", transition: "transform .25s" }}>
            <Logo />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Tools />
          </div>
        </div>
      </header>
    );
  }
  return (
    <header ref={ref} className="sf-header">
      <div className="sf-wrap sf-header-row">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <BurgerBtn />
          <Logo />
        </div>
        <NavLinks />
        <Tools />
      </div>
    </header>
  );
}

export function Rail() {
  const { store, go, t, setSearchOpen, cartCount, setCartOpen, href } = useSf();
  const items = useNavItems();
  if (store.design.components.nav !== "header-5") return null;
  const openCart = () => (store.design.components.cart === "page" ? go("cart") : setCartOpen(true));
  return (
    <>
      <aside className="sf-rail" aria-label="Primary">
        <a
          className="sf-logo"
          href={href("")}
          onClick={(e) => {
            e.preventDefault();
            go("");
          }}
          aria-label={store.identity.name}
        >
          {store.identity.logoDataUrl ? (
            <img
              src={store.identity.logoDataUrl}
              alt=""
              style={{ height: 44, width: 44, borderRadius: 12 }}
            />
          ) : (
            <StoreIcon />
          )}
        </a>
        <button type="button" className="sf-icon-btn" aria-label={t.home} onClick={() => go("")}>
          <Home size={21} />
        </button>
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.shop}
          onClick={() => go("collections/all")}
        >
          <StoreIcon size={21} />
        </button>
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.search}
          onClick={() => setSearchOpen(true)}
        >
          <Search size={21} />
        </button>
        <span className="sp" />
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.account}
          onClick={() => go("account")}
        >
          <User size={21} />
        </button>
        <button type="button" className="sf-icon-btn" aria-label={t.cart} onClick={openCart}>
          <ShoppingBag size={21} />
          {cartCount ? <span className="sf-count">{cartCount}</span> : null}
        </button>
      </aside>
      <nav className="sf-tabbar" aria-label="Primary">
        <button type="button" className="sf-icon-btn" aria-label={t.home} onClick={() => go("")}>
          <Home size={22} />
        </button>
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.shop}
          onClick={() => go("collections/all")}
        >
          <StoreIcon size={22} />
        </button>
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.search}
          onClick={() => setSearchOpen(true)}
        >
          <Search size={22} />
        </button>
        <button
          type="button"
          className="sf-icon-btn"
          aria-label={t.account}
          onClick={() => go("account")}
        >
          <User size={22} />
        </button>
        <button type="button" className="sf-icon-btn" aria-label={t.cart} onClick={openCart}>
          <ShoppingBag size={22} />
          {cartCount ? <span className="sf-count">{cartCount}</span> : null}
        </button>
      </nav>
      <span hidden>{items.length}</span>
    </>
  );
}

export function Announcement({ variant }: { variant: number }) {
  const { store } = useSf();
  const text = store.design.content.announcement;
  if (!text) return null;
  if (variant === 2) {
    const row = Array.from({ length: 8 }, (_, i) => <span key={i}>{text} ✦</span>);
    return (
      <div className="sf-announce v2" role="note">
        <div className="sf-marquee">
          {row}
          {row}
        </div>
      </div>
    );
  }
  return (
    <div className={`sf-announce${variant === 3 ? " v3" : ""}`} role="note">
      {text}
    </div>
  );
}
