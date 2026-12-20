import { expect, test, adminUrl, API, get, store } from "./helpers";

type Customers = { items: { id: string; email: string }[] };

test("an admin adds a customer, finds them by search, then erases their data", async ({
  page,
  request,
}) => {
  const { id, token } = await store(request, "bonbon-pip");
  const email = `e2e.cust.${Date.now()}@example.com`;
  await page.goto(adminUrl(id, "customers"));
  await page.getByRole("button", { name: /new customer/i }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("E2E Customer");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page
    .getByRole("button", { name: /^(save|create|add)/i })
    .last()
    .click();

  await page.getByLabel("Search customers").fill(email);
  await page.getByText(email).first().click();
  await page.getByRole("button", { name: /erase data/i }).click();
  await page.getByRole("button", { name: "Erase", exact: true }).click();

  await expect
    .poll(
      async () =>
        (await get<Customers>(request, token, `/stores/${id}/customers?q=${email}`)).items.length,
    )
    .toBe(0);
});

test("editing a customer's name keeps their tags, notes and marketing opt-in", async ({
  page,
  request,
}) => {
  const { id, token } = await store(request, "bonbon-pip");
  const email = `e2e.edit.${Date.now()}@example.com`;
  const created = await request.post(`${API}/api/v1/stores/${id}/customers`, {
    headers: { authorization: `Bearer ${token}` },
    data: {
      name: "Edit Me",
      email,
      notes: "likes dark chocolate",
      tags: ["vip", "e2e"],
      marketingOptIn: true,
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const customer = (await created.json()).data as { id: string };

  await page.goto(adminUrl(id, "customers"));
  await page.getByLabel("Search customers").fill(email);
  await page.getByText(email).first().click();
  await page.getByRole("button", { name: /^edit/i }).first().click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Edited Name");
  await page
    .getByRole("button", { name: /^(save|update)/i })
    .last()
    .click();

  await expect
    .poll(
      async () =>
        (await get<{ name: string }>(request, token, `/stores/${id}/customers/${customer.id}`))
          .name,
    )
    .toBe("Edited Name");
  const after = await get<{ notes: string; tags: string[]; marketingOptIn: boolean }>(
    request,
    token,
    `/stores/${id}/customers/${customer.id}`,
  );
  expect(after.notes).toBe("likes dark chocolate");
  expect(after.tags).toEqual(["vip", "e2e"]);
  expect(after.marketingOptIn).toBe(true);
});
