import { expect, test } from "@playwright/test";
import { ADMIN, signIn } from "./helpers";

test("the demo admin signs in and sees their stores", async ({ page }) => {
  await signIn(page);
  await expect(page.locator("article").first()).toBeVisible();
});

test("a wrong password is refused with a message and no session", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.goto("/stores");
  await page.getByLabel(/email/i).first().fill(ADMIN.email);
  await page
    .getByLabel(/^password/i)
    .first()
    .fill("not-the-password-1");
  await page.getByRole("button", { name: /^(sign in|log in)$/i }).click();
  await expect(
    page
      .getByRole("alert")
      .or(page.getByText(/invalid|incorrect|wrong/i))
      .first(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "My stores" })).toHaveCount(0);
});
