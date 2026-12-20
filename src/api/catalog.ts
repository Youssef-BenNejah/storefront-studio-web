import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, request, requestBlob, toEpochMs } from "./client";
import type { PageOf } from "./stores";
import type {
  ArtDescriptor,
  BusinessType,
  Category,
  Customer,
  Discount,
  Product,
  Variant,
} from "@/types/store";

/**
 * Catalog admin on the API (BACKEND-API.md J-01..J-08, M-*, N-*, O-*, P-*). Every path is scoped by the store id;
 * the server checks membership and role, the client never sends a tenant id in a body (except the media upload form).
 */

// ---------------------------------------------------------------- wire types

interface WireArt {
  kind: string;
  variant: number;
  view: number;
  colors: string[];
  src?: string | null;
}

export interface ApiImage {
  assetId?: string | null;
  url?: string | null;
  art?: WireArt | null;
  alt?: string | null;
  position: number;
  /** Public API only: responsive widths and loading placeholder of an uploaded photo. */
  srcset?: string | null;
  width?: number | null;
  height?: number | null;
  placeholder?: string | null;
  dominant?: string | null;
}

export interface ApiProduct {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  sku: string;
  categoryId: string | null;
  images: ApiImage[];
  tags: string[];
  rating: number;
  reviewCount: number;
  variants: Variant[];
  status: string;
  seoTitle: string | null;
  seoDescription: string | null;
  lowStockThreshold: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  art: WireArt | null;
  imageAssetId: string | null;
  imageUrl: string | null;
  position: number;
  visible: boolean;
  productCount: number;
}

export interface ApiCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  tags: string[];
  marketingOptIn: boolean;
  ordersCount: number;
  totalSpent: number;
  aov: number;
  lastOrderAt: string | null;
  createdAt: string | null;
}

export interface ApiOrderRef {
  id: string;
  number: string;
  status: string;
  total: number;
  customerName: string;
  placedAt: string | null;
}

export interface ApiDiscount {
  id: string;
  code: string;
  type: Discount["type"];
  value: number;
  minimum: number;
  expiresAt: string | null;
  usageLimit: number;
  used: number;
  active: boolean;
  expired: boolean;
}

export interface ApiMedia {
  id: string;
  kind: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  mime: string;
  alt: string | null;
}

export interface BulkResult {
  action: string;
  succeeded: string[];
  failed: { id: string; code: string; message: string }[];
}

// ---------------------------------------------------------------- mappers (wire <-> the shapes the UI holds)

/** A generated illustration to fall back on when an image has no art of its own (an uploaded photo). */
export function fallbackArt(kind: BusinessType, colors: string[]): ArtDescriptor {
  return {
    kind,
    variant: 0,
    view: 0,
    colors: [colors[0] ?? "#111111", colors[1] ?? "#888888", colors[2] ?? "#eeeeee"],
  };
}

export function imageFromApi(img: ApiImage, fallback: ArtDescriptor): ArtDescriptor {
  const base: ArtDescriptor = img.art
    ? {
        kind: img.art.kind as BusinessType,
        variant: img.art.variant,
        view: img.art.view,
        colors: [
          img.art.colors[0] ?? fallback.colors[0],
          img.art.colors[1] ?? fallback.colors[1],
          img.art.colors[2] ?? fallback.colors[2],
        ],
      }
    : { ...fallback };
  const src = img.url ?? img.art?.src ?? undefined;
  return {
    ...base,
    ...(src ? { src } : {}),
    ...(img.assetId ? { assetId: img.assetId } : {}),
    ...(img.alt ? { alt: img.alt } : {}),
    ...(img.srcset ? { srcset: img.srcset } : {}),
    ...(img.width && img.height ? { w: img.width, h: img.height } : {}),
    ...(img.placeholder ? { placeholder: img.placeholder } : {}),
    ...(img.dominant ? { dominant: img.dominant } : {}),
  };
}

export function productFromApi(p: ApiProduct, fallback: ArtDescriptor): Product {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description ?? "",
    price: Number(p.price),
    compareAtPrice: p.compareAtPrice === null ? null : Number(p.compareAtPrice),
    stock: p.stock,
    sku: p.sku,
    categoryId: p.categoryId ?? "",
    images: p.images.map((i) => imageFromApi(i, fallback)),
    tags: p.tags ?? [],
    rating: p.rating,
    reviewCount: p.reviewCount,
    variants: p.variants ?? [],
    status: p.status === "active" ? "active" : "draft",
    seoTitle: p.seoTitle ?? "",
    seoDescription: p.seoDescription ?? "",
  };
}

export function categoryFromApi(c: ApiCategory, fallback: ArtDescriptor): Category {
  const art = c.art
    ? imageFromApi({ art: c.art, url: c.imageUrl, assetId: c.imageAssetId, position: 0 }, fallback)
    : c.imageUrl
      ? { ...fallback, src: c.imageUrl }
      : fallback;
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description ?? "",
    art,
    visible: c.visible,
    productCount: c.productCount,
  };
}

/** The M-03/M-04 body. The id of a new product is the server's, so none is sent. */
export function productToRequest(p: Product): Record<string, unknown> {
  return {
    title: p.title.trim(),
    ...(p.slug ? { slug: p.slug } : {}),
    description: p.description,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    stock: p.stock,
    sku: p.sku.trim(),
    categoryId: p.categoryId || null,
    images: p.images.map((img, position) => {
      const { assetId, alt, src, ...art } = img;
      return {
        ...(assetId ? { assetId } : {}),
        // an uploaded photo is addressed by its asset; generated art and catalog photos keep their descriptor
        art: assetId ? art : { ...art, ...(src ? { src } : {}) },
        ...(alt ? { alt } : {}),
        position,
      };
    }),
    tags: p.tags,
    variants: p.variants.map((v) => ({ id: v.id, name: v.name, options: v.options })),
    status: p.status,
    seoTitle: p.seoTitle || p.title,
    seoDescription: p.seoDescription || p.description.slice(0, 150),
  };
}

export function customerFromApi(c: ApiCustomer): Customer {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone ?? "",
    address: c.address ?? "",
    createdAt: toEpochMs(c.createdAt) ?? 0,
  };
}

export function discountFromApi(d: ApiDiscount): Discount {
  return {
    id: d.id,
    code: d.code,
    type: d.type,
    value: Number(d.value),
    minimum: Number(d.minimum),
    expiresAt: toEpochMs(d.expiresAt),
    usageLimit: d.usageLimit,
    used: d.used,
    active: d.active,
  };
}

export const discountToRequest = (d: Discount) => ({
  code: d.code.toUpperCase(),
  type: d.type,
  value: d.type === "shipping" ? 0 : d.value,
  minimum: d.minimum,
  expiresAt: d.expiresAt === null ? null : new Date(d.expiresAt).toISOString(),
  usageLimit: d.usageLimit,
  active: d.active,
});

// ---------------------------------------------------------------- endpoints

const base = (storeId: string) => `/stores/${encodeURIComponent(storeId)}`;
const enc = encodeURIComponent;

export interface ProductQuery {
  q?: string;
  categoryId?: string;
  status?: string;
  stock?: "out" | "low" | "in" | "";
  sort?: string;
  page?: number;
  pageSize?: number;
}

function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "" && v !== "all") usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : "";
}

export const catalogApi = {
  products: {
    list: (storeId: string, f: ProductQuery) =>
      request<PageOf<ApiProduct>>(`${base(storeId)}/products${query({ ...f })}`),
    create: (storeId: string, body: Record<string, unknown>) =>
      request<ApiProduct>(`${base(storeId)}/products`, { method: "POST", body }),
    replace: (storeId: string, id: string, body: Record<string, unknown>) =>
      request<ApiProduct>(`${base(storeId)}/products/${enc(id)}`, { method: "PUT", body }),
    patch: (storeId: string, id: string, body: Record<string, unknown>) =>
      request<ApiProduct>(`${base(storeId)}/products/${enc(id)}`, { method: "PATCH", body }),
    remove: (storeId: string, id: string) =>
      request(`${base(storeId)}/products/${enc(id)}`, { method: "DELETE" }),
    duplicate: (storeId: string, id: string) =>
      request<ApiProduct>(`${base(storeId)}/products/${enc(id)}/duplicate`, { method: "POST" }),
    bulk: (storeId: string, ids: string[], action: string, payload?: Record<string, unknown>) =>
      request<BulkResult>(`${base(storeId)}/products/bulk`, {
        method: "POST",
        body: { ids, action, ...(payload ? { payload } : {}) },
      }),
    export: (storeId: string, f: ProductQuery) =>
      requestBlob(`${base(storeId)}/products/export${query({ ...f, format: "csv" })}`),
  },
  categories: {
    list: (storeId: string) => request<ApiCategory[]>(`${base(storeId)}/categories`),
    create: (storeId: string, body: Record<string, unknown>) =>
      request<ApiCategory>(`${base(storeId)}/categories`, { method: "POST", body }),
    update: (storeId: string, id: string, body: Record<string, unknown>) =>
      request<ApiCategory>(`${base(storeId)}/categories/${enc(id)}`, { method: "PUT", body }),
    reorder: (storeId: string, ids: string[]) =>
      request<ApiCategory[]>(`${base(storeId)}/categories/order`, {
        method: "PATCH",
        body: { ids },
      }),
    remove: (storeId: string, id: string, moveTo?: string) =>
      request(`${base(storeId)}/categories/${enc(id)}${query({ moveTo })}`, { method: "DELETE" }),
  },
  customers: {
    list: (storeId: string, f: { q?: string; sort?: string; page?: number; pageSize?: number }) =>
      request<PageOf<ApiCustomer>>(`${base(storeId)}/customers${query({ ...f })}`),
    get: (storeId: string, id: string) =>
      request<ApiCustomer>(`${base(storeId)}/customers/${enc(id)}`),
    orders: (storeId: string, id: string) =>
      request<PageOf<ApiOrderRef>>(`${base(storeId)}/customers/${enc(id)}/orders?pageSize=50`),
    export: (storeId: string, q?: string) =>
      requestBlob(`${base(storeId)}/customers/export${query({ q, format: "csv" })}`),
  },
  discounts: {
    list: (storeId: string) =>
      request<PageOf<ApiDiscount>>(`${base(storeId)}/discounts?pageSize=100`),
    create: (storeId: string, body: Record<string, unknown>) =>
      request<ApiDiscount>(`${base(storeId)}/discounts`, { method: "POST", body }),
    update: (storeId: string, id: string, body: Record<string, unknown>) =>
      request<ApiDiscount>(`${base(storeId)}/discounts/${enc(id)}`, { method: "PUT", body }),
    setActive: (storeId: string, id: string, active: boolean) =>
      request<ApiDiscount>(`${base(storeId)}/discounts/${enc(id)}/active`, {
        method: "PATCH",
        body: { active },
      }),
    remove: (storeId: string, id: string) =>
      request(`${base(storeId)}/discounts/${enc(id)}`, { method: "DELETE" }),
  },
  media: {
    /** J-01. The server re-encodes, strips EXIF and returns the asset that a product image points at. */
    upload: (
      storeId: string,
      file: File,
      kind: "product" | "category" | "logo" | "hero" | "other",
    ) => {
      const form = new FormData();
      form.set("file", file);
      form.set("storeId", storeId);
      form.set("kind", kind);
      return request<ApiMedia>("/media", { method: "POST", form });
    },
  },
};

// ---------------------------------------------------------------- query keys and hooks

export const catalogKeys = {
  all: (storeId: string) => ["catalog", storeId] as const,
  products: (storeId: string, f: ProductQuery) => ["catalog", storeId, "products", f] as const,
  categories: (storeId: string) => ["catalog", storeId, "categories"] as const,
  customers: (storeId: string, f: object) => ["catalog", storeId, "customers", f] as const,
  customer: (storeId: string, id: string) => ["catalog", storeId, "customer", id] as const,
  customerOrders: (storeId: string, id: string) =>
    ["catalog", storeId, "customer", id, "orders"] as const,
  discounts: (storeId: string) => ["catalog", storeId, "discounts"] as const,
};

const on = () => apiEnabled();

export function useProductList(storeId: string, f: ProductQuery) {
  return useQuery({
    queryKey: catalogKeys.products(storeId, f),
    queryFn: () => catalogApi.products.list(storeId, f),
    enabled: on(),
    placeholderData: keepPreviousData,
  });
}

export function useApiCategories(storeId: string) {
  return useQuery({
    queryKey: catalogKeys.categories(storeId),
    queryFn: () => catalogApi.categories.list(storeId),
    enabled: on(),
  });
}

export function useCustomerList(
  storeId: string,
  f: { q?: string; sort?: string; page?: number; pageSize?: number },
) {
  return useQuery({
    queryKey: catalogKeys.customers(storeId, f),
    queryFn: () => catalogApi.customers.list(storeId, f),
    enabled: on(),
    placeholderData: keepPreviousData,
  });
}

export function useCustomerOrders(storeId: string, id: string | undefined) {
  return useQuery({
    queryKey: catalogKeys.customerOrders(storeId, id ?? ""),
    queryFn: () => catalogApi.customers.orders(storeId, id as string),
    enabled: on() && !!id,
  });
}

export function useCustomerDetail(storeId: string, id: string | undefined) {
  return useQuery({
    queryKey: catalogKeys.customer(storeId, id ?? ""),
    queryFn: () => catalogApi.customers.get(storeId, id as string),
    enabled: on() && !!id,
  });
}

export function useApiDiscounts(storeId: string) {
  return useQuery({
    queryKey: catalogKeys.discounts(storeId),
    queryFn: async () => (await catalogApi.discounts.list(storeId)).items,
    enabled: on(),
  });
}

/** Runs a mutation and refreshes everything cached for the store (counts, lists and details all move together). */
export function useCatalogMutation<I, O>(storeId: string, fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: catalogKeys.all(storeId) }),
  });
}
