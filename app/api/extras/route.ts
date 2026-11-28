import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getAuthenticatedSupabaseUser, requireOwnerUser } from "@/lib/supabase/auth-helpers";

export async function GET(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo" });
  }
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const productId = searchParams.get("productId");

  try {
    const supabase = createSupabaseAdminClient();
    if (kind === "coupons") {
      const { data } = await supabase.from("coupons").select("*").order("code");
      return NextResponse.json({
        source: "supabase",
        coupons: (data ?? []).map((c) => ({
          code: c.code,
          description: c.description,
          discountType: c.discount_type,
          value: c.value,
          minSubtotalPaise: c.min_subtotal_paise,
          maxDiscountPaise: c.max_discount_paise ?? undefined,
          expiresAtUtc: c.expires_at,
          active: c.active,
        })),
      });
    }

    if (kind === "reviews") {
      const auth = await getAuthenticatedSupabaseUser();
      const isOwner = auth.user?.role === "owner";
      if (!productId && !isOwner) {
        return NextResponse.json({ error: "Product ID required." }, { status: 400 });
      }
      let q = supabase.from("reviews").select("*");
      if (productId) q = q.eq("product_id", productId);
      if (!isOwner) q = q.eq("status", "approved");
      const { data } = await q.order("created_at", { ascending: false });
      return NextResponse.json({
        source: "supabase",
        reviews: (data ?? []).map((r) => ({
          id: r.id,
          productId: r.product_id,
          userId: r.user_id,
          authorName: r.author_name,
          rating: r.rating,
          title: r.title,
          body: r.body,
          verifiedBuyer: r.verified_buyer,
          status: r.status,
          createdAtUtc: r.created_at,
        })),
      });
    }

    if (kind === "returns") {
      const auth = await getAuthenticatedSupabaseUser();
      if (!auth.user) {
        return NextResponse.json({ source: "supabase", returns: [] });
      }
      let q = supabase.from("return_requests").select("*").order("created_at", { ascending: false });
      if (auth.user.role !== "owner") q = q.eq("user_id", auth.user.id);
      const { data } = await q;
      return NextResponse.json({
        source: "supabase",
        returns: (data ?? []).map((r) => ({
          id: r.id,
          orderId: r.order_id,
          orderNumber: r.order_number,
          userId: r.user_id,
          type: r.type,
          reason: r.reason,
          requestedSize: r.requested_size ?? undefined,
          status: r.status,
          createdAtUtc: r.created_at,
        })),
      });
    }

    if (kind === "audit") {
      const auth = await requireOwnerUser();
      if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
      const { data } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      return NextResponse.json({
        source: "supabase",
        logs: (data ?? []).map((l) => ({
          id: l.id,
          actorId: l.actor_id,
          action: l.action,
          targetId: l.target_id ?? undefined,
          summary: l.summary,
          atUtc: l.created_at,
        })),
      });
    }

    return NextResponse.json({ source: "supabase" });
  } catch {
    return NextResponse.json({ source: "demo" });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo" });
  }

  try {
    const body = (await request.json()) as { kind: string; payload: Record<string, unknown> };
    const supabase = createSupabaseAdminClient();

    if (body.kind === "grievance") {
      const p = body.payload;
      const now = new Date();
      const due = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const ticketNumber = `GRV-${now.getUTCFullYear()}-${String(Date.now()).slice(-4)}`;
      const row = {
        id: `grv-${Date.now()}`,
        ticket_number: ticketNumber,
        name: String(p.name ?? "").slice(0, 120),
        email: String(p.email ?? "").slice(0, 140),
        order_number: p.orderNumber ? String(p.orderNumber).slice(0, 40) : null,
        subject: String(p.subject ?? "").slice(0, 140),
        details: String(p.details ?? "").slice(0, 1500),
        status: "acknowledged",
        acknowledged_at: now.toISOString(),
        resolution_due_at: due.toISOString(),
        created_at: now.toISOString(),
      };
      const { error } = await supabase.from("grievance_tickets").insert(row);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({
        source: "supabase",
        ticket: {
          id: row.id,
          ticketNumber: row.ticket_number,
          name: row.name,
          email: row.email,
          orderNumber: row.order_number ?? undefined,
          subject: row.subject,
          details: row.details,
          status: "acknowledged",
          acknowledgedAtUtc: row.acknowledged_at,
          resolutionDueUtc: row.resolution_due_at,
          createdAtUtc: row.created_at,
        },
      });
    }

    if (body.kind === "coupon") {
      const auth = await requireOwnerUser();
      if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
      const p = body.payload;
      const { error } = await supabase.from("coupons").upsert(
        {
          code: String(p.code).toUpperCase(),
          description: String(p.description),
          discount_type: String(p.discountType),
          value: Number(p.value),
          min_subtotal_paise: Number(p.minSubtotalPaise ?? 0),
          max_discount_paise: p.maxDiscountPaise ? Number(p.maxDiscountPaise) : null,
          expires_at: String(p.expiresAtUtc),
          active: Boolean(p.active),
        },
        { onConflict: "code" },
      );
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    if (body.kind === "review") {
      const auth = await getAuthenticatedSupabaseUser();
      if (!auth.user) return NextResponse.json({ error: "Sign in to review." }, { status: 401 });
      const p = body.payload;
      const { error } = await supabase.from("reviews").insert({
        id: `rev-${Date.now()}`,
        product_id: String(p.productId),
        user_id: auth.user.id,
        author_name: auth.user.name,
        rating: Number(p.rating),
        title: String(p.title),
        body: String(p.body),
        verified_buyer: true,
        status: "pending",
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    if (body.kind === "return") {
      const auth = await getAuthenticatedSupabaseUser();
      if (!auth.user) return NextResponse.json({ error: "Sign in to request a return." }, { status: 401 });
      const p = body.payload;
      const orderId = String(p.orderId ?? "");
      const { data: orderRow } = await supabase
        .from("orders")
        .select("id, order_number, user_id, state_history")
        .eq("id", orderId)
        .eq("user_id", auth.user.id)
        .maybeSingle();
      if (!orderRow) return NextResponse.json({ error: "Order not found." }, { status: 404 });

      const retType = p.type === "return" ? "return" : "exchange";
      const reason = String(p.reason ?? "").trim().slice(0, 500);
      if (reason.length < 5) {
        return NextResponse.json({ error: "Please share a brief reason (5+ characters)." }, { status: 400 });
      }
      const { error } = await supabase.from("return_requests").insert({
        id: `ret-${Date.now()}`,
        order_id: orderRow.id,
        order_number: orderRow.order_number,
        user_id: auth.user.id,
        type: retType,
        reason,
        status: "requested",
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      const history = Array.isArray(orderRow.state_history) ? [...orderRow.state_history] : [];
      history.push({
        state: "return_requested",
        atUtc: new Date().toISOString(),
        note: `Buyer requested ${retType}: ${reason}`,
      });
      await supabase
        .from("orders")
        .update({ state: "return_requested", state_history: history, updated_at: new Date().toISOString() })
        .eq("id", orderRow.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported extras operation." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo" });
  }
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const body = (await request.json()) as {
      kind?: string;
      reviewId?: string;
      status?: "approved" | "rejected";
    };
    if (body.kind === "review" && body.reviewId && (body.status === "approved" || body.status === "rejected")) {
      const supabase = createSupabaseAdminClient();
      const { error } = await supabase
        .from("reviews")
        .update({ status: body.status })
        .eq("id", body.reviewId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await supabase.from("audit_logs").insert({
        id: `aud-${Date.now()}`,
        actor_id: auth.user.id,
        action: "REVIEW_MODERATED",
        target_id: body.reviewId,
        summary: `Marked review ${body.reviewId} as ${body.status}`,
      });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unsupported PATCH operation." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
