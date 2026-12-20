import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, needsCookie, setAccessToken } from "./client";
import {
  cartApi,
  shopperApi,
  shopperSignedIn,
  shopperToken,
  shopperMessage,
  track,
  trackingRefused,
} from "./shopper";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": status >= 400 ? "application/problem+json" : "application/json",
      ...headers,
    },
  });
const envelope = <T>(data: T) => ({
  success: true,
  message: "OK",
  data,
  timestamp: "2026-12-18T10:00:00Z",
});

let calls: { url: string; init: RequestInit }[];
function mockFetch(handler: (url: string, init: RequestInit) => Response) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      return handler(url, init);
    }),
  );
}
const auth = (c?: { init: RequestInit }) =>
  (c?.init.headers as Record<string, string> | undefined)?.["Authorization"];

const me = {
  id: "u1",
  email: "a@example.test",
  name: "A",
  phone: null,
  marketingOptIn: false,
  emailVerified: true,
  createdAt: "2026-01-01T00:00:00Z",
};

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "http://api.test");
  setAccessToken("platform-token");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("shopper session", () => {
  it("keeps the shopper token apart from the platform token, in both directions", async () => {
    mockFetch(() => json(200, envelope({ accessToken: "shopper-token", shopper: me })));
    await shopperApi.login("store1", { email: me.email, password: "x" });
    expect(shopperToken("store1")).toBe("shopper-token");
    expect(getAccessToken()).toBe("platform-token");

    mockFetch(() => json(200, envelope(me)));
    await shopperApi.me("store1");
    expect(auth(calls[0])).toBe("Bearer shopper-token");
    expect(calls[0]!.url).toContain("/public/stores/store1/account/me");

    // the platform client never sends the shopper token
    expect(getAccessToken()).not.toBe("shopper-token");
  });

  it("is per store", async () => {
    mockFetch(() => json(200, envelope({ accessToken: "t-a", shopper: me })));
    await shopperApi.login("shop-a", { email: me.email, password: "x" });
    expect(shopperSignedIn("shop-a")).toBe(true);
    expect(shopperSignedIn("shop-b")).toBe(false);
  });

  it("drops the session when the refresh also fails", async () => {
    mockFetch(() => json(200, envelope({ accessToken: "t-c", shopper: me })));
    await shopperApi.login("shop-c", { email: me.email, password: "x" });
    mockFetch(() => json(401, { status: 401, code: "UNAUTHORIZED", detail: "no" }));
    await expect(shopperApi.me("shop-c")).rejects.toMatchObject({ status: 401 });
    expect(shopperSignedIn("shop-c")).toBe(false);
  });
});

describe("tracking", () => {
  it("sends nothing when the browser says Do Not Track", () => {
    mockFetch(() => json(204, {}));
    vi.stubGlobal("navigator", { ...navigator, doNotTrack: "1" });
    expect(trackingRefused()).toBe(true);
    track("s1", [{ type: "page_view", path: "/" }]);
    expect(calls).toHaveLength(0);
  });

  it("sends a page view with a per-tab session id and no cookie", async () => {
    mockFetch(() => new Response(null, { status: 204 }));
    vi.stubGlobal("navigator", { ...navigator, doNotTrack: null, globalPrivacyControl: false });
    track("s1", [{ type: "page_view", path: "/" }]);
    await Promise.resolve();
    expect(calls).toHaveLength(1);
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body.sessionId).toMatch(/^s[0-9a-f]{32}$/);
    expect(auth(calls[0])).toBeUndefined();
  });
});

describe("messages", () => {
  const t = { tooMany: "slow down", accountBad: "bad login", invalidEmail: "bad email" };
  it("is decided by status, not by the server's words", async () => {
    mockFetch(() => json(429, { status: 429, code: "RATE_LIMITED", detail: "internal text" }));
    const err = await shopperApi.forgot("s1", "a@example.test").catch((e) => e);
    expect(shopperMessage(err, t)).toBe("slow down");
    mockFetch(() => json(401, { status: 401, code: "UNAUTHORIZED", detail: "internal text" }));
    const err2 = await shopperApi
      .login("s1", { email: "a@example.test", password: "x" })
      .catch((e) => e);
    expect(shopperMessage(err2, t)).toBe("bad login");
  });
});

describe("cookies", () => {
  it("are used only by the two refresh-cookie families", () => {
    expect(needsCookie("/auth/refresh")).toBe(true);
    expect(needsCookie("/public/stores/s1/account/refresh")).toBe(true);
    expect(needsCookie("/public/stores/s1/orders")).toBe(false);
    expect(needsCookie("/public/stores/s1/newsletter")).toBe(false);
    expect(needsCookie("/stores/s1/products")).toBe(false);
    expect(needsCookie("/admin/users")).toBe(false);
  });

  it("are not sent on a public call", async () => {
    mockFetch(() => json(200, envelope({ items: [] })));
    await shopperApi.addresses("s9").catch(() => undefined);
    mockFetch(() => json(200, envelope({ status: "confirmation-sent" })));
    const { engagementApi } = await import("./shopper");
    await engagementApi.subscribe("s9", "a@example.test");
    expect(calls[0]!.init.credentials).toBe("omit");
  });
});

describe("server cart", () => {
  it("creates an anonymous cart on the first line, keeps its token and replaces the lines", async () => {
    localStorage.clear();
    mockFetch((url) =>
      url.endsWith("/cart")
        ? json(201, envelope({ cartId: "c1", token: "tok-1" }), { "X-Cart-Token": "tok-1" })
        : json(
            200,
            envelope({ lines: [{ id: "l1", productId: "p1", quantity: 2, selections: {} }] }),
          ),
    );
    const lines = await cartApi.save("shop-x", [{ productId: "p1", quantity: 2, selections: {} }]);
    expect(lines).toEqual([{ productId: "p1", quantity: 2, selections: {} }]);
    expect(calls).toHaveLength(2);
    expect((calls[1]!.init.headers as Record<string, string>)["X-Cart-Token"]).toBe("tok-1");
    expect(calls[1]!.init.method).toBe("PUT");
    // nothing to load without a token or a session
    localStorage.clear();
    mockFetch(() => json(200, envelope({ lines: [] })));
    expect(await cartApi.load("shop-y")).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe("share links", () => {
  it("asks the API for the short link and resolves a code without credentials", async () => {
    mockFetch((url) =>
      url.includes("/share/abc23456")
        ? json(200, envelope({ path: "products/musk", productId: "p1" }))
        : json(200, envelope({ code: "abc23456", url: "https://x.test/site/s1/s/abc23456" })),
    );
    const { engagementApi } = await import("./shopper");
    const made = await engagementApi.share("s1", "musk");
    expect(made.code).toBe("abc23456");
    expect(calls[0]!.url).toContain("/public/stores/s1/products/musk/share");
    expect(calls[0]!.init.method).toBe("POST");
    const target = await engagementApi.resolveShare("s1", "abc23456");
    expect(target.path).toBe("products/musk");
    expect(calls[1]!.init.credentials).toBe("omit");
  });
});
