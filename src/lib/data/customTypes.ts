import type { BusinessType } from "@/types/store";

/** An owner's own answer to "What do you sell?". `base` is the built-in type its starting design comes from. */
export interface CustomType {
  label: string;
  base: BusinessType;
}
export const CUSTOM_TYPE_MAX = 40;

const key = (account: string) => `storefront-studio-custom-types:${account}`;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The types this account added in this browser. */
export function readCustomTypes(account: string): CustomType[] {
  try {
    const rows: unknown = JSON.parse(window.localStorage.getItem(key(account)) ?? "[]");
    return Array.isArray(rows)
      ? rows.filter(
          (r): r is CustomType => typeof r?.label === "string" && typeof r?.base === "string",
        )
      : [];
  } catch {
    return [];
  }
}
export function writeCustomTypes(account: string, types: CustomType[]) {
  try {
    window.localStorage.setItem(key(account), JSON.stringify(types));
  } catch {
    /* storage unavailable: the type still works for this draft */
  }
}

/** One list without duplicate names; the first occurrence wins. */
export function mergeCustomTypes(...lists: CustomType[][]): CustomType[] {
  const out: CustomType[] = [];
  for (const t of lists.flat()) if (!out.some((o) => same(o.label, t.label))) out.push(t);
  return out;
}

/** The problem with a new name, or null when it can be added. */
export function customTypeError(label: string, taken: string[]): string | null {
  const clean = label.trim();
  if (clean.length < 2) return "Enter at least 2 characters";
  if (clean.length > CUSTOM_TYPE_MAX) return `Use at most ${CUSTOM_TYPE_MAX} characters`;
  if (taken.some((t) => same(t, clean))) return "This type is already in the list";
  return null;
}
