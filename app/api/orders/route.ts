import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_SHOP_SETTINGS } from "@/lib/data/mock-store";
import { computeCheckoutTotals, convertPaiseToForeignMinor } from "@/lib/money";
import { assertOrderTransition } from "@/lib/order-state";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getAuthenticatedSupabaseUser, requireOwnerUser } from "@/lib/supabase/auth-helpers";
import { mapDbProductToDomain, type DbProductRow } from "@/lib/supabase/mappers";
import type { Coupon, CurrencyCode, Order, OrderState, ShopSettings } from "@/types/store";

const CreateOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(10),
      }),
    )
    .min(1),
  address: z.object({
    id: z.string().default("addr-checkout"),
    fullName: z.string().min(2).max(120),
    phoneCountryCode: z.string().min(1).max(8),
    phoneNumber: z.string().min(5).max(20),
    line1: z.string().min(3).max(200),
    line2: z.string().max(200).optional(),
    city: z.string().min(1).max(100),
    stateOrRegion: z.string().max(100).default(""),
    postalCode: z.string().min(2).max(20),
    countryCode: z.string().length(2),
  }),
  paymentMethod: z.enum(["razorpay_upi_card", "cod", "paypal"]),
  paypalCurrency: z.enum(["USD", "EUR", "GBP"]).optional(),
  couponCode: z.string().max(40).optional(),
});

function mapDbOrderToDomain(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    state: row.state as OrderState,
    paymentMethod: row.payment_method as Order["paymentMethod"],
    paymentReference: (row.payment_reference as string | null) ?? undefined,
    chargedCurrency: row.charged_currency as CurrencyCode,
    lockedRatePaisePerUnit: Number(row.locked_rate_paise_per_unit),
    chargedTotalMinor: Number(row.charged_total_minor),
    subtotalPaise: Number(row.subtotal_paise),
    discountPaise: Number(row.discount_paise),
    shippingPaise: Number(row.shipping_paise),
    taxPaise: Number(row.tax_paise),
    totalPaise: Number(row.total_paise),
    couponCode: (row.coupon_code as string | null) ?? undefined,
    shippingAddressSnapshot: row.shipping_address_snapshot as Order["shippingAddressSnapshot"],
    itemsSnapshot: row.items_snapshot as Order["itemsSnapshot"],
    trackingCarrier: (row.tracking_carrier as string | null) ?? undefined,
    trackingNumber: (row.tracking_number as string | null) ?? undefined,
    invoiceNumber: String(row.invoice_number),
    createdAtUtc: String(row.created_at),
    updatedAtUtc: String(row.updated_at),
    stateHistory: (row.state_history as Order["stateHistory"]) ?? [],
  };
}

export async function GET() {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo", orders: [] });
  }
  const auth = await getAuthenticatedSupabaseUser();
  if (!auth.user) {
    return NextResponse.json({ source: "supabase", orders: [] });
  }

  try {
    const supabase = createSupabaseAdminClient();
    let query = supabase.from("orders").select("*").order("created_at", { ascending: false });
    if (auth.user.role !== "owner") {
      query = query.eq("user_id", auth.user.id);
    }
    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ source: "demo", reason: error.message, orders: [] });
    }
    return NextResponse.json({
      source: "supabase",
      orders: (data ?? []).map((r) => mapDbOrderToDomain(r as Record<string, unknown>)),
    });
  } catch {
    return NextResponse.json({ source: "demo", orders: [] });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo" }, { status: 200 });
  }

  const auth = await getAuthenticatedSupabaseUser();
  if (!auth.user) {
    return NextResponse.json({ error: "Please sign in before placing an order." }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request JSON." }, { status: 400 });
  }

  const parsed = CreateOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid checkout payload." },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const country = input.address.countryCode.toUpperCase();
  const isIndia = country === "IN";

  if (input.paymentMethod === "paypal" && isIndia) {
    return NextResponse.json(
      { error: "PayPal is not allowed for India-to-India orders." },
      { status: 400 },
    );
  }
  if (input.paymentMethod !== "paypal" && !isIndia) {
    return NextResponse.json(
      { error: "International orders must use PayPal in a foreign currency." },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();
  const { data: settingsRow } = await supabase
    .from("shop_settings")
    .select("data")
    .eq("id", 1)
    .maybeSingle();
  const settings: ShopSettings = (settingsRow?.data as ShopSettings | undefined) ?? DEFAULT_SHOP_SETTINGS;

  if (!settings.allowedCountries.includes(country)) {
    return NextResponse.json(
      { error: `Shipping to ${country} is not enabled by the store owner.` },
      { status: 400 },
    );
  }

  // Fetch authoritative products & prices from database (never trust browser prices)
  const productIds = [...new Set(input.items.map((i) => i.productId))];
  const { data: dbProducts, error: prodErr } = await supabase
    .from("products")
    .select("*, product_variants(*)")
    .in("id", productIds);

  if (prodErr) {
    return NextResponse.json({ source: "demo", reason: prodErr.message }, { status: 503 });
  }

  const domainProducts = ((dbProducts ?? []) as DbProductRow[]).map(mapDbProductToDomain);
  const resolvedLines = [];
  for (const item of input.items) {
    const prod = domainProducts.find((p) => p.id === item.productId && p.status === "published");
    const variant = prod?.variants.find((v) => v.id === item.variantId);
    if (!prod || !variant) {
      return NextResponse.json(
        { error: "One or more items in your bag are no longer available." },
        { status: 400 },
      );
    }
    const available = variant.stock - variant.reservedStock;
    if (available < item.quantity) {
      return NextResponse.json(
        { error: `Only ${Math.max(0, available)} left in stock for ${prod.name} (${variant.size}).` },
        { status: 409 },
      );
    }
    resolvedLines.push({ product: prod, variant, quantity: item.quantity });
  }

  let coupon: Coupon | null = null;
  if (input.couponCode?.trim()) {
    const { data: cRow } = await supabase
      .from("coupons")
      .select("*")
      .eq("code", input.couponCode.trim().toUpperCase())
      .maybeSingle();
    if (cRow) {
      coupon = {
        code: cRow.code,
        description: cRow.description,
        discountType: cRow.discount_type,
        value: cRow.value,
        minSubtotalPaise: cRow.min_subtotal_paise,
        maxDiscountPaise: cRow.max_discount_paise ?? undefined,
        expiresAtUtc: cRow.expires_at,
        active: cRow.active,
      };
    }
  }

  const totals = computeCheckoutTotals({
    lines: resolvedLines,
    coupon,
    isDomesticIndia: isIndia,
    domesticShippingPaise: settings.domesticShippingPaise,
    freeShippingThresholdPaise: settings.freeShippingThresholdPaise,
    internationalShippingPaise: settings.internationalShippingPaise,
  });

  if (input.paymentMethod === "cod") {
    const codOk =
      settings.codEnabled &&
      totals.totalPaise <= settings.codMaxOrderPaise &&
      !settings.codBlockedPrefixes.some((p) => input.address.postalCode.trim().startsWith(p));
    if (!codOk) {
      return NextResponse.json(
        { error: "Cash on Delivery is unavailable for this PIN code or order amount." },
        { status: 400 },
      );
    }
  } else {
    // Online gateways (Razorpay / PayPal) require configured gateway secrets before charging real orders
    const hasGatewayKeys =
      input.paymentMethod === "razorpay_upi_card"
        ? Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
        : Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);

    if (!hasGatewayKeys) {
      return NextResponse.json(
        {
          error:
            input.paymentMethod === "razorpay_upi_card"
              ? "Razorpay keys (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured yet. Choose Cash on Delivery (if enabled) or add your Razorpay test keys."
              : "PayPal keys (PAYPAL_CLIENT_ID & PAYPAL_CLIENT_SECRET) are not configured yet.",
        },
        { status: 400 },
      );
    }
  }

  // Decrement stock in Supabase variants
  for (const line of resolvedLines) {
    const nextStock = Math.max(0, line.variant.stock - line.quantity);
    const { error: decErr } = await supabase
      .from("product_variants")
      .update({ stock: nextStock })
      .eq("id", line.variant.id)
      .gte("stock", line.quantity);
    if (decErr) {
      return NextResponse.json({ error: "Stock changed during checkout. Please retry." }, { status: 409 });
    }
  }

  const chargedCurrency: CurrencyCode = isIndia ? "INR" : input.paypalCurrency ?? "USD";
  const lockedRate = isIndia ? 100 : settings.fxRatesInrPaise[chargedCurrency as Exclude<CurrencyCode, "INR">];
  const chargedTotalMinor = isIndia
    ? totals.totalPaise
    : convertPaiseToForeignMinor(totals.totalPaise, lockedRate);

  const nowUtc = new Date().toISOString();
  const suffix = String(Date.now()).slice(-5);
  const initialState: OrderState = input.paymentMethod === "cod" ? "cod_confirmed" : "payment_pending";
  const orderRow = {
    id: `ord-${Date.now()}`,
    order_number: `AR-2026-${suffix}`,
    user_id: auth.user.id,
    state: initialState,
    payment_method: input.paymentMethod,
    payment_reference: input.paymentMethod === "cod" ? `COD_${suffix}` : null,
    charged_currency: chargedCurrency,
    locked_rate_paise_per_unit: lockedRate,
    charged_total_minor: chargedTotalMinor,
    subtotal_paise: totals.subtotalPaise,
    discount_paise: totals.discountPaise,
    shipping_paise: totals.shippingPaise,
    tax_paise: totals.taxPaise,
    total_paise: totals.totalPaise,
    coupon_code: coupon?.code ?? null,
    shipping_address_snapshot: input.address,
    items_snapshot: totals.items,
    invoice_number: `INV-2026-${suffix}`,
    state_history: [
      { state: "created", atUtc: nowUtc },
      { state: initialState, atUtc: nowUtc, note: `Server-verified (${input.paymentMethod})` },
    ],
    created_at: nowUtc,
    updated_at: nowUtc,
  };

  const { error: insErr } = await supabase.from("orders").insert(orderRow);
  if (insErr) {
    // Restore decremented stock if order creation fails
    for (const line of resolvedLines) {
      await supabase
        .from("product_variants")
        .update({ stock: line.variant.stock })
        .eq("id", line.variant.id);
    }
    return NextResponse.json({ error: insErr.message }, { status: 400 });
  }

  return NextResponse.json({ source: "supabase", order: mapDbOrderToDomain(orderRow) });
}

export async function PATCH(request: Request) {
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await request.json()) as {
      orderId: string;
      nextState: OrderState;
      note?: string;
      trackingCarrier?: string;
      trackingNumber?: string;
    };
    const supabase = createSupabaseAdminClient();
    const { data: existing } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.orderId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    assertOrderTransition(existing.state as OrderState, body.nextState);
    const nowUtc = new Date().toISOString();
    const nextHistory = [
      ...(Array.isArray(existing.state_history) ? existing.state_history : []),
      { state: body.nextState, atUtc: nowUtc, note: body.note ?? `Updated by owner (${auth.user.email})` },
    ];

    const { error } = await supabase
      .from("orders")
      .update({
        state: body.nextState,
        tracking_carrier: body.trackingCarrier ?? existing.tracking_carrier,
        tracking_number: body.trackingNumber ?? existing.tracking_number,
        state_history: nextHistory,
        updated_at: nowUtc,
      })
      .eq("id", body.orderId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (body.nextState === "cancelled" || body.nextState === "refunded") {
      const items = (existing.items_snapshot ?? []) as Order["itemsSnapshot"];
      for (const item of items) {
        const { data: vRow } = await supabase
          .from("product_variants")
          .select("stock")
          .eq("id", item.variantId)
          .maybeSingle();
        if (vRow) {
          await supabase
            .from("product_variants")
            .update({ stock: vRow.stock + item.quantity })
            .eq("id", item.variantId);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Order update failed." },
      { status: 400 },
    );
  }
}
