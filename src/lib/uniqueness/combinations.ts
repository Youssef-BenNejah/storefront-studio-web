import { palettes } from "@/lib/design/palettes";
import { fontPairs } from "@/lib/design/fonts";

/**
 * The independent design choices a store owner makes. The number of distinct
 * stores is the product of the options in each factor (a conservative count:
 * continuous controls such as radius, density, tracking and custom colors are
 * counted as only a few buckets, or ignored).
 */
export interface Factor {
  id: string;
  label: string;
  options: number;
}

export const factors: Factor[] = [
  { id: "palette", label: "Colour palettes", options: palettes.length },
  { id: "fonts", label: "Font pairings", options: fontPairs.length },
  { id: "preset", label: "Style presets", options: 8 },
  { id: "header", label: "Header layouts", options: 5 },
  { id: "hero", label: "Hero layouts", options: 6 },
  { id: "card", label: "Product card styles", options: 8 },
  { id: "grid", label: "Product grid layouts", options: 4 },
  { id: "categories", label: "Category styles", options: 4 },
  { id: "button", label: "Button shape × fill", options: 4 * 6 },
  { id: "footer", label: "Footer layouts", options: 4 },
  { id: "cart", label: "Cart styles", options: 3 },
  { id: "texture", label: "Surface textures", options: 5 },
  { id: "promo", label: "Promo/story/testimonial/USP variants", options: 3 * 3 * 3 * 3 },
];

export const totalCombinations = () => factors.reduce((product, f) => product * f.options, 1);
export const formatCombinations = (n = totalCombinations()) =>
  n >= 1e9
    ? `${(n / 1e9).toFixed(1)} billion`
    : n >= 1e6
      ? `${(n / 1e6).toFixed(1)} million`
      : n.toLocaleString("en-US");
