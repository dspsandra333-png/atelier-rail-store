import { NextResponse } from "next/server";
import { validateImageMagicBytes } from "@/lib/data/mock-repos";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { requireOwnerUser } from "@/lib/supabase/auth-helpers";

/**
 * Owner-only safe proxy to fetch an existing garment image from this project's
 * Supabase garment-photos bucket for client-side Canvas background removal without CORS blocks.
 */
export async function GET(request: Request) {
  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("fetch") ?? "";
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const allowedPrefix = `${baseUrl}/storage/v1/object/public/garment-photos/`;
  if (!baseUrl || !targetUrl.startsWith(allowedPrefix)) {
    return NextResponse.json({ error: "Invalid garment photo URL." }, { status: 400 });
  }
  try {
    const upstream = await fetch(targetUrl, { signal: AbortSignal.timeout(6000) });
    if (!upstream.ok) {
      return NextResponse.json({ error: "Could not fetch existing photo." }, { status: 404 });
    }
    const buf = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") ?? "image/png";
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to read existing photo." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase Storage not configured." }, { status: 503 });
  }

  const auth = await requireOwnerUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const productId = String(formData.get("productId") ?? "general").replace(/[^a-zA-Z0-9_-]/g, "");
    const side = String(formData.get("side") ?? "front").replace(/[^a-zA-Z0-9_-]/g, "");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const check = await validateImageMagicBytes(file);
    if (!check.ok) {
      return NextResponse.json({ error: check.reason ?? "Invalid image file." }, { status: 400 });
    }

    const ext =
      check.kind === "image/png"
        ? "png"
        : check.kind === "image/webp"
          ? "webp"
          : check.kind === "image/heic"
            ? "heic"
            : "jpg";
    const objectPath = `${productId}/${side}-${Date.now()}.${ext}`;

    const supabase = createSupabaseAdminClient();
    const arrayBuffer = await file.arrayBuffer();
    const { error } = await supabase.storage
      .from("garment-photos")
      .upload(objectPath, arrayBuffer, {
        contentType: check.kind ?? "image/png",
        cacheControl: "31536000",
        upsert: true,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: pub } = supabase.storage.from("garment-photos").getPublicUrl(objectPath);
    return NextResponse.json({ url: pub.publicUrl, path: objectPath });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      { status: 500 },
    );
  }
}
