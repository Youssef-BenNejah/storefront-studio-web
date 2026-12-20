import { expect, test, adminUrl, API, get, store } from "./helpers";

type Orders = { items: { id: string; number: string; status: string }[] };

test("the admin moves a pending order to confirmed and the API agrees", async ({
  page,
  request,
}) => {
  const { id, token } = await store(request, "bonbon-pip");
  // the test makes its own pending order, so it does not depend on what is left from earlier runs
  const products = await get<{ items: { id: string; stock: number }[] }>(
    request,
    token,
    `/stores/${id}/products?pageSize=50`,
  );
  const placed = await request.post(`${API}/api/v1/stores/${id}/orders`, {
    headers: { authorization: `Bearer ${token}`, "Idempotency-Key": `e2e-${Date.now()}` },
    data: {
      name: "E2E Buyer",
      email: `e2e.order.${Date.now()}@example.com`,
      phone: "+21612345678",
      address: "1 Test Street",
      city: "Tunis",
      postalCode: "1000",
      country: "Tunisia",
      payment: "Cash on delivery",
      delivery: "standard",
      acceptTerms: true,
      lines: [{ productId: products.items.find((p) => p.stock > 10)!.id, quantity: 1 }],
    },
  });
  expect(
    placed.ok(),
    `admin can place an order: ${placed.ok() ? "" : await placed.text()}`,
  ).toBeTruthy();
  const created = (await placed.json()).data as { orderId: string; number: string };
  const order = { id: created.orderId, number: created.number };

  await page.goto(adminUrl(id, "orders"));
  await page.getByLabel("Search orders").fill(order.number.replace("#", ""));
  await page.getByText(order.number, { exact: true }).first().click();
  await page.getByRole("button", { name: /mark as confirmed/i }).click();
  await expect(page.getByText(/confirmed/i).first()).toBeVisible();

  const after = await get<{ status: string }>(request, token, `/stores/${id}/orders/${order.id}`);
  expect(after.status).toBe("confirmed");
});

test("the order list filters by status", async ({ page, request }) => {
  const { id, token } = await store(request, "bonbon-pip");
  const cancelled = await get<Orders>(
    request,
    token,
    `/stores/${id}/orders?status=cancelled&pageSize=100`,
  );
  await page.goto(adminUrl(id, "orders"));
  await page
    .getByRole("button", { name: /^cancelled/i })
    .first()
    .click();
  await expect(page.getByText(cancelled.items[0]!.number, { exact: true }).first()).toBeVisible();
});
