import type { Page } from "@playwright/test";
import { expect, test, adminUrl, shopUrl, store } from "./helpers";

/** The admin keeps an event stream open, so "network idle" never comes: wait for the content, then a beat. */
async function settle(page: Page) {
  await page.waitForFunction(
    () =>
      !!document.querySelector("h1, h2") && !/loading/i.test(document.body.innerText.slice(0, 400)),
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(800);
}

const ADMIN_PAGES = [
  "",
  "analytics",
  "orders",
  "products",
  "customers",
  "discounts",
  "inbox",
  "appearance",
  "settings",
];
const SHOP_PAGES = ["", "collections/all", "products/american-football-1", "cart", "account"];

for (const area of ADMIN_PAGES) {
  test(`admin /${area || "overview"} has no horizontal scroll at 375 px`, async ({
    page,
    request,
  }) => {
    const { id } = await store(request, "ridge-outdoor");
    await page.goto(adminUrl(id, area));
    await settle(page);
    const { sw, cw } = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(sw).toBeLessThanOrEqual(cw);
  });
}

for (const path of SHOP_PAGES) {
  test(`storefront /${path || "home"} has no horizontal scroll at 375 px`, async ({
    page,
    request,
  }) => {
    const { id } = await store(request, "ridge-outdoor");
    await page.goto(shopUrl(id, path));
    await settle(page);
    const { sw, cw } = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(sw).toBeLessThanOrEqual(cw);
  });
}
