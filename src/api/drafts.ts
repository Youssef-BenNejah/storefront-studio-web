import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiEnabled, request } from "./client";
import { createDefaultDraft, type WizardData } from "@/lib/data/defaults";

/**
 * `/api/v1/drafts/current` (BACKEND-API.md D-01..D-03): one wizard draft per user.
 * The server never stores `admin.password`; the wizard generates a fresh one when it resumes.
 */
export interface ServerDraft extends Partial<Omit<WizardData, "admin">> {
  admin?: Partial<WizardData["admin"]>;
  step?: number;
}

export const draftKey = ["drafts", "current"] as const;

/** What goes over the wire: everything but the password. */
export function toDraftPayload(data: WizardData, step: number): Record<string, unknown> {
  const { password: _password, ...admin } = data.admin;
  return {
    identity: data.identity,
    domain: data.domain,
    design: data.design,
    admin,
    settings: data.settings,
    productCount: data.productCount,
    step,
  };
}

/**
 * Drafts saved before Tunisia became the default still carry the old sample contact details. When none of them was
 * edited, they follow the new defaults; anything the owner changed is kept.
 */
function withCurrentDefaults(
  identity: Partial<WizardData["identity"]>,
  base: WizardData["identity"],
): WizardData["identity"] {
  const untouched =
    identity.country === "France" &&
    identity.currency === "USD" &&
    identity.phone === "+33 1 84 80 20 20";
  const { country, currency, phone } = base;
  return { ...base, ...identity, ...(untouched ? { country, currency, phone } : {}) };
}

/** Rebuilds a complete `WizardData` from a (possibly partial) server draft. */
export function fromDraftPayload(draft: ServerDraft): { data: WizardData; step: number } {
  const type = draft.identity?.businessType ?? "perfume-beauty";
  const language = draft.identity?.language ?? "en";
  const base = createDefaultDraft(type, language);
  const step = Number.isInteger(draft.step) ? Math.max(0, Math.min(10, draft.step as number)) : 0;
  return {
    step,
    data: {
      ...base,
      ...(draft.identity ? { identity: withCurrentDefaults(draft.identity, base.identity) } : {}),
      ...(draft.domain ? { domain: { ...base.domain, ...draft.domain } } : {}),
      ...(draft.design ? { design: draft.design } : {}),
      admin: { ...base.admin, ...draft.admin, password: base.admin.password },
      ...(draft.settings ? { settings: { ...base.settings, ...draft.settings } } : {}),
      ...(draft.productCount === undefined ? {} : { productCount: draft.productCount }),
    },
  };
}

export const draftApi = {
  /** D-01. `null` when nothing is saved (the API answers 404). */
  async get(): Promise<ServerDraft | null> {
    try {
      return await request<ServerDraft>("/drafts/current");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  },
  /** D-02. */
  save: (data: WizardData, step: number) =>
    request("/drafts/current", { method: "PUT", body: toDraftPayload(data, step) }),
  /** D-03. */
  remove: () => request("/drafts/current", { method: "DELETE" }),
};

export function useServerDraft() {
  return useQuery({
    queryKey: draftKey,
    queryFn: draftApi.get,
    enabled: apiEnabled(),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useSaveDraft() {
  return useMutation({
    mutationFn: (input: { data: WizardData; step: number }) =>
      draftApi.save(input.data, input.step),
  });
}

export function useDeleteDraft() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: draftApi.remove,
    onSuccess: () => client.setQueryData(draftKey, null),
  });
}
