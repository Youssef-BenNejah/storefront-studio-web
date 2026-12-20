import { expect, test, shopUrl, store } from "./helpers";

test("a shopper can open the account page and sees sign-in and sign-up", async ({
  page,
  request,
}) => {
  const { id } = await store(request, "ridge-outdoor");
  await page.goto(shopUrl(id, "account"));
  await expect(page.getByRole("button", { name: /create account/i }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /sign in/i }).first()).toBeVisible();
});

test("an unknown storefront page shows the not-found view, not a blank screen", async ({
  page,
  request,
}) => {
  const { id } = await store(request, "ridge-outdoor");
  await page.goto(shopUrl(id, "no-such-page"));
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.locator("body")).not.toBeEmpty();
});
