import { expect, test } from "@playwright/test";

test.describe("Steps 4–10 End-to-End Store Flows (Real Browser)", () => {
  test("buyer flow: product -> bag -> coupon -> India & International PayPal checkout -> invoice -> grievance", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Sign in as Demo Buyer, add product to Bag & open Cart
    await page.goto("/signin", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Continue as Demo Buyer/i }).click();
    await expect(page.getByRole("heading", { name: /Demo Shopper/i })).toBeVisible();

    await page.goto("/product/boxy-heavyweight-tee-bone", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await page.getByRole("button", { name: "Add to Bag" }).click();
    await page.getByRole("link", { name: /Shopping bag/i }).click();

    await expect(page.getByRole("heading", { name: "Your Bag" })).toBeVisible();
    // Apply valid RAIL10 coupon
    await page.getByLabel("Coupon code").fill("RAIL10");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText(/Applied RAIL10/)).toBeVisible();

    // 2. Proceed to Checkout
    await page.getByRole("link", { name: /Proceed to Checkout/i }).click();
    await expect(page.getByRole("heading", { name: "Shipping & Payment" })).toBeVisible();

    // Check International switches to PayPal in USD/EUR/GBP (never INR)
    await page.getByRole("combobox", { name: "Country" }).selectOption("US");
    await expect(page.getByText(/PayPal International Checkout/i)).toBeVisible();
    await expect(page.getByText(/Payable \(USD\)/i)).toBeVisible();

    // Switch back to India: PayPal hidden, UPI/COD shown
    await page.getByRole("combobox", { name: "Country" }).selectOption("IN");
    await expect(page.getByText(/UPI \/ Cards \/ Net Banking/i)).toBeVisible();
    await expect(page.getByText(/PayPal International Checkout/i)).toBeHidden();

    // Fill Indian address and place order
    await page.getByLabel(/Full Name/i).fill("Aarav Sharma");
    await page.getByLabel(/Phone Number/i).fill("9876543210");
    await page.getByLabel(/Address Line/i).fill("12 MG Road");
    await page.getByLabel(/City/i).fill("Bengaluru");
    await page.getByLabel(/PIN Code/i).fill("560001");
    await page.getByRole("button", { name: /Confirm Demo Order/i }).click();

    await expect(page.getByText(/Order Confirmed · Demo/i)).toBeVisible();

    // 3. View Order & GST Invoice in Account
    await page.getByRole("link", { name: /View Order & Invoice/i }).click();
    await expect(page.getByText(/Order History & Tracking/i)).toBeVisible();
    await page.getByRole("button", { name: /View GST Invoice/i }).first().click();
    await expect(page.getByRole("dialog")).toContainText("Tax Invoice");
    await page.getByRole("button", { name: "Close" }).click();

    // 4. Grievance ticket submission
    await page.goto("/grievance", { waitUntil: "networkidle" });
    await page.getByLabel(/Your Name/i).fill("Aarav Sharma");
    await page.getByLabel(/Email/i).fill("aarav@example.com");
    await page.getByLabel(/Subject/i).fill("Sizing query");
    await page.getByLabel(/Complaint Details/i).fill("Need confirmation on chest measurement.");
    await page.getByRole("button", { name: /Submit & Get Ticket Number/i }).click();
    await expect(page.getByText(/Ticket GRV-/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("owner uploads a shirt photo in /admin and it appears live on Home rail & cards, plus full Sign Up / Google / Facebook / OTP auth", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });

    // 1. Verify full Sign In & Sign Up page (Google, Facebook, Email/Password, Phone OTP)
    await page.goto("/signin", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Google" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Facebook" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Phone OTP" })).toBeVisible();

    await page.getByRole("tab", { name: "Create Account" }).click();
    await page.getByLabel(/Full Name/i).fill("Priya Nair");
    await page.getByLabel(/Email Address/i).fill("priya@example.com");
    await page.getByLabel(/Mobile Number/i).fill("9988776655");
    await page.getByLabel(/^Password/i).fill("StrongPass#2026");
    await page.getByLabel(/Confirm Password/i).fill("StrongPass#2026");
    await page.getByLabel(/I agree to the Privacy Policy/i).check();
    await page.getByRole("button", { name: "Create Account" }).click();
    await expect(page.getByRole("heading", { name: "Priya Nair" })).toBeVisible();

    // 2. Owner Admin MFA gate -> Guided Upload with a real PNG photo -> Publish -> Check Home page
    await page.goto("/admin", { waitUntil: "networkidle" });
    await page.getByLabel("Owner Demo MFA code").fill("123456");
    await page.getByRole("button", { name: "Unlock Owner Portal" }).click();
    await expect(page.getByRole("heading", { name: "Store Administration" })).toBeVisible();

    await page.getByRole("tab", { name: /Guided Upload/i }).click();
    await page.getByLabel(/Product Name/i).fill("Studio Uploaded Linen Shirt");
    await page.getByLabel(/Description/i).fill("Seller uploaded shirt photo test piece.");

    // Step 3: upload a valid 1x1 transparent PNG
    const valid1x1Png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    await page.getByRole("button", { name: "3", exact: true }).click();
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "shirt-front.png",
      mimeType: "image/png",
      buffer: valid1x1Png,
    });
    await expect(page.getByText(/Processed Front photo/i)).toBeVisible();

    // Jump to step 4 (Rail Preview) & step 5 (Publish)
    await page.getByRole("button", { name: "4", exact: true }).click();
    await expect(page.locator('[data-slot="clothing-rail-hero"]')).toBeVisible();
    await page.getByRole("button", { name: "5", exact: true }).click();
    await page.getByRole("button", { name: "Publish to Storefront" }).click();
    await expect(page.getByText(/Published "Studio Uploaded Linen Shirt"/)).toBeVisible();

    // Navigate to Home page and verify the seller's uploaded shirt photo renders on Home!
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByText("Studio Uploaded Linen Shirt").first()).toBeVisible();
    await expect(
      page.locator('img[alt="Studio Uploaded Linen Shirt (front)"]').first(),
    ).toBeVisible();
    await expect(
      page.locator('[data-slot="clothing-rail-hero"] img[src^="data:image/"]').first(),
    ).toBeVisible();

    // 3. Virtual Try-On consent & 18+ gate
    await page.goto("/try-on", { waitUntil: "networkidle" });
    await expect(page.getByText("Preview only; real fit and colour may differ", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: /Live Camera/i }).click();
    await expect(page.getByRole("button", { name: "Start Live Camera" })).toBeDisabled();
    await page.getByLabel(/18 years or older/i).check();
    await page.getByLabel(/consent to temporary/i).check();
    await expect(page.getByRole("button", { name: "Start Live Camera" })).toBeEnabled();

    // 4. Size Guide cm/in toggle
    await page.goto("/size-guide", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "in", exact: true }).click();
    await expect(page.getByText(/Suggested starting size/i)).toBeVisible();

    expect(errors).toEqual([]);
  });
});

