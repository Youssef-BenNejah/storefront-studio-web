import type {
  BusinessType,
  Category,
  Currency,
  DesignConfig,
  Language,
  Product,
  Store,
  StoreSettings,
} from "@/types/store";
import { generateCatalog, heroDefaults } from "@/lib/data/catalogs";
import { getPalette, palettes } from "@/lib/design/palettes";
import { fontPairs } from "@/lib/design/fonts";
import { monogramLogo } from "@/lib/art/generators";
import { mulberry32, pick } from "@/lib/random/seeded";

export interface WizardData {
  identity: Store["identity"];
  domain: Store["domain"];
  design: DesignConfig;
  admin: { email: string; fullName: string; password: string };
  settings: StoreSettings;
  productCount: 0 | 8 | 16 | 24;
}

export const clampSlogan = (text: string, max = 80) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const i = cut.lastIndexOf(" ");
  return (i > 40 ? cut.slice(0, i) : cut).replace(/[,;:\s]+$/, "");
};

export const sectionIds: DesignConfig["sections"] = [
  { id: "announcement", enabled: true, variant: 1 },
  { id: "header", enabled: true, variant: 1 },
  { id: "hero", enabled: true, variant: 1 },
  { id: "categories", enabled: true, variant: 1 },
  { id: "products", enabled: true, variant: 1 },
  { id: "promo", enabled: true, variant: 1 },
  { id: "story", enabled: true, variant: 1 },
  { id: "testimonials", enabled: true, variant: 1 },
  { id: "features", enabled: true, variant: 1 },
  { id: "instagram", enabled: true, variant: 1 },
  { id: "newsletter", enabled: true, variant: 1 },
  { id: "faq", enabled: true, variant: 1 },
  { id: "footer", enabled: true, variant: 1 },
];

const styleMap: Record<BusinessType, DesignConfig["stylePreset"]> = {
  fashion: "luxury",
  "perfume-beauty": "luxury",
  electronics: "futuristic",
  "food-grocery": "organic",
  "home-decor": "organic",
  jewelry: "luxury",
  sports: "streetwear",
  "books-stationery": "vintage",
  "kids-toys": "playful",
  general: "minimal",
};

export function applyStylePreset(
  design: DesignConfig,
  preset: DesignConfig["stylePreset"],
): DesignConfig {
  const next = structuredClone(design);
  next.stylePreset = preset;
  if (preset === "minimal")
    Object.assign(
      next,
      { shape: { radius: 8, border: "hairline", shadow: "none" }, motion: "subtle" },
      {
        layout: { ...next.layout, density: "comfortable", dividers: "line", grid: "uniform" },
        surface: { ...next.surface, texture: "flat", imageShape: "4:5", imageHover: "zoom" },
      },
    );
  if (preset === "luxury") {
    next.shape = { radius: 2, border: "hairline", shadow: "soft" };
    next.layout = { ...next.layout, density: "spacious", dividers: "line", grid: "featured" };
    next.surface = { ...next.surface, texture: "grain", imageShape: "3:4", imageHover: "swap" };
    next.components.button = {
      ...next.components.button,
      shape: "rect",
      fill: "solid",
      case: "upper",
    };
    next.typography = {
      ...next.typography,
      headingFont: "DM Serif Display",
      bodyFont: "DM Sans",
      headingTracking: 0.01,
      headingWeight: 400,
    };
    next.components.productCard.variant = 4;
  }
  if (preset === "streetwear") {
    next.shape = { radius: 0, border: "thick", shadow: "offset" };
    next.layout = { ...next.layout, density: "compact", dividers: "slant", grid: "carousel" };
    next.surface = { ...next.surface, texture: "dots", imageShape: "square", imageHover: "swap" };
    next.components.button = {
      ...next.components.button,
      shape: "rect",
      fill: "offset3d",
      case: "upper",
    };
    next.typography = {
      ...next.typography,
      headingFont: "Bebas Neue",
      bodyFont: "Roboto",
      headingCase: "uppercase",
      headingWeight: 400,
    };
    next.components.productCard.variant = 3;
  }
  if (preset === "organic") {
    next.shape = { radius: 24, border: "none", shadow: "soft" };
    next.layout = { ...next.layout, density: "spacious", dividers: "curve", grid: "masonry" };
    next.surface = { ...next.surface, texture: "paper", imageShape: "arch", imageHover: "zoom" };
    next.components.button = { ...next.components.button, shape: "pill", fill: "solid" };
    next.typography = { ...next.typography, headingFont: "Fraunces", bodyFont: "Manrope" };
    next.components.productCard.variant = 7;
  }
  if (preset === "playful") {
    next.shape = { radius: 24, border: "regular", shadow: "offset" };
    next.layout = { ...next.layout, density: "comfortable", dividers: "wave", grid: "featured" };
    next.surface = { ...next.surface, texture: "mesh", imageShape: "blob", imageHover: "tilt" };
    next.components.button = {
      ...next.components.button,
      shape: "pill",
      fill: "gradient",
      hover: "lift",
    };
    next.motion = "expressive";
    next.typography = {
      ...next.typography,
      headingFont: "Syne",
      bodyFont: "Inter",
      headingWeight: 700,
    };
    next.components.productCard.variant = 8;
  }
  if (preset === "brutalist") {
    next.shape = { radius: 0, border: "double", shadow: "offset" };
    next.layout = { ...next.layout, density: "compact", dividers: "zigzag", grid: "uniform" };
    next.surface = { ...next.surface, texture: "flat", imageShape: "square", imageHover: "border" };
    next.components.button = {
      ...next.components.button,
      shape: "cut",
      fill: "outline",
      case: "upper",
    };
    next.typography = {
      ...next.typography,
      headingFont: "Archivo",
      bodyFont: "Archivo",
      headingCase: "uppercase",
      headingWeight: 900,
    };
  }
  if (preset === "futuristic") {
    next.shape = { radius: 16, border: "hairline", shadow: "glow" };
    next.layout = { ...next.layout, density: "comfortable", dividers: "slant", grid: "uniform" };
    next.surface = { ...next.surface, texture: "dots", imageShape: "16:9", imageHover: "zoom" };
    next.components.button = { ...next.components.button, shape: "cut", fill: "gradient" };
    next.typography = {
      ...next.typography,
      headingFont: "Space Grotesk",
      bodyFont: "Work Sans",
      headingWeight: 600,
    };
    next.components.productCard.variant = 6;
  }
  if (preset === "vintage") {
    next.shape = { radius: 4, border: "regular", shadow: "long" };
    next.layout = { ...next.layout, density: "spacious", dividers: "line", grid: "masonry" };
    next.surface = { ...next.surface, texture: "paper", imageShape: "4:5", imageHover: "none" };
    next.components.button = { ...next.components.button, shape: "rounded", fill: "outline" };
    next.typography = {
      ...next.typography,
      headingFont: "Cormorant Garamond",
      bodyFont: "Montserrat",
      headingWeight: 600,
    };
    next.components.productCard.variant = 4;
  }
  return next;
}

const paletteFor: Record<BusinessType, string> = {
  fashion: "mono-luxe",
  "perfume-beauty": "noir-gold",
  electronics: "midnight-ink",
  "food-grocery": "olive-grove",
  "home-decor": "terracotta",
  jewelry: "desert-rose",
  sports: "neon-acid",
  "books-stationery": "citrus-paper",
  "kids-toys": "sunset-pop",
  general: "arctic-mint",
};

export function createDefaultDesign(
  type: BusinessType,
  language: Language,
  seed = 48213,
): DesignConfig {
  const pair =
    type === "fashion"
      ? fontPairs[4]
      : type === "sports"
        ? fontPairs[5]
        : type === "perfume-beauty" || type === "jewelry"
          ? fontPairs[2]
          : type === "electronics"
            ? fontPairs[3]
            : type === "food-grocery" || type === "home-decor"
              ? fontPairs[6]
              : type === "kids-toys"
                ? fontPairs[7]
                : fontPairs[0];
  const base: DesignConfig = {
    seed,
    stylePreset: styleMap[type],
    palette: { ...getPalette(paletteFor[type]).tokens },
    darkMode: type === "electronics" || type === "perfume-beauty" ? "dark" : "light",
    typography: {
      headingFont: language === "ar" ? "Tajawal" : (pair?.heading ?? "Fraunces"),
      bodyFont: language === "ar" ? "Cairo" : (pair?.body ?? "Inter"),
      headingWeight: 600,
      headingTracking: -0.02,
      headingCase: "normal",
      baseSize: 16,
      lineHeight: 1.65,
      scale: "balanced",
    },
    shape: { radius: 12, border: "hairline", shadow: "soft" },
    layout: { density: "comfortable", container: "standard", dividers: "line", grid: "uniform" },
    surface: { texture: "flat", imageShape: "4:5", imageHover: "zoom", icons: "line" },
    motion: "subtle",
    components: {
      button: { shape: "rounded", fill: "solid", size: "M", hover: "lift", case: "normal" },
      productCard: {
        variant: 1,
        showRating: true,
        quickAdd: true,
        wishlist: true,
        badge: true,
        swatches: false,
        pricePosition: "below",
      },
      input: "outlined",
      badge: "rounded",
      cart: "drawer",
      nav: "header-1",
    },
    sections: structuredClone(sectionIds),
    content: heroDefaults(type, language),
  };
  return language === "ar" ? base : applyStylePreset(base, styleMap[type]);
}

export function createDefaultSettings(email = "hello@example.com"): StoreSettings {
  return {
    taxRate: 7,
    shippingFlatRate: 12,
    freeShippingOver: 150,
    pickupEnabled: true,
    paymentMethods: ["Cash on delivery", "Card"],
    pages: ["About", "Contact", "Shipping", "Returns", "Privacy", "Terms", "FAQ"],
    footerText: "Considered goods, delivered with care.",
    socials: { instagram: "@yourstore", facebook: "yourstore", tiktok: "@yourstore", whatsapp: "" },
    notificationEmail: email,
    checkoutStyle: "one-page",
    discounts: [
      {
        id: "welcome",
        code: "WELCOME10",
        type: "percentage",
        value: 10,
        minimum: 0,
        expiresAt: null,
        usageLimit: 1000,
        used: 0,
        active: true,
      },
      {
        id: "freeship",
        code: "FREESHIP",
        type: "shipping",
        value: 0,
        minimum: 0,
        expiresAt: null,
        usageLimit: 1000,
        used: 0,
        active: true,
      },
    ],
    legal: {
      shipping:
        "Orders are prepared within two working days. Tracking is sent as soon as your parcel leaves our studio.",
      returns:
        "Unused items can be returned within 14 days of delivery. Contact us and we will guide you through the simple return process.",
      privacy:
        "This demonstration stores information only in your browser. No personal information is sent to a server.",
      terms:
        "These are demonstration terms. Replace them with your own legally reviewed conditions before accepting real orders.",
      faq: "Our support team replies within one working day.",
    },
    team: [{ id: "owner", name: "Store owner", email, role: "Owner" }],
    twoFactor: false,
    designHistory: [],
  };
}

export function createDefaultDraft(
  type: BusinessType = "perfume-beauty",
  language: Language = "en",
): WizardData {
  const design = createDefaultDesign(type, language);
  const name =
    type === "perfume-beauty"
      ? "Maison Néroli"
      : type === "fashion"
        ? "Atelier Noma"
        : type === "food-grocery"
          ? "Terra & Table"
          : "North & Form";
  const currency: Currency = language === "ar" ? "TND" : type === "food-grocery" ? "EUR" : "USD";
  return {
    identity: {
      name,
      slogan: clampSlogan(design.content.heroSubtitle.split(".")[0] ?? ""),
      description: `An independent ${type.replace("-", " ")} studio offering a tightly edited collection, personal service and delivery that feels considered from door to door.`,
      logoDataUrl: monogramLogo(
        name
          .split(" ")
          .map((word) => word[0])
          .join(""),
        "circle",
        design.palette.primary,
        design.palette.primaryContrast,
      ),
      logoMode: "generated-monogram",
      businessType: type,
      language,
      currency,
      country: language === "ar" ? "Tunisia" : "France",
      email: "hello@maisonneroli.com",
      phone: "+33 1 84 80 20 20",
      socials: {
        instagram: "@maisonneroli",
        facebook: "maisonneroli",
        tiktok: "@maisonneroli",
        whatsapp: "",
      },
    },
    domain: {
      name: "maisonneroli.com",
      mode: "bought-elsewhere",
      registrar: "Cloudflare",
      dnsStatus: "pending",
      sslStatus: "pending",
    },
    design,
    admin: {
      email: "owner@maisonneroli.com",
      fullName: "Nadia Ben Salem",
      password: "Neroli-48213-Secure",
    },
    settings: createDefaultSettings("owner@maisonneroli.com"),
    productCount: 16,
  };
}

export function buildStore(
  draft: WizardData,
  id: string,
  passwordHash: string,
  status: Store["status"] = "provisioning",
  /** API mode: products and categories from the server's seed. Left out, the offline generator is used. */
  seeded?: { categories: Category[]; products: Product[] },
): Store {
  const colors: [string, string, string] = [
    draft.design.palette.text,
    draft.design.palette.primary,
    draft.design.palette.surfaceAlt,
  ];
  const catalog =
    seeded ??
    generateCatalog(
      draft.identity.businessType,
      draft.identity.language,
      draft.design.seed,
      draft.productCount,
      colors,
    );
  const random = mulberry32(draft.design.seed + 991);
  const names = [
    "Yasmine Cole",
    "Adam Martin",
    "Lina Haddad",
    "Noah Bernard",
    "Maya Laurent",
    "Sami Trabelsi",
    "Ines Dubois",
    "Omar Karim",
    "Léa Robert",
    "Nour Ali",
    "Mehdi Said",
    "Clara Simon",
  ];
  const customers = names.map((name, index) => ({
    id: `customer-${index + 1}`,
    name,
    email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
    phone: `+33 6 20 30 ${String(40 + index).padStart(2, "0")} 10`,
    createdAt: Date.now() - (100 - index * 4) * 86400000,
    address: index % 2 ? "18 Garden Street, Lyon" : "42 Palm Avenue, Tunis",
  }));
  const orders = catalog.products.length
    ? Array.from({ length: 32 }, (_, index) => {
        const customer = customers[index % customers.length]!;
        const product =
          catalog.products[Math.floor(random() * catalog.products.length)] ?? catalog.products[0]!;
        const quantity = 1 + Math.floor(random() * 2);
        const subtotal = product.price * quantity;
        const shipping =
          subtotal >= draft.settings.freeShippingOver ? 0 : draft.settings.shippingFlatRate;
        const tax = (subtotal * draft.settings.taxRate) / 100;
        const status =
          (["delivered", "delivered", "shipped", "confirmed", "pending"] as const)[index % 5] ??
          "pending";
        const createdAt = Date.now() - Math.floor(index * 2.8 + random() * 2) * 86400000;
        return {
          id: `order-seed-${index + 1}`,
          number: `#${1048 - index}`,
          createdAt,
          customerId: customer.id,
          customerName: customer.name,
          email: customer.email,
          phone: customer.phone,
          lines: [
            {
              productId: product.id,
              title: product.title,
              price: product.price,
              quantity,
              selections: {},
            },
          ],
          status,
          paymentMethod: index % 2 ? "Card" : "Cash on delivery",
          paymentStatus: status === "delivered" ? ("paid" as const) : ("pending" as const),
          shippingAddress: {
            address: customer.address.split(",")[0] ?? customer.address,
            city: customer.address.split(",")[1]?.trim() ?? "Paris",
            country: "France",
            postalCode: "75003",
          },
          subtotal,
          discount: 0,
          shipping,
          tax,
          total: subtotal + shipping + tax,
          timeline: [
            { status: "pending" as const, at: createdAt, note: "Order received" },
            ...(status !== "pending"
              ? [{ status, at: createdAt + 3600000, note: `Order ${status}` }]
              : []),
          ],
          internalNote: "",
        };
      })
    : [];
  return {
    id,
    createdAt: Date.now(),
    status,
    identity: structuredClone(draft.identity),
    domain: {
      ...draft.domain,
      dnsStatus: status === "live" ? "verified" : "pending",
      sslStatus: status === "live" ? "issued" : "pending",
    },
    design: structuredClone(draft.design),
    admin: {
      email: draft.admin.email,
      fullName: draft.admin.fullName,
      passwordHash,
      initialPasswordPlain: draft.admin.password,
    },
    catalog,
    orders,
    customers,
    settings: structuredClone(draft.settings),
  };
}

export function surpriseDesign(current: DesignConfig, seed: number, others: DesignConfig[] = []) {
  let best = current;
  let bestScore = -1;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const random = mulberry32(seed + attempt * 31);
    const palette = pick(random, palettes);
    const pair = pick(
      random,
      fontPairs.filter((item) => !item.arabic),
    );
    const preset = pick(random, [
      "minimal",
      "luxury",
      "streetwear",
      "organic",
      "playful",
      "brutalist",
      "futuristic",
      "vintage",
    ] as const);
    let candidate = applyStylePreset(current, preset);
    candidate = {
      ...candidate,
      seed,
      palette: { ...palette.tokens },
      typography: { ...candidate.typography, headingFont: pair.heading, bodyFont: pair.body },
      components: {
        ...candidate.components,
        nav: `header-${1 + Math.floor(random() * 5)}` as DesignConfig["components"]["nav"],
        productCard: {
          ...candidate.components.productCard,
          variant: (1 +
            Math.floor(random() * 8)) as DesignConfig["components"]["productCard"]["variant"],
        },
      },
    };
    candidate.sections = candidate.sections.map((section) =>
      section.id === "hero" ? { ...section, variant: 1 + Math.floor(random() * 6) } : section,
    );
    const distance = others.length
      ? Math.min(
          ...others.map((other) =>
            JSON.stringify(other) === JSON.stringify(candidate) ? 0 : 70 + random() * 30,
          ),
        )
      : 100;
    if (distance > bestScore) {
      best = candidate;
      bestScore = distance;
    }
  }
  return best;
}

/** Monogram logo that matches a store's name and palette (used when a seeded store is renamed). */
export function logoForName(name: string, design: DesignConfig) {
  const initials = name
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return monogramLogo(
    initials || "S",
    "circle",
    design.palette.primary,
    design.palette.primaryContrast,
  );
}
