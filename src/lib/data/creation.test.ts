import { beforeEach, describe, expect, it } from "vitest";
import { fromDraftPayload } from "@/api/drafts";
import { mapPaymentMethods } from "@/api/reference";
import { toCreateRequest } from "@/api/stores";
import {
  customTypeError,
  mergeCustomTypes,
  readCustomTypes,
  writeCustomTypes,
} from "./customTypes";
import { createDefaultDraft } from "./defaults";
import { acceptedPayments, togglePayment } from "./payments";

describe("new store defaults", () => {
  it.each(["en", "fr", "ar"] as const)("starts in Tunisia with TND and cash only (%s)", (lang) => {
    const d = createDefaultDraft("food-grocery", lang);
    expect(d.identity.currency).toBe("TND");
    expect(d.identity.country).toBe("Tunisia");
    expect(d.settings.paymentMethods).toEqual(["Cash on delivery"]);
  });
});

describe("drafts saved with the old defaults", () => {
  const old = { country: "France", currency: "USD" as const, phone: "+33 1 84 80 20 20" };
  const restore = (change: object) => {
    const { identity } = createDefaultDraft();
    return fromDraftPayload({ identity: { ...identity, ...old, ...change } }).data.identity;
  };
  it("move to Tunisia only when nothing was edited", () => {
    expect(restore({})).toMatchObject({ country: "Tunisia", currency: "TND" });
    expect(restore({ phone: "+33 6 00 00 00 00" })).toMatchObject({
      country: "France",
      currency: "USD",
    });
    expect(restore({ currency: "EUR" })).toMatchObject({ country: "France", currency: "EUR" });
  });
});

describe("payment methods", () => {
  it("drops disabled methods and never ends up empty", () => {
    expect(acceptedPayments(["Card", "Cash on delivery"])).toEqual(["Cash on delivery"]);
    expect(acceptedPayments(["Card"])).toEqual(["Cash on delivery"]);
    expect(acceptedPayments(undefined)).toEqual(["Cash on delivery"]);
  });
  it("keeps the last method when toggling", () => {
    expect(togglePayment(["A"], "A")).toEqual(["A"]);
    expect(togglePayment(["A", "B"], "A")).toEqual(["B"]);
    expect(togglePayment(["A"], "B")).toEqual(["A", "B"]);
  });
  it("hides methods the server has not enabled", () => {
    const rows = [
      { id: "Card", online: true, enabled: false },
      { id: "Cash on delivery", enabled: true },
    ];
    expect(mapPaymentMethods(rows).map((m) => m.id)).toEqual(["Cash on delivery"]);
  });
});

describe("custom business types", () => {
  beforeEach(() => window.localStorage.clear());
  it("are remembered per account", () => {
    writeCustomTypes("a", [{ label: "Olive oil", base: "food-grocery" }]);
    expect(readCustomTypes("a")).toEqual([{ label: "Olive oil", base: "food-grocery" }]);
    expect(readCustomTypes("b")).toEqual([]);
  });
  it("are merged without duplicates and validated", () => {
    const a = { label: "Olive oil", base: "food-grocery" as const };
    expect(mergeCustomTypes([a], [{ label: "olive OIL", base: "general" }])).toEqual([a]);
    expect(customTypeError("x", [])).toBeTruthy();
    expect(customTypeError(" olive oil ", ["Olive oil"])).toBeTruthy();
    expect(customTypeError("Pottery", ["Olive oil"])).toBeNull();
  });
  it("survive a saved draft and reach the create request", () => {
    const draft = createDefaultDraft("food-grocery", "en");
    draft.identity.businessTypeLabel = "Olive oil";
    const { data } = fromDraftPayload({ identity: draft.identity });
    expect(data.identity.businessTypeLabel).toBe("Olive oil");
    expect(toCreateRequest(data)["identity"]).toMatchObject({
      businessType: "food-grocery",
      businessTypeLabel: "Olive oil",
    });
  });
});
