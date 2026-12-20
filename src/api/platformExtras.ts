/**
 * The 16 spec endpoints that were missing from the backend until now (BACKEND-API.md):
 * F-06/08/11/12 stores, J-02/03/05 presigned media, Q-10/11 design, E-04/06 design helpers,
 * T-04/06/32 storefront, R-22 password, D-04 wizard draft history. API mode only.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBaseUrl, apiEnabled, request, requestBlob } from "./client";
import type { DesignConfig } from "@/types/store";
import type { MediaItem } from "./extras";

const s = (id: string) => `/stores/${encodeURIComponent(id)}`;
const pub = (key: string) => `/public/stores/${encodeURIComponent(key)}`;
const on = () => apiEnabled();

// ---------------------------------------------------------------- shapes

export interface DomainInput {
  name: string;
  mode: string;
  registrar?: string;
}
export type DuplicateResult =
  | { mode: "design"; draftSaved: true; step: number }
  | { mode: "store"; storeId: string; productsCopied?: number; categoriesCopied?: number };
export interface DeletedStore {
  id: string;
  name: string;
  domain: string | null;
  deletedAt: string | null;
  purgeAt: string | null;
}
export interface CompareResult {
  stores: { storeId: string; name: string; design: DesignConfig }[];
  factors: unknown[];
  difference: number;
  similarity: number;
}
export interface Presigned {
  assetId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
}
export interface DerivedPalette {
  color: string;
  source: "color" | "logo";
  palette: DesignConfig["palette"];
  dark: boolean;
}
export interface SimilarPair {
  a: string;
  b: string;
  similarity: number;
  difference: number;
}
export interface DraftHistoryEntry {
  id: string;
  savedAt: string;
  step: number;
  name: string;
}
export interface PublicOrderLookup {
  number: string;
  status: string;
  [key: string]: unknown;
}
export interface WebManifest {
  name: string;
  short_name: string;
  theme_color: string;
  background_color: string;
  display: string;
  icons?: { src: string; sizes: string }[];
}

/** The signed upload URL points at the server's own base URL; use the one this app is configured with. */
export function localUploadUrl(uploadUrl: string): string {
  const i = uploadUrl.indexOf("/api/");
  const base = apiBaseUrl() ?? "";
  return i < 0 ? uploadUrl : `${base}${uploadUrl.slice(i)}`;
}

/** Files above this size go through J-02/J-03 (a raw PUT) instead of the multipart POST. */
export const PRESIGN_THRESHOLD = 1_000_000;

// ---------------------------------------------------------------- calls

export const platformApi = {
  /** F-06 */
  duplicate: (
    id: string,
    input: { mode: "design" | "store"; name?: string; domain?: DomainInput },
  ) => request<DuplicateResult>(`${s(id)}/duplicate`, { body: input }),
  /** F-08 (and the list that makes it reachable after a reload) */
  deleted: () => request<DeletedStore[]>("/stores/deleted"),
  restore: (id: string) =>
    request<{ id: string; status: string }>(`${s(id)}/restore`, { body: {} }),
  /** F-11 */
  compare: (storeIds: [string, string]) =>
    request<CompareResult>("/stores/compare", { body: { storeIds } }),
  /** F-12: a PNG. */
  thumbnail: (id: string) => requestBlob(`${s(id)}/thumbnail`),

  /** J-02 */
  presign: (input: {
    storeId: string;
    filename: string;
    mime: string;
    bytes: number;
    kind: string;
  }) => request<Presigned>("/media/presign", { body: input }),
  /** The signed PUT: no bearer token, the URL is the credential. */
  async putUpload(p: Presigned, file: Blob): Promise<void> {
    const res = await fetch(localUploadUrl(p.uploadUrl), {
      method: "PUT",
      headers: p.headers,
      body: file,
    });
    if (!res.ok) throw new Error(`Upload failed (${res.status})`);
  },
  /** J-03 */
  confirm: (assetId: string, storeId: string, alt?: string) =>
    request<MediaItem>(`/media/${encodeURIComponent(assetId)}/confirm`, { body: { storeId, alt } }),
  /** J-05 */
  mediaOne: (assetId: string) =>
    request<MediaItem>(`/media/${encodeURIComponent(assetId)}`, { auth: false }),
  /** J-02 → PUT → J-03 in one go. */
  async uploadPresigned(
    storeId: string,
    file: File,
    kind: string,
    alt?: string,
  ): Promise<MediaItem> {
    const p = await platformApi.presign({
      storeId,
      filename: file.name,
      mime: file.type,
      bytes: file.size,
      kind,
    });
    await platformApi.putUpload(p, file);
    return platformApi.confirm(p.assetId, storeId, alt);
  },

  /** Q-10 */
  sections: (id: string, sections: DesignConfig["sections"]) =>
    request<{ version: number }>(`${s(id)}/design/sections`, { method: "PUT", body: sections }),
  /** Q-11 */
  themeMode: (id: string, darkMode: "light" | "dark" | "both") =>
    request<{ version: number }>(`${s(id)}/design/theme-mode`, {
      method: "PATCH",
      body: { darkMode },
    }),
  /** E-04 */
  derivePalette: (input: { color?: string; logoAssetId?: string; dark?: boolean }) =>
    request<DerivedPalette>("/design/derive-palette", { body: input }),
  /** E-06 */
  similar: (storeId: string) =>
    request<SimilarPair[]>(`/design/similar?storeId=${encodeURIComponent(storeId)}`),

  /** T-04 admin side */
  putStrings: (id: string, lang: string, strings: Record<string, string>) =>
    request<{ lang: string; strings: Record<string, string> }>(
      `${s(id)}/strings/${encodeURIComponent(lang)}`,
      { method: "PUT", body: strings },
    ),
  /** T-04 */
  strings: (key: string, lang: string) =>
    request<{ lang: string; strings: Record<string, string> }>(
      `${pub(key)}/strings?lang=${encodeURIComponent(lang)}`,
      { auth: false },
    ),
  /** T-06 */
  manifest: async (key: string): Promise<WebManifest> => {
    const base = apiBaseUrl() ?? "";
    const res = await fetch(`${base}/api/v1${pub(key)}/manifest.webmanifest`);
    if (!res.ok) throw new Error(`Manifest failed (${res.status})`);
    return (await res.json()) as WebManifest;
  },
  manifestUrl: (key: string) => `${apiBaseUrl() ?? ""}/api/v1${pub(key)}/manifest.webmanifest`,
  /** T-32 */
  orderByToken: (key: string, token: string) =>
    request<PublicOrderLookup>(`${pub(key)}/orders/lookup?token=${encodeURIComponent(token)}`, {
      auth: false,
    }),

  /** R-22 */
  changePassword: (storeId: string, currentPassword: string, newPassword: string) =>
    request(`${s(storeId)}/security/change-password`, {
      body: { currentPassword, newPassword },
    }),

  /** D-04 */
  draftHistory: () => request<DraftHistoryEntry[]>("/drafts/current/history"),
  draftRestore: (id: string) =>
    request<Record<string, unknown>>(`/drafts/current/history/${encodeURIComponent(id)}/restore`, {
      body: {},
    }),
};

// ---------------------------------------------------------------- hooks

export function useDeletedStores() {
  return useQuery({
    queryKey: ["stores", "deleted"],
    queryFn: platformApi.deleted,
    enabled: on(),
  });
}
export function useRestoreStore() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: platformApi.restore,
    onSuccess: () => client.invalidateQueries({ queryKey: ["stores"] }),
  });
}
export function useSimilarDesigns(storeId: string) {
  return useQuery({
    queryKey: ["design", "similar", storeId],
    queryFn: () => platformApi.similar(storeId),
    enabled: on() && !!storeId,
    staleTime: 60_000,
  });
}
export function useDraftHistory(enabled: boolean) {
  return useQuery({
    queryKey: ["drafts", "history"],
    queryFn: platformApi.draftHistory,
    enabled: on() && enabled,
  });
}
