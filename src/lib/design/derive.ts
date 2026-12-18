import type { PaletteTokens } from "@/types/store";
import { readableContrast, luminance, fixContrast } from "@/lib/design/contrast";

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}
export const rgbToHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("")}`;
export function mix(a: string, b: string, t: number) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255,
    G = g / 255,
    B = b / 255;
  const max = Math.max(R, G, B),
    min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}
export function hslToHex(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

/** Auto-derive the full token set from five chosen colors. */
export function derivePalette(
  primary: string,
  secondary: string,
  accent: string,
  background: string,
  text: string,
): PaletteTokens {
  const dark = luminance(background) < 0.2;
  return {
    background,
    surface: mix(background, dark ? "#ffffff" : "#ffffff", dark ? 0.05 : 0.6),
    surfaceAlt: mix(background, secondary, 0.35),
    text,
    textMuted: mix(text, background, 0.42),
    primary,
    primaryContrast: readableContrast(primary),
    secondary,
    accent,
    border: mix(background, text, dark ? 0.2 : 0.12),
    success: "#237a57",
    warning: "#a15c08",
    danger: "#b83a3a",
  };
}

/** Samples an image and returns its dominant saturated colour. */
export function dominantColor(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 48;
      c.height = 48;
      const ctx = c.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0, 48, 48);
      const data = ctx.getImageData(0, 0, 48, 48).data;
      const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
      for (let i = 0; i < data.length; i += 4) {
        if ((data[i + 3] ?? 0) < 200) continue;
        const r = data[i]!,
          g = data[i + 1]!,
          b = data[i + 2]!;
        const [, s, l] = rgbToHsl(r, g, b);
        if (s < 0.2 || l < 0.12 || l > 0.9) continue;
        const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
        const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
        e.n += 1;
        e.r += r;
        e.g += g;
        e.b += b;
        buckets.set(key, e);
      }
      const top = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
      resolve(top ? rgbToHex(top.r / top.n, top.g / top.n, top.b / top.n) : null);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/** Builds a harmonious palette around a brand colour (analogous secondary, complementary accent). */
export function paletteFromColor(brand: string, dark = false): PaletteTokens {
  const [r, g, b] = hexToRgb(brand);
  const [h, s, l] = rgbToHsl(r, g, b);
  const primary = l > 0.55 ? hslToHex(h, Math.min(1, s), 0.38) : brand;
  const secondary = hslToHex((h + 28) % 360, Math.min(s, 0.45), dark ? 0.3 : 0.82);
  const accent = hslToHex((h + 180) % 360, Math.min(0.75, s + 0.1), 0.55);
  const background = dark ? hslToHex(h, 0.2, 0.08) : hslToHex(h, 0.35, 0.97);
  const text = dark ? hslToHex(h, 0.2, 0.94) : hslToHex(h, 0.3, 0.12);
  const p = derivePalette(primary, secondary, accent, background, text);
  p.text = fixContrast(p.text, p.background);
  return p;
}
