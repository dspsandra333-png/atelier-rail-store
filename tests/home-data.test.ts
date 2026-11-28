import { describe, expect, it } from "vitest";
import {
  filterHomeCollection,
  HOME_BOTTOMS_AND_EDITS,
  HOME_CATEGORY_TILES,
  HOME_RAIL_PREVIEW_ITEMS,
  toRailGarments,
} from "@/lib/home-data";
import { formatInrFromPaise, SITE_CONFIG } from "@/lib/site-config";

describe("formatInrFromPaise", () => {
  it("formats whole rupee minor units with Indian grouping", () => {
    expect(formatInrFromPaise(129900)).toBe("₹1,299");
    expect(formatInrFromPaise(1499900)).toBe("₹14,999");
    expect(formatInrFromPaise(0)).toBe("₹0");
  });

  it("includes paise when non-zero and clamps negative values", () => {
    expect(formatInrFromPaise(129950)).toBe("₹1,299.50");
    expect(formatInrFromPaise(-500)).toBe("₹0");
  });
});

describe("home storefront data rules", () => {
  it("stays in DEMO MODE with INR currency and zero shoes", () => {
    expect(SITE_CONFIG.isDemoMode).toBe(true);
    expect(SITE_CONFIG.currencyCode).toBe("INR");
    const categorySlugs = HOME_CATEGORY_TILES.map((tile) => tile.slug);
    expect(categorySlugs).not.toContain("shoes");
    expect(categorySlugs).not.toContain("footwear");
    expect(categorySlugs).toEqual(
      expect.arrayContaining(["shirts", "t-shirts", "denims", "jeans", "baggy", "trending"]),
    );
  });

  it("passes 8-12 tops/outerwear to the rail with INR hang-tags and no $ prices", () => {
    const railItems = toRailGarments(HOME_RAIL_PREVIEW_ITEMS);
    expect(railItems.length).toBeGreaterThanOrEqual(8);
    expect(railItems.length).toBeLessThanOrEqual(12);
    for (const item of railItems) {
      expect(item.tag).toMatch(/^₹/);
      expect(item.tag).not.toContain("$");
    }
  });

  it("filters collections for baggy, denims-jeans, gen-z, trending, and popular", () => {
    const combined = [...HOME_RAIL_PREVIEW_ITEMS, ...HOME_BOTTOMS_AND_EDITS];
    expect(filterHomeCollection(combined, "all").length).toBe(combined.length);
    expect(filterHomeCollection(combined, "baggy").length).toBeGreaterThanOrEqual(4);
    expect(filterHomeCollection(combined, "denims-jeans").length).toBeGreaterThanOrEqual(4);
    expect(filterHomeCollection(combined, "gen-z").length).toBeGreaterThanOrEqual(4);
    expect(filterHomeCollection(combined, "trending").length).toBeGreaterThanOrEqual(4);
    expect(filterHomeCollection(combined, "popular").length).toBeGreaterThanOrEqual(4);
  });
});

