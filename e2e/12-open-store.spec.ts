import { expect, test } from "./helpers";

test("Open store opens the shop in its own tab, without the studio around it", async ({ page }) => {
  await page.goto("/stores");
  await expect(page.getByRole("heading", { name: "My stores" })).toBeVisible();
  const popup = page.context().waitForEvent("page");
  await page.getByRole("link", { name: "Open store" }).first().click();
  const shop = await popup;
  await expect(shop).toHaveURL(/\/shop\/[^/]+$/);
  await expect(shop.locator(".sf")).toBeVisible();
  await expect(shop.locator(".bf")).toHaveCount(0);
  await expect(page).toHaveURL(/\/stores$/);
  // navigation inside the shop stays in the shop
  await shop.locator(".sf header").getByText("Shop", { exact: true }).first().click();
  await expect(shop).toHaveURL(/\/shop\/[^/]+\/.+/);
});
