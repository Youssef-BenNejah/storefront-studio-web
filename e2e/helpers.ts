import {
  expect,
  test as base,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:8090";
export const ADMIN = { email: "admin@demo.store", password: "Demo-Admin-2026" };

let cachedToken: string | null = null;

/** The access token of this worker's single login (see `test` below); logs in only when used outside a test. */
export async function apiLogin(request: APIRequestContext): Promise<string> {
  if (cachedToken) return cachedToken;
  const res = await request.post(`${API}/api/v1/auth/login`, { data: ADMIN });
  expect(res.ok(), "demo admin can log in").toBeTruthy();
  cachedToken = (await res.json()).data.accessToken as string;
  return cachedToken;
}

export async function store(request: APIRequestContext, slug: string) {
  const token = await apiLogin(request);
  const res = await request.get(`${API}/api/v1/stores`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const found = ((await res.json()).data.items as { id: string; slug: string }[]).find(
    (s) => s.slug === slug,
  );
  expect(found, `store ${slug} exists (run scripts/seed-orders.mjs)`).toBeTruthy();
  return { id: found!.id, token };
}

export async function get<T>(request: APIRequestContext, token: string, path: string): Promise<T> {
  const res = await request.get(`${API}/api/v1${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.ok(), `GET ${path}`).toBeTruthy();
  const json = await res.json();
  return (json.data ?? json) as T;
}

export async function signIn(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.goto("/stores");
  await signInForm(page);
}

/** Fills the sign-in form when the app shows it. */
export async function signInForm(page: Page) {
  const email = page.getByLabel(/email/i).first();
  const heading = page.getByRole("heading", { name: "My stores" });
  await expect(email.or(heading)).toBeVisible();
  if (await email.isVisible()) {
    await email.fill(ADMIN.email);
    await page
      .getByLabel(/^password/i)
      .first()
      .fill(ADMIN.password);
    await page.getByRole("button", { name: /^(sign in|log in)$/i }).click();
  }
  await expect(page.getByRole("heading", { name: "My stores" })).toBeVisible();
}

export const adminUrl = (id: string, area = "") => `/site/${id}/admin${area ? `/${area}` : ""}`;
export const shopUrl = (id: string, path = "") => `/site/${id}${path ? `/${path}` : ""}`;

type Shared = { context: BrowserContext; token: string };

/**
 * `test` whose browser context is already signed in as the demo admin.
 *
 * The API allows 5 logins a minute and rotates the refresh token on every use, so tests cannot each log in and
 * cannot share a saved cookie. One signed-in context per worker is created once and reused; each test still gets
 * its own page. Reloads inside a test keep the session because the context's cookie jar follows the rotation.
 */
export const test = base.extend<{ context: BrowserContext }, { shared: Shared }>({
  shared: [
    async ({ browser }, use, workerInfo) => {
      const u = workerInfo.project.use;
      const context = await browser.newContext({
        baseURL: u.baseURL,
        viewport: u.viewport ?? undefined,
        userAgent: u.userAgent,
        deviceScaleFactor: u.deviceScaleFactor,
        isMobile: u.isMobile,
        hasTouch: u.hasTouch,
      });
      const res = await context.request.post(`${API}/api/v1/auth/login`, { data: ADMIN });
      expect(res.ok(), "demo admin can log in").toBeTruthy();
      cachedToken = (await res.json()).data.accessToken as string;
      await use({ context, token: cachedToken });
      await context.close();
    },
    { scope: "worker" },
  ],
  context: async ({ shared }, use) => {
    await use(shared.context);
  },
  // the app keeps UI state in localStorage; start each test from a clean slate (the session is a cookie)
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("e2e-clean")) {
        localStorage.clear();
        sessionStorage.setItem("e2e-clean", "1");
      }
    });
    await use(page);
    // the admin holds an event stream open; leaving the page releases it. Chrome allows 6 connections per host,
    // so streams left behind by earlier tests would make the 7th page wait forever on its first request.
    await page.goto("about:blank").catch(() => undefined);
  },
});
export { expect };
