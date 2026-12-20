import { expect, test, adminUrl, API, get, store } from "./helpers";

type Design = { published: { version: number; config: { darkMode?: string } }; draft: unknown };

test("a quick theme-mode publish leaves no draft behind (the editor stays on 'Published')", async ({
  request,
}) => {
  const { id, token } = await store(request, "ridge-outdoor");
  const before = await get<Design>(request, token, `/stores/${id}/design`);
  const original = before.published.config.darkMode ?? "light";
  const flip = original === "dark" ? "light" : "dark";
  const res = await request.patch(`${API}/api/v1/stores/${id}/design/theme-mode`, {
    headers: { authorization: `Bearer ${token}` },
    data: { darkMode: flip },
  });
  expect(res.ok()).toBeTruthy();
  const after = await get<Design>(request, token, `/stores/${id}/design`);
  expect(after.published.config.darkMode).toBe(flip);
  expect(after.published.version).toBeGreaterThan(before.published.version);
  expect(after.draft, "no draft is left open").toBeNull();
  // put it back so the suite leaves the store as it found it
  await request.patch(`${API}/api/v1/stores/${id}/design/theme-mode`, {
    headers: { authorization: `Bearer ${token}` },
    data: { darkMode: original },
  });
});

test("the appearance page opens on a published design", async ({ page, request }) => {
  const { id } = await store(request, "ridge-outdoor");
  await page.goto(adminUrl(id, "appearance"));
  await expect(page.getByText(/published/i).first()).toBeVisible();
});
