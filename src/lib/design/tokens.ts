import type { CSSProperties } from "react";
import type { DesignConfig } from "@/types/store";
import { luminance } from "./contrast";

const borderWidths = {
  none: "0px",
  hairline: "1px",
  regular: "1.5px",
  thick: "3px",
  double: "4px",
};
const shadows = {
  none: "none",
  soft: "0 18px 50px color-mix(in srgb, var(--store-text) 10%, transparent)",
  offset: "6px 6px 0 var(--store-primary)",
  long: "18px 24px 0 color-mix(in srgb, var(--store-text) 10%, transparent)",
  glow: "0 12px 40px color-mix(in srgb, var(--store-primary) 35%, transparent)",
  neumorphic:
    "8px 8px 18px color-mix(in srgb, var(--store-text) 12%, transparent), -8px -8px 18px color-mix(in srgb, var(--store-surface) 90%, white)",
};
const density = { compact: "56px", comfortable: "80px", spacious: "112px", airy: "144px" };
const containers = { narrow: "1100px", standard: "1280px", wide: "1440px", full: "100%" };
const radii = {
  square: "0",
  "4:5": "4 / 5",
  "3:4": "3 / 4",
  "16:9": "16 / 9",
  circle: "1",
  arch: "4 / 5",
  blob: "1",
};

/** Palettes are authored light or dark. "dark" means the storefront should *look* dark, so only invert when that differs from how the palette was authored. */
export const paletteIsDark = (design: DesignConfig) => luminance(design.palette.background) < 0.18;

export function designTokens(design: DesignConfig, wantDark = false): CSSProperties {
  const palette = design.palette;
  // Dark-authored palettes always render as authored (inverting them leaves unreadable surfaces).
  // Light palettes invert only when dark mode is requested, with surfaces derived from the palette.
  const dark = wantDark && !paletteIsDark(design);
  const mix = (a: string, b: string, pct: number) => `color-mix(in srgb, ${a} ${pct}%, ${b})`;
  return {
    "--store-bg": dark ? palette.text : palette.background,
    "--store-surface": dark ? mix(palette.text, palette.background, 90) : palette.surface,
    "--store-surface-alt": dark ? mix(palette.text, palette.background, 80) : palette.surfaceAlt,
    "--store-text": dark ? palette.background : palette.text,
    "--store-muted": dark ? mix(palette.background, palette.text, 68) : palette.textMuted,
    "--store-primary": palette.primary,
    "--store-primary-contrast": palette.primaryContrast,
    "--store-secondary": palette.secondary,
    "--store-accent": palette.accent,
    "--store-border": dark ? mix(palette.background, palette.text, 22) : palette.border,
    "--store-success": palette.success,
    "--store-radius": `${design.shape.radius}px`,
    "--store-border-width": borderWidths[design.shape.border],
    "--store-shadow": shadows[design.shape.shadow],
    "--store-section-space": density[design.layout.density],
    "--store-container": containers[design.layout.container],
    "--store-heading": `"${design.typography.headingFont} Variable", "${design.typography.headingFont}", Georgia, serif`,
    "--store-body": `"${design.typography.bodyFont} Variable", "${design.typography.bodyFont}", system-ui, sans-serif`,
    "--store-danger": "#c0392b",
    "--store-warning": "#a15c08",
    "--store-heading-weight": String(design.typography.headingWeight),
    "--store-tracking": `${design.typography.headingTracking}em`,
    "--store-base-size": `${design.typography.baseSize}px`,
    "--store-line-height": String(design.typography.lineHeight),
    "--store-image-ratio": radii[design.surface.imageShape],
  } as CSSProperties;
}

export function sectionVariant(design: DesignConfig, id: string, max: number) {
  const section = design.sections.find((item) => item.id === id);
  return (((section?.variant ?? 1) - 1) % max) + 1;
}
