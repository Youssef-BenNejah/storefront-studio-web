import { afterEach, describe, expect, it, vi } from "vitest";
import { storeExtraApi } from "./storeExtras";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("demo payment", () => {
  it("returns the refreshed order, so a magic-link visit (no e-mail) can show the result", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8090");
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify({ data: { number: "#1098", paymentStatus: "paid" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
    const order = await storeExtraApi.paymentSimulate("store1", "o1", "paid");
    expect(order).toMatchObject({ number: "#1098", paymentStatus: "paid" });
    expect(calls[0]?.url).toBe(
      "http://localhost:8090/api/v1/public/stores/store1/payments/simulate",
    );
    expect(calls[0]?.body).toEqual({ orderId: "o1", outcome: "paid" });
  });
});
