import { expect, test, adminUrl, get, shopUrl, store } from "./helpers";

type Subs = { items: { email: string; status: string }[] };

test("a visitor subscribes in the footer and waits for confirmation in the admin", async ({
  page,
  request,
}) => {
  const { id, token } = await store(request, "ridge-outdoor");
  const email = `e2e.news.${Date.now()}@example.com`;
  await page.goto(shopUrl(id));
  const box = page
    .locator("#newsletter, footer")
    .getByRole("textbox", { name: /e-?mail/i })
    .first();
  await box.scrollIntoViewIfNeeded();
  await box.fill(email);
  await box.press("Enter");
  await expect(
    page.getByText(/check your (inbox|e-?mail)|confirm|subscribed/i).first(),
  ).toBeVisible();

  const subs = await get<Subs>(
    request,
    token,
    `/stores/${id}/newsletter/subscribers?status=pending&pageSize=100`,
  );
  expect(subs.items.find((s) => s.email === email)?.status).toBe("pending");

  await page.goto(adminUrl(id, "inbox"));
  await page
    .getByRole("tab", { name: /newsletter/i })
    .or(page.getByRole("button", { name: /newsletter/i }))
    .first()
    .click();
  await expect(page.getByText(email)).toBeVisible();
});
