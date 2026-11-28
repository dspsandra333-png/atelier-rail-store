import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { requireOwnerUser } from "@/lib/supabase/auth-helpers";
import type { ShopSettings } from "@/types/store";

export async function GET() {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo", settings: null });
  }
  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("shop_settings")
      .select("data")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) {
      return NextResponse.json({ source: "demo", settings: null });
    }
    return NextResponse.json({ source: "supabase", settings: data.data as ShopSettings });
  } catch {
    return NextResponse.json({ source: "demo", settings: null });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ source: "demo" });
  }
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const settings = (await request.json()) as ShopSettings;
    const supabase = createSupabaseAdminClient();
    const { error } = await supabase.from("shop_settings").upsert({
      id: 1,
      data: settings,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    await supabase.from("audit_logs").insert({
      id: `aud-${Date.now()}`,
      actor_id: auth.user.id,
      action: "SETTINGS_UPDATED",
      summary: `Updated shop settings for "${settings.storeName}"`,
    });
    return NextResponse.json({ source: "supabase", settings });
  } catch {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  }
}
