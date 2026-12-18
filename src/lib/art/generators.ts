import type { ArtDescriptor, BusinessType } from "@/types/store";

const esc = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char] ?? char,
  );
export const svgUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

function illustration(kind: BusinessType, variant: number, a: string, b: string, c: string) {
  const v = variant % 6;
  const common = `stroke="${a}" stroke-width="5" stroke-linejoin="round"`;
  switch (kind) {
    case "perfume-beauty":
      return v % 3 === 0
        ? `<rect x="125" y="130" width="150" height="205" rx="${24 + v * 8}" fill="${b}" ${common}/><rect x="165" y="82" width="70" height="55" rx="8" fill="${a}"/><rect x="151" y="198" width="98" height="66" rx="4" fill="${c}"/><path d="M180 225h40" ${common}/>`
        : v % 3 === 1
          ? `<path d="M140 155 Q200 105 260 155 L275 320 Q200 355 125 320Z" fill="${b}" ${common}/><path d="M170 80h60v70h-60z" fill="${a}"/><circle cx="200" cy="235" r="42" fill="${c}"/>`
          : `<rect x="115" y="180" width="170" height="150" rx="70" fill="${b}" ${common}/><rect x="158" y="100" width="84" height="90" rx="20" fill="${c}" ${common}/><path d="M150 250h100" ${common}/>`;
    case "fashion":
      return v % 3 === 0
        ? `<path d="M140 115 L90 155 120 220 150 200 145 340h110l-5-140 30 20 30-65-50-40-35-20q-30 35-60 0Z" fill="${b}" ${common}/><path d="M165 95q35 45 70 0" fill="none" ${common}/>`
        : v % 3 === 1
          ? `<path d="M150 90h100l25 90-25 160H150l-25-160Z" fill="${b}" ${common}/><path d="M160 90q40 70 80 0M145 185h110" fill="none" ${common}/>`
          : `<path d="M145 100h110l45 80-35 30-20-25 35 155H120l35-155-20 25-35-30Z" fill="${c}" ${common}/><path d="M200 110v220" ${common}/>`;
    case "electronics":
      return v % 3 === 0
        ? `<rect x="125" y="70" width="150" height="270" rx="28" fill="${a}"/><rect x="138" y="92" width="124" height="210" rx="12" fill="${b}"/><circle cx="200" cy="322" r="8" fill="${c}"/><circle cx="170" cy="115" r="26" fill="${c}"/>`
        : v % 3 === 1
          ? `<path d="M105 195v-35q0-95 95-95t95 95v35" fill="none" stroke="${a}" stroke-width="24"/><rect x="80" y="175" width="65" height="130" rx="28" fill="${b}" ${common}/><rect x="255" y="175" width="65" height="130" rx="28" fill="${b}" ${common}/>`
          : `<rect x="90" y="105" width="220" height="190" rx="24" fill="${b}" ${common}/><rect x="120" y="135" width="160" height="105" rx="10" fill="${c}"/><path d="M165 330h70M200 295v35" ${common}/>`;
    case "food-grocery":
      return v % 3 === 0
        ? `<rect x="125" y="120" width="150" height="215" rx="28" fill="${b}" ${common}/><path d="M135 120h130l-15-45h-100Z" fill="${a}"/><rect x="145" y="190" width="110" height="75" rx="12" fill="${c}"/><path d="M175 225q25-45 50 0-25 35-50 0" fill="${a}"/>`
        : v % 3 === 1
          ? `<path d="M120 120h160l-20 215H140Z" fill="${c}" ${common}/><path d="M155 120q5-60 45-60t45 60" fill="none" ${common}/><circle cx="200" cy="220" r="48" fill="${b}"/>`
          : `<path d="M90 200q110-105 220 0-15 145-110 145T90 200" fill="${b}" ${common}/><path d="M115 195q85 60 170 0" fill="none" ${common}/><circle cx="165" cy="150" r="28" fill="${c}"/><circle cx="230" cy="140" r="35" fill="${c}"/>`;
    case "home-decor":
      return v % 3 === 0
        ? `<path d="M155 90h90l-15 65q55 65 35 155-65 50-130 0-20-90 35-155Z" fill="${b}" ${common}/><path d="M180 110q20 50 40 0" fill="none" ${common}/>`
        : v % 3 === 1
          ? `<path d="M200 70 95 205h210Z" fill="${c}" ${common}/><path d="M200 205v115M155 340h90" ${common}/><circle cx="200" cy="195" r="16" fill="${a}"/>`
          : `<rect x="90" y="130" width="220" height="180" rx="${v * 12}" fill="${b}" ${common}/><path d="m110 280 80-100 45 55 35-40 25 85" fill="${c}"/>`;
    case "jewelry":
      return v % 3 === 0
        ? `<circle cx="200" cy="220" r="90" fill="none" stroke="${b}" stroke-width="25"/><path d="m200 65 45 55-45 55-45-55Z" fill="${c}" ${common}/><path d="m175 120 25-55 25 55" fill="${b}"/>`
        : v % 3 === 1
          ? `<path d="M95 90q10 210 105 240 95-30 105-240" fill="none" stroke="${b}" stroke-width="12"/><path d="m200 210 50 55-50 75-50-75Z" fill="${c}" ${common}/>`
          : `<circle cx="135" cy="185" r="48" fill="${b}" ${common}/><circle cx="265" cy="185" r="48" fill="${b}" ${common}/><path d="M135 235v100M265 235v100" ${common}/><path d="m135 320 25 30-25 25-25-25ZM265 320l25 30-25 25-25-25Z" fill="${c}"/>`;
    case "sports":
      return v % 3 === 0
        ? `<path d="M90 240q65-45 100-120l100 35q-5 80 45 125-85 80-210 35Z" fill="${b}" ${common}/><path d="m135 250 155-45M165 190l55 55M195 155l55 55" ${common}/>`
        : v % 3 === 1
          ? `<circle cx="200" cy="210" r="120" fill="${b}" ${common}/><path d="M200 90v240M80 210h240M110 135q180 150 180 150M290 135Q110 285 110 285" fill="none" ${common}/>`
          : `<path d="M115 100h55l20 180-55 20ZM285 100h-55l-20 180 55 20Z" fill="${b}" ${common}/><path d="M105 310h90M295 310h-90" ${common}/>`;
    case "books-stationery":
      return v % 3 === 0
        ? `<path d="M85 105q70-30 115 20v225q-45-50-115-20ZM315 105q-70-30-115 20v225q45-50 115-20Z" fill="${b}" ${common}/><path d="M200 125v225" ${common}/>`
        : v % 3 === 1
          ? `<rect x="115" y="80" width="170" height="260" rx="8" fill="${c}" ${common}/><path d="M150 80v260M170 140h80M170 175h60" ${common}/>`
          : `<path d="m115 295 160-195 45 45-160 195-65 25Z" fill="${b}" ${common}/><path d="m275 100 25-25 45 45-25 25M115 295l45 45" ${common}/>`;
    case "kids-toys":
      return v % 3 === 0
        ? `<circle cx="200" cy="160" r="75" fill="${b}" ${common}/><circle cx="145" cy="95" r="35" fill="${c}" ${common}/><circle cx="255" cy="95" r="35" fill="${c}" ${common}/><path d="M125 220q-55 65-25 100 30 20 65-40h70q35 60 65 40 30-35-25-100" fill="${b}" ${common}/><circle cx="175" cy="155" r="6" fill="${a}"/><circle cx="225" cy="155" r="6" fill="${a}"/>`
        : v % 3 === 1
          ? `<rect x="95" y="190" width="210" height="100" rx="25" fill="${b}" ${common}/><path d="M130 190l35-70h100l25 70" fill="${c}" ${common}/><circle cx="140" cy="305" r="35" fill="${a}"/><circle cx="265" cy="305" r="35" fill="${a}"/>`
          : `<path d="m200 65 45 95 105 15-75 75 20 105-95-50-95 50 20-105-75-75 105-15Z" fill="${b}" ${common}/><circle cx="200" cy="205" r="50" fill="${c}"/>`;
    case "general":
    default:
      return v % 3 === 0
        ? `<path d="M115 155h170l25 180H90Z" fill="${b}" ${common}/><path d="M155 165V120q0-55 45-55t45 55v45" fill="none" ${common}/><circle cx="200" cy="245" r="35" fill="${c}"/>`
        : v % 3 === 1
          ? `<rect x="105" y="100" width="190" height="230" rx="25" fill="${b}" ${common}/><path d="M105 165h190M160 100v230" ${common}/><path d="m210 230 45 45-45 45-45-45Z" fill="${c}"/>`
          : `<circle cx="200" cy="210" r="120" fill="${b}" ${common}/><path d="m200 110 30 70 75 10-55 50 15 75-65-35-65 35 15-75-55-50 75-10Z" fill="${c}" ${common}/>`;
  }
}

export function productArt(art: ArtDescriptor, width = 600, height = 600) {
  const [a, b, c] = art.colors;
  const id = `g${art.variant}${art.view}`;
  const rotate =
    art.view === 1
      ? "rotate(-7 200 210) translate(12 0)"
      : art.view === 2
        ? "translate(-35 -30) scale(1.18)"
        : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="${width}" height="${height}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${b}" stop-opacity=".55"/></linearGradient><filter id="n"><feTurbulence baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/><feBlend mode="soft-light" in="SourceGraphic"/></filter></defs><rect width="400" height="400" fill="url(#${id})"/><circle cx="${70 + art.variant * 17}" cy="70" r="95" fill="${b}" opacity=".2"/><path d="M0 340 Q160 260 400 350V400H0Z" fill="${c}" opacity=".65"/><g transform="${rotate}">${illustration(art.kind, art.variant, a, b, c)}</g><rect width="400" height="400" opacity=".12" filter="url(#n)" fill="${a}"/></svg>`;
  return svgUrl(svg);
}

export function heroArt(kind: BusinessType, colors: [string, string, string], seed = 1) {
  const [a, b, c] = colors;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900"><defs><radialGradient id="a"><stop stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient><filter id="grain"><feTurbulence baseFrequency=".75" numOctaves="4"/><feBlend mode="soft-light" in="SourceGraphic"/></filter></defs><rect width="900" height="900" fill="url(#a)"/><circle cx="${180 + seed * 9}" cy="200" r="260" fill="${a}" opacity=".2"/><path d="M-50 700Q300 300 980 620V950H-50Z" fill="${c}" opacity=".7"/><g transform="translate(250 220) scale(1.1)">${illustration(kind, seed, a, b, c)}</g><rect width="900" height="900" filter="url(#grain)" opacity=".1" fill="${a}"/></svg>`;
  return svgUrl(svg);
}

export function monogramLogo(text: string, shape: string, primary: string, contrast: string) {
  const safe = esc(text.slice(0, 3).toUpperCase());
  const shapes: Record<string, string> = {
    circle: `<circle cx="60" cy="60" r="54" fill="${primary}"/>`,
    square: `<rect x="7" y="7" width="106" height="106" rx="24" fill="${primary}"/>`,
    hexagon: `<path d="M60 4 108 32v56l-48 28-48-28V32Z" fill="${primary}"/>`,
    shield: `<path d="M60 5 108 22v42q0 38-48 52Q12 102 12 64V22Z" fill="${primary}"/>`,
    arch: `<path d="M8 112V58Q8 5 60 5t52 53v54Z" fill="${primary}"/>`,
  };
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${shapes[shape] ?? shapes["circle"]}<text x="60" y="72" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="${safe.length > 2 ? 34 : 44}" fill="${contrast}">${safe}</text></svg>`,
  );
}

export function wordmarkLogo(
  name: string,
  font: string,
  color: string,
  icon = "none",
  position = "left",
  tracking = 0,
) {
  const symbols: Record<string, string> = {
    leaf: "✦",
    drop: "◆",
    gem: "◇",
    bag: "▣",
    bolt: "ϟ",
    flame: "♨",
    star: "★",
    crown: "♛",
    wave: "≈",
    mountain: "△",
    sun: "☀",
    heart: "♥",
  };
  const symbol = symbols[icon] ?? "";
  const label = esc(`${symbol ? `${symbol} ` : ""}${name}`);
  const safeName = esc(name);
  const content =
    position === "top" && symbol
      ? `<text x="250" y="50" text-anchor="middle" font-size="42" fill="${color}">${symbol}</text><text x="250" y="105" text-anchor="middle" font-family="${esc(font)}" font-weight="700" font-size="36" letter-spacing="${tracking}" fill="${color}">${safeName}</text>`
      : `<text x="250" y="78" text-anchor="middle" font-family="${esc(font)}" font-weight="700" font-size="38" letter-spacing="${tracking}" fill="${color}">${label}</text>`;
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 130"><rect width="500" height="130" fill="none"/>${content}</svg>`,
  );
}
