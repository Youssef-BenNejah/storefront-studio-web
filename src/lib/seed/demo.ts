import { loadRealCatalog } from "@/lib/data/catalogs";
import { hashPassword } from "@/lib/auth/password";
import { buildStore, createDefaultDraft, logoForName } from "@/lib/data/defaults";
import { surprise } from "@/lib/random/surprise";
import { useStudioStore } from "@/store/useStudioStore";
import type { BusinessType, Store } from "@/types/store";

/** One shared login for every demo store. These are public demo values, not real credentials. */
export const DEMO_EMAIL = "admin@demo.store";
export const DEMO_PASSWORD = "Demo-Admin-2026";
const FLAG = "storefront-studio-demo-seeded-v2";

export const isDemoStore = (store: Store) => store.id.startsWith("demo-");

export const DEMOS: { type: BusinessType; seed: number; name: string; domain: string }[] = [
  { type: "perfume-beauty", seed: 4121, name: "Maison Néroli", domain: "maisonneroli.com" },
  { type: "fashion", seed: 5290, name: "Atelier Noma", domain: "ateliernoma.com" },
  { type: "electronics", seed: 7314, name: "Volt Lab", domain: "voltlab.store" },
  { type: "food-grocery", seed: 3188, name: "Olive & Grain", domain: "oliveandgrain.com" },
  { type: "home-decor", seed: 6402, name: "Casa Lumen", domain: "casalumen.com" },
  { type: "books-stationery", seed: 8821, name: "Paper Fox", domain: "paperfox.shop" },
  { type: "kids-toys", seed: 2276, name: "Bonbon & Pip", domain: "bonbonandpip.com" },
  { type: "sports", seed: 9153, name: "Ridge Outdoor", domain: "ridgeoutdoor.com" },
];

/** Seeds demo stores once per browser so a fresh visitor can open a storefront and admin right away. */
export async function seedDemoStores() {
  if (typeof window === "undefined" || window.localStorage.getItem(FLAG)) return;
  await loadRealCatalog();
  const hash = await hashPassword(DEMO_PASSWORD);
  for (const d of DEMOS) {
    const draft = createDefaultDraft(d.type, "en");
    const design = surprise(draft.design, d.seed, "all", [], false);
    const store = buildStore(
      {
        ...draft,
        identity: { ...draft.identity, name: d.name, logoDataUrl: logoForName(d.name, design) },
        domain: { ...draft.domain, name: d.domain },
        design,
        admin: {
          ...draft.admin,
          email: DEMO_EMAIL,
          fullName: "Alex Demo",
          password: DEMO_PASSWORD,
        },
        settings: { ...draft.settings },
        productCount: 16,
      },
      `demo-${d.type}`,
      hash,
      "live",
    );
    useStudioStore.getState().createStore(store);
  }
  window.localStorage.setItem(FLAG, "1");
}
