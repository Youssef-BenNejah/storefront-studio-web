import type { Page } from "@playwright/test";
import { expect, test, get, shopUrl, store } from "./helpers";

/** The cart lives in memory, so go to checkout through the app instead of reloading the page. */
async function addToCartAndCheckout(page: Page) {
  await page
    .getByRole("button", { name: /add to (cart|bag)/i })
    .first()
    .click();
  await page.getByRole("button", { name: /^cart/i }).first().click();
  await page
    .getByRole("button", { name: /checkout/i })
    .first()
    .click();
}

type Orders = {
  items: { number: string; status: string; email: string; total: number; paymentMethod?: string }[];
};

test("a guest buys a product with cash on delivery and the order reaches the admin", async ({
  page,
  request,
}) => {
  const { id, token } = await store(request, "ridge-outdoor");
  const email = `e2e.${Date.now()}@example.com`;

  await page.goto(shopUrl(id, "products/american-football-1"));
  await addToCartAndCheckout(page);

  await page.getByLabel("Full name", { exact: true }).fill("E2E Shopper");
  await page.getByRole("textbox", { name: "Email address" }).fill(email);
  await page.getByLabel("Phone", { exact: true }).fill("+21612345678");
  const next = page.getByRole("button", { name: /^next/i });
  if (await next.isVisible()) await next.click();
  await page.getByLabel("Address", { exact: true }).fill("12 Test Street");
  await page.getByLabel("City", { exact: true }).fill("Tunis");
  await page.getByLabel("Postal code", { exact: true }).fill("1000");
  if (await next.isVisible()) await next.click();
  await page.getByLabel(/cash on delivery/i).check();
  await page.getByRole("button", { name: /place order/i }).click();

  await expect(page).toHaveURL(/\/order\/\d+/);
  const number = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByText(new RegExp(`#?${number}`)).first()).toBeVisible();

  const orders = await get<Orders>(
    request,
    token,
    `/stores/${id}/orders?q=${encodeURIComponent(email)}`,
  );
  expect(orders.items.map((o) => o.email)).toContain(email);
  expect(orders.items.find((o) => o.email === email)!.status).toBe("pending");
});

test("checkout refuses an incomplete form and says which fields are missing", async ({
  page,
  request,
}) => {
  const { id } = await store(request, "ridge-outdoor");
  await page.goto(shopUrl(id, "products/american-football-1"));
  await addToCartAndCheckout(page);
  await page.getByRole("textbox", { name: "Email address" }).fill("not-an-email");
  const next = page.getByRole("button", { name: /^(next|place order)/i });
  await next.click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/checkout/);
});
