import { expect, test, adminUrl, get, store } from "./helpers";

type Overview = { kpis: { revenue: number; orders: number } };

test("the analytics page shows the same revenue and order count as the API", async ({
  page,
  request,
}) => {
  const { id, token } = await store(request, "ridge-outdoor");
  const ov = await get<Overview>(request, token, `/stores/${id}/analytics/overview?range=30d`);
  await page.goto(adminUrl(id, "analytics"));
  const money = ov.kpis.revenue.toLocaleString("en-US", { style: "currency", currency: "USD" });
  await expect(page.getByText(money, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(String(ov.kpis.orders), { exact: true }).first()).toBeVisible();
});

test("switching the range to 7 days changes the figures", async ({ page, request }) => {
  const { id, token } = await store(request, "ridge-outdoor");
  const week = await get<Overview>(request, token, `/stores/${id}/analytics/overview?range=7d`);
  await page.goto(adminUrl(id, "analytics"));
  await page.getByRole("button", { name: /7 days/i }).click();
  const money = week.kpis.revenue.toLocaleString("en-US", { style: "currency", currency: "USD" });
  await expect(page.getByText(money, { exact: true }).first()).toBeVisible();
});
