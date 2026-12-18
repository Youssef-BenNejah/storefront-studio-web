import type { CSSProperties } from "react";
import type { DesignConfig } from "@/types/store";
import { designTokens } from "@/lib/design/tokens";

/** Data attributes + CSS variables that make any element render with a store's design language. */
export function sfScope(
  d: DesignConfig,
  dark = false,
): { attrs: Record<string, string>; style: CSSProperties } {
  const font = `"${d.typography.bodyFont} Variable", "${d.typography.bodyFont}", system-ui, sans-serif`;
  return {
    attrs: {
      "data-texture": d.surface.texture,
      "data-container": d.layout.container,
      "data-btn-shape": d.components.button.shape,
      "data-btn-fill": d.components.button.fill,
      "data-btn-size": d.components.button.size,
      "data-btn-hover": d.components.button.hover,
      "data-btn-case": d.components.button.case,
      "data-input": d.components.input,
      "data-badge": d.components.badge,
      "data-imgshape": d.surface.imageShape,
      "data-imghover": d.surface.imageHover,
      "data-icons": d.surface.icons,
      "data-motion": d.motion,
      "data-hcase": d.typography.headingCase,
    },
    style: {
      ...designTokens(d, dark),
      fontFamily: font,
      ["--store-body" as string]: font,
    } as CSSProperties,
  };
}
