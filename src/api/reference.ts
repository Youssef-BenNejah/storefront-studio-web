import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiEnabled, request } from "./client";
import type { BusinessType } from "@/types/store";
import { businessTypes as localBusinessTypes } from "@/lib/data/catalogs";
import { ENABLED_PAYMENT_METHODS } from "@/lib/data/payments";
import { palettes as localPalettes, type Palette } from "@/lib/design/palettes";
import { fontPairs as localFontPairs, type FontPair } from "@/lib/design/fonts";

/**
 * `GET /api/v1/reference/*` (BACKEND-API.md section C). Public, immutable for an hour and ETag-validated, so the
 * browser's HTTP cache does the heavy lifting; React Query only avoids asking twice per session.
 *
 * Offline rule: when `VITE_API_BASE_URL` is unset the hooks never touch the network and return the local
 * constants. In API mode the local constants are used only as placeholder while the request is in flight.
 */
const ONE_HOUR = 60 * 60 * 1000;

export interface BusinessTypeRef {
  id: BusinessType;
  label: Record<"en" | "fr" | "ar", string>;
}

export const referenceKeys = {
  palettes: ["reference", "palettes"] as const,
  fontPairs: ["reference", "font-pairs"] as const,
  businessTypes: ["reference", "business-types"] as const,
};

export const referenceApi = {
  palettes: () => request<unknown>("/reference/palettes", { auth: false }),
  fontPairs: () => request<unknown>("/reference/font-pairs", { auth: false }),
  businessTypes: () => request<unknown>("/reference/business-types", { auth: false }),
};

/** Keeps only well-formed rows, so one bad record cannot blank a picker. */
export function mapPalettes(rows: unknown): Palette[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(
    (r): r is Palette =>
      Boolean(r) &&
      typeof r.id === "string" &&
      typeof r.name === "string" &&
      typeof r.mood === "string" &&
      Boolean(r.tokens) &&
      typeof r.tokens.primary === "string",
  );
}

export function mapFontPairs(rows: unknown): FontPair[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(
    (r): r is FontPair =>
      Boolean(r) &&
      typeof r.id === "string" &&
      typeof r.heading === "string" &&
      typeof r.body === "string",
  );
}

/** C-02. Local palettes when offline, the server list otherwise (local while loading). */
export function usePalettes(): Palette[] {
  const query = useQuery({
    queryKey: referenceKeys.palettes,
    queryFn: async () => mapPalettes(await referenceApi.palettes()),
    enabled: apiEnabled(),
    staleTime: ONE_HOUR,
  });
  return query.data && query.data.length > 0 ? query.data : localPalettes;
}

/** C-03. */
export function useFontPairs(): FontPair[] {
  const query = useQuery({
    queryKey: referenceKeys.fontPairs,
    queryFn: async () => mapFontPairs(await referenceApi.fontPairs()),
    enabled: apiEnabled(),
    staleTime: ONE_HOUR,
  });
  return query.data && query.data.length > 0 ? query.data : localFontPairs;
}

export function mapBusinessTypes(rows: unknown): BusinessTypeRef[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => Boolean(r) && typeof r.id === "string" && typeof r.label?.en === "string")
    .map((r) => ({ id: r.id as BusinessType, label: r.label as BusinessTypeRef["label"] }));
}

/** C-01. */
export function useBusinessTypes(): BusinessTypeRef[] {
  const query = useQuery({
    queryKey: referenceKeys.businessTypes,
    queryFn: async () => mapBusinessTypes(await referenceApi.businessTypes()),
    enabled: apiEnabled(),
    staleTime: ONE_HOUR,
  });
  return query.data && query.data.length > 0 ? query.data : localBusinessTypes;
}

/* ---------- countries, currencies, registrars, payment methods (C-04..C-07) ---------- */
import {
  countries as localCountries,
  currencies as localCurrencies,
  registrars as localRegistrars,
} from "@/lib/data/countries";
import type { Currency } from "@/types/store";

type CountryRow = (typeof localCountries)[number];
type RegistrarRow = (typeof localRegistrars)[number];
export interface PaymentMethodRef {
  id: string;
  label: string;
  online: boolean;
}

export const referenceExtraKeys = {
  countries: ["reference", "countries"] as const,
  currencies: ["reference", "currencies"] as const,
  registrars: ["reference", "registrars"] as const,
  paymentMethods: ["reference", "payment-methods"] as const,
};

const asRows = (rows: unknown): Record<string, unknown>[] =>
  Array.isArray(rows) ? rows.filter((r): r is Record<string, unknown> => Boolean(r)) : [];

export function mapCountries(rows: unknown): CountryRow[] {
  return asRows(rows)
    .filter((r) => typeof r["name"] === "string" && typeof r["defaultCurrency"] === "string")
    .map((r) => ({
      name: r["name"] as string,
      flag: typeof r["flag"] === "string" ? r["flag"] : "",
      currency: r["defaultCurrency"] as Currency,
    }));
}
export function mapCurrencies(rows: unknown): Currency[] {
  return asRows(rows)
    .map((r) => r["code"])
    .filter((c): c is Currency => typeof c === "string");
}
export function mapRegistrars(rows: unknown): RegistrarRow[] {
  return asRows(rows)
    .filter((r) => typeof r["id"] === "string")
    .map((r) => ({ id: r["id"] as string, auto: r["autoConnect"] === true }));
}

function useList<T>(
  key: readonly string[],
  path: string,
  map: (rows: unknown) => T[],
  local: T[],
): T[] {
  const q = useQuery({
    queryKey: key,
    queryFn: async () => map(await request<unknown>(path, { auth: false })),
    enabled: apiEnabled(),
    staleTime: ONE_HOUR,
  });
  return q.data && q.data.length > 0 ? q.data : local;
}

export const useCountries = () =>
  useList(referenceExtraKeys.countries, "/reference/countries", mapCountries, localCountries);
export const useCurrencies = () =>
  useList(referenceExtraKeys.currencies, "/reference/currencies", mapCurrencies, localCurrencies);
export const useRegistrars = () =>
  useList(referenceExtraKeys.registrars, "/reference/registrars", mapRegistrars, localRegistrars);
const localPaymentMethods: PaymentMethodRef[] = ENABLED_PAYMENT_METHODS.map((id) => ({
  id,
  label: id,
  online: false,
}));
/** Only the methods a store can use today; the server lists the others with `enabled: false`. */
export const mapPaymentMethods = (rows: unknown): PaymentMethodRef[] =>
  asRows(rows)
    .filter((r) => typeof r["id"] === "string" && r["enabled"] !== false)
    .map((r) => ({
      id: r["id"] as string,
      label: typeof r["label"] === "string" ? r["label"] : (r["id"] as string),
      online: r["online"] === true,
    }));
export function usePaymentMethods(): PaymentMethodRef[] {
  return useList(
    referenceExtraKeys.paymentMethods,
    "/reference/payment-methods",
    mapPaymentMethods,
    localPaymentMethods,
  );
}

/* ---------- DNS records an owner adds ---------- */
import { dnsRecords } from "@/lib/domain/validators";

export interface DnsSetup {
  /** False until the platform's server address (SERVER_IP) is set: the values are placeholders. */
  configured: boolean;
  records: { type: string; host: string; value: string }[];
}
const localDnsSetup: DnsSetup = { configured: false, records: dnsRecords };
export function useDnsSetup(): DnsSetup {
  const q = useQuery({
    queryKey: ["reference", "dns-records"] as const,
    queryFn: () => request<DnsSetup>("/domains/dns-records"),
    enabled: apiEnabled(),
    staleTime: ONE_HOUR,
  });
  return q.data ?? localDnsSetup;
}

/* ---------- catalog seed (C-12) ---------- */
import type { ArtDescriptor, Category, Language, Product } from "@/types/store";

export interface CatalogSeed {
  categories: Category[];
  products: Product[];
}

type Colors = [string, string, string];

/** The server paints its seed with default colours; the preview wants the draft's palette. */
export function recolorSeed(rows: unknown, colors: Colors): CatalogSeed {
  const raw = (rows ?? {}) as { categories?: Category[]; products?: Product[] };
  const paint = (a: ArtDescriptor): ArtDescriptor => (a.src ? a : { ...a, colors });
  return {
    categories: (raw.categories ?? []).map((c) => ({ ...c, art: paint(c.art) })),
    products: (raw.products ?? []).map((p) => ({ ...p, images: p.images.map(paint) })),
  };
}

/**
 * C-12. API mode only: the starting products of a store, from the server (cached for an hour). `undefined` while
 * loading; offline mode builds the catalog locally and never calls this.
 */
export function useCatalogSeed(
  type: BusinessType,
  language: Language,
  seed: number,
  count: 0 | 8 | 16 | 24,
  colors: Colors,
): CatalogSeed | undefined {
  const query = useQuery({
    queryKey: ["reference", "catalog-seed", type, language, seed, count] as const,
    queryFn: () =>
      request<unknown>(
        `/reference/catalog-seed?type=${type}&language=${language}&seed=${seed}&count=${count}`,
        { auth: false },
      ),
    enabled: apiEnabled(),
    staleTime: ONE_HOUR,
  });
  const key = colors.join("|");
  return useMemo(
    () => (query.data ? recolorSeed(query.data, key.split("|") as Colors) : undefined),
    [query.data, key],
  );
}
