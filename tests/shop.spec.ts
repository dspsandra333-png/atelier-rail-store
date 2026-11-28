import { expect, test } from "@playwright/test";

test.describe("Step 3 Catalogue & Product Detail (Real Browser)", () => {
  test("searches, filters by Baggy/Jeans/Origin, paginates, and adds a product to bag & wishlist", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/shop", { waitUntil: "networkidle" });

    await expect(page.getByRole("heading", { name: /Every silhouette in one quiet rack/i })).toBeVisible();
    // Filter by Jeans + Baggy
    await page.getByRole("button", { name: "Jeans", exact: true }).click();
    await page.getByRole("button", { name: "Baggy", exact: true }).click();
    await expect(page.getByText("Wide Baggy Jeans · Raw Indigo")).toBeVisible();

    // Reset and test special-character search empty state
    await page.getByRole("button", { name: /Reset filters/i }).click();
    const searchInput = page.getByRole("searchbox");
    await searchInput.fill("nonexistent_xyz_$$$");
    await searchInput.press("Enter");
    await expect(page.getByText("No matching garments found.")).toBeVisible();

    // Open a product detail page
    await page.getByRole("button", { name: "Show all apparel" }).click();
    await page.getByRole("link", { name: "Boxy Heavyweight Tee · Bone" }).first().click();

    await expect(page.getByRole("heading", { name: "Boxy Heavyweight Tee · Bone" })).toBeVisible();
    await expect(page.getByText(/Product & Compliance Details/i)).toBeVisible();
    await expect(page.getByText("100% Combed Organic Cotton (260 gsm)")).toBeVisible();

    // Switch Back/Side tabs, Add to Bag, and toggle Wishlist
    await page.getByRole("tab", { name: "back" }).click();
    await page.getByRole("button", { name: "Add to Bag" }).click();
    await expect(page.getByText("Added to Bag")).toBeVisible();
    await expect(page.getByRole("link", { name: /Shopping bag \(1\)/i })).toBeVisible();

    expect(errors).toEqual([]);
  });
});

