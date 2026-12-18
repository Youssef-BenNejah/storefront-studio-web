import type { CartLine, Discount, Product } from "@/types/store";

export interface CartTotals {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  freeShippingRemaining: number;
}

export function calculateCart(
  lines: CartLine[],
  products: Product[],
  coupon: Discount | null,
  settings: { shippingFlatRate: number; freeShippingOver: number; taxRate: number },
): CartTotals {
  const subtotal = lines.reduce((sum, line) => {
    const product = products.find((item) => item.id === line.productId);
    return sum + (product?.price ?? 0) * line.quantity;
  }, 0);
  const eligible =
    coupon &&
    coupon.active &&
    subtotal >= coupon.minimum &&
    (coupon.usageLimit === 0 || coupon.used < coupon.usageLimit) &&
    (!coupon.expiresAt || coupon.expiresAt > Date.now());
  const discount =
    !eligible || !coupon
      ? 0
      : coupon.type === "percentage"
        ? (subtotal * coupon.value) / 100
        : coupon.type === "fixed"
          ? Math.min(subtotal, coupon.value)
          : 0;
  const freeShipping =
    subtotal - discount >= settings.freeShippingOver || (eligible && coupon?.type === "shipping");
  const shipping = lines.length === 0 || freeShipping ? 0 : settings.shippingFlatRate;
  const tax = (Math.max(0, subtotal - discount) * settings.taxRate) / 100;
  return {
    subtotal,
    discount,
    shipping,
    tax,
    total: Math.max(0, subtotal - discount + shipping + tax),
    freeShippingRemaining: Math.max(0, settings.freeShippingOver - subtotal + discount),
  };
}
