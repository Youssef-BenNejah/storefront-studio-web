import { expect, test, adminUrl, get, store } from "./helpers";

type Discounts = { items: { code: string; active: boolean }[] };

test("an admin creates a discount code and it is listed by the API", async ({ page, request }) => {
  const { id, token } = await store(request, "bonbon-pip");
  const code = `E2E${Date.now().toString().slice(-6)}`;
  await page.goto(adminUrl(id, "discounts"));
  await page.getByRole("button", { name: "Create code" }).click();
  await page.getByLabel("Code").fill(code);
  await page.getByLabel("Value").fill("15");
  await page.getByRole("button", { name: "Save discount" }).click();
  await expect(page.getByText(code, { exact: true }).first()).toBeVisible();
  const list = await get<Discounts>(request, token, `/stores/${id}/discounts`);
  expect(list.items.map((d) => d.code)).toContain(code);
});

test("a duplicate code is refused", async ({ page, request }) => {
  const { id } = await store(request, "bonbon-pip");
  await page.goto(adminUrl(id, "discounts"));
  await page.getByRole("button", { name: "Create code" }).click();
  await page.getByLabel("Code").fill("WELCOME10");
  await page.getByLabel("Value").fill("10");
  await page.getByRole("button", { name: "Save discount" }).click();
  await expect(page.getByText(/already|exists|taken/i).first()).toBeVisible();
});
