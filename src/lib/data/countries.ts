import type { Currency } from "@/types/store";

export const countries: { name: string; flag: string; currency: Currency }[] = [
  { name: "Tunisia", flag: "🇹🇳", currency: "TND" },
  { name: "France", flag: "🇫🇷", currency: "EUR" },
  { name: "Morocco", flag: "🇲🇦", currency: "MAD" },
  { name: "Algeria", flag: "🇩🇿", currency: "DZD" },
  { name: "United Arab Emirates", flag: "🇦🇪", currency: "AED" },
  { name: "Saudi Arabia", flag: "🇸🇦", currency: "SAR" },
  { name: "United States", flag: "🇺🇸", currency: "USD" },
  { name: "Germany", flag: "🇩🇪", currency: "EUR" },
  { name: "Italy", flag: "🇮🇹", currency: "EUR" },
  { name: "Spain", flag: "🇪🇸", currency: "EUR" },
  { name: "Belgium", flag: "🇧🇪", currency: "EUR" },
  { name: "Canada", flag: "🇨🇦", currency: "USD" },
  { name: "United Kingdom", flag: "🇬🇧", currency: "USD" },
  { name: "Egypt", flag: "🇪🇬", currency: "USD" },
  { name: "Qatar", flag: "🇶🇦", currency: "AED" },
  { name: "Kuwait", flag: "🇰🇼", currency: "SAR" },
  { name: "Lebanon", flag: "🇱🇧", currency: "USD" },
  { name: "Senegal", flag: "🇸🇳", currency: "EUR" },
];
export const currencies: Currency[] = ["TND", "EUR", "USD", "MAD", "DZD", "AED", "SAR"];

export const registrars = [
  { id: "GoDaddy", auto: true },
  { id: "Namecheap", auto: true },
  { id: "OVH", auto: true },
  { id: "Cloudflare", auto: true },
  { id: "Hostinger", auto: false },
  { id: "Google Domains", auto: true },
  { id: "Other", auto: false },
];

export const domainSuggestions = [
  { tld: ".com", price: 12.99 },
  { tld: ".shop", price: 2.49 },
  { tld: ".store", price: 3.99 },
  { tld: ".net", price: 13.49 },
  { tld: ".co", price: 9.99 },
  { tld: ".online", price: 4.99 },
];
