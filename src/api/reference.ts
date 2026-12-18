import { useQuery } from "@tanstack/react-query";
import { apiEnabled, request } from "./client";
import type { BusinessType } from "@/types/store";
import { businessTypes as localBusinessTypes } from "@/lib/data/catalogs";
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
