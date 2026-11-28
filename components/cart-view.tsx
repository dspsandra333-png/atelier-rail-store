"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { GarmentPreview } from "@/components/garment-preview";
import { useStore } from "@/components/store-context";
import { mockExtrasRepo, mockProductRepo } from "@/lib/data/mock-repos";
import { computeCheckoutTotals, computeCouponDiscountPaise, formatMinorCurrency } from "@/lib/money";
import type { Coupon, Product, ProductVariant, ShopSettings } from "@/types/store";

interface ResolvedLine {
  product: Product;
  variant: ProductVariant;
  quantity: number;
  availableStock: number;
}

export function CartView() {
  const {
    cart,
    updateCartQty,
    removeFromCart,
    products: storeProducts,
    settings: storeSettings,
    supabaseLive,
  } = useStore();
  const [mockProducts, setMockProducts] = React.useState<Product[]>([]);
  const [mockSettings, setMockSettings] = React.useState<ShopSettings | null>(null);
  const [loading, setLoading] = React.useState(!supabaseLive);
  const [couponInput, setCouponInput] = React.useState("");
  const [appliedCoupon, setAppliedCoupon] = React.useState<Coupon | null>(null);
  const [couponFeedback, setCouponFeedback] = React.useState<string | null>(null);

  const products = supabaseLive ? storeProducts : mockProducts;
  const settings = supabaseLive ? storeSettings : mockSettings;

  React.useEffect(() => {
    if (supabaseLive) return;
    let active = true;
    void Promise.all([mockProductRepo.list(), mockExtrasRepo.getSettings()]).then(([prods, shop]) => {
      if (!active) return;
      setMockProducts(prods);
      setMockSettings(shop);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [supabaseLive]);

  const { lines, droppedCount } = React.useMemo(() => {
    const resolved: ResolvedLine[] = [];
    let dropped = 0;
    for (const item of cart) {
      const product = products.find((p) => p.id === item.productId && p.status === "published");
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) {
        dropped++;
        continue;
      }
      const available = Math.max(0, variant.stock - variant.reservedStock);
      resolved.push({
        product,
        variant,
        quantity: item.quantity,
        availableStock: available,
      });
    }
    return { lines: resolved, droppedCount: dropped };
  }, [cart, products]);

  const totals = React.useMemo(() => {
    if (!settings) return null;
    return computeCheckoutTotals({
      lines: lines.map((l) => ({
        product: l.product,
        variant: l.variant,
        quantity: Math.min(l.quantity, Math.max(1, l.availableStock)),
      })),
      coupon: appliedCoupon,
      isDomesticIndia: true,
      domesticShippingPaise: settings.domesticShippingPaise,
      freeShippingThresholdPaise: settings.freeShippingThresholdPaise,
      internationalShippingPaise: settings.internationalShippingPaise,
    });
  }, [lines, appliedCoupon, settings]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponFeedback(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    const found = supabaseLive
      ? await fetch("/api/extras?kind=coupons", { cache: "no-store" })
          .then((r) => r.json())
          .then((d: { coupons?: Coupon[] }) => d.coupons?.find((c) => c.code === code) ?? null)
          .catch(() => null)
      : await mockExtrasRepo.findCoupon(code);
    if (!found) {
      setAppliedCoupon(null);
      setCouponFeedback(`Coupon "${code}" was not found.`);
      return;
    }
    const subtotal = totals?.subtotalPaise ?? 0;
    const check = computeCouponDiscountPaise(found, subtotal);
    if (check.discountPaise <= 0) {
      setAppliedCoupon(null);
      setCouponFeedback(check.reason ?? "Coupon cannot be applied to this bag.");
      return;
    }
    setAppliedCoupon(found);
    setCouponFeedback(`Applied ${found.code} (−${formatMinorCurrency(check.discountPaise, "INR")}).`);
  };

  const hasStockConflict = lines.some((l) => l.availableStock < l.quantity || l.availableStock === 0);

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          {supabaseLive ? "Shopping Bag" : "Shopping Bag · DEMO MODE"}
        </p>
        <h1 className="text-3xl font-medium tracking-tight">Your Bag</h1>
      </header>

      {loading ? (
        <p className="mt-12 text-center text-sm text-muted-foreground">Checking live stock...</p>
      ) : lines.length === 0 ? (
        <div className="mx-auto mt-12 flex max-w-md flex-col items-center gap-4 rounded-3xl border border-border bg-card p-10 text-center">
          <ShoppingBag className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-base font-medium">Your bag is empty.</p>
          <p className="text-sm text-muted-foreground">
            Explore shirts, heavyweight tees, denims, jeans, and baggy fits to start your order.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background"
          >
            Shop catalogue
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="space-y-4">
            {droppedCount > 0 && (
              <div className="rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
                {droppedCount} unavailable or archived item(s) were hidden from your bag.
              </div>
            )}

            {lines.map(({ product, variant, quantity, availableStock }) => (
              <article
                key={`${product.id}:${variant.id}`}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center"
              >
                <Link
                  href={`/product/${product.slug}`}
                  className="aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-background p-2"
                >
                  <GarmentPreview product={product} variant={variant} className="size-full" />
                </Link>

                <div className="flex-1">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    {product.category} · Size {variant.size} · {variant.colorName}
                  </p>
                  <Link
                    href={`/product/${product.slug}`}
                    className="mt-0.5 block font-medium text-foreground hover:underline"
                  >
                    {product.name}
                  </Link>
                  <p className="mt-1 text-sm text-foreground">
                    {formatMinorCurrency(variant.pricePaise, "INR")} each
                  </p>
                  {availableStock < quantity && (
                    <p className="mt-1 text-xs text-destructive">
                      Only {availableStock} left in stock. Reduce quantity before checkout.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center rounded-full border border-border bg-background">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${product.name}`}
                      onClick={() => updateCartQty(product.id, variant.id, quantity - 1)}
                      className="px-3 py-1.5 text-sm hover:bg-muted rounded-l-full"
                    >
                      −
                    </button>
                    <span className="min-w-7 text-center text-xs font-medium">{quantity}</span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${product.name}`}
                      disabled={quantity >= availableStock}
                      onClick={() => updateCartQty(product.id, variant.id, quantity + 1)}
                      className="px-3 py-1.5 text-sm hover:bg-muted rounded-r-full disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${product.name} from bag`}
                    onClick={() => removeFromCart(product.id, variant.id)}
                    className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:text-foreground"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Summary */}
          <aside className="h-fit space-y-5 rounded-3xl border border-border bg-card p-6">
            <h2 className="text-lg font-medium tracking-tight">Order Summary</h2>

            <form onSubmit={handleApplyCoupon} className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon (try RAIL10)"
                    aria-label="Coupon code"
                    className="h-9 w-full rounded-full border border-border bg-background pl-8 pr-3 text-xs uppercase"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-full border border-border bg-background px-4 text-xs font-medium hover:bg-muted"
                >
                  Apply
                </button>
              </div>
              {couponFeedback && (
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  {couponFeedback}
                </p>
              )}
            </form>

            {totals && (
              <dl className="space-y-2.5 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-medium">{formatMinorCurrency(totals.subtotalPaise, "INR")}</dd>
                </div>
                {totals.discountPaise > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Discount</dt>
                    <dd className="font-medium">−{formatMinorCurrency(totals.discountPaise, "INR")}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Est. India Shipping</dt>
                  <dd className="font-medium">
                    {totals.shippingPaise === 0
                      ? "Free"
                      : formatMinorCurrency(totals.shippingPaise, "INR")}
                  </dd>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <dt>Incl. GST</dt>
                  <dd>{formatMinorCurrency(totals.taxPaise, "INR")}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-base font-medium">
                  <dt>Total (India)</dt>
                  <dd>{formatMinorCurrency(totals.totalPaise, "INR")}</dd>
                </div>
              </dl>
            )}

            <Link
              href={
                appliedCoupon
                  ? `/checkout?coupon=${encodeURIComponent(appliedCoupon.code)}`
                  : "/checkout"
              }
              aria-disabled={hasStockConflict}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90 ${
                hasStockConflict ? "pointer-events-none opacity-40" : ""
              }`}
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <p className="text-center text-[11px] text-muted-foreground">
              International PayPal rate &amp; shipping calculated at checkout by country.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}

