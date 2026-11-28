"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import { useStore } from "@/components/store-context";
import {
  mockExtrasRepo,
  mockOrderRepo,
  mockPaymentProvider,
  mockProductRepo,
} from "@/lib/data/mock-repos";
import {
  computeCheckoutTotals,
  convertPaiseToForeignMinor,
  formatMinorCurrency,
} from "@/lib/money";
import type {
  Address,
  Coupon,
  CurrencyCode,
  Order,
  PaymentMethod,
  Product,
  ProductVariant,
  ShopSettings,
} from "@/types/store";

const COUNTRY_NAMES: Record<string, string> = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  AE: "United Arab Emirates",
  SG: "Singapore",
  CA: "Canada",
  AU: "Australia",
  DE: "Germany",
};

export function CheckoutView() {
  const searchParams = useSearchParams();
  const {
    cart,
    user,
    clearCart,
    supabaseLive,
    products: liveProducts,
    settings: liveSettings,
    refreshProducts,
  } = useStore();

  const [products, setProducts] = React.useState<Product[]>([]);
  const [settings, setSettings] = React.useState<ShopSettings | null>(null);
  const [coupon, setCoupon] = React.useState<Coupon | null>(null);
  const [loading, setLoading] = React.useState(true);

  const [address, setAddress] = React.useState<Address>({
    id: "addr-checkout",
    fullName: "",
    phoneCountryCode: "+91",
    phoneNumber: "",
    line1: "",
    city: "",
    stateOrRegion: "",
    postalCode: "",
    countryCode: "IN",
  });

  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("razorpay_upi_card");
  const [paypalCurrency, setPaypalCurrency] = React.useState<Exclude<CurrencyCode, "INR">>("USD");
  const [demoOutcome, setDemoOutcome] = React.useState<"success" | "pending" | "failed">("success");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = React.useState<Order | null>(null);

  React.useEffect(() => {
    let active = true;
    const couponCode = searchParams.get("coupon")?.trim().toUpperCase();

    if (supabaseLive) {
      void Promise.all([
        couponCode
          ? fetch("/api/extras?kind=coupons", { cache: "no-store" })
              .then((r) => r.json())
              .then((d: { coupons?: Coupon[] }) => d.coupons?.find((c) => c.code === couponCode) ?? null)
              .catch(() => null)
          : Promise.resolve(null),
      ]).then(([foundCoupon]) => {
        if (!active) return;
        setProducts(liveProducts);
        setSettings(liveSettings);
        setCoupon(foundCoupon);
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    void Promise.all([
      mockProductRepo.list(),
      mockExtrasRepo.getSettings(),
      couponCode ? mockExtrasRepo.findCoupon(couponCode) : Promise.resolve(null),
    ]).then(([prods, shop, foundCoupon]) => {
      if (!active) return;
      setProducts(prods);
      setSettings(shop);
      setCoupon(foundCoupon);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [liveProducts, liveSettings, searchParams, supabaseLive]);

  const resolvedLines = React.useMemo(() => {
    const out: { product: Product; variant: ProductVariant; quantity: number }[] = [];
    for (const item of cart) {
      const product = products.find((p) => p.id === item.productId && p.status === "published");
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (product && variant) {
        out.push({ product, variant, quantity: item.quantity });
      }
    }
    return out;
  }, [cart, products]);

  const isIndia = address.countryCode === "IN";
  const effectivePaymentMethod: PaymentMethod = isIndia
    ? paymentMethod === "paypal"
      ? "razorpay_upi_card"
      : paymentMethod
    : "paypal";

  const totals = React.useMemo(() => {
    if (!settings) return null;
    return computeCheckoutTotals({
      lines: resolvedLines,
      coupon,
      isDomesticIndia: isIndia,
      domesticShippingPaise: settings.domesticShippingPaise,
      freeShippingThresholdPaise: settings.freeShippingThresholdPaise,
      internationalShippingPaise: settings.internationalShippingPaise,
    });
  }, [resolvedLines, coupon, isIndia, settings]);

  if (loading || !settings) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-muted-foreground">
        Preparing checkout...
      </div>
    );
  }

  if (placedOrder) {
    const isPending = placedOrder.state === "payment_pending";
    return (
      <section className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-20 text-center">
        {isPending ? (
          <Clock className="size-10 text-muted-foreground" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-10 text-foreground" aria-hidden="true" />
        )}
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          {isPending
            ? supabaseLive
              ? "Payment Pending"
              : "Payment Pending · Demo"
            : supabaseLive
              ? "Order Confirmed"
              : "Order Confirmed · Demo"}
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight">{placedOrder.orderNumber}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {isPending
            ? "Your payment is awaiting gateway webhook confirmation. Do not pay twice — check Order History for updates."
            : `Charged ${formatMinorCurrency(placedOrder.chargedTotalMinor, placedOrder.chargedCurrency)}. Invoice ${placedOrder.invoiceNumber} has been saved to your account snapshot.`}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/account/orders"
            className="rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background"
          >
            View Order &amp; Invoice
          </Link>
          <Link
            href="/shop"
            className="rounded-full border border-border bg-card px-5 py-2.5 text-xs font-medium"
          >
            Continue Shopping
          </Link>
        </div>
      </section>
    );
  }

  if (resolvedLines.length === 0 || !totals) {
    return (
      <section className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-20 text-center">
        <h1 className="text-2xl font-medium tracking-tight">Nothing in your bag to check out</h1>
        <Link
          href="/shop"
          className="mt-6 rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background"
        >
          Return to catalogue
        </Link>
      </section>
    );
  }

  const codAllowed =
    isIndia &&
    settings.codEnabled &&
    totals.totalPaise <= settings.codMaxOrderPaise &&
    !settings.codBlockedPrefixes.some((prefix) => address.postalCode.trim().startsWith(prefix));

  const chargedCurrency: CurrencyCode = isIndia ? "INR" : paypalCurrency;
  const lockedRate = isIndia ? 100 : settings.fxRatesInrPaise[paypalCurrency];
  const chargedMinor = isIndia
    ? totals.totalPaise
    : convertPaiseToForeignMinor(totals.totalPaise, lockedRate);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (!address.fullName.trim() || !address.line1.trim() || !address.city.trim() || !address.postalCode.trim()) {
      setErrorMsg("Please fill in your full name, street address, city, and postal / PIN code.");
      return;
    }
    if (isIndia && !/^\d{6}$/.test(address.postalCode.trim())) {
      setErrorMsg("Indian PIN codes must be 6 digits.");
      return;
    }
    if (effectivePaymentMethod === "cod" && !codAllowed) {
      setErrorMsg("Cash on Delivery is unavailable for this PIN code or order amount.");
      return;
    }

    if (supabaseLive && !user) {
      setErrorMsg("Please sign in to place a real order.");
      return;
    }

    setSubmitting(true);
    const stockLines = resolvedLines.map((l) => ({
      productId: l.product.id,
      variantId: l.variant.id,
      quantity: l.quantity,
    }));

    try {
      if (supabaseLive) {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: stockLines,
            address,
            paymentMethod: effectivePaymentMethod,
            paypalCurrency: isIndia ? undefined : paypalCurrency,
            couponCode: coupon?.code,
          }),
        });
        const json = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok || !json.order) {
          setErrorMsg(json.error ?? "Could not complete checkout.");
          setSubmitting(false);
          return;
        }
        clearCart();
        void refreshProducts();
        setPlacedOrder(json.order);
        return;
      }

      await mockProductRepo.reserveAndDecrementStock(stockLines);
      const paymentResult = await mockPaymentProvider.createAndVerifyDemoPayment({
        method: effectivePaymentMethod,
        countryCode: address.countryCode,
        totalPaise: totals.totalPaise,
        chargedCurrency,
        chargedMinor,
        simulateOutcome: effectivePaymentMethod === "cod" ? "success" : demoOutcome,
      });

      if (paymentResult.status === "failed") {
        await mockProductRepo.restoreStock(stockLines);
        setErrorMsg(paymentResult.message ?? "Payment failed. Your bag items were kept.");
        setSubmitting(false);
        return;
      }

      const nowUtc = new Date().toISOString();
      const orderNum = `AR-2026-${String(Date.now()).slice(-4)}`;
      const initialState =
        effectivePaymentMethod === "cod"
          ? "cod_confirmed"
          : paymentResult.status === "pending"
            ? "payment_pending"
            : "paid";

      const order: Order = {
        id: `ord-${Date.now()}`,
        orderNumber: orderNum,
        userId: user?.id ?? "demo-buyer-1",
        state: initialState,
        paymentMethod: effectivePaymentMethod,
        paymentReference: paymentResult.reference,
        chargedCurrency,
        lockedRatePaisePerUnit: lockedRate,
        chargedTotalMinor: chargedMinor,
        subtotalPaise: totals.subtotalPaise,
        discountPaise: totals.discountPaise,
        shippingPaise: totals.shippingPaise,
        taxPaise: totals.taxPaise,
        totalPaise: totals.totalPaise,
        couponCode: coupon?.code,
        shippingAddressSnapshot: { ...address },
        itemsSnapshot: totals.items,
        invoiceNumber: `INV-2026-${String(Date.now()).slice(-4)}`,
        createdAtUtc: nowUtc,
        updatedAtUtc: nowUtc,
        stateHistory: [
          { state: "created", atUtc: nowUtc },
          { state: initialState, atUtc: nowUtc, note: `Demo checkout (${effectivePaymentMethod})` },
        ],
      };

      await mockOrderRepo.create(order);
      clearCart();
      setPlacedOrder(order);
    } catch (err) {
      await mockProductRepo.restoreStock(stockLines);
      setErrorMsg(err instanceof Error ? err.message : "Could not complete checkout.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          {supabaseLive ? "Checkout · Secure Order Placement" : "Checkout · DEMO MODE (No Real Charges)"}
        </p>
        <h1 className="text-3xl font-medium tracking-tight">Shipping &amp; Payment</h1>
      </header>

      {supabaseLive && !user && (
        <div className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-xs">
          <span className="text-muted-foreground">
            Sign in with your buyer account so your order and GST invoice save safely to your profile.
          </span>
          <Link
            href="/signin?next=/checkout"
            className="rounded-full bg-foreground px-4 py-1.5 font-medium text-background"
          >
            Sign In
          </Link>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="mt-10 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Left: Address & Payment Method */}
        <div className="space-y-6">
          <div className="space-y-4 rounded-3xl border border-border bg-card p-6">
            <h2 className="text-lg font-medium tracking-tight">1. Delivery Address</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                <span>Country</span>
                <select
                  aria-label="Country"
                  value={address.countryCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    setAddress({
                      ...address,
                      countryCode: code,
                      phoneCountryCode: code === "IN" ? "+91" : code === "GB" ? "+44" : "+1",
                    });
                  }}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                >
                  {settings.allowedCountries.map((code) => (
                    <option key={code} value={code}>
                      {COUNTRY_NAMES[code] ?? code}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                <span>Full Name *</span>
                <input
                  required
                  type="text"
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span>Phone Country Code</span>
                <input
                  required
                  type="text"
                  value={address.phoneCountryCode}
                  onChange={(e) => setAddress({ ...address, phoneCountryCode: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span>Phone Number *</span>
                <input
                  required
                  type="tel"
                  value={address.phoneNumber}
                  onChange={(e) => setAddress({ ...address, phoneNumber: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                <span>Address Line *</span>
                <input
                  required
                  type="text"
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                  placeholder="House/Flat, Street, Locality"
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span>City *</span>
                <input
                  required
                  type="text"
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span>{isIndia ? "PIN Code (6 digits) *" : "Postal / ZIP Code *"}</span>
                <input
                  required
                  type="text"
                  value={address.postalCode}
                  onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-border bg-card p-6">
            <h2 className="text-lg font-medium tracking-tight">2. Payment Method</h2>
            {isIndia ? (
              <div className="space-y-3 text-sm">
                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-background p-4">
                  <span>
                    <strong>UPI / Cards / Net Banking</strong>
                    <span className="block text-xs text-muted-foreground">
                      Hosted Indian gateway (Razorpay proposed · Demo Mode)
                    </span>
                  </span>
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={effectivePaymentMethod === "razorpay_upi_card"}
                    onChange={() => setPaymentMethod("razorpay_upi_card")}
                  />
                </label>
                <label
                  className={`flex items-center justify-between rounded-2xl border border-border bg-background p-4 ${
                    codAllowed ? "cursor-pointer" : "opacity-50"
                  }`}
                >
                  <span>
                    <strong>Cash on Delivery (INR ₹)</strong>
                    <span className="block text-xs text-muted-foreground">
                      {codAllowed
                        ? `Available up to ${formatMinorCurrency(settings.codMaxOrderPaise, "INR")}`
                        : "Unavailable for this PIN prefix or order total."}
                    </span>
                  </span>
                  <input
                    type="radio"
                    name="paymentMethod"
                    disabled={!codAllowed}
                    checked={effectivePaymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                  />
                </label>
                <p className="text-xs text-muted-foreground">
                  PayPal does not support India-to-India transactions and is hidden for Indian shipping addresses.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="font-medium">PayPal International Checkout (Demo)</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    PayPal settles in a supported foreign currency (never INR). Import duties/customs outside India are payable by the recipient on delivery.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-xs">Currency:</span>
                    {settings.paypalCurrencies.map((curr) => (
                      <button
                        key={curr}
                        type="button"
                        onClick={() => setPaypalCurrency(curr)}
                        className={`rounded-full px-3 py-1 text-xs ${
                          paypalCurrency === curr
                            ? "bg-foreground text-background"
                            : "border border-border bg-card"
                        }`}
                      >
                        {curr}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!supabaseLive && effectivePaymentMethod !== "cod" && (
              <div className="border-t border-border pt-3 text-xs">
                <span className="text-muted-foreground">Demo Outcome Simulator: </span>
                {(["success", "pending", "failed"] as const).map((out) => (
                  <button
                    key={out}
                    type="button"
                    onClick={() => setDemoOutcome(out)}
                    className={`ml-2 rounded-full px-2.5 py-0.5 capitalize ${
                      demoOutcome === out
                        ? "bg-foreground text-background"
                        : "border border-border bg-background"
                    }`}
                  >
                    {out}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Exact Total & Confirm */}
        <aside className="h-fit space-y-4 rounded-3xl border border-border bg-card p-6">
          <h2 className="text-lg font-medium tracking-tight">3. Exact Charged Total</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal (INR)</dt>
              <dd>{formatMinorCurrency(totals.subtotalPaise, "INR")}</dd>
            </div>
            {totals.discountPaise > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Coupon ({coupon?.code})</dt>
                <dd>−{formatMinorCurrency(totals.discountPaise, "INR")}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd>{totals.shippingPaise === 0 ? "Free" : formatMinorCurrency(totals.shippingPaise, "INR")}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3 text-base font-medium">
              <dt>Payable ({chargedCurrency})</dt>
              <dd>{formatMinorCurrency(chargedMinor, chargedCurrency)}</dd>
            </div>
            {!isIndia && (
              <p className="text-xs text-muted-foreground">
                Locked rate: 1 {paypalCurrency} = {formatMinorCurrency(lockedRate, "INR")} (INR total{" "}
                {formatMinorCurrency(totals.totalPaise, "INR")}).
              </p>
            )}
          </dl>

          {errorMsg && (
            <div role="alert" className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (supabaseLive && !user)}
            className="w-full rounded-full bg-foreground py-3 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {submitting
              ? "Processing..."
              : supabaseLive
                ? `Place Order · ${formatMinorCurrency(chargedMinor, chargedCurrency)}`
                : `Confirm Demo Order · ${formatMinorCurrency(chargedMinor, chargedCurrency)}`}
          </button>
          <p className="text-center text-[11px] text-muted-foreground">
            Card numbers, CVV, and UPI PINs are never collected or stored by this site.
          </p>
        </aside>
      </form>
    </section>
  );
}

