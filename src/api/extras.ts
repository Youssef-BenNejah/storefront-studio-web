/**
 * Endpoints that earlier phases left without a screen: stock, product helpers, CSV import, customer CRUD,
 * discount usage, manual orders, media library, analytics detail, activity feed, domain purchase,
 * account profile and sessions. Everything here is API-mode only (`apiEnabled()`).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, request, requestBlob } from "./client";
import type { PageOf } from "./stores";

const s = (id: string) => `/stores/${encodeURIComponent(id)}`;
const enc = encodeURIComponent;
const on = () => apiEnabled();

function qs(o: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o))
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const t = p.toString();
  return t ? `?${t}` : "";
}

// ---------------------------------------------------------------- shapes

export interface StockResult {
  productId: string;
  before: number;
  after: number;
  delta: number;
}
export interface StockMovement {
  id: string;
  before: number;
  after: number;
  delta: number;
  reason: string | null;
  actorId: string | null;
  at: string;
}
export interface Availability {
  available: boolean;
  value: string;
}
export interface ImportResult {
  rows: number;
  created: number;
  dryRun: boolean;
  errors: { row: number; message: string }[];
}
export interface CustomerBody {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  tags?: string[];
  notes?: string;
  marketingOptIn?: boolean;
}
export interface OrderRef {
  id: string;
  number: string;
  status: string;
  total: number;
  customerName: string;
  placedAt: string;
}
export interface MediaItem {
  id: string;
  storeId: string;
  kind: string;
  name: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  mime: string;
  alt: string | null;
  createdAt: string;
}
export interface ActivityItem {
  id: string;
  actor: string;
  summary: string;
  action: string;
  at: string;
}
export interface Account {
  id: string;
  email: string;
  fullName: string;
  role: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  ownedStores: number;
}
export interface DomainPurchase {
  orderId: string;
  domain: string;
  amount: number;
  currency: string;
  status: string;
}
export interface ManualOrderBody {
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
  lines: { productId: string; quantity: number; selections: Record<string, string> }[];
}

// ---------------------------------------------------------------- api

export const extrasApi = {
  stock: (id: string, pid: string, body: { delta?: number; set?: number; reason?: string }) =>
    request<StockResult>(`${s(id)}/products/${enc(pid)}/stock`, { method: "PATCH", body }),
  stockHistory: (id: string, pid: string) =>
    request<PageOf<StockMovement>>(`${s(id)}/products/${enc(pid)}/stock-history?pageSize=50`),
  images: (
    id: string,
    pid: string,
    images: { assetId?: string; url?: string; alt?: string; position: number }[],
  ) => request<unknown>(`${s(id)}/products/${enc(pid)}/images`, { method: "PUT", body: images }),
  tags: (id: string) => request<string[]>(`${s(id)}/products/tags`),
  slugAvailable: (id: string, slug: string, excludeId?: string) =>
    request<Availability>(`${s(id)}/products/slug-available${qs({ slug, excludeId })}`),
  skuAvailable: (id: string, sku: string, excludeId?: string) =>
    request<Availability>(`${s(id)}/products/sku-available${qs({ sku, excludeId })}`),
  importCsv: (id: string, file: File, dryRun: boolean) => {
    const form = new FormData();
    form.set("file", file);
    return request<ImportResult>(`${s(id)}/products/import${qs({ dryRun })}`, {
      method: "POST",
      form,
    });
  },

  customerCreate: (id: string, body: CustomerBody) =>
    request<unknown>(`${s(id)}/customers`, { body }),
  customerUpdate: (id: string, cid: string, body: CustomerBody) =>
    request<unknown>(`${s(id)}/customers/${enc(cid)}`, { method: "PATCH", body }),
  customerErase: (id: string, cid: string) =>
    request(`${s(id)}/customers/${enc(cid)}`, { method: "DELETE" }),
  customerEmail: (id: string, cid: string, body: { subject: string; body: string }) =>
    request<unknown>(`${s(id)}/customers/${enc(cid)}/email`, { body }),

  discountUsage: (id: string, did: string) =>
    request<PageOf<OrderRef>>(`${s(id)}/discounts/${enc(did)}/usage?pageSize=50`),

  orderCreate: (id: string, body: ManualOrderBody) =>
    request<{ orderId: string; number: string }>(`${s(id)}/orders`, { body, idempotencyKey: true }),
  orderDelete: (id: string, oid: string) =>
    request(`${s(id)}/orders/${enc(oid)}`, { method: "DELETE" }),
  orderResend: (id: string, oid: string) =>
    request<unknown>(`${s(id)}/orders/${enc(oid)}/resend-confirmation`, {
      method: "POST",
      body: {},
    }),

  media: (id: string, kind?: string) =>
    request<PageOf<MediaItem>>(`${s(id)}/media${qs({ kind, pageSize: 60 })}`),
  mediaUpload: (id: string, file: File, kind: string, alt?: string) => {
    const form = new FormData();
    form.set("file", file);
    form.set("storeId", id);
    form.set("kind", kind);
    if (alt) form.set("alt", alt);
    return request<MediaItem>("/media", { method: "POST", form });
  },
  mediaFromUrl: (id: string, url: string, kind: string, alt?: string) =>
    request<MediaItem>("/media/from-url", { body: { storeId: id, url, kind, alt } }),
  mediaAlt: (assetId: string, alt: string) =>
    request<MediaItem>(`/media/${enc(assetId)}`, { method: "PATCH", body: { alt } }),
  mediaDelete: (assetId: string) => request(`/media/${enc(assetId)}`, { method: "DELETE" }),

  analytics: <T = unknown>(id: string, report: string, range: string, extra = "") =>
    request<T>(`${s(id)}/analytics/${report}?range=${range}${extra}`),
  activity: (id: string) => request<ActivityItem[]>(`${s(id)}/activity?limit=40`),
  subscribersExport: (id: string) => requestBlob(`${s(id)}/newsletter/subscribers/export`),

  designContent: (id: string, body: Record<string, string>) =>
    request<unknown>(`${s(id)}/design/content`, { method: "PATCH", body }),
  locale: (id: string, body: { language: string; currency: string; country: string }) =>
    request<unknown>(`${s(id)}/locale`, { method: "PATCH", body }),
  summary: (id: string) => request<StoreSummary>(`${s(id)}/summary`),
  storeSlugAvailable: (slug: string) =>
    request<{ available: boolean; suggestions: string[] }>(
      `/stores/slug-available?slug=${encodeURIComponent(slug)}`,
    ),
  qr: (id: string) => requestBlob(`${s(id)}/qr`),

  domainPurchase: (id: string, confirm: boolean) =>
    request<DomainPurchase>(`${s(id)}/domain/purchase`, { body: { confirm } }),
  domainRecords: (id: string) => request<unknown>(`${s(id)}/domain/records`),

  account: () => request<Account>("/account"),
  accountRename: (fullName: string) =>
    request<Account>("/account", { method: "PATCH", body: { fullName } }),
  accountDelete: (password: string) =>
    request("/account", { method: "DELETE", body: { password } }),
  accountExport: () => request<unknown>("/account/export"),
};

export interface StoreSummary {
  storeId: string;
  counts: Record<string, number>;
  revenue30d: number;
  lastOrderAt: string | null;
  health: string;
}

// ---------------------------------------------------------------- hooks

export function useStockHistory(storeId: string, pid: string | undefined) {
  return useQuery({
    queryKey: ["extras", storeId, "stock", pid],
    queryFn: () => extrasApi.stockHistory(storeId, pid as string),
    enabled: on() && !!pid,
  });
}
export function useTags(storeId: string) {
  return useQuery({
    queryKey: ["extras", storeId, "tags"],
    queryFn: () => extrasApi.tags(storeId),
    enabled: on(),
  });
}
export function useDiscountUsage(storeId: string, did: string | undefined) {
  return useQuery({
    queryKey: ["extras", storeId, "usage", did],
    queryFn: () => extrasApi.discountUsage(storeId, did as string),
    enabled: on() && !!did,
  });
}
export function useMediaList(storeId: string, kind?: string) {
  return useQuery({
    queryKey: ["extras", storeId, "media", kind ?? ""],
    queryFn: () => extrasApi.media(storeId, kind),
    enabled: on(),
    placeholderData: keepPreviousData,
  });
}
export function useActivity(storeId: string) {
  return useQuery({
    queryKey: ["extras", storeId, "activity"],
    queryFn: () => extrasApi.activity(storeId),
    enabled: on(),
    refetchInterval: 60_000,
  });
}
export function useAnalytics<T = unknown>(
  storeId: string,
  report: string,
  range: string,
  extra = "",
) {
  return useQuery({
    queryKey: ["extras", storeId, "analytics", report, range, extra],
    queryFn: () => extrasApi.analytics<T>(storeId, report, range, extra),
    enabled: on(),
  });
}
export function useAccount() {
  return useQuery({
    queryKey: ["extras", "account"],
    queryFn: extrasApi.account,
    enabled: on(),
    retry: false,
  });
}

/** Runs a mutation and refreshes every cached query of this feature area and of the catalogue/orders. */
export function useExtrasMutation<I, O>(storeId: string, fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["extras", storeId] }),
        client.invalidateQueries({ queryKey: ["catalog", storeId] }),
        client.invalidateQueries({ queryKey: ["orders", storeId] }),
      ]);
    },
  });
}
