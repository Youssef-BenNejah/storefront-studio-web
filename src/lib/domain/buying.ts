import type { Store } from "@/types/store";

/** Buying a domain through the studio is hidden for now; owners connect one they already have. `true` shows it again. */
export const DOMAIN_BUYING: boolean = false;

/** Drafts saved while buying was offered may still have it picked: they go back to connecting a domain. */
export const withAvailableMode = (
  domain: Store["domain"],
  buying = DOMAIN_BUYING,
): Store["domain"] =>
  !buying && domain.mode === "bought-through-platform"
    ? { ...domain, mode: "bought-elsewhere" }
    : domain;
