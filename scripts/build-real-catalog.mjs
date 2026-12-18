/**
 * Builds src/lib/data/realCatalog.json: real products with real photos for every business type.
 * Sources (all public, documented APIs):
 *   - dummyjson.com products (product photos on cdn.dummyjson.com)
 *   - openlibrary.org search + covers.openlibrary.org (real book covers)
 *   - commons.wikimedia.org (Wikimedia Commons photos, used for toys and stationery)
 * Run: node scripts/build-real-catalog.mjs
 */
import fs from "node:fs";

const UA = { "User-Agent": "StorefrontStudioDemo/1.0 (catalog build script)" };
const get = async (url, tries = 4) => {
  for (let i = 0; i < tries; i += 1) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r?.ok) return r.json();
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  throw new Error(`failed: ${url}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = (en, fr, ar) => ({ en, fr, ar });

const dj = (
  await get(
    "https://dummyjson.com/products?limit=0&select=title,description,category,price,rating,tags,images,thumbnail,brand,discountPercentage",
  )
).products;
const fromDj = (cats, filter = () => true) =>
  dj
    .filter((p) => cats.includes(p.category) && filter(p))
    .map((p) => ({
      title: p.title,
      description: p.description.slice(0, 260),
      price: Math.round(p.price * 100) / 100,
      rating: Math.round(p.rating * 10) / 10,
      brand: p.brand ?? "",
      images: [p.thumbnail, ...p.images.filter((i) => i !== p.thumbnail)].slice(0, 3),
    }));
const has = (re) => (p) => re.test(p.title);

async function books(query, limit = 8) {
  try {
    return await booksInner(query, limit);
  } catch (e) {
    console.warn("books failed", query, e.message);
    return [];
  }
}
async function booksInner(query, limit) {
  const j = await get(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&fields=title,author_name,cover_i,first_publish_year&limit=${limit * 3}&has_fulltext=false`,
  );
  const seen = new Set();
  const out = [];
  for (const d of j.docs) {
    if (!d.cover_i || seen.has(d.title)) continue;
    seen.add(d.title);
    out.push({
      title: d.title.slice(0, 70),
      description: `${d.title} by ${(d.author_name ?? ["Various authors"])[0]}${d.first_publish_year ? `, first published ${d.first_publish_year}` : ""}. A reader favourite.`,
      price: 12 + ((d.cover_i % 17) + 3),
      rating: 4.2 + (d.cover_i % 8) / 10,
      brand: (d.author_name ?? [""])[0],
      images: [`https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`],
    });
    if (out.length >= limit) break;
  }
  await sleep(300);
  return out;
}

async function commons(query, n = 4, price = 20) {
  try {
    return await commonsInner(query, n, price);
  } catch (e) {
    console.warn("commons failed", query, e.message);
    return [];
  }
}
async function commonsInner(query, n, price) {
  const words = query
    .toLowerCase()
    .split(" ")
    .filter((w) => w.length > 3);
  const label =
    {
      "wooden toy train": "Wooden train set",
      "wooden toy blocks": "Wooden building blocks",
      "teddy bear toy": "Teddy bear",
      "plush toy rabbit": "Plush bunny",
      "crayons children": "Crayon set",
      "lego bricks": "Brick building set",
      "jigsaw puzzle": "Jigsaw puzzle",
      "abacus toy": "Counting abacus",
      "kite flying": "Flying kite",
      "kick scooter child": "Kids kick scooter",
      "fountain pen": "Fountain pen",
      "notebook stationery": "Notebook",
      "coloured pencils": "Coloured pencils",
    }[query] ?? query;
  const tags = ["Classic", "Heritage", "Studio", "Deluxe", "Signature"];
  const j = await get(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(query + " filetype:bitmap")}&gsrnamespace=6&gsrlimit=${n * 4}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640`,
  );
  const pages = Object.values(j.query?.pages ?? {}).sort((a, b) => a.index - b.index);
  const out = [];
  for (const p of pages) {
    const i = p.imageinfo?.[0];
    if (!/(IMG|DSC|PXL)_?\d+|Hastie|Westminster|Museum|Collection/i.test("") && false) continue;
    const low = p.title.toLowerCase();
    if (
      !words.some((w) => low.includes(w.replace(/s$/, ""))) ||
      /museum|collection|hastie|westminster|smithsonian|leiden/.test(low)
    )
      continue;
    if (!i || !/jpeg/.test(i.mime) || i.width < 700 || i.height < 500 || !i.thumburl) continue;
    const name = p.title
      .replace(/^File:/, "")
      .replace(/\.[a-z]+$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s*\d+$/, "");
    out.push({
      title: `${label} · ${tags[out.length % tags.length]}`,
      description: `${label}: ${name}. Photograph via Wikimedia Commons.`,
      price: price + out.length * 7,
      rating: 4.5,
      brand: "",
      images: [i.thumburl.split("?")[0]],
    });
    if (out.length >= n) break;
  }
  await sleep(400);
  return out;
}

const group = (id, name, items) => ({ id, name, items });
const catalog = {};

catalog.fashion = [
  group("dresses", t("Dresses", "Robes", "فساتين"), fromDj(["womens-dresses"])),
  group("tops", t("Tops", "Hauts", "بلايز"), fromDj(["tops"])),
  group("shirts", t("Shirts", "Chemises", "قمصان"), fromDj(["mens-shirts"])),
  group("shoes", t("Shoes", "Chaussures", "أحذية"), [
    ...fromDj(["womens-shoes"]),
    ...fromDj(["mens-shoes"]),
  ]),
  group("bags", t("Bags", "Sacs", "حقائب"), fromDj(["womens-bags"])),
  group("sunglasses", t("Sunglasses", "Lunettes", "نظارات شمسية"), fromDj(["sunglasses"])),
];
catalog["perfume-beauty"] = [
  group("fragrances", t("Fragrances", "Parfums", "عطور"), fromDj(["fragrances"])),
  group("makeup", t("Makeup", "Maquillage", "مكياج"), fromDj(["beauty"])),
  group("skincare", t("Skincare", "Soins", "العناية بالبشرة"), fromDj(["skin-care"])),
];
catalog.electronics = [
  group("phones", t("Smartphones", "Smartphones", "هواتف ذكية"), fromDj(["smartphones"])),
  group("laptops", t("Laptops", "Ordinateurs", "حواسيب محمولة"), fromDj(["laptops"])),
  group("tablets", t("Tablets", "Tablettes", "أجهزة لوحية"), fromDj(["tablets"])),
  group(
    "accessories",
    t("Accessories", "Accessoires", "إكسسوارات"),
    fromDj(["mobile-accessories"]),
  ),
];
const groc = fromDj(["groceries"]);
const take = (re) => groc.filter((p) => re.test(p.title));
catalog["food-grocery"] = [
  group(
    "produce",
    t("Fruit & veg", "Fruits & légumes", "فواكه وخضروات"),
    take(/apple|cucumber|pepper|chili|kiwi|lemon|mulberry|potato|onion|strawberry/i),
  ),
  group(
    "protein",
    t("Meat, fish & eggs", "Viandes, poissons & œufs", "لحوم وأسماك وبيض"),
    take(/beef|chicken|fish|egg/i),
  ),
  group("pantry", t("Pantry", "Épicerie", "المؤونة"), take(/oil|rice|honey/i)),
  group(
    "drinks",
    t("Drinks & dairy", "Boissons & laitages", "مشروبات وألبان"),
    take(/juice|drink|water|milk|nescafe|coffee/i),
  ),
  group(
    "treats",
    t("Treats & fitness", "Plaisirs & forme", "حلويات ولياقة"),
    take(/ice cream|protein/i),
  ),
  group(
    "household",
    t("Home & pets", "Maison & animaux", "المنزل والحيوانات"),
    take(/cat food|dog food|tissue/i),
  ),
];
const kitchen = fromDj(["kitchen-accessories"]);
catalog["home-decor"] = [
  group("furniture", t("Furniture", "Mobilier", "أثاث"), fromDj(["furniture"])),
  group("decor", t("Decor", "Décoration", "ديكور"), fromDj(["home-decoration"])),
  group(
    "cookware",
    t("Cookware", "Ustensiles de cuisson", "أواني الطهي"),
    kitchen.filter(
      has(
        /pan|pot|skillet|wok|grill|kettle|baking|tray|oven|steamer|cooker|mold|mould|colander|strainer/i,
      ),
    ),
  ),
  group(
    "tools",
    t("Kitchen tools", "Accessoires de cuisine", "أدوات المطبخ"),
    kitchen.filter(
      (p) =>
        !/pan|pot|skillet|wok|grill|kettle|baking|tray|oven|steamer|cooker|mold|mould|colander|strainer/i.test(
          p.title,
        ),
    ),
  ),
];
catalog.jewelry = [
  group("jewellery", t("Jewellery", "Bijoux", "مجوهرات"), fromDj(["womens-jewellery"])),
  group(
    "women-watches",
    t("Women’s watches", "Montres femme", "ساعات نسائية"),
    fromDj(["womens-watches"]),
  ),
  group(
    "men-watches",
    t("Men’s watches", "Montres homme", "ساعات رجالية"),
    fromDj(["mens-watches"]),
  ),
  group("sunglasses", t("Sunglasses", "Lunettes", "نظارات"), fromDj(["sunglasses"])),
];
const sp = fromDj(["sports-accessories"]);
const inSp = (re) => sp.filter((p) => re.test(p.title));
const rest = sp.filter((p) => !/ball|bat|racket|racquet|club|glove|helmet|shoe/i.test(p.title));
catalog.sports = [
  group("balls", t("Balls", "Ballons", "كرات"), inSp(/ball/i)),
  group(
    "rackets",
    t("Bats & rackets", "Raquettes & battes", "مضارب"),
    inSp(/bat|racket|racquet|club/i),
  ),
  group(
    "protect",
    t("Gloves & protection", "Gants & protection", "قفازات وحماية"),
    inSp(/glove|helmet/i),
  ),
  group(
    "footwear",
    t("Footwear", "Chaussures", "أحذية"),
    fromDj(["mens-shoes"], has(/sport|nike|puma|adidas|running|air/i)),
  ),
  group("gear", t("Training gear", "Équipement", "معدات التدريب"), rest),
];
catalog["books-stationery"] = [
  group("fiction", t("Fiction", "Fiction", "روايات"), await books("subject:fiction", 8)),
  group("design", t("Art & design", "Art & design", "فن وتصميم"), await books("subject:design", 8)),
  group("cooking", t("Cooking", "Cuisine", "طبخ"), await books("subject:cooking", 8)),
  group("science", t("Science", "Sciences", "علوم"), await books("subject:science", 8)),
  group("history", t("History", "Histoire", "تاريخ"), await books("subject:history", 8)),
  group("stationery", t("Stationery", "Papeterie", "قرطاسية"), [
    ...(await commons("fountain pen", 3, 24)),
    ...(await commons("notebook stationery", 3, 14)),
    ...(await commons("coloured pencils", 2, 9)),
  ]),
];
catalog["kids-toys"] = [
  group("wooden", t("Wooden toys", "Jouets en bois", "ألعاب خشبية"), [
    ...(await commons("wooden toy train", 3, 38)),
    ...(await commons("wooden toy blocks", 3, 29)),
  ]),
  group("soft", t("Soft toys", "Peluches", "ألعاب قماشية"), [
    ...(await commons("teddy bear toy", 4, 22)),
    ...(await commons("plush toy rabbit", 2, 18)),
  ]),
  group("creative", t("Creative play", "Jeux créatifs", "ألعاب إبداعية"), [
    ...(await commons("crayons children", 2, 9)),
    ...(await commons("lego bricks", 3, 45)),
  ]),
  group("learning", t("Learning", "Apprentissage", "التعلم"), [
    ...(await commons("jigsaw puzzle", 3, 19)),
    ...(await commons("abacus toy", 2, 16)),
  ]),
  group("outdoor", t("Outdoor", "Plein air", "الهواء الطلق"), [
    ...(await commons("kite flying", 2, 17)),
    ...(await commons("kick scooter child", 2, 59)),
  ]),
  group(
    "books",
    t("Picture books", "Livres illustrés", "كتب مصورة"),
    await books("subject:picture books", 6),
  ),
];
catalog.general = [
  group("bags", t("Bags", "Sacs", "حقائب"), fromDj(["womens-bags"])),
  group("home", t("Home", "Maison", "المنزل"), [
    ...fromDj(["home-decoration"]),
    ...fromDj(["furniture"]),
  ]),
  group("tech", t("Tech", "Tech", "تقنية"), fromDj(["mobile-accessories"]).slice(0, 8)),
  group("kitchen", t("Kitchen", "Cuisine", "المطبخ"), kitchen.slice(0, 8)),
  group("beauty", t("Beauty", "Beauté", "جمال"), [...fromDj(["skin-care"]), ...fromDj(["beauty"])]),
  group("outdoors", t("Sport", "Sport", "رياضة"), sp.slice(0, 8)),
];

for (const [type, groups] of Object.entries(catalog)) {
  catalog[type] = groups.filter((g) => g.items.length > 0);
  console.log(type, catalog[type].map((g) => `${g.id}:${g.items.length}`).join(" "));
}
fs.writeFileSync(
  new URL("../src/lib/data/realCatalog.json", import.meta.url),
  JSON.stringify(catalog),
);
console.log("written", (JSON.stringify(catalog).length / 1024).toFixed(0) + " KB");
