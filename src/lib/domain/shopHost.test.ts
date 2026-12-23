import { describe, expect, it } from "vitest";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { shopHostOf, shopRewrite } from "./shopHost";

const studio = ["studio.example.com"];

describe("shop domains", () => {
  it("are every host that is not the studio", () => {
    expect(shopHostOf("rose.tn", studio)).toBe("rose.tn");
    expect(shopHostOf("WWW.Rose.tn", studio)).toBe("rose.tn");
    for (const host of ["studio.example.com", "localhost", "127.0.0.1"])
      expect(shopHostOf(host, studio)).toBeNull();
  });
  it("are off until the studio's host is configured", () =>
    expect(shopHostOf("preview.lovable.app", [])).toBeNull());

  const open = async (origin: string, path: string) => {
    const root = createRootRoute();
    const shop = createRoute({ getParentRoute: () => root, path: "/shop/$storeId/$" });
    const home = createRoute({ getParentRoute: () => root, path: "/shop/$storeId/" });
    const stores = createRoute({ getParentRoute: () => root, path: "/stores" });
    const router = createRouter({
      routeTree: root.addChildren([shop, home, stores]),
      history: createMemoryHistory({ initialEntries: [path] }),
      origin,
      rewrite: shopRewrite((h) => shopHostOf(h, studio)),
    });
    await router.load();
    return router;
  };

  it("route to the store without showing the internal path", async () => {
    const router = await open("https://rose.tn", "/products/oil?s=x");
    expect(router.state.location.pathname).toBe("/shop/rose.tn/products/oil");
    expect(router.state.location.publicHref).toBe("/products/oil?s=x");
    const to = router.buildLocation({
      to: "/shop/$storeId/$",
      params: { storeId: "rose.tn", _splat: "cart" },
    } as never);
    expect(to.publicHref).toBe("/cart");
  });
  it("open the store's home page on /", async () => {
    const router = await open("https://rose.tn", "/");
    expect(router.state.location.pathname).toBe("/shop/rose.tn");
    expect(router.state.location.publicHref).toBe("/");
  });
  it("leave the studio's own routes alone", async () => {
    const router = await open("https://studio.example.com", "/stores");
    expect(router.state.location.pathname).toBe("/stores");
  });
});
