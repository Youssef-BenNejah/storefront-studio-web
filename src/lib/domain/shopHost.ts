import type { LocationRewrite } from "@tanstack/react-router";

/**
 * One server answers for the studio and for every client domain. `VITE_STUDIO_HOST` names the studio's own host(s),
 * comma-separated; any other host is a client's shop. Unset (development, previews) = every host is the studio.
 */
const configured = ((import.meta.env["VITE_STUDIO_HOST"] as string | undefined) ?? "")
  .split(",")
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

/** The shop domain behind a host name (without `www.`), or `null` when the host is the studio. */
export function shopHostOf(hostname: string, studioHosts: string[] = configured): string | null {
  const host = hostname.toLowerCase();
  if (studioHosts.length === 0 || studioHosts.includes(host)) return null;
  // health checks and direct access to the machine
  if (!host.includes(".") || /^[\d.]+$/.test(host)) return null;
  return host.replace(/^www\./, "");
}

/** The shop domain this page is being served on, in the browser. */
export const currentShopHost = (): string | null =>
  typeof window === "undefined" ? null : shopHostOf(window.location.hostname);

/** The studio's address, for links that leave a shop domain (its admin). */
export const studioUrl = (path: string): string =>
  `${window.location.protocol}//${configured[0] ?? window.location.host}${path}`;

/**
 * On a shop domain `/products/x` is the route `/shop/<domain>/products/x`, and links are written back without the
 * prefix, so shoppers only ever see their shop's own addresses.
 */
export function shopRewrite(
  hostOf: (hostname: string) => string | null = shopHostOf,
): LocationRewrite {
  return {
    input: ({ url }) => {
      const shop = hostOf(url.hostname);
      if (shop) url.pathname = `/shop/${shop}${url.pathname === "/" ? "" : url.pathname}`;
      return url;
    },
    output: ({ url }) => {
      const shop = hostOf(url.hostname);
      const prefix = `/shop/${shop}`;
      if (shop && (url.pathname === prefix || url.pathname.startsWith(`${prefix}/`)))
        url.pathname = url.pathname.slice(prefix.length) || "/";
      return url;
    },
  };
}
