import { NextResponse } from "next/server";
import { INITIAL_COUPONS, INITIAL_PRODUCTS } from "@/lib/data/mock-store";
import { DEFAULT_SHOP_SETTINGS } from "@/lib/data/mock-store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireOwnerUser } from "@/lib/supabase/auth-helpers";
import { mapDomainProductToDb, mapDomainVariantToDb } from "@/lib/supabase/mappers";

/**
 * Owner-only one-click initializer to seed starter apparel, coupons, and shop settings
 * into an empty Supabase Postgres database.
 */
export async function POST() {
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const supabase = createSupabaseAdminClient();
  const { count } = await supabase.from("products").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    return NextResponse.json({ seeded: false, message: "Products already exist in Supabase." });
  }

  for (const prod of INITIAL_PRODUCTS) {
    await supabase.from("products").upsert(mapDomainProductToDb(prod), { onConflict: "id" });
    await supabase
      .from("product_variants")
      .upsert(prod.variants.map((v) => mapDomainVariantToDb(prod.id, v)), { onConflict: "id" });
  }

  for (const c of INITIAL_COUPONS) {
    await supabase.from("coupons").upsert(
      {
        code: c.code,
        description: c.description,
        discount_type: c.discountType,
        value: c.value,
        min_subtotal_paise: c.minSubtotalPaise,
        max_discount_paise: c.maxDiscountPaise ?? null,
        expires_at: c.expiresAtUtc,
        active: c.active,
      },
      { onConflict: "code" },
    );
  }

  await supabase.from("shop_settings").upsert({
    id: 1,
    data: DEFAULT_SHOP_SETTINGS,
    updated_at: new Date().toISOString(),
  });

  await supabase.from("audit_logs").insert({
    id: `aud-${Date.now()}`,
    actor_id: auth.user.id,
    action: "CATALOGUE_SEEDED",
    summary: `Initialized ${INITIAL_PRODUCTS.length} starter products and default settings`,
  });

  return NextResponse.json({ seeded: true, count: INITIAL_PRODUCTS.length });
}

