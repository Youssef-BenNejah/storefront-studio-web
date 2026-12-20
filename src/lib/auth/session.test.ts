import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, setAccessToken } from "@/api/client";
import {
  DEMO_ACCOUNT,
  resetSessionForTests,
  signIn,
  signOut,
  signUp,
  startSession,
  usingApi,
} from "./session";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status >= 400 ? "application/problem+json" : "application/json" },
  });
const envelope = <T>(data: T) => ({
  success: true,
  message: "OK",
  data,
  timestamp: "2026-12-18T10:00:00Z",
});
const user = {
  id: "u1",
  email: "ada@example.com",
  fullName: "Ada Lovelace",
  role: "USER",
  emailVerified: false,
  stores: [],
};

let calls: { path: string; init: RequestInit }[];
function mockApi(routes: Record<string, () => Response>) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const path = `${init.method ?? "GET"} ${url.replace("http://api.test/api/v1", "")}`;
      calls.push({ path, init });
      const route = routes[path];
      if (!route) throw new Error(`unexpected request ${path}`);
      return route();
    }),
  );
}
const paths = () => calls.map((c) => c.path);

beforeEach(() => {
  resetSessionForTests();
  window.localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("API mode", () => {
  beforeEach(() => vi.stubEnv("VITE_API_BASE_URL", "http://api.test"));

  it("is on when the variable is set", () => {
    expect(usingApi()).toBe(true);
  });

  it("restores the session on start with /auth/refresh then /auth/me", async () => {
    mockApi({
      "POST /auth/refresh": () => json(200, envelope({ accessToken: "t1", user })),
      "GET /auth/me": () => json(200, envelope(user)),
    });

    await startSession();

    expect(paths()).toEqual(["POST /auth/refresh", "GET /auth/me"]);
    expect(getAccessToken()).toBe("t1");
    expect((calls[1]?.init.headers as Record<string, string>)["Authorization"]).toBe("Bearer t1");
  });

  it("starts only once even when called repeatedly (strict mode)", async () => {
    mockApi({
      "POST /auth/refresh": () =>
        json(401, { status: 401, code: "UNAUTHENTICATED", detail: "no cookie" }),
    });

    await Promise.all([startSession(), startSession(), startSession()]);

    expect(paths()).toEqual(["POST /auth/refresh"]);
  });

  it("stays anonymous without a cookie and never touches localStorage", async () => {
    mockApi({
      "POST /auth/refresh": () =>
        json(401, { status: 401, code: "UNAUTHENTICATED", detail: "no cookie" }),
    });

    await startSession();

    expect(getAccessToken()).toBeNull();
    expect(window.localStorage.getItem("storefront-studio-auth")).toBeNull();
  });

  it("signs in with the API, keeps the token in memory and uses the full name", async () => {
    mockApi({ "POST /auth/login": () => json(200, envelope({ accessToken: "t2", user })) });

    const result = await signIn("  ADA@example.com ", "Aa1!aaaa");

    expect(result).toMatchObject({
      email: "ada@example.com",
      name: "Ada Lovelace",
      emailVerified: false,
    });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      email: "ada@example.com",
      password: "Aa1!aaaa",
    });
    expect(getAccessToken()).toBe("t2");
    expect(window.localStorage.getItem("storefront-studio-auth")).toBeNull();
  });

  it("falls back to the e-mail prefix when there is no full name", async () => {
    mockApi({
      "POST /auth/login": () =>
        json(200, envelope({ accessToken: "t2", user: { ...user, fullName: null } })),
    });
    expect((await signIn("ada@example.com", "x")).name).toBe("ada");
  });

  it("a wrong password is an ApiError with code BAD_CREDENTIALS and no refresh attempt", async () => {
    mockApi({
      "POST /auth/login": () =>
        json(401, { status: 401, code: "BAD_CREDENTIALS", detail: "Invalid credentials" }),
    });

    await expect(signIn("ada@example.com", "nope")).rejects.toMatchObject({
      code: "BAD_CREDENTIALS",
      status: 401,
    });
    expect(paths()).toEqual(["POST /auth/login"]);
  });

  it("signs up with fullName, then signs in", async () => {
    mockApi({
      "POST /auth/register": () => json(200, envelope(user)),
      "POST /auth/login": () => json(200, envelope({ accessToken: "t3", user })),
    });

    await signUp("ada@example.com", "Aa1!aaaa", " Ada Lovelace ");

    expect(paths()).toEqual(["POST /auth/register", "POST /auth/login"]);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      email: "ada@example.com",
      password: "Aa1!aaaa",
      fullName: "Ada Lovelace",
    });
  });

  it("rejects a weak password before calling the API", async () => {
    mockApi({});
    await expect(signUp("ada@example.com", "weak", "")).rejects.toThrow(/at least 8 characters/i);
    expect(calls).toHaveLength(0);
  });

  it("surfaces field errors from the server on sign up", async () => {
    mockApi({
      "POST /auth/register": () =>
        json(400, {
          status: 400,
          code: "VALIDATION_FAILED",
          detail: "email: must be a well-formed email address",
          errors: [{ field: "email", message: "must be a well-formed email address" }],
        }),
    });

    await expect(signUp("ada@example.com", "Aa1!aaaa", "")).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      errors: [{ field: "email", message: "must be a well-formed email address" }],
    });
  });

  it("signs out through the API and forgets the token even if the call fails", async () => {
    setAccessToken("t4");
    mockApi({
      "POST /auth/logout": () => json(500, { status: 500, code: "INTERNAL_ERROR", detail: "boom" }),
    });

    await signOut();

    expect(paths()).toEqual(["POST /auth/logout"]);
    expect(getAccessToken()).toBeNull();
  });
});

describe("local mode (no VITE_API_BASE_URL)", () => {
  beforeEach(() => vi.stubEnv("VITE_API_BASE_URL", undefined as unknown as string));

  it("is off", () => {
    expect(usingApi()).toBe(false);
  });

  it("signs in the public demo account without any network call", async () => {
    mockApi({});

    const result = await signIn(DEMO_ACCOUNT.email, DEMO_ACCOUNT.password);

    expect(result.email).toBe(DEMO_ACCOUNT.email);
    expect(calls).toHaveLength(0);
    expect(window.localStorage.getItem("storefront-studio-auth")).toContain(DEMO_ACCOUNT.email);
  });

  it("creates a browser-only account and rejects a wrong password", async () => {
    mockApi({});

    await signUp("local@example.com", "Aa1!aaaa", "Local Person");
    await signOut();

    await expect(signIn("local@example.com", "Wrong1!aa")).rejects.toThrow(
      "Wrong email or password.",
    );
    await expect(signIn("local@example.com", "Aa1!aaaa")).resolves.toMatchObject({
      name: "Local Person",
    });
    expect(calls).toHaveLength(0);
  });

  it("startSession does nothing", async () => {
    mockApi({});
    await startSession();
    expect(calls).toHaveLength(0);
  });
});
