import { expect, test, adminUrl, get, store } from "./helpers";

type Products = { items: { id: string; title: string; stock: number }[] };

test("an admin adds stock with a reason and the new level is saved", async ({ page, request }) => {
  const { id, token } = await store(request, "bonbon-pip");
  const list = await get<Products>(request, token, `/stores/${id}/products?pageSize=1&sort=title`);
  const product = list.items[0]!;
  await page.goto(adminUrl(id, "products"));
  await page.getByLabel(`Adjust stock of ${product.title}`).click();
  await page.getByRole("spinbutton").first().fill("3");
  await page
    .getByRole("textbox", { name: /reason|note/i })
    .first()
    .fill("e2e restock");
  await page
    .getByRole("button", { name: /^(save|apply|adjust)/i })
    .last()
    .click();
  await expect
    .poll(
      async () =>
        (await get<{ stock: number }>(request, token, `/stores/${id}/products/${product.id}`))
          .stock,
    )
    .toBe(product.stock + 3);
});

test("stock cannot be taken below zero", async ({ page, request }) => {
  const { id, token } = await store(request, "bonbon-pip");
  const list = await get<Products>(request, token, `/stores/${id}/products?pageSize=1&sort=title`);
  const product = list.items[0]!;
  await page.goto(adminUrl(id, "products"));
  await page.getByLabel(`Adjust stock of ${product.title}`).click();
  await page
    .getByRole("spinbutton")
    .first()
    .fill(String(-(product.stock + 50)));
  await page
    .getByRole("button", { name: /^(save|apply|adjust)/i })
    .last()
    .click();
  await expect(page.getByText(/below zero/i)).toBeVisible();
});
