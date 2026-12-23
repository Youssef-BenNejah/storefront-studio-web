export const CASH_ON_DELIVERY = "Cash on delivery";

/**
 * What stores can accept today: there is no online payment yet. The server keeps the same list
 * (`ReferenceData.ENABLED_PAYMENT_METHODS`) and enforces it at checkout; enable a method in both places.
 */
export const ENABLED_PAYMENT_METHODS: readonly string[] = [CASH_ON_DELIVERY];
export const CASH_ONLY_NOTE =
  "Online payment is not available yet. Shoppers pay in cash when they receive their order.";

/** Drops methods that are not enabled (older drafts and stores may list Card); never returns an empty list. */
export function acceptedPayments(
  configured: readonly string[] | undefined,
  enabled: readonly string[] = ENABLED_PAYMENT_METHODS,
): string[] {
  const accepted = (configured ?? []).filter((m) => enabled.includes(m));
  return accepted.length ? accepted : [CASH_ON_DELIVERY];
}

/** Adds or removes a method, but keeps the last one: a store needs at least one. */
export function togglePayment(list: string[], method: string): string[] {
  if (!list.includes(method)) return [...list, method];
  return list.length > 1 ? list.filter((m) => m !== method) : list;
}
