export interface FontPair {
  id: string;
  name: string;
  heading: string;
  body: string;
  arabic?: boolean;
  display?: boolean;
}

export const fontPairs: FontPair[] = [
  {
    id: "playfair-inter",
    name: "Timeless editorial",
    heading: "Playfair Display",
    body: "Inter",
    display: true,
  },
  { id: "poppins-lora", name: "Warm modern", heading: "Poppins", body: "Lora" },
  {
    id: "dm-duo",
    name: "Quiet luxury",
    heading: "DM Serif Display",
    body: "DM Sans",
    display: true,
  },
  { id: "space-work", name: "Digital confidence", heading: "Space Grotesk", body: "Work Sans" },
  {
    id: "cormorant-montserrat",
    name: "Parisian atelier",
    heading: "Cormorant Garamond",
    body: "Montserrat",
    display: true,
  },
  {
    id: "bebas-roboto",
    name: "Street poster",
    heading: "Bebas Neue",
    body: "Roboto",
    display: true,
  },
  {
    id: "fraunces-manrope",
    name: "Organic character",
    heading: "Fraunces",
    body: "Manrope",
    display: true,
  },
  { id: "syne-inter", name: "Creative direction", heading: "Syne", body: "Inter", display: true },
  { id: "archivo-duo", name: "Bold utility", heading: "Archivo", body: "Archivo" },
  { id: "inter-duo", name: "Pure clarity", heading: "Inter", body: "Inter" },
  { id: "lora-dm", name: "Literary calm", heading: "Lora", body: "DM Sans", display: true },
  { id: "manrope-fraunces", name: "Modern heritage", heading: "Manrope", body: "Fraunces" },
  { id: "montserrat-work", name: "Geometric order", heading: "Montserrat", body: "Work Sans" },
  { id: "space-inter", name: "Technical minimal", heading: "Space Grotesk", body: "Inter" },
  { id: "tajawal-cairo", name: "Arabic modern", heading: "Tajawal", body: "Cairo", arabic: true },
  {
    id: "cairo-tajawal",
    name: "Arabic editorial",
    heading: "Cairo",
    body: "Tajawal",
    arabic: true,
  },
];

export const getFontPair = (id: string) =>
  fontPairs.find((pair) => pair.id === id) ?? fontPairs[0]!;
