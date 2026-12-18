function channel(value: number) {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string) {
  const clean = hex.replace("#", "");
  const expanded =
    clean.length === 3
      ? clean
          .split("")
          .map((part) => part + part)
          .join("")
      : clean;
  if (!/^[\da-f]{6}$/i.test(expanded)) return 0;
  const r = channel(Number.parseInt(expanded.slice(0, 2), 16));
  const g = channel(Number.parseInt(expanded.slice(2, 4), 16));
  const b = channel(Number.parseInt(expanded.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function passesAA(first: string, second: string) {
  return contrastRatio(first, second) >= 4.5;
}

export function readableContrast(background: string) {
  return contrastRatio(background, "#ffffff") >= 4.5 ? "#ffffff" : "#111111";
}

export function fixContrast(foreground: string, background: string) {
  if (passesAA(foreground, background)) return foreground;
  const candidates = ["#111111", "#ffffff", "#171717", "#f8f8f8"];
  return (
    candidates.sort((a, b) => contrastRatio(b, background) - contrastRatio(a, background))[0] ??
    "#111111"
  );
}
