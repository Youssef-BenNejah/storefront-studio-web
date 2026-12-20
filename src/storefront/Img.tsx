import type { CSSProperties } from "react";
import type { ArtDescriptor } from "@/types/store";
import { artUrl, heroPhoto, heroUrl, useSf } from "./ctx";

/** What the browser should assume about a photo's width before layout: cards by default. */
export const SIZES_CARD = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";
export const SIZES_HALF = "(min-width: 1024px) 50vw, 100vw";
export const SIZES_FULL = "100vw";

/**
 * One storefront photo. Real uploads carry a `srcset` of responsive widths, their true size and a tiny blurred
 * placeholder; generated art and remote photos fall back to a plain `src`. Below the fold it loads lazily; the
 * photo that is the Largest Contentful Paint (`priority`) loads eagerly with high fetch priority instead.
 */
export function Img({
  art,
  alt = "",
  size = 520,
  sizes = SIZES_CARD,
  priority = false,
  width,
  height,
  className,
  style,
  ariaHidden,
}: {
  art: ArtDescriptor;
  alt?: string;
  /** Raster size of the generated art that stands in when there is no photo. */
  size?: number;
  sizes?: string;
  priority?: boolean;
  width?: number;
  height?: number;
  className?: string;
  style?: CSSProperties;
  ariaHidden?: boolean;
}) {
  const { store } = useSf();
  const placeholder: CSSProperties | undefined = art.placeholder
    ? {
        backgroundColor: art.dominant,
        backgroundImage: `url(${art.placeholder})`,
        backgroundSize: "cover",
      }
    : art.dominant
      ? { backgroundColor: art.dominant }
      : undefined;
  return (
    <img
      src={artUrl(art, store.design, size)}
      srcSet={art.srcset || undefined}
      sizes={art.srcset ? sizes : undefined}
      alt={alt}
      aria-hidden={ariaHidden || undefined}
      width={width ?? art.w ?? size}
      height={height ?? art.h ?? size}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      // React 19 passes the attribute through in lower case
      fetchPriority={priority ? "high" : undefined}
      className={className}
      style={placeholder ? { ...placeholder, ...style } : style}
    />
  );
}

/** A hero or editorial slot: a real product photo when the shop has them, otherwise the generated art. */
export function HeroImg({
  seed,
  mode = 0,
  priority = false,
  sizes = SIZES_HALF,
}: {
  seed: number;
  mode?: 0 | 1 | 2;
  priority?: boolean;
  sizes?: string;
}) {
  const { store } = useSf();
  const photo = heroPhoto(store, seed, mode);
  if (photo) return <Img art={photo} priority={priority} sizes={sizes} size={760} />;
  return (
    <img
      src={heroUrl(store, seed, mode)}
      alt=""
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
    />
  );
}
