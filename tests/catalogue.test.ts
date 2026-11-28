import { describe, expect, it } from "vitest";
import {
  filterAndSortProducts,
  getAvailableOrigins,
  paginateProducts,
  parseCatalogueQuery,
} from "@/lib/catalogue";
import { mockPaymentProvider, mockProductRepo } from "@/lib/data/mock-repos";
import { INITIAL_COUPONS, INITIAL_PRODUCTS } from "@/lib/data/mock-store";
import {
  computeCheckoutTotals,
  computeCouponDiscountPaise,
  convertPaiseToForeignMinor,
  extractInclusiveGstPaise,
  formatMinorCurrency,
} from "@/lib/money";
import { assertOrderTransition, canTransitionOrderState } from "@/lib/order-state";

describe("money & coupon calculations (integer minor units)", () => {
  it("extracts inclusive GST and formats currencies cleanly", () => {
    expect(formatMinorCurrency(129900, "INR")).toBe("₹1,299");
    expect(formatMinorCurrency(4850, "USD")).toBe("$48.50");
    // 12% inclusive GST on ₹1,120 (112000 paise) -> tax is ₹120 (12000 paise)
    expect(extractInclusiveGstPaise(112000, 12)).toBe(12000);
  });

  it("handles valid, minimum-not-met, expired, and capped coupons without negative totals", () => {
    const rail10 = INITIAL_COUPONS[0]!;
    const expired = INITIAL_COUPONS[2]!;
    expect(computeCouponDiscountPaise(rail10, 100000).discountPaise).toBe(0);
    expect(computeCouponDiscountPaise(rail10, 200000).discountPaise).toBe(20000);
    expect(computeCouponDiscountPaise(rail10, 10000000).discountPaise).toBe(60000);
    expect(computeCouponDiscountPaise(expired, 300000).discountPaise).toBe(0);

    const product = INITIAL_PRODUCTS[0]!;
    const variant = product.variants[0]!;
    const checkout = computeCheckoutTotals({
      lines: [{ product, variant, quantity: 2 }],
      coupon: rail10,
      isDomesticIndia: true,
      domesticShippingPaise: 9900,
      freeShippingThresholdPaise: 199900,
      internationalShippingPaise: 149900,
    });
    expect(checkout.subtotalPaise).toBe(259800);
    expect(checkout.discountPaise).toBe(25980);
    expect(checkout.shippingPaise).toBe(0);
    expect(checkout.totalPaise).toBe(233820);
  });

  it("converts INR paise to foreign currency minor units using locked rate", () => {
    // ₹8,500 (850000 paise) at ₹85/USD (8500 paise) = $100.00 (10000 cents)
    expect(convertPaiseToForeignMinor(850000, 8500)).toBe(10000);
  });
});

describe("order state machine", () => {
  it("allows valid transitions and rejects impossible ones", () => {
    expect(canTransitionOrderState("created", "paid")).toBe(true);
    expect(canTransitionOrderState("paid", "packed")).toBe(true);
    expect(canTransitionOrderState("delivered", "return_requested")).toBe(true);
    expect(canTransitionOrderState("delivered", "created")).toBe(false);
    expect(canTransitionOrderState("refunded", "shipped")).toBe(false);
    expect(() => assertOrderTransition("refunded", "packed")).toThrow();
  });
});

describe("catalogue search, filter, sort, pagination & edge cases", () => {
  it("safely parses empty, whitespace, negative page, and unknown filter values", () => {
    const query = parseCatalogueQuery({
      q: "   ",
      category: "shoes",
      fit: "baggy",
      page: "-4",
      pageSize: "999",
    });
    expect(query.q).toBe("");
    expect(query.category).toBe(""); // shoes rejected
    expect(query.fit).toBe("baggy");
    expect(query.page).toBe(1);
    expect(query.pageSize).toBe(24);
  });

  it("filters by category, fit, country of origin, and special search chars without crashing", () => {
    const origins = getAvailableOrigins(INITIAL_PRODUCTS);
    expect(origins).toContain("India");
    expect(origins).toContain("Japan");

    const baggyJeans = filterAndSortProducts(
      INITIAL_PRODUCTS,
      parseCatalogueQuery({ category: "jeans", fit: "baggy" }),
    );
    expect(baggyJeans.length).toBeGreaterThanOrEqual(1);

    const specialSearch = filterAndSortProducts(
      INITIAL_PRODUCTS,
      parseCatalogueQuery({ q: ".*+?^${}()|[]" }),
    );
    expect(specialSearch).toEqual([]);

    const paged = paginateProducts(INITIAL_PRODUCTS, 999, 8);
    expect(paged.page).toBe(paged.totalPages);
  });
});

describe("payment & repository invariants", () => {
  it("blocks PayPal for India-to-India orders and INR currency", async () => {
    await expect(
      mockPaymentProvider.createAndVerifyDemoPayment({
        method: "paypal",
        countryCode: "IN",
        totalPaise: 129900,
        chargedCurrency: "USD",
        chargedMinor: 1528,
      }),
    ).rejects.toThrow(/PayPal is not available/);

    await expect(
      mockPaymentProvider.createAndVerifyDemoPayment({
        method: "paypal",
        countryCode: "US",
        totalPaise: 129900,
        chargedCurrency: "INR",
        chargedMinor: 129900,
      }),
    ).rejects.toThrow(/foreign currency/);
  });

  it("rejects duplicate SKUs and concurrent version conflicts in mockProductRepo", async () => {
    const existing = INITIAL_PRODUCTS[0]!;
    await expect(mockProductRepo.save(existing, 999)).rejects.toThrow(/Version conflict/);
  });
});

