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
export function heroUrl(store: Store, seed: number, mode: 0 | 1 | 2 = 0): string {
  const real = store.catalog.products.filter((p) => p.status === "active" && p.images[0]?.src);
  if (real.length >= 3) {
    // Real product photography for the hero and editorial slots, spread over the catalog.
    const hit = real[(seed * 5 + mode * 3) % real.length];
    const src = hit?.images[0]?.src;
    if (src) return src;
  }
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
  applyCoupon: (code: string) => boolean;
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
  children,
}: {
  store: Store;
  path: string;
  onNavigate: (path: string) => void;
  interactive?: boolean;
  basePath: string;
  children: ReactNode;
}) {
  const t = useMemo(() => buildStrings(store.identity.language), [store.identity.language]);
  const cart = useStudioStore((s) => s.carts[store.id]) ?? EMPTY;
  const wishlist = useStudioStore((s) => s.wishlists[store.id]) ?? EMPTY_IDS;
  const setCartStore = useStudioStore((s) => s.setCart);
  const toggleWishStore = useStudioStore((s) => s.toggleWishlist);
  const addOrder = useStudioStore((s) => s.addOrder);
  const [cartOpen, setCartOpen] = useState(false);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(store.design.darkMode === "dark");
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [account, setAccountState] = useState<{ name: string; email: string } | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setDark(store.design.darkMode === "dark");
  }, [store.design.darkMode]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`sf-account-${store.id}`);
      setAccountState(raw ? JSON.parse(raw) : null);
    } catch {
      setAccountState(null);
    }
  }, [store.id]);

  const setAccount = useCallback(
    (value: { name: string; email: string } | null) => {
      setAccountState(value);
      try {
        if (value) localStorage.setItem(`sf-account-${store.id}`, JSON.stringify(value));
        else localStorage.removeItem(`sf-account-${store.id}`);
      } catch {
        /* storage unavailable */
      }
    },
    [store.id],
  );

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
    () => store.settings.discounts.find((d) => d.code === couponCode) ?? null,
    [store.settings.discounts, couponCode],
  );
  const totals = useMemo(
    () => calculateCart(cart, store.catalog.products, coupon, store.settings),
    [cart, store.catalog.products, coupon, store.settings],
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
      toast(t.added);
      if (store.design.components.cart === "drawer" || store.design.components.cart === "modal")
        setCartOpen(true);
    },
    [cart, setCartStore, store.id, store.design.components.cart, t.added, toast],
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
    (code: string) => {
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
    [store.settings.discounts, t.couponBad, t.couponOk, toast],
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
    addToCart,
    setQty,
    removeLine,
    cartOpen,
    setCartOpen,
    wishlist,
    toggleWish: (id) => toggleWishStore(store.id, id),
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
