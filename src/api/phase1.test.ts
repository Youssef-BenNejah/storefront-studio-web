import { describe, expect, it } from "vitest";
import { createDefaultDraft } from "@/lib/data/defaults";
import { mapBusinessTypes, mapFontPairs, mapPalettes } from "./reference";
import { fromDraftPayload, toDraftPayload } from "./drafts";
import { storeFromApi, toCreateRequest, type ApiStore } from "./stores";
import { ApiError, describeError } from "./client";

const draft = createDefaultDraft("perfume-beauty", "en");

describe("reference mapping", () => {
  it("keeps only well-formed palettes, fonts and business types", () => {
    expect(
      mapPalettes([
        { id: "a", name: "A", mood: "Warm", tokens: { primary: "#000" } },
        { id: 1 },
        null,
      ]),
    ).toHaveLength(1);
    expect(mapPalettes("nope")).toEqual([]);
    expect(mapFontPairs([{ id: "f", heading: "H", body: "B" }, { id: "x" }])).toHaveLength(1);
    expect(
      mapBusinessTypes([{ id: "fashion", label: { en: "Fashion" } }, { id: "z" }]),
    ).toHaveLength(1);
  });
});

describe("draft mapping", () => {
  it("never sends the admin password and round-trips the step", () => {
    const payload = toDraftPayload(
      { ...draft, admin: { ...draft.admin, password: "secret-123" } },
      4,
    );
    expect(JSON.stringify(payload)).not.toContain("secret-123");
    expect(payload["step"]).toBe(4);
  });
  it("rebuilds a full WizardData from a partial draft and clamps the step", () => {
    const restored = fromDraftPayload({
      identity: { ...draft.identity, name: "Resumed" },
      step: 99,
    });
    expect(restored.data.identity.name).toBe("Resumed");
    expect(restored.data.design).toBeTruthy();
    expect(restored.data.admin.password.length).toBeGreaterThan(0);
    expect(restored.step).toBe(10);
  });
});

describe("store mapping", () => {
  it("builds the F-01 body with the admin sign-in block (the password only in 'own' mode)", () => {
    const generated = toCreateRequest(draft);
    expect(generated["admin"]).toEqual({
      email: draft.admin.email,
      fullName: draft.admin.fullName,
      passwordMode: "generate",
    });
    expect(JSON.stringify(generated)).not.toContain(draft.admin.password);
    const own = toCreateRequest(draft, "own");
    expect((own["admin"] as { password: string }).password).toBe(draft.admin.password);
    const body = generated;
    expect(body["productCount"]).toBe(draft.productCount);
    expect((body["domain"] as { name: string }).name).toBe(draft.domain.name);
  });
  it("turns an API store into a local store with the server id, status and createdAt", () => {
    const view: ApiStore = {
      id: "abc123",
      slug: "maison",
      status: "live",
      identity: { ...draft.identity },
      domain: {
        name: "maison.com",
        mode: "bought-elsewhere",
        dnsStatus: "verified",
        sslStatus: "issued",
      },
      design: draft.design,
      counts: { products: 16, orders: 0 },
      uniquenessScore: 80,
      role: "OWNER",
      createdAt: "2026-01-02T03:04:05Z",
      updatedAt: null,
      version: 0,
    };
    const store = storeFromApi(view);
    expect(store.id).toBe("abc123");
    expect(store.status).toBe("live");
    expect(store.createdAt).toBe(Date.parse("2026-01-02T03:04:05Z"));
    expect(store.catalog.products).toHaveLength(16);
    expect(store.domain.dnsStatus).toBe("verified");
  });
});

describe("error messages", () => {
  it("explains the phase 1 error codes", () => {
    const err = (code: string) => new ApiError({ status: 409, code, detail: "x" });
    expect(describeError(err("DOMAIN_TAKEN"))).toMatch(/already connected/);
    expect(describeError(err("STALE_VERSION"))).toMatch(/changed/);
  });
});
