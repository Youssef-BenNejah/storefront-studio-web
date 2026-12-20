import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiBaseUrl,
  describeError,
  fieldErrors,
  getAccessToken,
  newIdempotencyKey,
  onSessionExpired,
  refreshSession,
  request,
  setAccessToken,
  toEpochMs,
} from "./client";

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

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
function mockFetch(handler: Handler) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      return handler(url, init);
    }),
  );
}
const header = (call: { init: RequestInit } | undefined, name: string) =>
  (call?.init.headers as Record<string, string> | undefined)?.[name];

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "http://api.test/");
  setAccessToken(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("configuration", () => {
  it("strips the trailing slash; undefined means local mode; empty means same origin", () => {
    expect(apiBaseUrl()).toBe("http://api.test");
    vi.stubEnv("VITE_API_BASE_URL", "");
    expect(apiBaseUrl()).toBe("");
    vi.unstubAllEnvs();
    // an unset variable is not representable with stubEnv in every vitest version; the contract is documented
  });

  it("uses the same origin when the base URL is empty", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    mockFetch(() => json(200, envelope({ ok: true })));
    await request("/ping");
    expect(calls[0]?.url).toBe("/api/v1/ping");
  });
});

describe("request", () => {
  it("sends cookies, a request id and the bearer token, and unwraps data", async () => {
    setAccessToken("tok-1");
    mockFetch(() => json(200, envelope({ hello: "world" })));

    const data = await request<{ hello: string }>("/auth/me");

    expect(data).toEqual({ hello: "world" });
    expect(calls[0]?.url).toBe("http://api.test/api/v1/auth/me");
    expect(calls[0]?.init.credentials).toBe("include");
    expect(calls[0]?.init.method).toBe("GET");
    expect(header(calls[0], "Authorization")).toBe("Bearer tok-1");
    expect(header(calls[0], "X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("uses a different request id for every call", async () => {
    mockFetch(() => json(200, envelope(null)));
    await request("/ping");
    await request("/ping");
    expect(header(calls[0], "X-Request-Id")).not.toBe(header(calls[1], "X-Request-Id"));
  });

  it("posts JSON bodies and omits Authorization when there is no token", async () => {
    mockFetch(() => json(200, envelope({})));
    await request("/auth/login", { body: { email: "a@b.co" } });
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBe('{"email":"a@b.co"}');
    expect(header(calls[0], "Content-Type")).toBe("application/json");
    expect(header(calls[0], "Authorization")).toBeUndefined();
  });

  it("does not send the token when auth is off", async () => {
    setAccessToken("tok-1");
    mockFetch(() => json(200, envelope({})));
    await request("/auth/login", { auth: false, body: {} });
    expect(header(calls[0], "Authorization")).toBeUndefined();
  });

  it("adds an Idempotency-Key when asked, and a given key is kept as is", async () => {
    mockFetch(() => json(200, envelope({})));
    await request("/stores", { body: {}, idempotencyKey: true });
    await request("/stores", { body: {}, idempotencyKey: "fixed-key" });
    await request("/stores", { body: {} });
    expect(header(calls[0], "Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/);
    expect(header(calls[1], "Idempotency-Key")).toBe("fixed-key");
    expect(header(calls[2], "Idempotency-Key")).toBeUndefined();
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });

  it("returns undefined for 204", async () => {
    mockFetch(() => new Response(null, { status: 204 }));
    await expect(request("/auth/reset-password", { body: {} })).resolves.toBeUndefined();
  });

  it("refuses to call out when the API is not configured", async () => {
    vi.unstubAllEnvs();
    vi.stubEnv("VITE_API_BASE_URL", undefined as unknown as string);
    mockFetch(() => json(200, {}));
    await expect(request("/ping")).rejects.toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(0);
  });
});

describe("error mapping", () => {
  it("turns a problem+json body into ApiError with code, detail, errors[], request id", async () => {
    mockFetch(() =>
      json(400, {
        type: "/errors/validation-failed",
        title: "Bad Request",
        status: 400,
        detail: "password: too weak",
        instance: "/api/v1/auth/register",
        code: "VALIDATION_FAILED",
        errors: [{ field: "password", message: "too weak" }],
        requestId: "req-9",
      }),
    );

    const err = await request("/auth/register", { body: {}, refresh: false }).catch(
      (e: unknown) => e,
    );

    expect(err).toBeInstanceOf(ApiError);
    const api = err as ApiError;
    expect(api.status).toBe(400);
    expect(api.code).toBe("VALIDATION_FAILED");
    expect(api.detail).toBe("password: too weak");
    expect(api.errors).toEqual([{ field: "password", message: "too weak" }]);
    expect(api.requestId).toBe("req-9");
    expect(fieldErrors(api)).toEqual({ password: "too weak" });
  });

  it("reads Retry-After on 423 and 429", async () => {
    mockFetch(() =>
      json(
        423,
        { status: 423, code: "ACCOUNT_LOCKED", detail: "locked" },
        { "Retry-After": "120" },
      ),
    );
    const err = (await request("/auth/login", { body: {}, refresh: false }).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(err.retryAfter).toBe(120);
    expect(describeError(err)).toContain("2 minutes");
  });

  it("copes with a non-JSON error (a proxy 502 page)", async () => {
    mockFetch(() => new Response("<html>Bad gateway</html>", { status: 502 }));
    const err = (await request("/ping").catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(502);
    expect(err.code).toBe("HTTP_ERROR");
    expect(describeError(err)).toBe("The server had a problem. Please try again.");
  });

  it("maps a network failure to NETWORK_ERROR", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = (await request("/ping").catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe("NETWORK_ERROR");
    expect(err.status).toBe(0);
    expect(describeError(err)).toMatch(/can't reach the server/i);
  });

  it("lets aborts through untouched", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError")));
    await expect(request("/ping")).rejects.toMatchObject({ name: "AbortError" });
  });

  it("describes known codes without relying on the server wording", () => {
    const make = (code: string, extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {}) =>
      new ApiError({ status: 400, code, detail: "SERVER WORDING", ...extra });
    expect(describeError(make("BAD_CREDENTIALS"))).toBe("Wrong email or password.");
    expect(describeError(make("EMAIL_TAKEN"))).toBe("An account with this email already exists.");
    expect(describeError(make("TOKEN_EXPIRED"))).toMatch(/expired/);
    expect(describeError(make("TOKEN_INVALID"))).toMatch(/invalid or was already used/);
    expect(describeError(make("RATE_LIMITED", { retryAfter: 30 }))).toBe(
      "Too many attempts. Try again in 30 seconds.",
    );
    expect(
      describeError(
        make("VALIDATION_FAILED", { errors: [{ field: "x", message: "First problem" }] }),
      ),
    ).toBe("First problem");
    expect(describeError(make("SOMETHING_NEW"))).toBe("SERVER WORDING");
    expect(describeError(new Error("plain"))).toBe("plain");
  });
});

describe("silent refresh on 401", () => {
  it("refreshes once, retries with the new token and returns the data", async () => {
    setAccessToken("stale");
    mockFetch((url, init) => {
      if (url.endsWith("/auth/refresh"))
        return json(
          200,
          envelope({ accessToken: "fresh", user: { id: "u1", email: "a@b.co", role: "USER" } }),
        );
      const auth = (init.headers as Record<string, string>)["Authorization"];
      return auth === "Bearer fresh"
        ? json(200, envelope({ id: "u1" }))
        : json(401, { status: 401, code: "UNAUTHENTICATED", detail: "x" });
    });

    const data = await request<{ id: string }>("/auth/me");

    expect(data).toEqual({ id: "u1" });
    expect(calls.map((c) => c.url.replace("http://api.test/api/v1", ""))).toEqual([
      "/auth/me",
      "/auth/refresh",
      "/auth/me",
    ]);
    expect(calls[1]?.init.method).toBe("POST");
    expect(calls[1]?.init.credentials).toBe("include");
    expect(getAccessToken()).toBe("fresh");
  });

  it("shares one refresh between concurrent 401s (single flight)", async () => {
    setAccessToken("stale");
    let refreshes = 0;
    mockFetch(async (url, init) => {
      if (url.endsWith("/auth/refresh")) {
        refreshes += 1;
        await new Promise((r) => setTimeout(r, 20));
        return json(
          200,
          envelope({ accessToken: "fresh", user: { id: "u1", email: "a@b.co", role: "USER" } }),
        );
      }
      const auth = (init.headers as Record<string, string>)["Authorization"];
      return auth === "Bearer fresh"
        ? json(200, envelope("ok"))
        : json(401, { status: 401, code: "UNAUTHENTICATED", detail: "x" });
    });

    const results = await Promise.all([request("/a"), request("/b"), request("/c"), request("/d")]);

    expect(results).toEqual(["ok", "ok", "ok", "ok"]);
    expect(refreshes).toBe(1);
  });

  it("refreshSession itself is single flight and clears the token on failure", async () => {
    setAccessToken("stale");
    mockFetch(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return json(401, { status: 401, code: "UNAUTHENTICATED", detail: "no cookie" });
    });

    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);

    expect(a).toBeNull();
    expect(b).toBeNull();
    expect(calls).toHaveLength(1);
    expect(getAccessToken()).toBeNull();
  });

  it("gives up when the refresh fails: clears the token, notifies, and surfaces the original 401", async () => {
    setAccessToken("stale");
    const expired = vi.fn();
    const off = onSessionExpired(expired);
    mockFetch((url) =>
      url.endsWith("/auth/refresh")
        ? json(401, { status: 401, code: "UNAUTHENTICATED", detail: "Invalid refresh token" })
        : json(401, { status: 401, code: "UNAUTHENTICATED", detail: "Authentication required" }),
    );

    const err = (await request("/auth/me").catch((e: unknown) => e)) as ApiError;

    off();
    expect(err.status).toBe(401);
    expect(err.detail).toBe("Authentication required");
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(calls).toHaveLength(2); // original + refresh, no retry
  });

  it("retries only once: a second 401 after a good refresh is returned as an error", async () => {
    mockFetch((url) =>
      url.endsWith("/auth/refresh")
        ? json(
            200,
            envelope({ accessToken: "fresh", user: { id: "u1", email: "a@b.co", role: "USER" } }),
          )
        : json(401, { status: 401, code: "UNAUTHENTICATED", detail: "still no" }),
    );

    const err = (await request("/auth/me").catch((e: unknown) => e)) as ApiError;

    expect(err.status).toBe(401);
    expect(calls.filter((c) => c.url.endsWith("/auth/refresh"))).toHaveLength(1);
    expect(calls.filter((c) => c.url.endsWith("/auth/me"))).toHaveLength(2);
  });

  it("does not refresh for calls that opt out (login with a wrong password)", async () => {
    mockFetch(() =>
      json(401, { status: 401, code: "BAD_CREDENTIALS", detail: "Invalid credentials" }),
    );

    const err = (await request("/auth/login", { body: {}, refresh: false, auth: false }).catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(err.code).toBe("BAD_CREDENTIALS");
    expect(calls).toHaveLength(1);
  });

  it("keeps the same Idempotency-Key across the retry", async () => {
    setAccessToken("stale");
    mockFetch((url, init) => {
      if (url.endsWith("/auth/refresh"))
        return json(
          200,
          envelope({ accessToken: "fresh", user: { id: "u1", email: "a@b.co", role: "USER" } }),
        );
      const auth = (init.headers as Record<string, string>)["Authorization"];
      return auth === "Bearer fresh"
        ? json(200, envelope({ id: "s1" }))
        : json(401, { status: 401, code: "UNAUTHENTICATED", detail: "x" });
    });

    await request("/stores", { body: { name: "x" }, idempotencyKey: true });

    const keys = calls
      .filter((c) => c.url.endsWith("/stores"))
      .map((c) => header(c, "Idempotency-Key"));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[0]).toBe(keys[1]);
  });
});

describe("toEpochMs", () => {
  it("converts ISO instants and tolerates junk", () => {
    expect(toEpochMs("2026-12-18T10:00:00Z")).toBe(Date.parse("2026-12-18T10:00:00Z"));
    expect(toEpochMs(null)).toBeNull();
    expect(toEpochMs("not a date")).toBeNull();
  });
});
