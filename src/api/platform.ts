import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, setAccessToken } from "./client";
import type { PageOf } from "./stores";

/** The platform super-admin API (V-01..V-12). Only a platform `ADMIN` is served; everyone else gets 403. */
export interface AdminMetrics {
  users: number;
  stores: number;
  storesByStatus: Record<string, number>;
  gmv: number;
  orders: number;
  signupsPerDay: { date: string; count: number }[];
  [k: string]: unknown;
}
export interface AdminUser {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  enabled: boolean;
  locked: boolean;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  storeCount: number;
}
export interface AdminStore {
  id: string;
  name: string;
  slug: string;
  status: string;
  ownerEmail: string;
  domain: string | null;
  dnsStatus: string | null;
  sslStatus: string | null;
  revenue: number;
  orders: number;
  health: string;
  createdAt: string;
  suspendedAt: string | null;
}
export interface AuditRow {
  id: string;
  action: string;
  actorType?: string | null;
  targetType?: string | null;
  storeId?: string | null;
  at: string;
  actorId?: string | null;
  targetId?: string | null;
  [k: string]: unknown;
}

const k = ["platform"] as const;
export const useAdminMetrics = () =>
  useQuery({
    queryKey: [...k, "metrics"],
    queryFn: () => request<AdminMetrics>("/admin/metrics"),
    retry: false,
  });
export const useAdminUsers = (q: string) =>
  useQuery({
    queryKey: [...k, "users", q],
    queryFn: () =>
      request<PageOf<AdminUser>>(`/admin/users?pageSize=50&q=${encodeURIComponent(q)}`),
    retry: false,
  });
export const useAdminStores = (q: string) =>
  useQuery({
    queryKey: [...k, "stores", q],
    queryFn: () =>
      request<PageOf<AdminStore>>(`/admin/stores?pageSize=50&q=${encodeURIComponent(q)}`),
    retry: false,
  });
export const useAdminAudit = () =>
  useQuery({
    queryKey: [...k, "audit"],
    queryFn: () => request<PageOf<AuditRow>>("/admin/audit-log?pageSize=50"),
    retry: false,
  });
export const useFeatureFlags = () =>
  useQuery({
    queryKey: [...k, "flags"],
    queryFn: () => request<Record<string, boolean>>("/admin/feature-flags"),
    retry: false,
  });

export function useAdminActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: k });
  return {
    patchUser: useMutation({
      mutationFn: (v: {
        id: string;
        patch: Partial<{ enabled: boolean; locked: boolean; forcePasswordReset: boolean }>;
      }) => request(`/admin/users/${v.id}`, { method: "PATCH", body: v.patch }),
      onSuccess: done,
    }),
    suspend: useMutation({
      mutationFn: (v: { id: string; reason: string }) =>
        request(`/admin/stores/${v.id}/suspend`, { body: { reason: v.reason } }),
      onSuccess: done,
    }),
    unsuspend: useMutation({
      mutationFn: (id: string) => request(`/admin/stores/${id}/unsuspend`, { body: {} }),
      onSuccess: done,
    }),
    flag: useMutation({
      mutationFn: (v: { name: string; enabled: boolean }) =>
        request(`/admin/feature-flags/${v.name}`, {
          method: "PATCH",
          body: { enabled: v.enabled },
        }),
      onSuccess: done,
    }),
  };
}

export interface PlatformJob {
  id: string;
  storeId: string | null;
  type: string;
  state: string;
  attempts: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}
export interface PlatformDomain {
  storeId: string;
  domain: string;
  mode: string | null;
  registrar: string | null;
  dnsStatus: string | null;
  sslStatus: string | null;
  verifiedAt: string | null;
  sslIssuedAt: string | null;
}
export interface RefOverride {
  id: string;
  list: string;
  itemId: string;
  value: Record<string, unknown> | null;
  removed: boolean;
  changedAt: string;
}
export const REFERENCE_LISTS = ["palettes", "font-pairs", "business-types", "registrars"] as const;

export const useAdminJobs = (state: string) =>
  useQuery({
    queryKey: [...k, "jobs", state],
    queryFn: () =>
      request<PageOf<PlatformJob>>(`/admin/jobs?pageSize=50${state ? `&state=${state}` : ""}`),
    retry: false,
  });
export const useAdminDomains = (q: string) =>
  useQuery({
    queryKey: [...k, "domains", q],
    queryFn: () =>
      request<PageOf<PlatformDomain>>(`/admin/domains?pageSize=50&q=${encodeURIComponent(q)}`),
    retry: false,
  });
export const useOverrides = () =>
  useQuery({
    queryKey: [...k, "overrides"],
    queryFn: () => request<RefOverride[]>("/admin/reference-overrides"),
    retry: false,
  });

export function usePlatformMore() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: k });
  return {
    retryJob: useMutation({
      mutationFn: (id: string) => request(`/admin/jobs/${id}/retry`, { body: {} }),
      onSuccess: done,
    }),
    setOverride: useMutation({
      mutationFn: (v: {
        list: string;
        itemId: string;
        value?: Record<string, unknown>;
        removed?: boolean;
      }) =>
        request(`/admin/reference/${v.list}/${encodeURIComponent(v.itemId)}`, {
          method: "PUT",
          body: { value: v.value ?? null, removed: Boolean(v.removed) },
        }),
      onSuccess: done,
    }),
    clearOverride: useMutation({
      mutationFn: (v: { list: string; itemId: string }) =>
        request(`/admin/reference/${v.list}/${encodeURIComponent(v.itemId)}`, { method: "DELETE" }),
      onSuccess: done,
    }),
  };
}

// ---- impersonation (V-06): a 15-minute token for one store, held in memory like any access token
const IMP_KEY = "sf-impersonation";
export interface Impersonation {
  storeId: string;
  expiresAt: number;
}
export function currentImpersonation(): Impersonation | null {
  try {
    const raw = sessionStorage.getItem(IMP_KEY);
    const v = raw ? (JSON.parse(raw) as Impersonation) : null;
    return v && v.expiresAt > Date.now() ? v : null;
  } catch {
    return null;
  }
}
export async function startImpersonation(storeId: string): Promise<Impersonation> {
  const r = await request<{ accessToken: string; expiresAt: string }>(
    `/admin/stores/${storeId}/impersonate`,
    { body: {} },
  );
  const imp = { storeId, expiresAt: new Date(r.expiresAt).getTime() };
  setAccessToken(r.accessToken);
  sessionStorage.setItem(IMP_KEY, JSON.stringify(imp));
  return imp;
}
/** The token is only in memory: a reload brings back the admin's own session from the refresh cookie. */
export function stopImpersonation() {
  sessionStorage.removeItem(IMP_KEY);
  setAccessToken(null);
  window.location.assign("/admin-platform");
}
