import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Anchor,
  Bird,
  Cherry,
  Coffee,
  Crown,
  Diamond,
  Droplet,
  Feather,
  Flame,
  Flower2,
  Gem,
  Gift,
  Heart,
  Leaf,
  Moon,
  Mountain,
  Rocket,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { svgUrl } from "@/lib/art/generators";

export const logoIcons: { id: string; label: string; Icon: LucideIcon }[] = [
  { id: "leaf", label: "Leaf", Icon: Leaf },
  { id: "drop", label: "Drop", Icon: Droplet },
  { id: "gem", label: "Gem", Icon: Gem },
  { id: "bag", label: "Bag", Icon: ShoppingBag },
  { id: "bolt", label: "Bolt", Icon: Zap },
  { id: "flame", label: "Flame", Icon: Flame },
  { id: "star", label: "Star", Icon: Star },
  { id: "crown", label: "Crown", Icon: Crown },
  { id: "wave", label: "Wave", Icon: Waves },
  { id: "mountain", label: "Mountain", Icon: Mountain },
  { id: "sun", label: "Sun", Icon: Sun },
  { id: "heart", label: "Heart", Icon: Heart },
  { id: "moon", label: "Moon", Icon: Moon },
  { id: "feather", label: "Feather", Icon: Feather },
  { id: "flower", label: "Flower", Icon: Flower2 },
  { id: "sparkles", label: "Sparkles", Icon: Sparkles },
  { id: "coffee", label: "Coffee", Icon: Coffee },
  { id: "diamond", label: "Diamond", Icon: Diamond },
  { id: "cherry", label: "Cherry", Icon: Cherry },
  { id: "anchor", label: "Anchor", Icon: Anchor },
  { id: "bird", label: "Bird", Icon: Bird },
  { id: "gift", label: "Gift", Icon: Gift },
  { id: "shirt", label: "Shirt", Icon: Shirt },
  { id: "rocket", label: "Rocket", Icon: Rocket },
];

export const monogramFonts: {
  id: string;
  label: string;
  family: string;
  weight: number;
  style?: string;
}[] = [
  {
    id: "classic",
    label: "Classic serif",
    family: "Georgia, 'Times New Roman', serif",
    weight: 700,
  },
  { id: "didone", label: "Didone", family: "'Bodoni MT', 'Didot', Georgia, serif", weight: 700 },
  { id: "italic", label: "Italic", family: "Georgia, serif", weight: 400, style: "italic" },
  {
    id: "geo",
    label: "Geometric",
    family: "'Century Gothic', 'Trebuchet MS', sans-serif",
    weight: 700,
  },
  { id: "grotesk", label: "Grotesk", family: "Arial, Helvetica, sans-serif", weight: 800 },
  { id: "impact", label: "Impact", family: "Impact, 'Arial Narrow', sans-serif", weight: 400 },
  { id: "mono", label: "Monospace", family: "'Courier New', monospace", weight: 700 },
  {
    id: "humanist",
    label: "Humanist",
    family: "'Gill Sans', 'Trebuchet MS', sans-serif",
    weight: 600,
  },
  { id: "old", label: "Old style", family: "Palatino, 'Palatino Linotype', serif", weight: 700 },
  { id: "light", label: "Light", family: "'Segoe UI', Helvetica, sans-serif", weight: 300 },
  { id: "rounded", label: "Rounded", family: "'Trebuchet MS', Verdana, sans-serif", weight: 800 },
  {
    id: "script",
    label: "Script",
    family: "'Brush Script MT', cursive",
    weight: 400,
    style: "italic",
  },
];

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] ?? c,
  );

export function monogramSvg(
  letters: string,
  shape: string,
  fontId: string,
  bg: string,
  fg: string,
) {
  const f = monogramFonts.find((x) => x.id === fontId) ?? monogramFonts[0]!;
  const text = esc(letters.slice(0, 3).toUpperCase() || "A");
  const shapes: Record<string, string> = {
    circle: `<circle cx="60" cy="60" r="56" fill="${bg}"/>`,
    square: `<rect x="6" y="6" width="108" height="108" rx="26" fill="${bg}"/>`,
    hexagon: `<path d="M60 3 110 31v58l-50 28-50-28V31Z" fill="${bg}"/>`,
    shield: `<path d="M60 4 110 20v44q0 38-50 54Q10 102 10 64V20Z" fill="${bg}"/>`,
    arch: `<path d="M8 114V58Q8 4 60 4t52 54v56Z" fill="${bg}"/>`,
  };
  const size = text.length > 2 ? 34 : text.length > 1 ? 44 : 58;
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${shapes[shape] ?? shapes["circle"]}<text x="60" y="${60 + size * 0.34}" text-anchor="middle" font-family="${esc(f.family)}" font-weight="${f.weight}" font-style="${f.style ?? "normal"}" font-size="${size}" fill="${fg}">${text}</text></svg>`,
  );
}

/** Renders the wordmark to a PNG so the store's web fonts are baked in (data-URL SVGs cannot load page fonts). */
export async function wordmarkPng(
  name: string,
  font: string,
  color: string,
  iconId: string,
  position: "left" | "top",
  tracking: number,
): Promise<string> {
  const family = `"${font} Variable", "${font}", serif`;
  try {
    await document.fonts.load(`700 64px ${family}`, name);
  } catch {
    /* font may already be available */
  }
  const scale = 2;
  const h = position === "top" ? 190 : 110;
  const meas = document.createElement("canvas").getContext("2d")!;
  meas.font = `700 64px ${family}`;
  (meas as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${tracking}px`;
  const textW = Math.ceil(meas.measureText(name).width);
  const icon = logoIcons.find((i) => i.id === iconId);
  const iconSize = 64;
  const gap = 16;
  const w =
    position === "top" ? Math.max(textW, iconSize) + 40 : textW + (icon ? iconSize + gap : 0) + 40;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.font = `700 64px ${family}`;
  ctx.textBaseline = "middle";
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${tracking}px`;
  let iconImg: HTMLImageElement | null = null;
  if (icon) {
    const svg = renderToStaticMarkup(
      createElement(icon.Icon, { size: iconSize, color, strokeWidth: 1.8 }),
    );
    iconImg = await new Promise<HTMLImageElement | null>((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = svgUrl(svg);
    });
  }
  if (position === "top") {
    if (iconImg) ctx.drawImage(iconImg, (w - iconSize) / 2, 14, iconSize, iconSize);
    ctx.textAlign = "center";
    ctx.fillText(name, w / 2, iconImg ? 130 : h / 2);
  } else {
    ctx.textAlign = "left";
    let x = 20;
    if (iconImg) {
      ctx.drawImage(iconImg, x, (h - iconSize) / 2, iconSize, iconSize);
      x += iconSize + gap;
    }
    ctx.fillText(name, x, h / 2 + 2);
  }
  return canvas.toDataURL("image/png");
}

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export function processLogoFile(file: File, cropSquare: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|svg\+xml)$/.test(file.type))
      return reject(new Error("Use a PNG, JPG or SVG file."));
    if (file.size > MAX_LOGO_BYTES) return reject(new Error("The file is larger than 2 MB."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.onload = () => {
      const url = String(reader.result);
      if (!cropSquare || file.type === "image/svg+xml") return resolve(url);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const out = Math.min(512, s);
        const c = document.createElement("canvas");
        c.width = out;
        c.height = out;
        c.getContext("2d")!.drawImage(
          img,
          (img.width - s) / 2,
          (img.height - s) / 2,
          s,
          s,
          0,
          0,
          out,
          out,
        );
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => reject(new Error("That image could not be decoded."));
      img.src = url;
    };
    reader.readAsDataURL(file);
  });
}
