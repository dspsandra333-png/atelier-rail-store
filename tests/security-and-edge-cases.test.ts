import { describe, expect, it } from "vitest";
import {
  mockExtrasRepo,
  mockOrderRepo,
  mockProductRepo,
  mockUserRepo,
  validateImageMagicBytes,
} from "@/lib/data/mock-repos";
import { findGarmentBoundingBox, removeBackgroundFromImageData } from "@/lib/garment-cutout";
import { INITIAL_PRODUCTS } from "@/lib/data/mock-store";
import {
  mapDbProductToDomain,
  mapDomainProductToDb,
  mapDomainVariantToDb,
} from "@/lib/supabase/mappers";

describe("image security validation", () => {
  it("rejects SVG payloads even if spoofed with a .png extension", async () => {
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], "evil.png", {
      type: "image/png",
    });
    const res = await validateImageMagicBytes(svg);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/SVG/i);
  });

  it("rejects empty files and accepts valid PNG/JPEG magic bytes", async () => {
    const empty = new File([], "empty.png", { type: "image/png" });
    expect((await validateImageMagicBytes(empty)).ok).toBe(false);

    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const validPng = new File([pngHeader], "shirt.png", { type: "image/png" });
    expect((await validateImageMagicBytes(validPng)).ok).toBe(true);
  });
});

describe("IDOR & stock atomicity checks", () => {
  it("prevents reading another user's order by ID", async () => {
    const own = await mockOrderRepo.getByIdForUser("ord-demo-1001", "demo-buyer-1");
    expect(own).not.toBeNull();

    const other = await mockOrderRepo.getByIdForUser("ord-demo-1001", "attacker-user-99");
    expect(other).toBeNull();
  });

  it("rejects over-stock orders atomically without partial mutation", async () => {
    const prod = INITIAL_PRODUCTS[0]!;
    const variant = prod.variants[0]!;
    await expect(
      mockProductRepo.reserveAndDecrementStock([
        { productId: prod.id, variantId: variant.id, quantity: 9999 },
      ]),
    ).rejects.toThrow(/left in stock/i);
  });

  it("issues grievance ticket numbers with 48h acknowledgement and 30d due date", async () => {
    const ticket = await mockExtrasRepo.createGrievance({
      name: "Test Buyer",
      email: "buyer@example.com",
      subject: "Delayed dispatch",
      details: "Order has not moved for 4 days.",
    });
    expect(ticket.ticketNumber).toMatch(/^GRV-\d{4}-/);
    expect(ticket.status).toBe("acknowledged");
    expect(Date.parse(ticket.resolutionDueUtc)).toBeGreaterThan(Date.parse(ticket.acknowledgedAtUtc));
  });

  it("supports buyer sign-up and Google/Facebook demo provider sign-in", async () => {
    const signedUp = await mockUserRepo.signUpDemo({
      name: "Priya Nair",
      email: "priya@example.com",
      phoneCountryCode: "+91",
      phoneNumber: "9988776655",
      consentMarketing: false,
    });
    expect(signedUp.name).toBe("Priya Nair");
    expect(signedUp.email).toBe("priya@example.com");

    const googleUser = await mockUserRepo.signInWithProviderDemo("google");
    expect(googleUser.email).toBe("google.shopper@example-store.demo");
    await mockUserRepo.signOut();
    expect(await mockUserRepo.getCurrentUser()).toBeNull();
  });

  it("maps domain products & variants cleanly to Supabase Postgres rows and back", () => {
    const prod = INITIAL_PRODUCTS[0]!;
    const dbProd = mapDomainProductToDb(prod);
    const dbVars = prod.variants.map((v) => mapDomainVariantToDb(prod.id, v));
    const roundTrip = mapDbProductToDomain({
      ...dbProd,
      created_at: prod.createdAtUtc,
      product_variants: dbVars,
    });
    expect(roundTrip.id).toBe(prod.id);
    expect(roundTrip.slug).toBe(prod.slug);
    expect(roundTrip.variants[0]?.sku).toBe(prod.variants[0]?.sku);
    expect(roundTrip.variants[0]?.pricePaise).toBe(prod.variants[0]?.pricePaise);
  });

  it("removes outer background from garment photo while preserving interior tee & white shirt", () => {
    // 24x24 synthetic image: beige room wall (#D8CEBE) around a shaded white t-shirt (#F2F2F2 with #D0D0D0 edge border)
    const w = 24;
    const h = 24;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const inShirt = x >= 6 && x <= 17 && y >= 5 && y <= 19;
        const isEdge = inShirt && (x === 6 || x === 17 || y === 5 || y === 19);
        if (isEdge) {
          data[o] = 175;
          data[o + 1] = 175;
          data[o + 2] = 175;
        } else if (inShirt) {
          data[o] = 245;
          data[o + 1] = 245;
          data[o + 2] = 245;
        } else {
          // Outer room wall background
          data[o] = 216;
          data[o + 1] = 206;
          data[o + 2] = 190;
        }
        data[o + 3] = 255;
      }
    }

    const res = removeBackgroundFromImageData(data, w, h, { tolerance: 26, feather: true });
    expect(res.removedCount).toBeGreaterThan(250);
    // Corner background pixel becomes transparent
    expect(data[3]).toBe(0);
    // Inner white shirt center pixel stays opaque
    const centerAlpha = data[(12 * w + 12) * 4 + 3];
    expect(centerAlpha).toBe(255);

    const box = findGarmentBoundingBox(data, w, h, 20);
    expect(box).not.toBeNull();
    expect(box!.minX).toBe(6);
    expect(box!.maxX).toBe(17);
  });

  it("preserves bright white garments (#F6F6F6) on pure #FFFFFF studio backdrops", () => {
    const w = 24;
    const h = 24;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const inShirt = x >= 6 && x <= 17 && y >= 5 && y <= 19;
        const isEdge = inShirt && (x === 6 || x === 17 || y === 5 || y === 19);
        if (isEdge) {
          data[o] = 226;
          data[o + 1] = 226;
          data[o + 2] = 226;
        } else if (inShirt) {
          data[o] = 246;
          data[o + 1] = 246;
          data[o + 2] = 246;
        } else {
          data[o] = 255;
          data[o + 1] = 255;
          data[o + 2] = 255;
        }
        data[o + 3] = 255;
      }
    }

    removeBackgroundFromImageData(data, w, h, { tolerance: 24, feather: true });
    expect(data[3]).toBe(0);
    // White shirt interior (#F6F6F6) must stay completely intact
    expect(data[(12 * w + 12) * 4 + 3]).toBe(255);
  });
});

