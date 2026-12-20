import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, request, requestWithHeaders } from "./client";
import type { DesignConfig } from "@/types/store";

/** Q-01..Q-07, Q-09 and E-05/E-07 (BACKEND-API.md section Q): the draft/publish model of the Appearance editor. */
export interface PublishedDesign {
  version: number;
  config: DesignConfig;
  publishedAt: string | null;
  uniquenessScore: number | null;
}
export interface DraftDesign {
  version: number;
  config: DesignConfig;
  updatedAt: string | null;
  etag: string;
}
export interface DesignState {
  published: PublishedDesign;
  draft: DraftDesign | null;
}
export interface HistoryEntry {
  version: number;
  state: "published" | "archived" | "draft";
  publishedAt: string | null;
  publishedBy: string | null;
  note: string | null;
  uniquenessScore: number | null;
  thumbnail: string | null;
}
export interface PublishResult {
  version: number;
  uniquenessScore: number | null;
  publishedAt: string | null;
}
export interface PreviewToken {
  token: string;
  url: string;
  expiresAt: string;
}
export interface DesignCheck {
  valid: boolean;
  errors: { field: string; message: string }[];
  warnings?: string[];
}

const base = (storeId: string) => `/stores/${encodeURIComponent(storeId)}/design`;

export const designAdminApi = {
  /** Q-01 */
  get: (storeId: string) => request<DesignState>(base(storeId)),
  /** Q-02: resolves the new ETag; pass the previous one so a second tab cannot silently overwrite. */
  async saveDraft(storeId: string, design: DesignConfig, etag?: string): Promise<string | null> {
    const res = await requestWithHeaders(`${base(storeId)}/draft`, {
      method: "PUT",
      body: design,
      ...(etag ? { headers: { "If-Match": etag } } : {}),
    });
    return res.headers.get("ETag");
  },
  /** Q-03 */
  discard: (storeId: string) => request(`${base(storeId)}/draft`, { method: "DELETE" }),
  /** Q-04 */
  publish: (storeId: string, note?: string, force = false) =>
    request<PublishResult>(`${base(storeId)}/publish${force ? "?force=true" : ""}`, {
      body: note ? { note } : {},
    }),
  /** Q-05 */
  history: (storeId: string) => request<HistoryEntry[]>(`${base(storeId)}/history`),
  /** Q-06 */
  version: (storeId: string, version: number) =>
    request<{ version: number; state: string; config: DesignConfig }>(
      `${base(storeId)}/history/${version}`,
    ),
  /** Q-07: copies an old version into the draft; `publish` also puts it live. */
  restore: (storeId: string, version: number, publish = false) =>
    request<DesignState>(
      `${base(storeId)}/history/${version}/restore${publish ? "?publish=true" : ""}`,
      {
        body: {},
      },
    ),
  /** E-07: a one-hour link that shows the draft on the public storefront. */
  previewToken: (storeId: string) =>
    request<PreviewToken>("/design/preview-token", { body: { storeId } }),
  /** E-05 */
  validate: (design: DesignConfig) => request<DesignCheck>("/design/validate", { body: design }),
};

export const designKeys = {
  state: (storeId: string) => ["design-admin", storeId, "state"] as const,
  history: (storeId: string) => ["design-admin", storeId, "history"] as const,
};

export function useDesignState(storeId: string) {
  return useQuery({
    queryKey: designKeys.state(storeId),
    queryFn: () => designAdminApi.get(storeId),
    enabled: apiEnabled(),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useDesignHistory(storeId: string, enabled: boolean) {
  return useQuery({
    queryKey: designKeys.history(storeId),
    queryFn: () => designAdminApi.history(storeId),
    enabled: apiEnabled() && enabled,
    placeholderData: keepPreviousData,
  });
}

/** After a publish or restore, the shopper-facing config and My stores must refetch too. */
export function useDesignRefresh(storeId: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: ["design-admin", storeId] });
    void client.invalidateQueries({ queryKey: ["stores"] });
    void client.invalidateQueries({ queryKey: ["public"] });
  };
}

export function useDesignMutation<I, O>(storeId: string, fn: (input: I) => Promise<O>) {
  const refresh = useDesignRefresh(storeId);
  return useMutation({ mutationFn: fn, onSuccess: refresh });
}
