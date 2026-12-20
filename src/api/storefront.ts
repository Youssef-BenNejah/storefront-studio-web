import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { keepPreviousData } from "@tanstack/react-query";
import { ApiError, apiEnabled, request, requestBlob, toEpochMs } from "./client";
import type { ApiImage } from "./catalog";
import { fallbackArt, imageFromApi } from "./catalog";
import type { PageOf } from "./stores";
import { buildStore, createDefaultSettings, type WizardData } from "@/lib/data/defaults";
import type {
  CartLine,
  Category,
  DesignConfig,
  Order,
  OrderStatus,
  Product,
  Store,
  StoreSettings,
  Variant,
} from "@/types/store";

/**
 * The public storefront API (BACKEND-API.md T-01..T-37) and the order desk (L-01..L-13).
 * Public calls never carry a tenant id in a body: the store is the path segment, prices are always the server's.
 */

// ---------------------------------------------------------------- wire types (public)

export interface PublicConfig {
  id: string;
  slug: string;
  identity: Omit<Store["identity"], "logoDataUrl"> & {
    logoDataUrl?: string | null;
    logoUrl?: string | null;
  };
  design: DesignConfig;
  settings: {
    taxRate: number;
    shippingFlatRate: number;
    freeShippingOver: number;
    pickupEnabled: boolean;
    paymentMethods: string[];
    checkoutStyle: StoreSettings["checkoutStyle"];
    footerText: string;
    pages: string[];
  };
  domain: { name: string };
  nav: { categories: { name: string; slug: string }[] };
  version: string;
}

interface PublicImage {
  url: string | null;
  art: ApiImage["art"];
  alt: string | null;
  width?: number | null;
  height?: number | null;
  srcset?: string | null;
  placeholder?: string | null;
  dominant?: string | null;
}

export interface PublicProduct {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  stockState: "in" | "low" | "out";
  sku: string;
  categoryId: string | null;
  images: PublicImage[];
  tags: string[];
  rating: number;
  reviewCount: number;
  variants: Variant[];
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  art: ApiImage["art"];
  image: string | null;
  productCount: number;
}

export interface PricedLine {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  lineTotal: number;
  available: boolean;
  maxQuantity: number;
  warnings: string[];
}

export interface PriceView {
  lines: PricedLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  freeShippingRemaining: number;
  coupon: { code: string; type: string; applied: boolean; reason: string | null } | null;
  currency: string;
}

export interface CouponCheck {
  valid: boolean;
  type: "percentage" | "fixed" | "shipping";
  value: number;
  discount: number;
  message: string | null;
}

export interface PlaceOrderBody {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  payment: string;
  delivery: "standard" | "pickup";
  couponCode?: string;
  acceptTerms: boolean;
  expectedTotal?: number;
  lines: { productId: string; quantity: number; selections: Record<string, string> }[];
}

export interface PlacedOrder {
  orderId: string;
  number: string;
  status: string;
  total: number;
  currency: string;
  trackingUrl: string | null;
  payment: { method: string; status: string; next: string | null };
}

interface WireLine {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  selections: Record<string, string>;
  sku: string | null;
  image: string | null;
}

interface WireTimeline {
  status: string;
  at: string;
  note: string | null;
}

interface WireAddress {
  address: string;
  city: string;
  country: string;
  postalCode: string;
}

/** T-31, the guest's view of an order (no staff notes). */
export interface PublicOrder {
  orderId: string;
  number: string;
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: string;
  delivery: string;
  customerName: string;
  email: string;
  lines: WireLine[];
  shippingAddress: WireAddress;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  coupon: string | null;
  currency: string;
  timeline: WireTimeline[];
  trackingNumber: string | null;
  carrier: string | null;
  placedAt: string | null;
  cancellable: boolean;
}

// ---------------------------------------------------------------- the public store as the storefront renders it

const toProduct = (p: PublicProduct, fallback: Product["images"][number]): Product => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  description: p.description ?? "",
  price: Number(p.price),
  compareAtPrice: p.compareAtPrice === null ? null : Number(p.compareAtPrice),
  stock: p.stock,
  sku: p.sku,
  categoryId: p.categoryId ?? "",
  // a product may have no photo yet: the store's generated art stands in, the page never breaks
  images: p.images.length
    ? p.images.map((i, n) => imageFromApi({ ...i, position: n }, fallback))
    : [fallback],
  tags: p.tags ?? [],
  rating: p.rating,
  reviewCount: p.reviewCount,
  variants: p.variants ?? [],
  status: "active",
  seoTitle: p.seoTitle ?? "",
  seoDescription: p.seoDescription ?? "",
});

const toCategory = (c: PublicCategory, fallback: Category["art"]): Category => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  description: c.description ?? "",
  art: c.art
    ? imageFromApi({ art: c.art, url: c.image, position: 0 }, fallback)
    : c.image
      ? { ...fallback, src: c.image }
      : fallback,
  visible: true,
  productCount: c.productCount,
});

/** Assembles the local `Store` shape from T-01 + T-10 + T-12 so the existing storefront components render it. */
export function publicStoreFromApi(
  cfg: PublicConfig,
  categories: PublicCategory[],
  products: PublicProduct[],
): Store {
  const draft: WizardData = {
    identity: { ...cfg.identity, logoDataUrl: cfg.identity.logoDataUrl ?? null },
    domain: {
      name: cfg.domain.name,
      mode: "bought-elsewhere",
      dnsStatus: "verified",
      sslStatus: "issued",
    },
    design: cfg.design,
    admin: { email: cfg.identity.email, fullName: "", password: "" },
    settings: {
      ...createDefaultSettings(cfg.identity.email),
      socials: cfg.identity.socials ?? {},
      taxRate: cfg.settings.taxRate,
      shippingFlatRate: cfg.settings.shippingFlatRate,
      freeShippingOver: cfg.settings.freeShippingOver,
      pickupEnabled: cfg.settings.pickupEnabled,
      paymentMethods: cfg.settings.paymentMethods,
      checkoutStyle: cfg.settings.checkoutStyle,
      footerText: cfg.settings.footerText,
      pages: cfg.settings.pages,
    } as StoreSettings,
    productCount: 0,
  };
  const built = buildStore(draft, cfg.id, "", "live");
  const art = fallbackArt(cfg.identity.businessType, [
    cfg.design.palette.text,
    cfg.design.palette.primary,
    cfg.design.palette.surfaceAlt,
  ]);
  return {
    ...built,
    id: cfg.id,
    settings: { ...built.settings, discounts: [] },
    catalog: {
      categories: categories.map((c) => toCategory(c, art)),
      products: products.map((p) => toProduct(p, art)),
    },
    orders: [],
    customers: [],
  };
}

const pub = (key: string) => `/public/stores/${encodeURIComponent(key)}`;

export async function fetchPublicStore(key: string, preview?: string): Promise<Store> {
  const [config, categories] = await Promise.all([
    request<PublicConfig>(
      `${pub(key)}/config${preview ? `?preview=${encodeURIComponent(preview)}` : ""}`,
      { auth: false },
    ),
    request<PublicCategory[]>(`${pub(key)}/categories`, { auth: false }),
  ]);
  const products: PublicProduct[] = [];
  for (let page = 1; page <= 40; page++) {
    const res = await request<PageOf<PublicProduct>>(
      `${pub(key)}/products?page=${page}&pageSize=60&sort=featured`,
      { auth: false },
    );
    products.push(...res.items);
    if (page >= res.totalPages) break;
  }
  return publicStoreFromApi(config, categories, products);
}

/** The live, server-owned store for the shopper. `null` data + 404 means the store is not live (yet). */
export function usePublicStore(key: string, enabled = true, preview?: string) {
  return useQuery({
    queryKey: ["public", key, "store", preview ?? ""] as const,
    queryFn: () => fetchPublicStore(key, preview),
    enabled: enabled && apiEnabled(),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 2,
  });
}

// ---------------------------------------------------------------- checkout calls

const lineBody = (cart: CartLine[]) =>
  cart.map((l) => ({ productId: l.productId, quantity: l.quantity, selections: l.selections }));

export const publicApi = {
  /** T-20: the only prices that count. */
  price: (
    key: string,
    cart: CartLine[],
    couponCode: string | null,
    delivery: "standard" | "pickup",
  ) =>
    request<PriceView>(`${pub(key)}/cart/price`, {
      auth: false,
      body: { lines: lineBody(cart), delivery, ...(couponCode ? { couponCode } : {}) },
    }),
  /** T-29. A bad code is a 422 with a COUPON_* code. */
  validateCoupon: (key: string, code: string, cart: CartLine[]) =>
    request<CouponCheck>(`${pub(key)}/coupons/validate`, {
      auth: false,
      body: { code, lines: lineBody(cart) },
    }),
  /** T-30. Pass the same key to retry the same attempt. */
  placeOrder: (key: string, body: PlaceOrderBody, idempotencyKey: string) =>
    request<PlacedOrder>(`${pub(key)}/orders`, { auth: false, body, idempotencyKey }),
  /** T-31. */
  order: (key: string, number: string, email: string) =>
    request<PublicOrder>(
      `${pub(key)}/orders/${encodeURIComponent(number.replace(/^#/, ""))}?email=${encodeURIComponent(email)}`,
      { auth: false },
    ),
  /** T-33. */
  cancel: (key: string, number: string, email: string) =>
    request<PublicOrder>(
      `${pub(key)}/orders/${encodeURIComponent(number.replace(/^#/, ""))}/cancel`,
      {
        auth: false,
        body: { email },
      },
    ),
};

/** A sentence for the shopper. The wording of the server is never shown; the code decides. */
export function describeCheckoutError(err: unknown): string {
  if (!(err instanceof ApiError)) return "Something went wrong. Please try again.";
  switch (err.code) {
    case "OUT_OF_STOCK": {
      const left = Number(err.extra["available"] ?? 0);
      return left > 0
        ? `Only ${left} left in stock. Lower the quantity and try again.`
        : "One of the items just sold out. Please remove it from your cart.";
    }
    case "PRICE_CHANGED":
      return "Prices changed while you were checking out. Review your total and try again.";
    case "PRODUCT_UNAVAILABLE":
      return "One of the items is no longer available.";
    case "COUPON_NOT_FOUND":
      return "This code doesn’t exist.";
    case "COUPON_INACTIVE":
      return "This code is not active.";
    case "COUPON_EXPIRED":
      return "This code has expired.";
    case "COUPON_MIN_NOT_MET":
      return "Your cart doesn’t reach the minimum for this code.";
    case "COUPON_LIMIT_REACHED":
      return "This code has been used up.";
    case "PICKUP_DISABLED":
      return "Pickup isn’t offered by this store.";
    case "PAYMENT_METHOD_DISABLED":
      return "This payment method isn’t available.";
    case "RATE_LIMITED":
      return "Too many orders from this connection. Please wait a few minutes.";
    case "VALIDATION_FAILED":
      return err.errors[0] ? `${err.errors[0].field}: ${err.errors[0].message}` : err.detail;
    case "NETWORK_ERROR":
      return err.detail;
    default:
      return err.status >= 500 ? "The server had a problem. Please try again." : err.detail;
  }
}

// ---------------------------------------------------------------- order desk (admin, L-01..L-13)

export interface ApiOrder {
  id: string;
  number: string;
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: "pending" | "paid" | "refunded";
  delivery: string;
  customerId: string | null;
  customerName: string;
  email: string;
  phone: string | null;
  lines: WireLine[];
  shippingAddress: WireAddress;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  refundedAmount: number;
  coupon: string | null;
  currency: string;
  timeline: WireTimeline[];
  internalNote: string | null;
  customerNote: string | null;
  trackingNumber: string | null;
  carrier: string | null;
  source: string;
  unread: boolean;
  placedAt: string | null;
  updatedAt: string | null;
}

export interface OrdersPage extends PageOf<ApiOrder> {
  facets: Record<string, number>;
}

export interface OrderStats {
  byStatus: Record<string, number>;
  pending: number;
  unreadNew: number;
}

export interface OrderQuery {
  status?: string;
  q?: string;
  from?: string;
  to?: string;
  sort?: "date" | "total" | "number";
  dir?: "asc" | "desc";
  page: number;
  pageSize: number;
}

/** The wire order as the admin screens already hold it (epoch milliseconds, no nulls). */
export function orderFromApi(o: ApiOrder): Order {
  return {
    id: o.id,
    number: o.number,
    createdAt: toEpochMs(o.placedAt) ?? 0,
    customerId: o.customerId ?? "",
    customerName: o.customerName,
    email: o.email,
    phone: o.phone ?? "",
    lines: o.lines.map((l) => ({
      productId: l.productId,
      title: l.title,
      price: Number(l.price),
      quantity: l.quantity,
      selections: l.selections ?? {},
      ...(l.image ? { image: l.image } : {}),
    })),
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    shippingAddress: o.shippingAddress,
    subtotal: Number(o.subtotal),
    discount: Number(o.discount),
    shipping: Number(o.shipping),
    tax: Number(o.tax),
    total: Number(o.total),
    ...(o.coupon ? { coupon: o.coupon } : {}),
    timeline: o.timeline.map((t) => ({
      status: t.status as OrderStatus,
      at: toEpochMs(t.at) ?? 0,
      note: t.note ?? "",
    })),
    internalNote: o.internalNote ?? "",
    ...(o.trackingNumber ? { trackingNumber: o.trackingNumber } : {}),
  };
}

const base = (storeId: string) => `/stores/${encodeURIComponent(storeId)}/orders`;

function queryString(f: OrderQuery): string {
  const p = new URLSearchParams();
  p.set("page", String(f.page));
  p.set("pageSize", String(f.pageSize));
  if (f.status && f.status !== "all") p.set("status", f.status);
  if (f.q) p.set("q", f.q);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.sort)
    p.set("sort", `${f.dir === "asc" ? "" : "-"}${f.sort === "date" ? "createdAt" : f.sort}`);
  return p.toString();
}

export const orderApi = {
  list: (storeId: string, f: OrderQuery) =>
    request<OrdersPage>(`${base(storeId)}?${queryString(f)}`),
  stats: (storeId: string) => request<OrderStats>(`${base(storeId)}/stats`),
  get: (storeId: string, id: string) =>
    request<ApiOrder>(`${base(storeId)}/${encodeURIComponent(id)}`),
  status: (storeId: string, id: string, status: OrderStatus, note?: string) =>
    request<ApiOrder>(`${base(storeId)}/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: { status, ...(note ? { note } : {}) },
    }),
  patch: (
    storeId: string,
    id: string,
    body: { trackingNumber?: string; carrier?: string; internalNote?: string },
  ) => request<ApiOrder>(`${base(storeId)}/${encodeURIComponent(id)}`, { method: "PATCH", body }),
  note: (storeId: string, id: string, note: string) =>
    request<ApiOrder>(`${base(storeId)}/${encodeURIComponent(id)}/notes`, { body: { note } }),
  refund: (storeId: string, id: string, reason: string, restock: boolean) =>
    request<ApiOrder>(`${base(storeId)}/${encodeURIComponent(id)}/refund`, {
      body: { reason, restock },
    }),
  bulk: (storeId: string, action: string, ids: string[]) =>
    request<{ action: string; succeeded: string[]; failed: { id: string; code: string }[] }>(
      `${base(storeId)}/bulk`,
      { body: { action, ids } },
    ),
  exportCsv: (storeId: string, f: OrderQuery) =>
    requestBlob(`${base(storeId)}/export?${queryString(f)}`),
  invoice: (storeId: string, id: string) =>
    requestBlob(`${base(storeId)}/${encodeURIComponent(id)}/invoice`),
};

export const orderKeys = {
  all: (storeId: string) => ["orders", storeId] as const,
  list: (storeId: string, f: OrderQuery) => ["orders", storeId, "list", f] as const,
  one: (storeId: string, id: string) => ["orders", storeId, "one", id] as const,
  stats: (storeId: string) => ["orders", storeId, "stats"] as const,
};

export function useOrderList(storeId: string, f: OrderQuery) {
  return useQuery({
    queryKey: orderKeys.list(storeId, f),
    queryFn: () => orderApi.list(storeId, f),
    enabled: apiEnabled(),
    placeholderData: keepPreviousData,
  });
}

export function useOrderStats(storeId: string) {
  return useQuery({
    queryKey: orderKeys.stats(storeId),
    queryFn: () => orderApi.stats(storeId),
    enabled: apiEnabled(),
  });
}

export function useOrderDetail(storeId: string, id: string | undefined) {
  return useQuery({
    queryKey: orderKeys.one(storeId, id ?? ""),
    queryFn: () => orderApi.get(storeId, id!),
    enabled: apiEnabled() && Boolean(id),
    retry: false,
  });
}

/** Any order write: refreshes the lists, the counters and the product stock the desk shows. */
export function useOrderMutation<I, O>(storeId: string, fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: orderKeys.all(storeId) });
      void client.invalidateQueries({ queryKey: ["catalog", storeId] });
    },
  });
}
