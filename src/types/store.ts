export type StoreStatus = "provisioning" | "live";
export type BusinessType =
  | "fashion"
  | "perfume-beauty"
  | "electronics"
  | "food-grocery"
  | "home-decor"
  | "jewelry"
  | "sports"
  | "books-stationery"
  | "kids-toys"
  | "general";
export type Language = "en" | "fr" | "ar";
export type Currency = "TND" | "EUR" | "USD" | "MAD" | "DZD" | "AED" | "SAR";

export interface PaletteTokens {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryContrast: string;
  secondary: string;
  accent: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
}

export interface ArtDescriptor {
  kind: BusinessType;
  variant: number;
  view: number;
  colors: [string, string, string];
  /** Optional uploaded image (data URL, or the API media URL) that replaces the generated art. */
  src?: string;
  /** API mode: the uploaded media asset behind `src`. */
  assetId?: string;
  /** API mode: responsive widths of `src`, ready for the `srcset` attribute. */
  srcset?: string;
  /** The photo's own size, so its space is reserved before it loads. */
  w?: number;
  h?: number;
  /** A tiny blurred JPEG data URL and the average colour, shown while the photo loads. */
  placeholder?: string;
  dominant?: string;
  alt?: string;
}

export interface Variant {
  id: string;
  name: string;
  options: string[];
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  sku: string;
  categoryId: string;
  images: ArtDescriptor[];
  tags: string[];
  rating: number;
  reviewCount: number;
  variants: Variant[];
  status: "active" | "draft";
  seoTitle: string;
  seoDescription: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  art: ArtDescriptor;
  /** API mode only: hidden categories stay out of the storefront. */
  visible?: boolean;
  /** API mode only: number of products the server counts in it. */
  productCount?: number;
}

export interface CartLine {
  productId: string;
  quantity: number;
  selections: Record<string, string>;
}

export interface OrderLine {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  selections: Record<string, string>;
  /** API mode: the picture the order froze at purchase time. */
  image?: string;
}

export type OrderStatus = "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";

export interface Order {
  id: string;
  number: string;
  createdAt: number;
  customerId: string;
  customerName: string;
  email: string;
  phone: string;
  lines: OrderLine[];
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: "pending" | "paid" | "refunded";
  shippingAddress: { address: string; city: string; country: string; postalCode: string };
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  coupon?: string;
  timeline: { status: OrderStatus; at: number; note: string }[];
  internalNote: string;
  trackingNumber?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: number;
  address: string;
}

export interface Discount {
  id: string;
  code: string;
  type: "percentage" | "fixed" | "shipping";
  value: number;
  minimum: number;
  expiresAt: number | null;
  usageLimit: number;
  used: number;
  active: boolean;
}

export interface StoreSettings {
  taxRate: number;
  shippingFlatRate: number;
  freeShippingOver: number;
  pickupEnabled: boolean;
  paymentMethods: string[];
  pages: string[];
  footerText: string;
  socials: { instagram?: string; facebook?: string; tiktok?: string; whatsapp?: string };
  notificationEmail: string;
  checkoutStyle: "one-page" | "three-step";
  discounts: Discount[];
  legal: Record<string, string>;
  team: { id: string; name: string; email: string; role: "Owner" | "Manager" | "Support" }[];
  twoFactor: boolean;
  designHistory: { id: string; createdAt: number; design: DesignConfig }[];
}

export type SectionId =
  | "announcement"
  | "header"
  | "hero"
  | "categories"
  | "products"
  | "promo"
  | "story"
  | "testimonials"
  | "features"
  | "instagram"
  | "newsletter"
  | "faq"
  | "footer";

export interface DesignConfig {
  seed: number;
  stylePreset:
    | "minimal"
    | "luxury"
    | "streetwear"
    | "organic"
    | "playful"
    | "brutalist"
    | "futuristic"
    | "vintage";
  palette: PaletteTokens;
  darkMode: "light" | "dark" | "both";
  typography: {
    headingFont: string;
    bodyFont: string;
    headingWeight: 400 | 500 | 600 | 700 | 800 | 900;
    headingTracking: number;
    headingCase: "normal" | "uppercase" | "smallcaps";
    baseSize: 14 | 15 | 16 | 17;
    lineHeight: number;
    scale: "compact" | "balanced" | "airy";
  };
  shape: {
    radius: number;
    border: "none" | "hairline" | "regular" | "thick" | "double";
    shadow: ShadowStyle;
  };
  layout: {
    density: "compact" | "comfortable" | "spacious" | "airy";
    container: "narrow" | "standard" | "wide" | "full";
    dividers: DividerStyle;
    grid: "uniform" | "masonry" | "featured" | "carousel";
  };
  surface: {
    texture: "flat" | "grain" | "paper" | "mesh" | "dots";
    imageShape: ImageShape;
    imageHover: ImageHover;
    icons: "line" | "solid" | "duotone";
  };
  motion: "none" | "subtle" | "expressive";
  components: {
    button: {
      shape: "rect" | "rounded" | "pill" | "cut";
      fill: "solid" | "outline" | "ghost" | "gradient" | "underline" | "offset3d";
      size: "S" | "M" | "L";
      hover: "lift" | "slide" | "glow" | "invert" | "none";
      case: "normal" | "upper";
    };
    productCard: {
      variant: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
      showRating: boolean;
      quickAdd: boolean;
      wishlist: boolean;
      badge: boolean;
      swatches: boolean;
      pricePosition: "below" | "overlay" | "beside";
    };
    input: "underline" | "outlined" | "filled" | "floating";
    badge: "rounded" | "square" | "ribbon" | "outlined";
    cart: "drawer" | "modal" | "page";
    nav: "header-1" | "header-2" | "header-3" | "header-4" | "header-5";
  };
  sections: { id: SectionId; enabled: boolean; variant: number }[];
  content: { heroTitle: string; heroSubtitle: string; heroCta: string; announcement: string };
}

export type ShadowStyle = "none" | "soft" | "offset" | "long" | "glow" | "neumorphic";
export type DividerStyle = "none" | "line" | "wave" | "slant" | "zigzag" | "curve";
export type ImageShape = "square" | "4:5" | "3:4" | "16:9" | "circle" | "arch" | "blob";
export type ImageHover = "none" | "zoom" | "swap" | "tilt" | "border";

export interface Store {
  id: string;
  createdAt: number;
  status: StoreStatus;
  identity: {
    name: string;
    slogan: string;
    description: string;
    logoDataUrl: string | null;
    logoMode: "upload" | "generated-monogram" | "generated-wordmark";
    businessType: BusinessType;
    /** The owner's own name for what they sell; `businessType` is then the closest built-in type. */
    businessTypeLabel?: string | null | undefined;
    language: Language;
    currency: Currency;
    country: string;
    email: string;
    phone: string;
    socials: { instagram?: string; facebook?: string; tiktok?: string; whatsapp?: string };
  };
  domain: {
    name: string;
    mode: "bought-elsewhere" | "bought-through-platform";
    registrar?: string;
    dnsStatus: "pending" | "propagating" | "verified";
    sslStatus: "pending" | "issued";
  };
  design: DesignConfig;
  admin: { email: string; fullName: string; passwordHash: string; initialPasswordPlain: string };
  catalog: { categories: Category[]; products: Product[] };
  orders: Order[];
  customers: Customer[];
  settings: StoreSettings;
}
