import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, getAccessToken, refreshSession, request, requestBlob } from "./client";
import type { PageOf } from "./stores";
import type { ApiSession } from "./auth";

/**
 * Phase 4 admin endpoints (BACKEND-API.md K-00..K-11, S-01..S-06, R-01..R-06, R-10..R-14, R-20/R-21).
 * Money arrives as JSON numbers in the store currency; instants are ISO-8601.
 */

export type RangeKey = "7d" | "30d" | "90d";

// ---------------------------------------------------------------- K: dashboard

export interface Kpis {
  revenue: number;
  orders: number;
  aov: number;
  visitors: number;
  conversion: number;
}
export interface Deltas {
  revenue: number | null;
  orders: number | null;
  aov: number | null;
  visitors: number | null;
  conversion: number | null;
}
export interface SeriesPoint {
  /** `yyyy-MM-dd`, a UTC day */
  date: string;
  revenue: number;
  orders: number;
}
export interface Dashboard {
  overview: {
    range: string;
    from: string;
    to: string;
    kpis: Kpis;
    prev: Kpis;
    deltas: Deltas;
    visitorsSimulated: boolean;
    currency: string;
  };
  series: SeriesPoint[];
  topProducts: {
    productId: string;
    title: string;
    image: string | null;
    units: number;
    revenue: number;
  }[];
  lowStock: { id: string; title: string; sku: string; stock: number; image: string | null }[];
  pending: {
    id: string;
    number: string;
    customerName: string;
    total: number;
    currency: string;
    placedAt: string;
  }[];
}
export interface CategorySales {
  categoryId: string;
  revenue: number;
  units: number;
}

export const adminKeys = {
  dashboard: (storeId: string, range: string) => ["admin", storeId, "dashboard", range] as const,
  categorySales: (storeId: string, range: string) =>
    ["admin", storeId, "category-sales", range] as const,
  notifications: (storeId: string) => ["admin", storeId, "notifications"] as const,
  search: (storeId: string, q: string) => ["admin", storeId, "search", q] as const,
  settings: (storeId: string) => ["admin", storeId, "settings"] as const,
  pages: (storeId: string) => ["admin", storeId, "pages"] as const,
  team: (storeId: string) => ["admin", storeId, "team"] as const,
  security: (storeId: string) => ["admin", storeId, "security"] as const,
  audit: (storeId: string, q: string) => ["admin", storeId, "audit", q] as const,
};

const base = (storeId: string) => `/stores/${encodeURIComponent(storeId)}`;

export const dashboardApi = {
  get: (storeId: string, range: RangeKey) =>
    request<Dashboard>(`${base(storeId)}/dashboard?range=${range}`),
  categorySales: (storeId: string, range: RangeKey) =>
    request<CategorySales[]>(`${base(storeId)}/analytics/sales-by-category?range=${range}`),
  /** K-11, MANAGER and above. */
  exportCsv: (storeId: string, report: "orders" | "products" | "customers", range: RangeKey) =>
    requestBlob(`${base(storeId)}/analytics/export?report=${report}&range=${range}`),
};

export function useDashboard(storeId: string, range: RangeKey) {
  return useQuery({
    queryKey: adminKeys.dashboard(storeId, range),
    queryFn: () => dashboardApi.get(storeId, range),
    enabled: apiEnabled(),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
}

export function useCategorySales(storeId: string, range: RangeKey) {
  return useQuery({
    queryKey: adminKeys.categorySales(storeId, range),
    queryFn: () => dashboardApi.categorySales(storeId, range),
    enabled: apiEnabled(),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
}

/** A `yyyy-MM-dd` UTC day as a short label (`05 Nov`), independent of the browser time zone. */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
}

// ---------------------------------------------------------------- S-01..S-04: notifications

export interface ApiNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  /** In-app path relative to the dashboard, e.g. `orders/<id>`. */
  link: string | null;
  read: boolean;
  createdAt: string;
}
export interface NotificationList {
  items: ApiNotification[];
  unread: number;
}

export const notificationApi = {
  list: (storeId: string, unreadOnly = false) =>
    request<NotificationList>(
      `${base(storeId)}/notifications?limit=20${unreadOnly ? "&unread=true" : ""}`,
    ),
  read: (storeId: string, id: string) =>
    request(`${base(storeId)}/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),
  readAll: (storeId: string) =>
    request(`${base(storeId)}/notifications/read-all`, { method: "POST" }),
};

export function useNotifications(storeId: string) {
  return useQuery({
    queryKey: adminKeys.notifications(storeId),
    queryFn: () => notificationApi.list(storeId),
    enabled: apiEnabled(),
    staleTime: 30_000,
  });
}

export function useNotificationActions(storeId: string) {
  const client = useQueryClient();
  const done = () => client.invalidateQueries({ queryKey: adminKeys.notifications(storeId) });
  const read = useMutation({
    mutationFn: (id: string) => notificationApi.read(storeId, id),
    onSuccess: done,
  });
  const readAll = useMutation({
    mutationFn: () => notificationApi.readAll(storeId),
    onSuccess: done,
  });
  return { read, readAll };
}

/**
 * S-04. `EventSource` cannot send an Authorization header, so the stream is read with `fetch`. Reconnects with a
 * growing delay, refreshes the token on 401, and calls `onEvent` for every notification event (the SSE event name is the notification type). Returns whether
 * the stream is currently connected.
 */
export function useNotificationStream(
  storeId: string,
  enabled: boolean,
  onEvent: (n: ApiNotification) => void,
): boolean {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    if (!enabled || !apiEnabled()) return;
    const ctrl = new AbortController();
    let delay = 1000;
    const baseUrl = (import.meta.env["VITE_API_BASE_URL"] as string).replace(/\/$/, "");
    const run = async () => {
      while (!ctrl.signal.aborted) {
        try {
          const res = await fetch(`${baseUrl}/api/v1${base(storeId)}/notifications/stream`, {
            credentials: "omit",
            headers: {
              Accept: "text/event-stream",
              Authorization: `Bearer ${getAccessToken() ?? ""}`,
            },
            signal: ctrl.signal,
          });
          if (res.status === 401) {
            await refreshSession();
          } else if (res.ok && res.body) {
            setConnected(true);
            delay = 1000;
            const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = "";
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += value;
              let at: number;
              while ((at = buffer.indexOf("\n\n")) >= 0) {
                const frame = buffer.slice(0, at);
                buffer = buffer.slice(at + 2);
                const name = /^event:\s*(.+)$/m.exec(frame)?.[1]?.trim();
                const data = /^data:\s*(.+)$/m.exec(frame)?.[1];
                if (name && name !== "ready" && data) {
                  try {
                    handler.current(JSON.parse(data) as ApiNotification);
                  } catch {
                    /* a malformed frame is skipped */
                  }
                }
              }
            }
          }
        } catch {
          if (ctrl.signal.aborted) return;
        }
        setConnected(false);
        if (ctrl.signal.aborted) return;
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * 2, 30_000);
      }
    };
    void run();
    return () => {
      ctrl.abort();
      setConnected(false);
    };
  }, [storeId, enabled]);
  return connected;
}

// ---------------------------------------------------------------- S-05: search

export interface SearchResults {
  orders: { id: string; number: string; customerName: string; total: number; status: string }[];
  products: { id: string; title: string; sku: string; price: number; image: string | null }[];
  customers: { id: string; name: string; email: string }[];
  pages: { id: string; title: string }[];
  actions: { label: string; path: string; keywords: string }[];
}

export const searchApi = {
  run: (storeId: string, q: string, signal?: AbortSignal) =>
    request<SearchResults>(`${base(storeId)}/search?q=${encodeURIComponent(q)}&limit=5`, {
      ...(signal ? { signal } : {}),
    }),
};

/** Debounces a fast-changing value (the palette input). */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useSearch(storeId: string, q: string) {
  return useQuery({
    queryKey: adminKeys.search(storeId, q),
    queryFn: ({ signal }) => searchApi.run(storeId, q, signal),
    enabled: apiEnabled() && q.trim().length >= 1,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
}

// ---------------------------------------------------------------- R-01..R-06: settings

export interface ApiSettings {
  settings: {
    taxRate: number;
    shippingFlatRate: number;
    freeShippingOver: number;
    pickupEnabled: boolean;
    paymentMethods: string[];
    pages: string[];
    footerText: string | null;
    socials: Record<string, string>;
    notificationEmail: string | null;
    checkoutStyle: "one-page" | "three-step";
    legal: Record<string, string>;
    twoFactorRequired: boolean;
    pageTitles: Record<string, string>;
  };
  identity: {
    name: string;
    slogan: string;
    email: string;
    phone: string;
    country: string;
    currency: string;
    language: string;
  };
}
export interface ApiPage {
  id: string;
  name: string;
  title: string;
  visible: boolean;
  content: string;
}
export interface CommercePatch {
  taxRate?: number;
  shippingFlatRate?: number;
  freeShippingOver?: number;
  pickupEnabled?: boolean;
  checkoutStyle?: "one-page" | "three-step";
  paymentMethods?: string[];
}
export interface GeneralPatch {
  notificationEmail?: string;
  footerText?: string;
  socials?: Record<string, string>;
}

export const settingsApi = {
  get: (storeId: string) => request<ApiSettings>(`${base(storeId)}/settings`),
  general: (storeId: string, body: GeneralPatch) =>
    request<ApiSettings>(`${base(storeId)}/settings/general`, { method: "PATCH", body }),
  commerce: (storeId: string, body: CommercePatch) =>
    request<ApiSettings>(`${base(storeId)}/settings/commerce`, { method: "PATCH", body }),
  pages: (storeId: string) => request<ApiPage[]>(`${base(storeId)}/settings/pages`),
  savePage: (
    storeId: string,
    id: string,
    body: { title?: string; content?: string; visible?: boolean },
  ) =>
    request<ApiPage>(`${base(storeId)}/settings/pages/${encodeURIComponent(id)}`, {
      method: "PUT",
      body,
    }),
  order: (storeId: string, pages: string[]) =>
    request<ApiPage[]>(`${base(storeId)}/settings/pages`, { method: "PUT", body: { pages } }),
  /** F-04: identity (name, slogan, description, contact). */
  identity: (storeId: string, body: Record<string, unknown>) =>
    request(`${base(storeId)}`, { method: "PATCH", body }),
};

export function useSettings(storeId: string) {
  return useQuery({
    queryKey: adminKeys.settings(storeId),
    queryFn: () => settingsApi.get(storeId),
    enabled: apiEnabled(),
  });
}

export function useStaticPages(storeId: string) {
  return useQuery({
    queryKey: adminKeys.pages(storeId),
    queryFn: () => settingsApi.pages(storeId),
    enabled: apiEnabled(),
  });
}

/** A mutation that refreshes the settings, the page list and every storefront-config cache afterwards. */
export function useSettingsMutation<I, O>(storeId: string, fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin", storeId, "settings"] });
      void client.invalidateQueries({ queryKey: ["admin", storeId, "pages"] });
      void client.invalidateQueries({ queryKey: ["stores"] });
      void client.invalidateQueries({ queryKey: ["public"] });
    },
  });
}

// ---------------------------------------------------------------- R-10..R-14, R-20/R-21: team + security

export type Role = "OWNER" | "MANAGER" | "SUPPORT";
export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "active" | "invited";
  lastActiveAt: string | null;
  expiresAt: string | null;
}
export interface SecurityView {
  twoFactorRequired: boolean;
  ownerTwoFactorEnabled: boolean;
  sessions: ApiSession[];
}
export interface AccountInvitation {
  id: string;
  storeId: string;
  storeName: string;
  role: Role;
  expiresAt: string;
}

export const teamApi = {
  list: (storeId: string) => request<TeamMember[]>(`${base(storeId)}/team`),
  invite: (storeId: string, email: string, role: Exclude<Role, "OWNER">) =>
    request<TeamMember>(`${base(storeId)}/team/invitations`, { body: { email, role } }),
  setRole: (storeId: string, id: string, role: Role) =>
    request<TeamMember>(`${base(storeId)}/team/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { role },
    }),
  remove: (storeId: string, id: string) =>
    request(`${base(storeId)}/team/${encodeURIComponent(id)}`, { method: "DELETE" }),
  resend: (storeId: string, id: string) =>
    request(`${base(storeId)}/team/${encodeURIComponent(id)}/resend-invitation`, {
      method: "POST",
    }),
  security: (storeId: string) => request<SecurityView>(`${base(storeId)}/security`),
  requireTwoFactor: (storeId: string, required: boolean) =>
    request<SecurityView>(`${base(storeId)}/security/two-factor-required`, {
      method: "PATCH",
      body: { required },
    }),
  /** B-04 / B-05: the signed-in user's own invitations. */
  invitations: () => request<AccountInvitation[]>("/account/invitations"),
  accept: (token: string) =>
    request(`/account/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" }),
  decline: (token: string) =>
    request(`/account/invitations/${encodeURIComponent(token)}/decline`, { method: "POST" }),
};

export function useTeam(storeId: string, enabled = true) {
  return useQuery({
    queryKey: adminKeys.team(storeId),
    queryFn: () => teamApi.list(storeId),
    enabled: apiEnabled() && enabled,
  });
}

export function useAccountInvitations() {
  return useQuery({
    queryKey: ["account", "invitations"] as const,
    queryFn: () => teamApi.invitations(),
    enabled: apiEnabled(),
    staleTime: 15_000,
  });
}

export function useSecurity(storeId: string, enabled = true) {
  return useQuery({
    queryKey: adminKeys.security(storeId),
    queryFn: () => teamApi.security(storeId),
    enabled: apiEnabled() && enabled,
  });
}

export function useTeamMutation<I, O>(storeId: string, fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: adminKeys.team(storeId) });
      void client.invalidateQueries({ queryKey: adminKeys.security(storeId) });
    },
  });
}

// ---------------------------------------------------------------- S-06: audit log

export interface AuditEntry {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  targetId: string | null;
  ip: string | null;
  at: string;
}

export function useAuditLog(storeId: string, enabled: boolean, page = 1) {
  const q = `page=${page}&pageSize=10`;
  return useQuery({
    queryKey: adminKeys.audit(storeId, q),
    queryFn: () => request<PageOf<AuditEntry>>(`${base(storeId)}/audit-log?${q}`),
    enabled: apiEnabled() && enabled,
  });
}
