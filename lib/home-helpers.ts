import type { CurrencyCode, Product } from "@/types/store";
import { formatMinorCurrency } from "@/lib/money";

export function getMinPricePaiseCompat(product: Product): number {
  if (product.variants.length === 0) return 0;
  return Math.min(...product.variants.map((v) => v.pricePaise));
}

export { formatMinorCurrency as formatMinorCurrency };
export type { CurrencyCode };

