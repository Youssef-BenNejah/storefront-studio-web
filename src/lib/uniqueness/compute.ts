import type { DesignConfig } from "@/types/store";
import { sectionVariant } from "@/lib/design/tokens";

function hexHue(hex: string) {
  const value = hex.replace("#", "");
  if (!/^[\da-f]{6}$/i.test(value)) return 0;
  const r = Number.parseInt(value.slice(0, 2), 16) / 255;
  const g = Number.parseInt(value.slice(2, 4), 16) / 255;
  const b = Number.parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h;
}

function score(a: DesignConfig, b: DesignConfig) {
  let value = 0;
  if (a.components.nav !== b.components.nav) value += 8;
  if (sectionVariant(a, "hero", 6) !== sectionVariant(b, "hero", 6)) value += 10;
  if (a.components.productCard.variant !== b.components.productCard.variant) value += 10;
  if (a.layout.grid !== b.layout.grid) value += 6;
  if (sectionVariant(a, "footer", 4) !== sectionVariant(b, "footer", 4)) value += 4;
  const hue = Math.abs(hexHue(a.palette.primary) - hexHue(b.palette.primary));
  value += (Math.min(hue, 360 - hue) / 180) * 10;
  if (
    a.typography.headingFont !== b.typography.headingFont ||
    a.typography.bodyFont !== b.typography.bodyFont
  )
    value += 8;
  if (Math.floor(a.shape.radius / 8) !== Math.floor(b.shape.radius / 8)) value += 6;
  if (a.components.button.fill !== b.components.button.fill) value += 4;
  if (a.components.button.shape !== b.components.button.shape) value += 4;
  if (a.shape.shadow !== b.shape.shadow) value += 4;
  if (a.surface.texture !== b.surface.texture) value += 3;
  if (a.layout.density !== b.layout.density) value += 3;
  const orderA = a.sections.map((section) => section.id).join("|");
  const orderB = b.sections.map((section) => section.id).join("|");
  if (orderA !== orderB) value += 8;
  if (
    a.sections
      .filter((section) => section.enabled)
      .map((section) => section.id)
      .join("|") !==
    b.sections
      .filter((section) => section.enabled)
      .map((section) => section.id)
      .join("|")
  )
    value += 6;
  if (a.surface.imageShape !== b.surface.imageShape) value += 4;
  if (a.layout.dividers !== b.layout.dividers) value += 3;
  return Math.min(100, Math.round((value / 86) * 100));
}

export function computeUniqueness(config: DesignConfig, otherConfigs: DesignConfig[]) {
  if (otherConfigs.length === 0) return 100;
  return Math.min(...otherConfigs.map((other) => score(config, other)));
}

export function mostSimilar(
  config: DesignConfig,
  others: { id: string; name: string; design: DesignConfig }[],
) {
  if (!others.length) return null;
  return (
    others
      .map((other) => ({ ...other, score: score(config, other.design) }))
      .sort((a, b) => a.score - b.score)[0] ?? null
  );
}
