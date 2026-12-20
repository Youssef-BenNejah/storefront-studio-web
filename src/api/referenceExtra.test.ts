import { describe, expect, it } from "vitest";
import { mapCountries, mapCurrencies, mapRegistrars } from "./reference";

describe("reference list mappers", () => {
  it("maps the server country rows to the wizard shape and drops bad rows", () => {
    const rows = [{ name: "France", flag: "🇫🇷", defaultCurrency: "EUR" }, { name: "Broken" }, null];
    expect(mapCountries(rows)).toEqual([{ name: "France", flag: "🇫🇷", currency: "EUR" }]);
    expect(mapCountries("nope")).toEqual([]);
  });
  it("maps currency codes and registrars", () => {
    expect(mapCurrencies([{ code: "TND" }, { code: 3 }, {}])).toEqual(["TND"]);
    expect(mapRegistrars([{ id: "OVH", autoConnect: true }, { id: "Other" }])).toEqual([
      { id: "OVH", auto: true },
      { id: "Other", auto: false },
    ]);
  });
});
