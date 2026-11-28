import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getAuthenticatedSupabaseUser, requireOwnerUser } from "@/lib/supabase/auth-helpers";
import {
  mapDbProductToDomain,
  mapDomainProductToDb,
  mapDomainVariantToDb,
  type DbProductRow,
} from "@/lib/supabase/mappers";
import type { Product } from "@/types/store";

const VariantSchema = z.object({
  id: z.string().min(1),
  sku: z.string().min(1).max(60),
  size: z.enum(["XS", "S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36"]),
  colorName: z.string().min(1).max(40),
  colorHex: z.string().min(3).max(20),
  stock: z.number().int().min(0),
  reservedStock: z.number().int().min(0).default(0),
  pricePaise: z.number().int().positive(),
  mrpPaise: z.number().int().positive(),
  imageFront: z.string().optional(),
  imageBack: z.string().optional(),
  imageSide: z.string().optional(),
});

const SaveProductSchema = z.object({
  product: z.object({
    id: z.string().min(1),
    slug: z.string().min(1).max(140),
    name: z.string().min(1).max(140),
    description: z.string().min(5).max(1000),
    category: z.enum(["shirts", "t-shirts", "denims", "jeans", "knitwear", "outerwear"]),
    fit: z.enum(["regular", "relaxed", "boxy", "oversized", "baggy", "straight", "wide-leg"]),
    tags: z.array(z.enum(["trending", "popular", "gen-z", "new"])),
    railKind: z.enum(["tee", "knit", "hoodie", "shirt", "jacket", "coat"]).optional(),
    featuredOnRail: z.boolean(),
    material: z.string().min(1),
    fabricWeight: z.string().min(1),
    countryOfOrigin: z.string().min(1),
    importerName: z.string().optional(),
    careInstructions: z.string().min(1),
    hsnCode: z.string().min(2),
    gstRatePercent: z.number().int().min(0).max(28),
    returnWindowDays: z.number().int().min(0).max(90),
    warrantyNote: z.string(),
    deliveryEstimate: z.string(),
    status: z.enum(["draft", "published", "archived"]),
    version: z.number().int().min(1),
    createdAtUtc: z.string(),
    updatedAtUtc: z.string(),
    variants: z.array(VariantSchema).min(1),
  }),
  expectedVersion: z.number().int().optional(),
});

export async function GET(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo", products: [] });
  }
  try {
    const { searchParams } = new URL(request.url);
    const includeAll = searchParams.get("includeAll") === "1";
    let canSeeAll = false;
    if (includeAll) {
      const auth = await getAuthenticatedSupabaseUser();
      canSeeAll = auth.user?.role === "owner";
    }

    const supabase = createSupabaseAdminClient();
    let query = supabase
      .from("products")
      .select("*, product_variants(*)")
      .order("created_at", { ascending: false });

    if (!canSeeAll) {
      query = query.eq("status", "published");
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ source: "demo", reason: error.message, products: [] });
    }
    const products = ((data ?? []) as DbProductRow[]).map(mapDbProductToDomain);
    return NextResponse.json({ source: "supabase", products });
  } catch {
    return NextResponse.json({ source: "demo", products: [] });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 503 });
  }

  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SaveProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product payload." },
      { status: 400 },
    );
  }

  const { product, expectedVersion } = parsed.data;
  const seenSkus = new Set<string>();
  for (const v of product.variants) {
    const sku = v.sku.trim().toUpperCase();
    if (seenSkus.has(sku)) {
      return NextResponse.json({ error: `Duplicate SKU "${sku}" in variants.` }, { status: 400 });
    }
    seenSkus.add(sku);
    if (v.pricePaise > v.mrpPaise) {
      return NextResponse.json(
        { error: `Selling price cannot exceed MRP for SKU ${sku}.` },
        { status: 400 },
      );
    }
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data: existing } = await supabase
      .from("products")
      .select("id, version")
      .eq("id", product.id)
      .maybeSingle();

    if (existing && expectedVersion !== undefined && existing.version !== expectedVersion) {
      return NextResponse.json(
        { error: `Version conflict: expected v${expectedVersion}, found v${existing.version}.` },
        { status: 409 },
      );
    }

    const nextVersion = existing ? existing.version + 1 : 1;
    const domainToSave: Product = {
      ...product,
      version: nextVersion,
      updatedAtUtc: new Date().toISOString(),
    };
    const dbProduct = mapDomainProductToDb(domainToSave);

    const skuList = product.variants.map((v) => v.sku.trim().toUpperCase());
    const { data: skuConflicts } = await supabase
      .from("product_variants")
      .select("sku, product_id")
      .in("sku", skuList)
      .neq("product_id", product.id);
    if (skuConflicts && skuConflicts.length > 0) {
      return NextResponse.json(
        { error: `SKU "${skuConflicts[0].sku}" is already used by another product.` },
        { status: 409 },
      );
    }

    const { error: prodErr } = await supabase.from("products").upsert(dbProduct, { onConflict: "id" });
    if (prodErr) {
      return NextResponse.json({ error: prodErr.message }, { status: 400 });
    }

    await supabase.from("product_variants").delete().eq("product_id", product.id);
    const dbVariants = product.variants.map((v) => mapDomainVariantToDb(product.id, v));
    const { error: varErr } = await supabase.from("product_variants").insert(dbVariants);
    if (varErr) {
      return NextResponse.json({ error: varErr.message }, { status: 400 });
    }

    await supabase.from("audit_logs").insert({
      id: `aud-${Date.now()}`,
      actor_id: auth.user.id,
      action: existing ? "PRODUCT_UPDATED" : "PRODUCT_CREATED",
      target_id: product.id,
      summary: `${domainToSave.status.toUpperCase()}: "${domainToSave.name}" (v${nextVersion})`,
    });

    return NextResponse.json({ source: "supabase", product: domainToSave });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Database save failed." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const body = (await request.json()) as {
      id: string;
      status?: "draft" | "published" | "archived";
      variantId?: string;
      stock?: number;
      expectedVersion?: number;
    };
    const supabase = createSupabaseAdminClient();
    const { data: current } = await supabase
      .from("products")
      .select("id, name, version")
      .eq("id", body.id)
      .maybeSingle();

    if (!current) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    if (body.expectedVersion !== undefined && current.version !== body.expectedVersion) {
      return NextResponse.json({ error: "Version conflict. Refresh first." }, { status: 409 });
    }

    if (body.variantId && typeof body.stock === "number" && body.stock >= 0) {
      const { error: stockErr } = await supabase
        .from("product_variants")
        .update({ stock: Math.floor(body.stock) })
        .eq("id", body.variantId)
        .eq("product_id", body.id);
      if (stockErr) {
        return NextResponse.json({ error: stockErr.message }, { status: 400 });
      }
    }

    const nextVersion = current.version + 1;
    const { error: updErr } = await supabase
      .from("products")
      .update({
        ...(body.status ? { status: body.status } : {}),
        version: nextVersion,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    await supabase.from("audit_logs").insert({
      id: `aud-${Date.now()}`,
      actor_id: auth.user.id,
      action: body.status ? `PRODUCT_${body.status.toUpperCase()}` : "STOCK_UPDATED",
      target_id: body.id,
      summary: `Updated "${current.name}" (${body.status ?? `variant stock -> ${body.stock}`})`,
    });

    return NextResponse.json({ ok: true, version: nextVersion });
  } catch {
    return NextResponse.json({ error: "Invalid update request." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing product id." }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();
  // Never hard-delete products referenced in existing order snapshots
  const { data: orders } = await supabase.from("orders").select("id, items_snapshot");
  const hasOrders = (orders ?? []).some(
    (ord) =>
      Array.isArray(ord.items_snapshot) &&
      ord.items_snapshot.some((item: { productId?: string }) => item.productId === id),
  );

  if (hasOrders) {
    await supabase
      .from("products")
      .update({ status: "archived", updated_at: new Date().toISOString() })
      .eq("id", id);
    return NextResponse.json({
      archivedInstead: true,
      message: "Product has existing orders, so it was archived instead of deleted.",
    });
  }

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ deleted: true });
}
