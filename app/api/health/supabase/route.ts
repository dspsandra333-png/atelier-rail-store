import { NextResponse } from "next/server";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

function isNetworkError(msg: string | undefined): boolean {
  if (!msg) return false;
  return /fetch failed|timeout|aborted|enotfound|econnrefused|network/i.test(msg);
}

export async function GET() {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({
      configured: false,
      connected: false,
      tablesReady: false,
      bucketReady: false,
      message: "Supabase env keys not configured. Running in Demo Mode.",
    });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const raceTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T | null> =>
      Promise.race([
        Promise.resolve(p),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    const productsRes = await raceTimeout(
      supabase.from("products").select("id").limit(1),
      2600,
    );

    if (!productsRes || isNetworkError(productsRes.error?.message)) {
      return NextResponse.json({
        configured: true,
        connected: false,
        tablesReady: false,
        bucketReady: false,
        message: "Supabase host is unreachable right now. Falling back to Demo Mode.",
      });
    }

    const bucketsRes = await raceTimeout(supabase.storage.listBuckets(), 2600);
    if (!bucketsRes || isNetworkError(bucketsRes.error?.message)) {
      return NextResponse.json({
        configured: true,
        connected: false,
        tablesReady: false,
        bucketReady: false,
        message: "Supabase host is unreachable right now. Falling back to Demo Mode.",
      });
    }

    const tablesReady = !productsRes.error;
    const bucketReady = Boolean(bucketsRes.data?.some((b) => b.id === "garment-photos"));

    return NextResponse.json({
      configured: true,
      connected: true,
      tablesReady,
      bucketReady,
      message:
        tablesReady && bucketReady
          ? "Supabase connected: Postgres tables and garment-photos storage ready."
          : "Supabase connected, but run supabase/schema.sql in SQL Editor to create tables and storage bucket.",
    });
  } catch {
    return NextResponse.json({
      configured: true,
      connected: false,
      tablesReady: false,
      bucketReady: false,
      message: "Could not reach Supabase right now. Running in Demo Mode.",
    });
  }
}

