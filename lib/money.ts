import type { Coupon, CurrencyCode, OrderItemSnapshot, Product, ProductVariant } from "@/types/store";

const CURRENCY_LOCALES: Record<CurrencyCode, { locale: string; symbol: string }> = {
  INR: { locale: "en-IN", symbol: "₹" },
  USD: { locale: "en-US", symbol: "$" },
  EUR: { locale: "en-IE", symbol: "€" },
  GBP: { locale: "en-GB", symbol: "£" },
};

/**
 * Formats integer minor units (paise/cents) into display currency without floats.
 */
export function formatMinorCurrency(amountMinor: number, currency: CurrencyCode = "INR"): string {
  const safeMinor = Math.max(0, Math.round(amountMinor));
  const major = Math.floor(safeMinor / 100);
  const minor = safeMinor % 100;
  const { locale, symbol } = CURRENCY_LOCALES[currency];
  const formattedMajor = major.toLocaleString(locale);
  return minor === 0
    ? `${symbol}${formattedMajor}`
    : `${symbol}${formattedMajor}.${String(minor).padStart(2, "0")}`;
}

/**
 * Extracts inclusive GST tax component in integer paise from an MRP/tax-inclusive line total.
 */
export function extractInclusiveGstPaise(inclusiveTotalPaise: number, gstRatePercent: number): number {
  if (inclusiveTotalPaise <= 0 || gstRatePercent <= 0) return 0;
  return Math.round((inclusiveTotalPaise * gstRatePercent) / (100 + gstRatePercent));
}

/**
 * Computes coupon discount in integer paise, never exceeding subtotal.
 */
export function computeCouponDiscountPaise(
  coupon: Coupon | null,
  subtotalPaise: number,
  nowUtcMs: number = Date.now(),
): { discountPaise: number; reason?: string } {
  if (!coupon) return { discountPaise: 0 };
  if (!coupon.active) return { discountPaise: 0, reason: "This coupon is inactive." };
  const expiresMs = Date.parse(coupon.expiresAtUtc);
  if (Number.isFinite(expiresMs) && expiresMs < nowUtcMs) {
    return { discountPaise: 0, reason: "This coupon has expired." };
  }
  if (subtotalPaise < coupon.minSubtotalPaise) {
    return {
      discountPaise: 0,
      reason: `Minimum bag subtotal of ${formatMinorCurrency(coupon.minSubtotalPaise, "INR")} required.`,
    };
  }
  let rawDiscount =
    coupon.discountType === "percent"
      ? Math.round((subtotalPaise * coupon.value) / 100)
      : coupon.value;
  if (coupon.maxDiscountPaise !== undefined) {
    rawDiscount = Math.min(rawDiscount, coupon.maxDiscountPaise);
  }
  return { discountPaise: Math.max(0, Math.min(subtotalPaise, rawDiscount)) };
}

/**
 * Converts INR paise into foreign currency minor units using a locked exchange rate.
 * Example: 1 USD = 8500 INR paise (₹85.00).
 */
export function convertPaiseToForeignMinor(
  amountPaise: number,
  inrPaisePerForeignUnit: number,
): number {
  if (amountPaise <= 0 || inrPaisePerForeignUnit <= 0) return 0;
  // 1 foreign unit = 100 foreign minor units.
  return Math.max(100, Math.round((amountPaise * 100) / inrPaisePerForeignUnit));
}

export interface ComputedCheckoutTotals {
  items: OrderItemSnapshot[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export function computeCheckoutTotals(params: {
  lines: { product: Product; variant: ProductVariant; quantity: number }[];
  coupon: Coupon | null;
  isDomesticIndia: boolean;
  domesticShippingPaise: number;
  freeShippingThresholdPaise: number;
  internationalShippingPaise: number;
  nowUtcMs?: number;
}): ComputedCheckoutTotals {
  const items: OrderItemSnapshot[] = params.lines.map(({ product, variant, quantity }) => {
    const safeQty = Math.max(1, Math.floor(quantity));
    const lineTotalPaise = variant.pricePaise * safeQty;
    const taxPaise = extractInclusiveGstPaise(lineTotalPaise, product.gstRatePercent);
    return {
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku,
      productName: product.name,
      size: variant.size,
      colorName: variant.colorName,
      unitPricePaise: variant.pricePaise,
      mrpPaise: variant.mrpPaise,
      gstRatePercent: product.gstRatePercent,
      quantity: safeQty,
      lineTotalPaise,
      taxPaise,
    };
  });

  const subtotalPaise = items.reduce((sum, line) => sum + line.lineTotalPaise, 0);
  const { discountPaise } = computeCouponDiscountPaise(
    params.coupon,
    subtotalPaise,
    params.nowUtcMs,
  );
  const afterDiscount = Math.max(0, subtotalPaise - discountPaise);

  let shippingPaise = 0;
  if (items.length > 0) {
    if (params.isDomesticIndia) {
      shippingPaise =
        afterDiscount >= params.freeShippingThresholdPaise ? 0 : params.domesticShippingPaise;
    } else {
      shippingPaise = params.internationalShippingPaise;
    }
  }

  const rawTax = items.reduce((sum, line) => sum + line.taxPaise, 0);
  const discountRatio = subtotalPaise > 0 ? afterDiscount / subtotalPaise : 1;
  const taxPaise = Math.round(rawTax * discountRatio);
  const totalPaise = Math.max(0, afterDiscount + shippingPaise);

  return {
    items,
    subtotalPaise,
    discountPaise,
    shippingPaise,
    taxPaise,
    totalPaise,
  };
}

