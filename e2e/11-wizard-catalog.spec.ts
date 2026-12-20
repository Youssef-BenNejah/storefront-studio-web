import { expect, test } from "./helpers";

test("the wizard preview gets its products from the API and never downloads the bundled catalog", async ({
  page,
}) => {
  const requested: string[] = [];
  page.on("request", (r) => requested.push(r.url()));
  const seed = page.waitForResponse((r) => r.url().includes("/reference/catalog-seed") && r.ok());
  await page.goto("/create");
  await seed;
  await expect(page.locator("article").first()).toBeVisible();
  expect(requested.filter((u) => /realCatalog/i.test(u))).toEqual([]);
});
