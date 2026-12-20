/** Public storefront endpoints that were not used before: search, related, availability, pages, shipping, checkout config. */
import { useQuery } from "@tanstack/react-query";
import { apiEnabled, request } from "./client";
import type { PublicOrder } from "./storefront";

const pub = (key: string) => `/public/stores/${encodeURIComponent(key)}`;
const on = () => apiEnabled();

export interface HitProduct {
  id: string;
  slug: string;
  title: string;
}
export interface SearchHits {
  products: HitProduct[];
  categories?: { id: string; slug: string; name: string }[];
}
export interface PublicAvailability {
  productId: string;
  stock: number;
  stockState: "in-stock" | "low-stock" | "out-of-stock" | string;
  available: boolean;
  maxQuantity: number;
}
export interface ShippingOption {
  id: string;
  label: string;
  price: number;
  eta: string;
  free: boolean;
}
export interface CheckoutConfig {
  paymentMethods: string[];
  pickupEnabled: boolean;
  checkoutStyle: string;
  taxRate: number;
  taxLabel: string;
  shippingFlatRate: number;
  freeShippingOver: number | null;
  currency: string;
}
export interface PublicPage {
  id: string;
  title: string;
  body: string;
}

export interface PublicProductDetail {
  product: HitProduct & Record<string, unknown>;
  breadcrumbs: { name: string; slug?: string }[];
  jsonLd: unknown;
}

export const storeExtraApi = {
  /** T-34 / T-35: demo-only payment helpers (404 outside demo mode). */
  paymentIntent: (key: string, orderId: string) =>
    request<{ simulated: boolean }>(`${pub(key)}/payments/intent`, {
      auth: false,
      body: { orderId },
    }),
  paymentSimulate: (key: string, orderId: string, outcome: "paid" | "failed") =>
    request<PublicOrder>(`${pub(key)}/payments/simulate`, {
      auth: false,
      body: { orderId, outcome },
    }),
  detail: (key: string, slug: string) =>
    request<PublicProductDetail>(`${pub(key)}/products/${encodeURIComponent(slug)}`, {
      auth: false,
    }),
  home: (key: string) =>
    request<{ featured: HitProduct[]; newArrivals: HitProduct[]; bestSellers: HitProduct[] }>(
      `${pub(key)}/home`,
      { auth: false },
    ),
  search: (key: string, q: string) =>
    request<SearchHits>(`${pub(key)}/search?q=${encodeURIComponent(q)}&limit=6`, { auth: false }),
  searchResults: (key: string, q: string) =>
    request<{ items: HitProduct[] }>(
      `${pub(key)}/search/results?q=${encodeURIComponent(q)}&pageSize=48`,
      { auth: false },
    ),
  related: (key: string, slug: string) =>
    request<HitProduct[]>(`${pub(key)}/products/${encodeURIComponent(slug)}/related?limit=4`, {
      auth: false,
    }),
  availability: (key: string, slug: string, selections: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(selections)) p.set(`selections[${k}]`, v);
    const q = p.toString();
    return request<PublicAvailability>(
      `${pub(key)}/products/${encodeURIComponent(slug)}/availability${q ? `?${q}` : ""}`,
      { auth: false },
    );
  },
  page: (key: string, id: string) =>
    request<PublicPage>(`${pub(key)}/pages/${encodeURIComponent(id)}`, { auth: false }),
  shipping: (key: string, country: string, subtotal: number) =>
    request<ShippingOption[]>(
      `${pub(key)}/shipping/quote?country=${encodeURIComponent(country)}&subtotal=${subtotal}`,
      { auth: false },
    ),
  checkoutConfig: (key: string) =>
    request<CheckoutConfig>(`${pub(key)}/checkout/config`, { auth: false }),
  recentlyViewed: (key: string, ids: string[]) =>
    request<HitProduct[]>(`${pub(key)}/products/recently-viewed?ids=${ids.join(",")}`, {
      auth: false,
    }),
  batch: (key: string, ids: string[]) =>
    request<HitProduct[]>(`${pub(key)}/products/batch?ids=${ids.join(",")}`, { auth: false }),
};

const stale = { staleTime: 30_000, refetchOnWindowFocus: false, retry: false } as const;

export function useServerSearch(key: string, q: string, enabled: boolean) {
  const term = q.trim();
  return useQuery({
    queryKey: ["public", key, "search", term],
    queryFn: () => storeExtraApi.search(key, term),
    enabled: on() && enabled && term.length > 1,
    ...stale,
  });
}
export function useServerSearchResults(key: string, q: string, enabled: boolean) {
  const term = q.trim();
  return useQuery({
    queryKey: ["public", key, "search-results", term],
    queryFn: () => storeExtraApi.searchResults(key, term),
    enabled: on() && enabled && term.length > 0,
    ...stale,
  });
}
export function useProductDetail(key: string, slug: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "detail", slug],
    queryFn: () => storeExtraApi.detail(key, slug as string),
    enabled: on() && enabled && !!slug,
    ...stale,
  });
}
export function useHome(key: string, enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "home"],
    queryFn: () => storeExtraApi.home(key),
    enabled: on() && enabled,
    ...stale,
  });
}
export function useRelated(key: string, slug: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "related", slug],
    queryFn: () => storeExtraApi.related(key, slug as string),
    enabled: on() && enabled && !!slug,
    ...stale,
  });
}
export function useAvailability(
  key: string,
  slug: string | undefined,
  selections: Record<string, string>,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["public", key, "availability", slug, selections],
    queryFn: () => storeExtraApi.availability(key, slug as string, selections),
    enabled: on() && enabled && !!slug,
    staleTime: 10_000,
    retry: false,
  });
}
export function usePublicPage(key: string, id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "page", id],
    queryFn: () => storeExtraApi.page(key, id),
    enabled: on() && enabled,
    ...stale,
  });
}
export function useShippingQuote(key: string, country: string, subtotal: number, enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "shipping", country, Math.round(subtotal)],
    queryFn: () => storeExtraApi.shipping(key, country, subtotal),
    enabled: on() && enabled,
    ...stale,
  });
}
export function useCheckoutConfig(key: string, enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "checkout-config"],
    queryFn: () => storeExtraApi.checkoutConfig(key),
    enabled: on() && enabled,
    ...stale,
  });
}
export function useRecentlyViewed(key: string, ids: string[], enabled: boolean) {
  return useQuery({
    queryKey: ["public", key, "recent", ids.join(",")],
    queryFn: () => storeExtraApi.recentlyViewed(key, ids),
    enabled: on() && enabled && ids.length > 0,
    ...stale,
  });
}
