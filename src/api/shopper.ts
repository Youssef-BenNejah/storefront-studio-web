import { useQuery } from "@tanstack/react-query";
import { ApiError, apiEnabled, request, requestWithHeaders } from "./client";

/**
 * Shopper-facing API of the storefront (BACKEND-API.md U-01..U-13, T-21..T-28, T-40..T-43, T-50..T-56, T-60).
 *
 * A shopper session is NOT a platform session: its token (audience `shopper:{storeId}`) lives here, per store, in memory;
 * the refresh token is the HttpOnly `sf_refresh` cookie. Neither ever reaches the platform client.
 */

const base = (key: string) => `/public/stores/${encodeURIComponent(key)}`;
const acct = (key: string) => `${base(key)}/account`;

export interface ShopperProfile {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  marketingOptIn: boolean;
  emailVerified: boolean;
  createdAt: string;
}
export interface ShopperAddress {
  id: string;
  label: string | null;
  name: string;
  phone: string | null;
  address: string;
  city: string;
  postalCode: string | null;
  country: string | null;
  default: boolean;
}
export interface ShopperOrderRow {
  number: string;
  status: string;
  paymentStatus: string;
  total: number;
  currency: string;
  items: number;
  placedAt: string;
}
interface AuthView {
  accessToken: string;
  shopper: ShopperProfile;
}

const tokens = new Map<string, string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
export const onShopperChange = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const shopperToken = (key: string) => tokens.get(key) ?? null;
export const shopperSignedIn = (key: string) => tokens.has(key);

const bearer = (key: string): Record<string, string> => {
  const t = tokens.get(key);
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/** One shopper call: bearer, and one silent refresh (cookie) on 401. Never touches the platform token. */
async function call<T>(
  key: string,
  path: string,
  opts: Parameters<typeof request>[1] = {},
): Promise<T> {
  const run = () =>
    request<T>(path, {
      ...opts,
      auth: false,
      refresh: false,
      headers: { ...bearer(key), ...opts.headers },
    });
  try {
    return await run();
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && tokens.has(key)) {
      const renewed = await shopperApi.refresh(key).catch(() => null);
      if (renewed) return run();
      tokens.delete(key);
      changed();
    }
    throw err;
  }
}

export const shopperApi = {
  register: (key: string, body: { name: string; email: string; password: string }) =>
    request<ShopperProfile>(`${acct(key)}/register`, { auth: false, refresh: false, body }),
  async login(key: string, body: { email: string; password: string }) {
    const r = await request<AuthView>(`${acct(key)}/login`, { auth: false, refresh: false, body });
    tokens.set(key, r.accessToken);
    changed();
    return r.shopper;
  },
  /** Silent sign-in from the `sf_refresh` cookie. `null` when there is no session. */
  async refresh(key: string) {
    try {
      const r = await request<AuthView>(`${acct(key)}/refresh`, {
        auth: false,
        refresh: false,
        method: "POST",
        body: {},
      });
      tokens.set(key, r.accessToken);
      changed();
      return r.shopper;
    } catch {
      return null;
    }
  },
  async logout(key: string) {
    try {
      await request(`${acct(key)}/logout`, {
        auth: false,
        refresh: false,
        method: "POST",
        body: {},
        headers: bearer(key),
      });
    } finally {
      tokens.delete(key);
      changed();
    }
  },
  me: (key: string) => call<ShopperProfile>(key, `${acct(key)}/me`),
  patchMe: (
    key: string,
    body: Partial<Pick<ShopperProfile, "name" | "phone" | "marketingOptIn">>,
  ) => call<ShopperProfile>(key, `${acct(key)}/me`, { method: "PATCH", body }),
  orders: (key: string) =>
    call<{ items: ShopperOrderRow[] }>(key, `${acct(key)}/orders`).then((p) => p.items ?? []),
  forgot: (key: string, email: string) =>
    request(`${acct(key)}/forgot-password`, { auth: false, refresh: false, body: { email } }),
  reset: (key: string, token: string, newPassword: string) =>
    request(`${acct(key)}/reset-password`, {
      auth: false,
      refresh: false,
      body: { token, newPassword },
    }),
  changePassword: (key: string, currentPassword: string, newPassword: string) =>
    call<void>(key, `${acct(key)}/change-password`, { body: { currentPassword, newPassword } }),
  setDefaultAddress: (key: string, id: string) =>
    call<ShopperAddress>(key, `${acct(key)}/addresses/${encodeURIComponent(id)}/default`, {
      method: "PATCH",
    }),
  addresses: (key: string) => call<ShopperAddress[]>(key, `${acct(key)}/addresses`),
  updateAddress: (
    key: string,
    id: string,
    body: Partial<ShopperAddress> & { name: string; address: string; city: string },
  ) =>
    call<ShopperAddress>(key, `${acct(key)}/addresses/${encodeURIComponent(id)}`, {
      method: "PUT",
      body,
    }),
  addAddress: (
    key: string,
    body: Partial<ShopperAddress> & { name: string; address: string; city: string },
  ) =>
    call<ShopperAddress>(key, `${acct(key)}/addresses`, {
      body: { ...body, makeDefault: body.default },
    }),
  deleteAddress: (key: string, id: string) =>
    call<void>(key, `${acct(key)}/addresses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  /** U-13, GDPR export: the JSON the shopper may keep. */
  export: (key: string) => call<unknown>(key, `${acct(key)}/export`),
  /** U-12, GDPR erase. Needs the password. */
  erase: async (key: string, password: string) => {
    await call<void>(key, `${acct(key)}/me`, { method: "DELETE", body: { password } });
    tokens.delete(key);
    changed();
  },
};

// ---------------------------------------------------------------- wishlist (T-40..T-43)

const wishKey = (key: string) => `sf-wishlist-token-${key}`;
const readWishToken = (key: string) => {
  try {
    return localStorage.getItem(wishKey(key));
  } catch {
    return null;
  }
};
const keepWishToken = (key: string, headers: Headers) => {
  const t = headers.get("X-Wishlist-Token");
  if (!t) return;
  try {
    localStorage.setItem(wishKey(key), t);
  } catch {
    /* storage unavailable */
  }
};
const dropWishToken = (key: string) => {
  try {
    localStorage.removeItem(wishKey(key));
  } catch {
    /* storage unavailable */
  }
};
const wishHeaders = (key: string): Record<string, string> => {
  const h: Record<string, string> = { ...bearer(key) };
  const t = readWishToken(key);
  if (!shopperSignedIn(key) && t) h["X-Wishlist-Token"] = t;
  return h;
};
interface Wish {
  productIds: string[];
}

export const wishlistApi = {
  async list(key: string) {
    const r = await requestWithHeaders<Wish>(`${base(key)}/wishlist`, {
      auth: false,
      refresh: false,
      headers: wishHeaders(key),
    });
    keepWishToken(key, r.headers);
    return r.data.productIds ?? [];
  },
  async add(key: string, id: string) {
    const r = await requestWithHeaders<Wish>(`${base(key)}/wishlist/${encodeURIComponent(id)}`, {
      method: "PUT",
      auth: false,
      refresh: false,
      headers: wishHeaders(key),
    });
    keepWishToken(key, r.headers);
    return r.data.productIds ?? [];
  },
  async remove(key: string, id: string) {
    const r = await requestWithHeaders<Wish>(`${base(key)}/wishlist/${encodeURIComponent(id)}`, {
      method: "DELETE",
      auth: false,
      refresh: false,
      headers: wishHeaders(key),
    });
    return r.data.productIds ?? [];
  },
  /** T-43: after sign-in, the anonymous list joins the account's. */
  async merge(key: string) {
    const anon = readWishToken(key);
    const r = await requestWithHeaders<Wish>(`${base(key)}/wishlist/merge`, {
      method: "POST",
      auth: false,
      refresh: false,
      body: { productIds: [] },
      headers: { ...bearer(key), ...(anon ? { "X-Wishlist-Token": anon } : {}) },
    });
    dropWishToken(key);
    return r.data.productIds ?? [];
  },
};

// ---------------------------------------------------------------- cart (T-21..T-28)

import type { CartLine } from "@/types/store";

const cartKey = (key: string) => `sf-cart-token-${key}`;
const readCartToken = (key: string) => {
  try {
    return localStorage.getItem(cartKey(key));
  } catch {
    return null;
  }
};
const writeCartToken = (key: string, token: string | null) => {
  try {
    if (token) localStorage.setItem(cartKey(key), token);
    else localStorage.removeItem(cartKey(key));
  } catch {
    /* storage unavailable */
  }
};
interface ServerCart {
  lines: { id: string; productId: string; quantity: number; selections: Record<string, string> }[];
}
const toLines = (c: ServerCart | null | undefined): CartLine[] =>
  (c?.lines ?? []).map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
    selections: l.selections ?? {},
  }));
const cartHeaders = (key: string): Record<string, string> => {
  const h: Record<string, string> = { ...bearer(key) };
  const t = readCartToken(key);
  if (t) h["X-Cart-Token"] = t;
  return h;
};

/**
 * The cart lives on the server (anonymous: `X-Cart-Token` kept in this browser; signed in: the shopper's own cart).
 * Prices are never taken from it: the storefront still asks T-20 for the numbers.
 */
export const cartApi = {
  async load(key: string): Promise<CartLine[]> {
    if (!shopperSignedIn(key) && !readCartToken(key)) return [];
    try {
      return toLines(
        await request<ServerCart>(`${base(key)}/cart`, {
          auth: false,
          refresh: false,
          headers: cartHeaders(key),
        }),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        writeCartToken(key, null); // the cart expired (TTL)
        return [];
      }
      throw err;
    }
  },
  async save(key: string, lines: CartLine[]): Promise<CartLine[]> {
    if (!shopperSignedIn(key) && !readCartToken(key)) {
      if (!lines.length) return [];
      const r = await requestWithHeaders<{ token?: string | null }>(`${base(key)}/cart`, {
        auth: false,
        refresh: false,
        body: {},
      });
      writeCartToken(key, r.headers.get("X-Cart-Token") ?? r.data.token ?? null);
    }
    const body = {
      lines: lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        selections: l.selections,
      })),
    };
    try {
      return toLines(
        await request<ServerCart>(`${base(key)}/cart/lines`, {
          method: "PUT",
          auth: false,
          refresh: false,
          body,
          headers: cartHeaders(key),
        }),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404 && !shopperSignedIn(key)) {
        writeCartToken(key, null); // expired: start a new one on the next change
      }
      throw err;
    }
  },
  /** After sign-in: the anonymous cart joins the account's, once. */
  async merge(key: string): Promise<CartLine[]> {
    const anonymous = readCartToken(key);
    const r = await request<ServerCart>(`${base(key)}/cart/merge`, {
      method: "POST",
      auth: false,
      refresh: false,
      body: {},
      headers: cartHeaders(key),
    });
    if (anonymous) writeCartToken(key, null);
    return toLines(r);
  },
};

// ---------------------------------------------------------------- engagement

export interface PublicReview {
  id: string;
  name: string;
  rating: number;
  title: string | null;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}
export interface ReviewList {
  items: PublicReview[];
  total: number;
  histogram: { average: number; count: number; stars: Record<string, number> };
}

export const engagementApi = {
  /** T-50. Always answers the same: the e-mail is confirmed by link (double opt-in). */
  subscribe: (key: string, email: string, source = "footer") =>
    request<{ status: string }>(`${base(key)}/newsletter`, {
      auth: false,
      refresh: false,
      body: { email, source },
    }),
  /** T-52. `honeypot` is the hidden field: a human leaves it empty. */
  contact: (
    key: string,
    body: { name: string; email: string; message: string; honeypot: string },
  ) => request(`${base(key)}/contact`, { auth: false, refresh: false, body }),
  reviews: (key: string, slug: string) =>
    request<ReviewList>(`${base(key)}/products/${encodeURIComponent(slug)}/reviews?pageSize=20`, {
      auth: false,
      refresh: false,
    }),
  submitReview: (
    key: string,
    slug: string,
    body: { name: string; rating: number; title: string; body: string },
  ) =>
    call<{ status: string }>(key, `${base(key)}/products/${encodeURIComponent(slug)}/reviews`, {
      body,
    }),
  /** T-51: the link in the e-mail. */
  confirmNewsletter: (key: string, token: string) =>
    request<{ email?: string }>(
      `${base(key)}/newsletter/confirm?token=${encodeURIComponent(token)}`,
      { auth: false, refresh: false },
    ),
  unsubscribeNewsletter: (key: string, token: string) =>
    request<{ email?: string }>(
      `${base(key)}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`,
      { auth: false, refresh: false },
    ),
  /** T-57: the short link of a product page, and where a short link leads. */
  share: (key: string, slug: string) =>
    request<{ code: string; url: string }>(
      `${base(key)}/products/${encodeURIComponent(slug)}/share`,
      { auth: false, refresh: false, body: {} },
    ),
  resolveShare: (key: string, code: string) =>
    request<{ path: string; productId: string }>(`${base(key)}/share/${encodeURIComponent(code)}`, {
      auth: false,
      refresh: false,
    }),
  /** T-56: top reviews, shown by the Testimonials section. */
  testimonials: (key: string) =>
    request<
      {
        id: string;
        name: string;
        rating: number;
        title: string | null;
        body: string;
        productTitle: string | null;
        verifiedPurchase: boolean;
      }[]
    >(`${base(key)}/testimonials`, { auth: false, refresh: false }),
  stockAlert: (key: string, slug: string, email: string) =>
    request<{ subscribed: boolean; inStock: boolean }>(
      `${base(key)}/products/${encodeURIComponent(slug)}/stock-alerts`,
      { auth: false, refresh: false, body: { email } },
    ),
};

export function useProductReviews(key: string, slug: string, enabled = true) {
  return useQuery({
    queryKey: ["reviews", key, slug],
    queryFn: () => engagementApi.reviews(key, slug),
    enabled: enabled && apiEnabled(),
    staleTime: 60_000,
  });
}

// ---------------------------------------------------------------- analytics beacon (T-60)

/** True when the visitor asks not to be tracked. The server drops these too; we do not even send. */
export function trackingRefused(): boolean {
  if (typeof navigator === "undefined") return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const dnt =
    nav.doNotTrack ?? (window as unknown as { doNotTrack?: string }).doNotTrack ?? nav.msDoNotTrack;
  return dnt === "1" || dnt === "yes" || nav.globalPrivacyControl === true;
}

const sessionKey = "sf-session-id";
function sessionId(): string {
  try {
    let id = sessionStorage.getItem(sessionKey);
    if (!id) {
      id = `s${crypto.randomUUID().replace(/-/g, "")}`;
      sessionStorage.setItem(sessionKey, id);
    }
    return id;
  } catch {
    return `s${crypto.randomUUID().replace(/-/g, "")}`;
  }
}

export type BeaconEvent = {
  type: "page_view" | "product_view" | "add_to_cart" | "checkout_start" | "purchase";
  path?: string;
  productId?: string;
};

/** Fire and forget. No cookie, no identifier beyond a per-tab session id, nothing at all when DNT/GPC is on. */
export function track(key: string, events: BeaconEvent[]): void {
  if (!apiEnabled() || trackingRefused() || !events.length) return;
  const referrer =
    document.referrer && !document.referrer.startsWith(location.origin)
      ? document.referrer
      : undefined;
  void request(`${base(key)}/events`, {
    auth: false,
    refresh: false,
    body: { sessionId: sessionId(), ...(referrer ? { referrer } : {}), events },
  }).catch(() => undefined);
}

/** A sentence for the shopper, decided by status/code (never the server's wording). */
export function shopperMessage(
  err: unknown,
  t: { tooMany: string; accountBad: string; invalidEmail: string },
  fallback = "Something went wrong. Please try again.",
): string {
  if (!(err instanceof ApiError)) return fallback;
  if (err.status === 429 || err.code === "RATE_LIMITED") return t.tooMany;
  if (err.status === 401) return t.accountBad;
  if (err.status === 423) return t.tooMany;
  if (err.status === 409) return err.detail;
  if (err.status === 400 || err.status === 422)
    return err.errors[0] ? `${err.errors[0].field}: ${err.errors[0].message}` : t.invalidEmail;
  if (err.code === "NETWORK_ERROR") return err.detail;
  return err.status >= 500 ? fallback : err.detail || fallback;
}
