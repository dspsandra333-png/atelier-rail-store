import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserAccount } from "@/types/store";

export interface AuthContext {
  mode: "supabase" | "unconfigured";
  user: UserAccount | null;
}

export function isOwnerEmail(email: string | undefined | null): boolean {
  const configured = process.env.OWNER_EMAIL;
  if (!configured || !email) return false;
  const target = email.trim().toLowerCase();
  return configured
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(target);
}

export async function getAuthenticatedSupabaseUser(): Promise<AuthContext> {
  if (!isSupabaseAdminConfigured()) {
    return { mode: "unconfigured", user: null };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return { mode: "supabase", user: null };
    }

    const admin = createSupabaseAdminClient();
    const email = user.email ?? "";
    const shouldBeOwner = isOwnerEmail(email);

    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    // If profiles table doesn't exist yet, still derive role cleanly from auth user
    if (profErr && profErr.code === "PGRST205") {
      return {
        mode: "supabase",
        user: {
          id: user.id,
          email,
          name: (user.user_metadata?.full_name as string | undefined) || email.split("@")[0] || "User",
          role: shouldBeOwner ? "owner" : "buyer",
          emailVerified: Boolean(user.email_confirmed_at),
          mfaEnabled: Boolean(user.factors && user.factors.length > 0),
          consentMarketing: false,
          consentTryOn: false,
          addresses: [],
          createdAtUtc: user.created_at,
        },
      };
    }

    if (!profile) {
      const newProfile = {
        id: user.id,
        email,
        full_name:
          (user.user_metadata?.full_name as string | undefined) ||
          (user.user_metadata?.name as string | undefined) ||
          email.split("@")[0] ||
          "Shopper",
        role: shouldBeOwner ? "owner" : "buyer",
        consent_marketing: Boolean(user.user_metadata?.consent_marketing),
        consent_tryon: false,
        addresses: [],
      };
      await admin.from("profiles").upsert(newProfile, { onConflict: "id" });
      return {
        mode: "supabase",
        user: {
          id: user.id,
          email,
          name: newProfile.full_name,
          role: newProfile.role as "buyer" | "owner",
          emailVerified: Boolean(user.email_confirmed_at),
          mfaEnabled: Boolean(user.factors && user.factors.length > 0),
          consentMarketing: newProfile.consent_marketing,
          consentTryOn: false,
          addresses: [],
          createdAtUtc: user.created_at,
        },
      };
    }

    const resolvedRole = shouldBeOwner ? "owner" : (profile.role as "buyer" | "owner");
    if (shouldBeOwner && profile.role !== "owner") {
      await admin.from("profiles").update({ role: "owner" }).eq("id", user.id);
    }

    return {
      mode: "supabase",
      user: {
        id: user.id,
        email: profile.email || email,
        name: profile.full_name || email.split("@")[0] || "Shopper",
        role: resolvedRole,
        emailVerified: Boolean(user.email_confirmed_at),
        mfaEnabled: Boolean(user.factors && user.factors.length > 0),
        consentMarketing: Boolean(profile.consent_marketing),
        consentTryOn: Boolean(profile.consent_tryon),
        addresses: Array.isArray(profile.addresses) ? profile.addresses : [],
        createdAtUtc: profile.created_at ?? user.created_at,
      },
    };
  } catch {
    return { mode: "unconfigured", user: null };
  }
}

export async function requireOwnerUser(): Promise<
  { ok: true; user: UserAccount } | { ok: false; status: number; error: string }
> {
  const ctx = await getAuthenticatedSupabaseUser();
  if (ctx.mode === "unconfigured") {
    return { ok: false, status: 503, error: "Supabase auth is not configured." };
  }
  if (!ctx.user) {
    return { ok: false, status: 401, error: "Please sign in with your owner account first." };
  }
  if (ctx.user.role !== "owner") {
    return { ok: false, status: 403, error: "Forbidden: only the store owner can perform this action." };
  }
  return { ok: true, user: ctx.user };
}

