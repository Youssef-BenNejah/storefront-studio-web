import { describe, expect, it } from "vitest";
import {
  categoryFromApi,
  discountFromApi,
  discountToRequest,
  fallbackArt,
  productFromApi,
  productToRequest,
  type ApiProduct,
} from "./catalog";

const fallback = fallbackArt("fashion", ["#111111", "#222222", "#333333"]);

const wire: ApiProduct = {
  id: "p1",
  slug: "linen-shirt",
  title: "Linen shirt",
  description: null,
  price: 49.9,
  compareAtPrice: null,
  stock: 3,
  sku: "SKU-1",
  categoryId: "c1",
  images: [
    {
      art: { kind: "fashion", variant: 2, view: 1, colors: ["#aa0000", "#00aa00", "#0000aa"] },
      position: 0,
    },
    { assetId: "a1", url: "http://localhost:8090/media/a1.webp", alt: "Front", position: 1 },
  ],
  tags: ["new"],
  rating: 4.5,
  reviewCount: 2,
  variants: [{ id: "v1", name: "Size", options: ["S", "M"] }],
  status: "active",
  seoTitle: null,
  seoDescription: null,
  lowStockThreshold: null,
  createdAt: null,
  updatedAt: null,
};

describe("catalog mappers", () => {
  it("maps a product and its images to what the UI holds", () => {
    const p = productFromApi(wire, fallback);
    expect(p.description).toBe("");
    expect(p.images[0]).toMatchObject({
      kind: "fashion",
      variant: 2,
      colors: ["#aa0000", "#00aa00", "#0000aa"],
    });
    expect(p.images[0]?.src).toBeUndefined();
    // an uploaded photo has no art of its own: it borrows the store's, keeps its url and asset id
    expect(p.images[1]).toMatchObject({
      src: "http://localhost:8090/media/a1.webp",
      assetId: "a1",
      alt: "Front",
    });
    expect(p.images[1]?.kind).toBe("fashion");
  });

  it("treats anything that is not active as a draft", () => {
    expect(productFromApi({ ...wire, status: "archived" }, fallback).status).toBe("draft");
  });

  it("builds a request without ids, with positions, and asset images addressed by asset", () => {
    const body = productToRequest(productFromApi(wire, fallback)) as {
      id?: string;
      images: { assetId?: string; art: { src?: string }; position: number }[];
      seoTitle: string;
    };
    expect(body.id).toBeUndefined();
    expect(body.images.map((i) => i.position)).toEqual([0, 1]);
    expect(body.images[1]?.assetId).toBe("a1");
    expect(body.images[1]?.art.src).toBeUndefined();
    expect(body.seoTitle).toBe("Linen shirt");
  });

  it("keeps the photo url of catalog art that has no asset", () => {
    const p = productFromApi(
      {
        ...wire,
        images: [
          {
            art: {
              kind: "fashion",
              variant: 0,
              view: 0,
              colors: ["#1", "#2", "#3"],
              src: "https://cdn.example/x.jpg",
            },
            position: 0,
          },
        ],
      },
      fallback,
    );
    const body = productToRequest(p) as { images: { art: { src?: string } }[] };
    expect(body.images[0]?.art.src).toBe("https://cdn.example/x.jpg");
  });

  it("omits the slug for a new product so the server derives it", () => {
    const body = productToRequest({ ...productFromApi(wire, fallback), slug: "" });
    expect("slug" in body).toBe(false);
  });

  it("maps discounts both ways (shipping carries no value, usageLimit 0 stays unlimited)", () => {
    const d = discountFromApi({
      id: "d1",
      code: "FREE",
      type: "shipping",
      value: 0,
      minimum: 0,
      expiresAt: "2030-01-01T00:00:00Z",
      usageLimit: 0,
      used: 2,
      active: true,
      expired: false,
    });
    expect(d.expiresAt).toBe(Date.parse("2030-01-01T00:00:00Z"));
    const req = discountToRequest({ ...d, code: "free", value: 9 });
    expect(req).toMatchObject({
      code: "FREE",
      value: 0,
      usageLimit: 0,
      expiresAt: "2030-01-01T00:00:00.000Z",
    });
  });

  it("carries visibility and product counts of a category", () => {
    const c = categoryFromApi(
      {
        id: "c1",
        name: "Shirts",
        slug: "shirts",
        description: null,
        art: null,
        imageAssetId: null,
        imageUrl: null,
        position: 0,
        visible: false,
        productCount: 4,
      },
      fallback,
    );
    expect(c).toMatchObject({ visible: false, productCount: 4, description: "" });
  });
});
