import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiEnabled, newIdempotencyKey, request, toEpochMs } from "./client";
import { buildStore, createDefaultSettings, type WizardData } from "@/lib/data/defaults";
import { hashPassword } from "@/lib/auth/password";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/seed/demo";
import { useStudioStore } from "@/store/useStudioStore";
import type { DesignConfig, Store, StoreSettings } from "@/types/store";

/** `/api/v1/stores` and `/api/v1/domains` (BACKEND-API.md F-01..F-10, H-01). */
export interface PageOf<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiStore {
  id: string;
  slug: string;
  status: "provisioning" | "live" | "suspended" | "deleted";
  identity: Omit<Store["identity"], "logoDataUrl"> & { logoDataUrl?: string | null };
  domain: {
    name: string;
    mode: Store["domain"]["mode"];
    registrar?: string | null;
    dnsStatus: Store["domain"]["dnsStatus"];
    sslStatus: Store["domain"]["sslStatus"];
  };
  design: DesignConfig;
  settings?: Partial<StoreSettings> | null;
  counts: { products: number; orders: number };
  uniquenessScore: number | null;
  role: "OWNER" | "MANAGER" | "SUPPORT";
  createdAt: string | null;
  updatedAt: string | null;
  version: number;
}

export interface CreatedStore {
  store: { id: string; slug: string; status: string };
  jobId: string | null;
}

export interface DomainCheck {
  valid: boolean;
  code: string | null;
  message: string;
  domain: string | null;
  available: boolean | null;
  dnsRecords: { type: string; host: string; value: string }[];
}

export const storeKeys = {
  all: ["stores"] as const,
  list: ["stores", "list"] as const,
  one: (id: string) => ["stores", "one", id] as const,
};

/** The F-01 body, including the admin sign-in block (phase 5). */
export function toCreateRequest(
  data: WizardData,
  passwordMode: "generate" | "own" = "generate",
): Record<string, unknown> {
  const s = data.settings;
  return {
    // the sign-in of the new store's admin: "generate" lets the server make a temporary password (shown once)
    admin: {
      email: data.admin.email,
      fullName: data.admin.fullName,
      passwordMode,
      ...(passwordMode === "own" ? { password: data.admin.password } : {}),
    },
    identity: { ...data.identity, logoDataUrl: data.identity.logoDataUrl || null },
    domain: {
      name: data.domain.name,
      mode: data.domain.mode,
      ...(data.domain.registrar ? { registrar: data.domain.registrar } : {}),
    },
    design: data.design,
    settings: {
      taxRate: s.taxRate,
      shippingFlatRate: s.shippingFlatRate,
      freeShippingOver: s.freeShippingOver,
      pickupEnabled: s.pickupEnabled,
      paymentMethods: s.paymentMethods,
      pages: s.pages,
      footerText: s.footerText,
      socials: s.socials,
      notificationEmail: s.notificationEmail,
      checkoutStyle: s.checkoutStyle,
      legal: s.legal,
      twoFactorRequired: s.twoFactor,
      discounts: s.discounts.map((d) => ({
        code: d.code,
        type: d.type,
        value: d.value,
        minimum: d.minimum,
        expiresAt: d.expiresAt,
        usageLimit: d.usageLimit,
        active: d.active,
      })),
    },
    productCount: data.productCount,
  };
}

const nearestCount = (n: number): WizardData["productCount"] =>
  n <= 0 ? 0 : n <= 8 ? 8 : n <= 16 ? 16 : 24;

/**
 * Turns an API store into the rich local `Store` the storefront, admin and provisioning screens still render.
 * Identity, domain, design and counts come from the server; the catalog is regenerated locally from the same
 * seed until phase 3 serves it (docs/phases/status.md).
 */
export function storeFromApi(view: ApiStore, passwordHash = ""): Store {
  const draft: WizardData = {
    identity: { ...view.identity, logoDataUrl: view.identity.logoDataUrl ?? null },
    domain: {
      name: view.domain.name,
      mode: view.domain.mode,
      ...(view.domain.registrar ? { registrar: view.domain.registrar } : {}),
      dnsStatus: view.domain.dnsStatus,
      sslStatus: view.domain.sslStatus,
    },
    design: view.design,
    admin: { email: view.identity.email, fullName: "", password: "" },
    settings: {
      ...createDefaultSettings(view.identity.email),
      ...(view.settings ?? {}),
    } as StoreSettings,
    productCount: nearestCount(view.counts.products),
  };
  const built = buildStore(
    draft,
    view.id,
    passwordHash,
    view.status === "live" ? "live" : "provisioning",
  );
  return {
    ...built,
    createdAt: toEpochMs(view.createdAt) ?? built.createdAt,
    domain: { ...built.domain, dnsStatus: view.domain.dnsStatus, sslStatus: view.domain.sslStatus },
  };
}

export const storeApi = {
  /** F-02. */
  list: () => request<PageOf<ApiStore>>("/stores?pageSize=100&sort=-createdAt"),
  /** F-03. */
  get: (id: string) => request<ApiStore>(`/stores/${encodeURIComponent(id)}`),
  /** F-01. Reuse the same key to retry the same attempt. */
  create: (
    data: WizardData,
    idempotencyKey: string,
    passwordMode: "generate" | "own" = "generate",
  ) =>
    request<CreatedStore>("/stores", {
      body: toCreateRequest(data, passwordMode),
      idempotencyKey,
    }),
  /** F-07. */
  remove: (id: string, confirmName: string, password: string) =>
    request(`/stores/${encodeURIComponent(id)}`, {
      method: "DELETE",
      body: { confirmName, password },
    }),
  /** H-01. */
  validateDomain: (domain: string) =>
    request<DomainCheck>("/domains/validate", { body: { domain } }),
};

export function useApiStores() {
  return useQuery({
    queryKey: storeKeys.list,
    queryFn: async () => (await storeApi.list()).items,
    enabled: apiEnabled(),
    staleTime: 15_000,
  });
}

export function useCreateStore() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { data: WizardData; key: string; passwordMode?: "generate" | "own" }) =>
      storeApi.create(input.data, input.key, input.passwordMode),
    onSuccess: () => client.invalidateQueries({ queryKey: storeKeys.all }),
  });
}

export function useDeleteStore() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; confirmName: string; password: string }) =>
      storeApi.remove(input.id, input.confirmName, input.password),
    onSuccess: () => client.invalidateQueries({ queryKey: storeKeys.all }),
  });
}

/**
 * API mode: makes sure the local cache holds this store (fetching F-03 when it does not) so the storefront,
 * admin and provisioning screens can render it. Resolves `false` when the API says it does not exist (404).
 */
export async function ensureLocalStore(id: string): Promise<boolean> {
  const cached = useStudioStore.getState().stores.some((s) => s.id === id);
  if (cached || !apiEnabled()) return cached;
  try {
    const view = await storeApi.get(id);
    // Stopgap until phase 5 gives each store a real admin login: the demo credentials open the local admin.
    const store = storeFromApi(view, await hashPassword(DEMO_PASSWORD));
    useStudioStore.getState().createStore({
      ...store,
      admin: { ...store.admin, email: DEMO_EMAIL, initialPasswordPlain: "" },
    });
    return true;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 403)) return false;
    throw err;
  }
}

export { newIdempotencyKey };
