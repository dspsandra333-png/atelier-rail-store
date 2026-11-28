import { expect, test } from "@playwright/test";

test.describe("Step 2 Home Storefront (Real Browser)", () => {
  test("desktop: renders header, locked rail, INR tags, collection filters, theme toggle, and footer without errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/", { waitUntil: "networkidle" });

    // Header & DEMO MODE
    await expect(page.getByText("DEMO MODE", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "ATELIER RAIL" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shop All" })).toBeVisible();

    // Locked ClothingRailHero renders with 10 garments and INR tags (no $ prices)
    const rail = page.locator('[data-slot="clothing-rail-hero"]');
    await expect(rail).toBeVisible();
    await expect(rail).toHaveAttribute("data-mode", "rail");
    await expect(page.locator("[data-garment]")).toHaveCount(10);
    await expect(rail).toContainText("₹1,299");
    expect(await rail.textContent()).not.toContain("$48");

    // Click first garment -> modal opens -> switch Front/Back -> Close -> View product bar appears
    await page.locator('[data-garment="0"]').click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Back" }).click();
    await expect(dialog.getByRole("button", { name: "Back" })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("link", { name: "View product" })).toBeVisible();

    // Categories & Collection tabs (Shirts, T-Shirts, Denims, Jeans, Baggy Fits, Gen-Z, Trending)
    await expect(page.getByRole("heading", { name: /Shirts, tees, denims, jeans & baggy fits/i })).toBeVisible();
    const baggyTab = page.getByRole("tab", { name: "Baggy Fits" });
    await baggyTab.click();
    await expect(baggyTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Wide Baggy Jeans · Raw Indigo")).toBeVisible();

    // Theme toggle persists across reload
    const themeBtn = page.getByRole("button", { name: /Switch to (dark|light) mode/i });
    const wasDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    await themeBtn.click();
    const nowDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    expect(nowDark).toBe(!wasDark);
    await page.reload({ waitUntil: "networkidle" });
    const afterReloadDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    expect(afterReloadDark).toBe(nowDark);

    // Footer legal, grievance & copyright info
    const footer = page.locator("footer");
    await expect(footer).toContainText("All rights reserved");
    await expect(footer).toContainText("Grievance Officer");
    await expect(footer).toContainText("PayPal");

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("mobile 375px: rail switches to carousel mode, mobile menu works, no horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/", { waitUntil: "networkidle" });

    const rail = page.locator('[data-slot="clothing-rail-hero"]');
    await expect(rail).toHaveAttribute("data-mode", "carousel");

    const menuBtn = page.getByRole("button", { name: "Open navigation menu" });
    await menuBtn.click();
    await expect(page.locator("#mobile-store-nav")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});

