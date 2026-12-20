import { useQuery } from "@tanstack/react-query";
import { platformApi } from "@/api/platformExtras";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { nanoid } from "nanoid";
import type {
  ArtDescriptor,
  CartLine,
  Customer,
  DesignConfig,
  Discount,
  Order,
  Product,
  Store,
} from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { calculateCart, type CartTotals } from "@/lib/commerce/cart";
import { formatMoney } from "@/lib/i18n/dictionaries";
import { productArt, heroArt } from "@/lib/art/generators";
import { ApiError, newIdempotencyKey } from "@/api/client";
import { describeCheckoutError, publicApi, type PriceView } from "@/api/storefront";
import { cartApi, shopperApi, track, wishlistApi } from "@/api/shopper";
import { buildStrings, type Strings } from "./strings";

const artCache = new Map<string, string>();
export function artColors(design: DesignConfig): [string, string, string] {
  return [design.palette.text, design.palette.primary, design.palette.surfaceAlt];
}
/** Generated art used when a real photo fails to load (offline, blocked CDN). */
export const artFallbacks = new Map<string, string>();
export function artUrl(art: ArtDescriptor, design: DesignConfig, size = 520): string {
  if (art.src) {
    if (!artFallbacks.has(art.src))
      artFallbacks.set(art.src, artUrl({ ...art, src: undefined }, design, size));
    return art.src;
  }
  const colors = artColors(design);
  const key = `${art.kind}|${art.variant}|${art.view}|${colors.join()}|${size}`;
  let hit = artCache.get(key);
  if (!hit) {
    hit = productArt({ ...art, colors }, size, size);
    if (artCache.size > 400) artCache.clear();
    artCache.set(key, hit);
  }
  return hit;
}
/** The real product photo behind a hero or editorial slot, when the catalogue has enough of them. */
export function heroPhoto(
  store: Store,
  seed: number,
  mode: 0 | 1 | 2 = 0,
): ArtDescriptor | undefined {
  const real = store.catalog.products.filter((p) => p.status === "active" && p.images[0]?.src);
  if (real.length >= 3) {
    // Real product photography for the hero and editorial slots, spread over the catalog.
    const hit = real[(seed * 5 + mode * 3) % real.length];
    if (hit?.images[0]?.src) return hit.images[0];
  }
  return undefined;
}
export function heroUrl(store: Store, seed: number, mode: 0 | 1 | 2 = 0): string {
  const photo = heroPhoto(store, seed, mode);
  if (photo?.src) return photo.src;
  const d = store.design.palette;
  const sets: [string, string, string][] = [
    [d.text, d.primary, d.surfaceAlt],
    [d.primary, d.accent, d.surfaceAlt],
    [d.text, d.secondary, d.background],
  ];
  const key = `hero|${store.identity.businessType}|${seed}|${sets[mode]!.join()}`;
  let hit = artCache.get(key);
  if (!hit) {
    hit = heroArt(store.identity.businessType, sets[mode]!, seed);
    artCache.set(key, hit);
  }
  return hit;
}

export interface PlaceOrderInput {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  payment: string;
  delivery: "standard" | "pickup";
}

/** What the checkout shows after the server answered T-30. */
export type SubmitResult =
  { ok: true; number: string; email: string } | { ok: false; message: string };

export interface SfContext {
  store: Store;
  t: Strings;
  rtl: boolean;
  path: string;
  go: (path: string) => void;
  href: (path: string) => string;
  interactive: boolean;
  money: (n: number) => string;
  products: Product[];
  cart: CartLine[];
  cartCount: number;
  totals: CartTotals;
  coupon: Discount | null;
  applyCoupon: (code: string) => boolean | Promise<boolean>;
  /** `true` when this storefront talks to the public API (prices, coupons and orders are the server's). */
  live: boolean;
  /** API mode: places the order through T-30. Offline mode keeps using `placeOrder`. */
  submitOrder: (input: PlaceOrderInput) => Promise<SubmitResult>;
  /** API mode: the server's stock warnings per product (T-20). */
  priceLines: PriceView["lines"];
  addToCart: (product: Product, quantity?: number, selections?: Record<string, string>) => void;
  setQty: (index: number, quantity: number) => void;
  removeLine: (index: number) => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  wishlist: string[];
  toggleWish: (id: string) => void;
  toast: (message: string) => void;
  dark: boolean;
  setDark: (dark: boolean) => void;
  quickView: Product | null;
  setQuickView: (product: Product | null) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  placeOrder: (input: PlaceOrderInput) => Order | null;
  recent: string[];
  pushRecent: (id: string) => void;
  scrollTop: () => void;
  registerScroller: (el: HTMLDivElement | null) => void;
  account: { name: string; email: string } | null;
  setAccount: (a: { name: string; email: string } | null) => void;
}

const Ctx = createContext<SfContext | null>(null);
export const useSf = () => {
  const value = useContext(Ctx);
  if (!value) throw new Error("useSf outside storefront");
  return value;
};

const EMPTY: CartLine[] = [];
const EMPTY_IDS: string[] = [];

export function SfProvider({
  store,
  path,
  onNavigate,
  interactive = true,
  basePath,
  live,
  children,
}: {
  store: Store;
  path: string;
  onNavigate: (path: string) => void;
  interactive?: boolean;
  basePath: string;
  /** Present in API mode. `onOrderPlaced` lets the caller refresh the catalogue (stock changed). */
  live?: { onOrderPlaced?: () => void } | undefined;
  children: ReactNode;
}) {
  // T-04: wording the owner changed (API mode only); unknown keys are ignored, the built-in text stays the default
  const overrides = useQuery({
    queryKey: ["public", store.id, "strings", store.identity.language],
    queryFn: () => platformApi.strings(store.id, store.identity.language),
    enabled: Boolean(live),
    staleTime: 60_000,
    retry: false,
  });
  const overrideMap = overrides.data?.strings;
  const t = useMemo(() => {
    const base = buildStrings(store.identity.language);
    if (!overrideMap) return base;
    const merged: Record<string, unknown> = { ...base };
    for (const [k, v] of Object.entries(overrideMap)) {
      if (typeof merged[k] === "string" && v.trim()) merged[k] = v;
    }
    return merged as unknown as typeof base;
  }, [store.identity.language, overrideMap]);
  const cart = useStudioStore((s) => s.carts[store.id]) ?? EMPTY;
  const localWishlist = useStudioStore((s) => s.wishlists[store.id]) ?? EMPTY_IDS;
  const setCartLocal = useStudioStore((s) => s.setCart);
  const toggleWishStore = useStudioStore((s) => s.toggleWishlist);
  const addOrder = useStudioStore((s) => s.addOrder);
  const [cartOpen, setCartOpen] = useState(false);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(store.design.darkMode === "dark");
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [liveCoupon, setLiveCoupon] = useState<Discount | null>(null);
  const [serverPrice, setServerPrice] = useState<{ key: string; data: PriceView } | null>(null);
  const attempt = useRef<{ sig: string; key: string } | null>(null);
  const isLive = Boolean(live);
  // API mode: every cart change is also saved to the server cart (T-23), debounced; the server's copy wins on load
  const cartTimer = useRef<number | undefined>(undefined);
  const setCartStore = useCallback(
    (id: string, lines: CartLine[]) => {
      setCartLocal(id, lines);
      if (!isLive) return;
      window.clearTimeout(cartTimer.current);
      cartTimer.current = window.setTimeout(() => {
        void cartApi.save(id, lines).catch(() => undefined);
      }, 250);
    },
    [setCartLocal, isLive],
  );
  const [message, setMessage] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [account, setAccountState] = useState<{ name: string; email: string } | null>(null);
  // API mode: the wishlist is the server's (T-40..T-43); offline mode keeps the local one
  const accountEmail0 = account?.email ?? null;
  const [liveWish, setLiveWish] = useState<string[]>(EMPTY_IDS);
  const wishlist = isLive ? liveWish : localWishlist;
  const scroller = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setDark(store.design.darkMode === "dark");
  }, [store.design.darkMode]);
  useEffect(() => {
    if (isLive) {
      // API mode: the session is the shopper's own (sf_refresh cookie, audience shopper:{storeId}); nothing is stored here
      let stale = false;
      void shopperApi.refresh(store.id).then((me) => {
        if (!stale) setAccountState(me ? { name: me.name, email: me.email } : null);
      });
      return () => {
        stale = true;
      };
    }
    try {
      const raw = localStorage.getItem(`sf-account-${store.id}`);
      setAccountState(raw ? JSON.parse(raw) : null);
    } catch {
      setAccountState(null);
    }
    return undefined;
  }, [store.id, isLive]);

  const setAccount = useCallback(
    (value: { name: string; email: string } | null) => {
      setAccountState(value);
      if (isLive) {
        if (!value) void shopperApi.logout(store.id).catch(() => undefined);
        return;
      }
      try {
        if (value) localStorage.setItem(`sf-account-${store.id}`, JSON.stringify(value));
        else localStorage.removeItem(`sf-account-${store.id}`);
      } catch {
        /* storage unavailable */
      }
    },
    [store.id, isLive],
  );

  // API mode cart: load the server's cart; after sign-in merge the anonymous one into the account's (T-28)
  useEffect(() => {
    if (!isLive) return;
    let stale = false;
    const load = accountEmail0 ? cartApi.merge(store.id) : cartApi.load(store.id);
    void load.then((lines) => !stale && setCartLocal(store.id, lines)).catch(() => undefined);
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, store.id, accountEmail0]);

  // API mode wishlist: load it, and after sign-in merge the anonymous list into the account's (T-43)
  const accountEmail = accountEmail0;
  useEffect(() => {
    if (!isLive) return;
    let stale = false;
    const load = accountEmail ? wishlistApi.merge(store.id) : wishlistApi.list(store.id);
    void load.then((ids) => !stale && setLiveWish(ids)).catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [isLive, store.id, accountEmail]);

  const toggleWish = useCallback(
    (id: string) => {
      if (!isLive) {
        toggleWishStore(store.id, id);
        return;
      }
      const on = liveWish.includes(id);
      setLiveWish(on ? liveWish.filter((x) => x !== id) : [...liveWish, id]);
      void (on ? wishlistApi.remove(store.id, id) : wishlistApi.add(store.id, id))
        .then(setLiveWish)
        .catch(() => setLiveWish(liveWish));
    },
    [isLive, liveWish, store.id, toggleWishStore],
  );

  // T-60: page views for the dashboard. No cookie; nothing is sent when the visitor says Do Not Track.
  useEffect(() => {
    if (!isLive || !interactive) return;
    const slug = path.match(/^products?\/([^/?]+)/)?.[1];
    const prod = slug
      ? store.catalog.products.find((p) => p.slug === slug || p.id === slug)
      : undefined;
    track(store.id, [
      { type: "page_view", path: `/${path}`.slice(0, 200) },
      ...(prod
        ? [{ type: "product_view" as const, path: `/${path}`.slice(0, 200), productId: prod.id }]
        : []),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, interactive, store.id, path]);

  const toast = useCallback((value: string) => {
    setMessage(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);

  const products = useMemo(
    () => store.catalog.products.filter((p) => p.status === "active"),
    [store.catalog.products],
  );
  const coupon = useMemo(
    () =>
      isLive ? liveCoupon : (store.settings.discounts.find((d) => d.code === couponCode) ?? null),
    [isLive, liveCoupon, store.settings.discounts, couponCode],
  );
  const localTotals = useMemo(
    () => calculateCart(cart, store.catalog.products, coupon, store.settings),
    [cart, store.catalog.products, coupon, store.settings],
  );
  // API mode: ask the server (T-20) for the real numbers; the local calculation (same rules, tested for
  // parity) shows instantly and is replaced as soon as the answer arrives.
  const priceKey = useMemo(() => JSON.stringify([cart, couponCode]), [cart, couponCode]);
  useEffect(() => {
    if (!isLive) return;
    if (!cart.length) {
      setServerPrice(null);
      return;
    }
    let stale = false;
    const handle = window.setTimeout(() => {
      publicApi
        .price(store.id, cart, couponCode, "standard")
        .then((data) => {
          if (!stale) setServerPrice({ key: priceKey, data });
        })
        .catch(() => {
          if (!stale) setServerPrice(null);
        });
    }, 120);
    return () => {
      stale = true;
      window.clearTimeout(handle);
    };
  }, [isLive, cart, couponCode, store.id, priceKey]);
  // an answer for an older cart or coupon is never shown or sent as the expected total
  const currentPrice = serverPrice && serverPrice.key === priceKey ? serverPrice.data : null;
  const totals = useMemo<CartTotals>(
    () =>
      isLive && currentPrice
        ? {
            subtotal: currentPrice.subtotal,
            discount: currentPrice.discount,
            shipping: currentPrice.shipping,
            tax: currentPrice.tax,
            total: currentPrice.total,
            freeShippingRemaining: currentPrice.freeShippingRemaining,
          }
        : localTotals,
    [isLive, currentPrice, localTotals],
  );
  const cartCount = cart.reduce((n, l) => n + l.quantity, 0);
  const money = useCallback(
    (n: number) => formatMoney(n, store.identity.currency, store.identity.language),
    [store.identity.currency, store.identity.language],
  );

  const addToCart = useCallback(
    (product: Product, quantity = 1, selections: Record<string, string> = {}) => {
      const full: Record<string, string> = {};
      for (const v of product.variants) full[v.id] = selections[v.id] ?? v.options[0] ?? "";
      const key = JSON.stringify(full);
      const index = cart.findIndex(
        (l) => l.productId === product.id && JSON.stringify(l.selections) === key,
      );
      const next =
        index >= 0
          ? cart.map((l, i) =>
              i === index ? { ...l, quantity: Math.min(product.stock, l.quantity + quantity) } : l,
            )
          : [
              ...cart,
              {
                productId: product.id,
                quantity: Math.min(product.stock || 1, quantity),
                selections: full,
              },
            ];
      setCartStore(store.id, next);
      if (isLive) track(store.id, [{ type: "add_to_cart", productId: product.id }]);
      toast(t.added);
      if (store.design.components.cart === "drawer" || store.design.components.cart === "modal")
        setCartOpen(true);
    },
    [cart, setCartStore, store.id, store.design.components.cart, t.added, toast, isLive],
  );
  const setQty = useCallback(
    (index: number, quantity: number) =>
      setCartStore(
        store.id,
        quantity <= 0
          ? cart.filter((_, i) => i !== index)
          : cart.map((l, i) => (i === index ? { ...l, quantity } : l)),
      ),
    [cart, setCartStore, store.id],
  );
  const removeLine = useCallback(
    (index: number) =>
      setCartStore(
        store.id,
        cart.filter((_, i) => i !== index),
      ),
    [cart, setCartStore, store.id],
  );
  const applyCoupon = useCallback(
    (code: string): boolean | Promise<boolean> => {
      if (isLive) {
        return publicApi
          .validateCoupon(store.id, code.trim(), cart)
          .then((check) => {
            const clean = code.trim().toUpperCase();
            setCouponCode(clean);
            setLiveCoupon({
              id: clean,
              code: clean,
              type: check.type,
              value: check.value,
              minimum: 0,
              expiresAt: null,
              usageLimit: 0,
              used: 0,
              active: true,
            });
            toast(t.couponOk);
            return true;
          })
          .catch((err: unknown) => {
            setCouponCode(null);
            setLiveCoupon(null);
            toast(
              err instanceof ApiError && err.code.startsWith("COUPON_")
                ? describeCheckoutError(err)
                : t.couponBad,
            );
            return false;
          });
      }
      const hit = store.settings.discounts.find(
        (d) => d.code.toLowerCase() === code.trim().toLowerCase() && d.active,
      );
      if (hit) {
        setCouponCode(hit.code);
        toast(t.couponOk);
        return true;
      }
      toast(t.couponBad);
      return false;
    },
    [isLive, cart, store.id, store.settings.discounts, t.couponBad, t.couponOk, toast],
  );

  const submitOrder = useCallback(
    async (input: PlaceOrderInput): Promise<SubmitResult> => {
      if (!cart.length) return { ok: false, message: t.emptyCart };
      const body = {
        ...input,
        country: store.identity.country,
        acceptTerms: true,
        ...(couponCode ? { couponCode } : {}),
        expectedTotal:
          input.delivery === "pickup"
            ? Math.round((totals.total - totals.shipping) * 100) / 100
            : totals.total,
        lines: cart.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          selections: l.selections,
        })),
      };
      // the same key retries the same attempt; any change to the order starts a new one
      const sig = JSON.stringify(body);
      if (attempt.current?.sig !== sig) attempt.current = { sig, key: newIdempotencyKey() };
      try {
        const placed = await publicApi.placeOrder(store.id, body, attempt.current.key);
        attempt.current = null;
        setCartStore(store.id, []);
        setCouponCode(null);
        setLiveCoupon(null);
        try {
          sessionStorage.setItem(
            `sf-order-${store.id}-${placed.number.replace("#", "")}`,
            input.email,
          );
        } catch {
          /* storage unavailable: the order page asks for the e-mail */
        }
        track(store.id, [{ type: "purchase" }]);
        live?.onOrderPlaced?.();
        return { ok: true, number: placed.number, email: input.email };
      } catch (err) {
        if (err instanceof ApiError && err.code === "PRICE_CHANGED") attempt.current = null;
        if (err instanceof ApiError && err.code === "OUT_OF_STOCK") live?.onOrderPlaced?.();
        return { ok: false, message: describeCheckoutError(err) };
      }
    },
    [cart, couponCode, live, setCartStore, store.id, store.identity.country, t.emptyCart, totals],
  );

  const placeOrder = useCallback(
    (input: PlaceOrderInput): Order | null => {
      if (!cart.length) return null;
      const stamp = Date.now();
      const number = `#${1049 + store.orders.length}`;
      const customer: Customer = {
        id: `customer-${nanoid(6)}`,
        name: input.name,
        email: input.email,
        phone: input.phone,
        createdAt: stamp,
        address: `${input.address}, ${input.city}`,
      };
      const existing = store.customers.find((c) => c.email === input.email);
      const shipping = input.delivery === "pickup" ? 0 : totals.shipping;
      const order: Order = {
        id: `order-web-${nanoid(8)}`,
        number,
        createdAt: stamp,
        customerId: existing?.id ?? customer.id,
        customerName: input.name,
        email: input.email,
        phone: input.phone,
        lines: cart.map((l) => {
          const p = store.catalog.products.find((x) => x.id === l.productId);
          return {
            productId: l.productId,
            title: p?.title ?? "Item",
            price: p?.price ?? 0,
            quantity: l.quantity,
            selections: l.selections,
          };
        }),
        status: "pending",
        paymentMethod: input.payment,
        paymentStatus: "pending",
        shippingAddress: {
          address: input.address,
          city: input.city,
          country: store.identity.country,
          postalCode: input.postalCode,
        },
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping,
        tax: totals.tax,
        total: totals.total - totals.shipping + shipping,
        coupon: coupon?.code,
        timeline: [{ status: "pending", at: stamp, note: "Order received from the storefront" }],
        internalNote: "",
      };
      addOrder(store.id, order, customer);
      setCartStore(store.id, []);
      setCouponCode(null);
      return order;
    },
    [addOrder, cart, coupon, setCartStore, store, totals],
  );

  const go = useCallback(
    (p: string) => {
      setCartOpen(false);
      setQuickView(null);
      setSearchOpen(false);
      setMenuOpen(false);
      onNavigate(p.replace(/^\/+/, ""));
      window.requestAnimationFrame(() => scroller.current?.scrollTo({ top: 0 }));
    },
    [onNavigate],
  );
  const href = useCallback((p: string) => `${basePath}${p.replace(/^\/+/, "")}`, [basePath]);

  const value: SfContext = {
    store,
    t,
    rtl: store.identity.language === "ar",
    path,
    go,
    href,
    interactive,
    money,
    products,
    cart,
    cartCount,
    totals,
    coupon,
    applyCoupon,
    live: isLive,
    submitOrder,
    priceLines: currentPrice?.lines ?? [],
    addToCart,
    setQty,
    removeLine,
    cartOpen,
    setCartOpen,
    wishlist,
    toggleWish,
    toast,
    dark,
    setDark,
    quickView,
    setQuickView,
    searchOpen,
    setSearchOpen,
    menuOpen,
    setMenuOpen,
    placeOrder,
    recent,
    pushRecent: (id) => setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, 8)),
    scrollTop: () => scroller.current?.scrollTo({ top: 0, behavior: "smooth" }),
    registerScroller: (el) => {
      scroller.current = el;
    },
    account,
    setAccount,
  };
  return (
    <Ctx.Provider value={value}>
      {children}
      {message ? (
        <div className="sf-toast" role="status">
          {message}
        </div>
      ) : null}
    </Ctx.Provider>
  );
}
