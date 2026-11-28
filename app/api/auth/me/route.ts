import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedSupabaseUser } from "@/lib/supabase/auth-helpers";

export async function GET() {
  const ctx = await getAuthenticatedSupabaseUser();
  return NextResponse.json(ctx);
}

export async function PATCH(request: Request) {
  const ctx = await getAuthenticatedSupabaseUser();
  if (!ctx.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const patch = (await request.json()) as {
      name?: string;
      consentMarketing?: boolean;
      consentTryOn?: boolean;
      addresses?: unknown[];
    };
    const admin = createSupabaseAdminClient();
    const updatePayload: Record<string, unknown> = {};
    if (typeof patch.name === "string") updatePayload.full_name = patch.name.trim().slice(0, 120);
    if (typeof patch.consentMarketing === "boolean") {
      updatePayload.consent_marketing = patch.consentMarketing;
    }
    if (typeof patch.consentTryOn === "boolean") {
      updatePayload.consent_tryon = patch.consentTryOn;
    }
    if (Array.isArray(patch.addresses)) {
      updatePayload.addresses = patch.addresses.slice(0, 10);
    }
    const { error } = await admin.from("profiles").update(updatePayload).eq("id", ctx.user.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const refreshed = await getAuthenticatedSupabaseUser();
    return NextResponse.json(refreshed);
  } catch {
    return NextResponse.json({ error: "Invalid profile update." }, { status: 400 });
  }
}

export async function DELETE() {
  const ctx = await getAuthenticatedSupabaseUser();
  if (!ctx.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = createSupabaseAdminClient();
  const { data: openOrders } = await admin
    .from("orders")
    .select("id, state")
    .eq("user_id", ctx.user.id)
    .in("state", [
      "created",
      "payment_pending",
      "paid",
      "cod_confirmed",
      "packed",
      "shipped",
      "return_requested",
    ]);

  if (openOrders && openOrders.length > 0) {
    return NextResponse.json(
      { deleted: false, reason: "Cannot delete account while you have active or in-transit orders." },
      { status: 409 },
    );
  }

  const { error } = await admin.auth.admin.deleteUser(ctx.user.id);
  if (error) {
    return NextResponse.json({ deleted: false, reason: error.message }, { status: 400 });
  }
  return NextResponse.json({ deleted: true });
}

