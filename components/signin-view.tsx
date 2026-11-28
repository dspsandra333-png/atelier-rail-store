"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, Phone, ShieldAlert, User } from "lucide-react";
import { z } from "zod";
import { useStore } from "@/components/store-context";
import { mockUserRepo } from "@/lib/data/mock-repos";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { UserAccount } from "@/types/store";

type AuthTab = "signin" | "signup" | "otp" | "reset";

const SignInSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

const SignUpSchema = z
  .object({
    name: z.string().min(2, "Enter your full name."),
    email: z.string().email("Enter a valid email address."),
    phoneCountryCode: z.string().min(2).max(5),
    phoneNumber: z.string().min(7, "Enter a valid phone number.").max(15),
    password: z.string().min(8, "Use at least 8 characters for your password."),
    confirmPassword: z.string(),
    acceptedPolicies: z.literal(true, {
      message: "Please accept the Privacy Policy and Terms of Service.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

function passwordStrength(pw: string): { label: string; score: number } {
  if (!pw) return { label: "Minimum 8 characters", score: 0 };
  let score = 1;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["", "Weak", "Fair", "Strong", "Very strong"];
  return { label: labels[score] ?? "Weak", score };
}

export function SignInView({ initialTab = "signin" }: { initialTab?: AuthTab }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, refreshUser, supabaseLive, supabaseHealth, storeReady } = useStore();

  const rawNext = searchParams.get("next") ?? "";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "";
  const isOwnerTarget = safeNext === "/admin";

  const [tab, setTab] = React.useState<AuthTab>(initialTab);
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [failedAttempts, setFailedAttempts] = React.useState(0);

  const [fullName, setFullName] = React.useState("");
  const [phoneCode, setPhoneCode] = React.useState("+91");
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [acceptedPolicies, setAcceptedPolicies] = React.useState(false);
  const [consentMarketing, setConsentMarketing] = React.useState(false);

  const [otpSent, setOtpSent] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);

  const strength = passwordStrength(password);

  const isLiveModeNow = React.useCallback(async (): Promise<boolean> => {
    if (!isSupabaseConfigured()) return false;
    if (storeReady) return supabaseLive;
    if (supabaseHealth) return Boolean(supabaseHealth.connected && supabaseHealth.tablesReady);
    try {
      const res = await fetch("/api/health/supabase", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      const h = (await res.json()) as { connected?: boolean; tablesReady?: boolean };
      return Boolean(h.connected && h.tablesReady);
    } catch {
      return false;
    }
  }, [storeReady, supabaseHealth, supabaseLive]);

  const navigateAfterAuth = React.useCallback(
    (signedUser: UserAccount | null) => {
      if (isOwnerTarget) {
        if (signedUser?.role === "owner") {
          router.push("/admin");
          return;
        }
        setErrorMsg(
          signedUser
            ? `Signed in as ${signedUser.email}, which is registered as a buyer account. Sign out and sign in with the store owner email.`
            : "Signed in, but could not verify owner role.",
        );
        return;
      }
      if (safeNext) {
        router.push(safeNext);
        return;
      }
      router.push(signedUser?.role === "owner" ? "/admin" : "/account/orders");
    },
    [isOwnerTarget, router, safeNext],
  );

  const handleSignOut = async () => {
    if (isSupabaseConfigured()) {
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut();
      } catch {
        // Ignore if offline
      }
    }
    await mockUserRepo.signOut();
    await refreshUser();
  };

  const handleSocialAuth = async (provider: "google" | "facebook") => {
    setErrorMsg(null);
    setInfoMsg(null);
    const live = await isLiveModeNow();
    if (isSupabaseConfigured() && live) {
      try {
        const supabase = createSupabaseBrowserClient();
        const callbackNext = safeNext || "/account/orders";
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(callbackNext)}`,
          },
        });
        if (!error) return;
        setErrorMsg(
          `${provider === "google" ? "Google" : "Facebook"} sign-in is not enabled in Supabase Auth Providers yet (${error.message}).`,
        );
        return;
      } catch {
        setErrorMsg("Could not start social sign-in. Check Supabase Auth configuration.");
        return;
      }
    }
    await mockUserRepo.signInWithProviderDemo(provider);
    const signedUser = await refreshUser();
    navigateAfterAuth(signedUser);
  };

  const handleQuickDemoBuyer = async () => {
    setErrorMsg(null);
    await mockUserRepo.signInDemo("buyer", email.trim() || "buyer@example-store.demo");
    const signedUser = await refreshUser();
    navigateAfterAuth(signedUser);
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    if (failedAttempts >= 5) {
      setErrorMsg("Too many attempts. Please wait a moment or reset your password.");
      return;
    }
    const parsed = SignInSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      setFailedAttempts((c) => c + 1);
      setErrorMsg(parsed.error.issues[0]?.message ?? "Check your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const live = await isLiveModeNow();
      if (live) {
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (error) {
          setFailedAttempts((c) => c + 1);
          setErrorMsg(error.message);
          return;
        }
        const signedUser = await refreshUser();
        navigateAfterAuth(signedUser);
        return;
      }

      await mockUserRepo.signInDemo("buyer", parsed.data.email);
      const signedUser = await refreshUser();
      navigateAfterAuth(signedUser);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = SignUpSchema.safeParse({
      name: fullName.trim(),
      email: email.trim(),
      phoneCountryCode: phoneCode.trim(),
      phoneNumber: phoneNumber.trim(),
      password,
      confirmPassword,
      acceptedPolicies,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Please complete all required fields.");
      return;
    }

    setSubmitting(true);
    try {
      const live = await isLiveModeNow();
      if (live) {
        const supabase = createSupabaseBrowserClient();
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`,
            data: {
              full_name: parsed.data.name,
              phone: `${parsed.data.phoneCountryCode}${parsed.data.phoneNumber}`,
              consent_marketing: consentMarketing,
            },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          const signedUser = await refreshUser();
          navigateAfterAuth(signedUser);
        } else {
          setInfoMsg(
            "Account created! Check your inbox for the Supabase verification link, then sign in.",
          );
          setTab("signin");
        }
        return;
      }

      await mockUserRepo.signUpDemo({
        name: parsed.data.name,
        email: parsed.data.email,
        phoneCountryCode: parsed.data.phoneCountryCode,
        phoneNumber: parsed.data.phoneNumber,
        consentMarketing,
      });
      const signedUser = await refreshUser();
      navigateAfterAuth(signedUser);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const fullPhone = `${phoneCode.trim()}${phoneNumber.trim()}`;

    const live = await isLiveModeNow();
    if (live) {
      const supabase = createSupabaseBrowserClient();
      if (!otpSent) {
        const { error } = await supabase.auth.signInWithOtp({ phone: fullPhone });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        setOtpSent(true);
        setInfoMsg("OTP sent to your mobile number.");
        return;
      }
      const { error } = await supabase.auth.verifyOtp({
        phone: fullPhone,
        token: otpCode.trim(),
        type: "sms",
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      const signedUser = await refreshUser();
      navigateAfterAuth(signedUser);
      return;
    }

    if (!otpSent) {
      if (phoneNumber.trim().length < 7) {
        setErrorMsg("Enter a valid mobile number.");
        return;
      }
      setOtpSent(true);
      setInfoMsg("Demo OTP sent: enter 123456 to sign in.");
      return;
    }
    if (otpCode.trim() !== "123456") {
      setErrorMsg("Invalid OTP. Enter 123456 in Demo Mode.");
      return;
    }
    await mockUserRepo.signInWithProviderDemo("phone");
    const signedUser = await refreshUser();
    navigateAfterAuth(signedUser);
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const live = await isLiveModeNow();
    if (live && email.trim()) {
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/callback?next=/signin`,
        });
      } catch {
        // Never leak account existence
      }
    }
    setInfoMsg(
      "If an account matches that email, an expiring single-use reset link has been sent.",
    );
  };

  if (user) {
    return (
      <section className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-20 text-center">
        <div className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-card">
          <User className="size-4" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-medium tracking-tight">Signed in as {user.name}</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {user.email} · Role: {user.role.toUpperCase()}
        </p>
        {isOwnerTarget && user.role !== "owner" && (
          <p className="mt-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
            This is a buyer account. Sign out and sign in with your registered store owner email to open Store Admin.
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {user.role === "owner" && (
            <Link
              href="/admin"
              className="rounded-full bg-foreground px-5 py-2.5 text-xs font-medium text-background"
            >
              Open Owner Admin
            </Link>
          )}
          <Link
            href="/account/orders"
            className={`rounded-full px-5 py-2.5 text-xs font-medium ${
              user.role === "owner"
                ? "border border-border bg-card"
                : "bg-foreground text-background"
            }`}
          >
            Orders &amp; Account
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="rounded-full border border-border px-5 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Sign Out
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-md flex-col px-4 py-14">
      <div className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          {isOwnerTarget
            ? "Owner Studio Access · Supabase Auth"
            : supabaseLive
              ? "Account Access · Supabase Auth"
              : "Account Access · DEMO MODE"}
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight">
          {isOwnerTarget && tab === "signin"
            ? "Owner Studio Sign In"
            : tab === "signup"
              ? "Create Your Account"
              : tab === "otp"
                ? "Sign In with Phone OTP"
                : tab === "reset"
                  ? "Reset Password"
                  : "Welcome Back"}
        </h1>
        {isOwnerTarget && (
          <p className="mt-2 text-xs text-muted-foreground">
            Sign in with your configured owner email to unlock product uploads, stock updates, and live orders.
          </p>
        )}
      </div>

      {tab !== "reset" && (
        <div role="tablist" aria-label="Authentication methods" className="mt-6 flex justify-center gap-6 border-b border-border/70">
          {(
            [
              { id: "signin", label: "Sign In" },
              { id: "signup", label: "Create Account" },
              { id: "otp", label: "Phone OTP" },
            ] as const
          ).map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`relative pb-2.5 text-xs font-medium uppercase tracking-[0.18em] transition-colors ${
                  selected ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-0 h-px origin-left bg-foreground transition-transform duration-300 ${
                    selected ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}

      {!supabaseLive && (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden="true" />
          <p>
            <strong>DEMO MODE:</strong> Run <span className="font-mono">supabase/schema.sql</span> in your Supabase SQL Editor to switch sign-in &amp; sign-up to live Supabase Auth.
          </p>
        </div>
      )}

      {(tab === "signin" || tab === "signup") && (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handleSocialAuth("google")}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
              />
            </svg>
            Google
          </button>
          <button
            type="button"
            onClick={() => void handleSocialAuth("facebook")}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
              <path
                fill="currentColor"
                d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4z"
              />
            </svg>
            Facebook
          </button>
        </div>
      )}

      {(tab === "signin" || tab === "signup") && (
        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <span>or with email</span>
          <span className="h-px flex-1 bg-border" />
        </div>
      )}

      {infoMsg && (
        <p className="mb-4 rounded-2xl border border-border bg-card p-3 text-xs text-foreground" aria-live="polite">
          {infoMsg}
        </p>
      )}

      {tab === "signin" ? (
        <form onSubmit={handleEmailSignIn} className="space-y-4">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-medium">Email Address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 rounded-full border border-border bg-card px-4 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-medium">Password</span>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="h-11 w-full rounded-full border border-border bg-card pl-4 pr-11 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </label>

          {errorMsg && (
            <p role="alert" className="text-xs text-destructive">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-foreground py-3 text-sm font-medium text-background hover:opacity-90 disabled:opacity-40"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>

          {!supabaseLive && (
            <button
              type="button"
              onClick={() => void handleQuickDemoBuyer()}
              className="w-full rounded-full border border-border bg-card py-2.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              Continue as Demo Buyer (1-Click)
            </button>
          )}

          <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setInfoMsg(null);
                setTab("reset");
              }}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot password?
            </button>
            {!isOwnerTarget && (
              <Link href="/admin" className="inline-flex items-center gap-1 hover:text-foreground">
                <Lock className="size-3" aria-hidden="true" />
                Owner Sign In
              </Link>
            )}
          </div>
        </form>
      ) : tab === "signup" ? (
        <form onSubmit={handleSignUp} className="space-y-3.5">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Full Name *</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sharma"
              className="h-10 rounded-full border border-border bg-card px-4 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Email Address *</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 rounded-full border border-border bg-card px-4 text-sm"
            />
          </label>
          <div className="grid grid-cols-[5.5rem_1fr] gap-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Code</span>
              <input
                type="text"
                value={phoneCode}
                onChange={(e) => setPhoneCode(e.target.value)}
                className="h-10 rounded-full border border-border bg-card px-3 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Mobile Number *</span>
              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="9876543210"
                className="h-10 rounded-full border border-border bg-card px-4 text-sm"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Password *</span>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="h-10 w-full rounded-full border border-border bg-card pl-4 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <span className="text-[11px] text-muted-foreground">Strength: {strength.label}</span>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Confirm Password *</span>
            <input
              type={showPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-10 rounded-full border border-border bg-card px-4 text-sm"
            />
          </label>

          <label className="flex items-start gap-2 pt-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={acceptedPolicies}
              onChange={(e) => setAcceptedPolicies(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I agree to the{" "}
              <Link href="/privacy" className="text-foreground underline">
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link href="/terms" className="text-foreground underline">
                Terms of Service
              </Link>
              .
            </span>
          </label>
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={consentMarketing}
              onChange={(e) => setConsentMarketing(e.target.checked)}
              className="mt-0.5"
            />
            <span>Optional: receive new drop alerts by email (unchecked by default).</span>
          </label>

          {errorMsg && (
            <p role="alert" className="text-xs text-destructive">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-foreground py-3 text-sm font-medium text-background hover:opacity-90 disabled:opacity-40"
          >
            {submitting ? "Creating account..." : "Create Account"}
          </button>
        </form>
      ) : tab === "otp" ? (
        <form onSubmit={handleOtpSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-[5.5rem_1fr] gap-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Code</span>
              <input
                type="text"
                value={phoneCode}
                onChange={(e) => setPhoneCode(e.target.value)}
                className="h-10 rounded-full border border-border bg-card px-3 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Mobile Number</span>
              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="9876543210"
                className="h-10 rounded-full border border-border bg-card px-4 text-sm"
              />
            </label>
          </div>
          {otpSent && (
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">
                {supabaseLive ? "6-Digit SMS OTP" : "6-Digit OTP (Demo: 123456)"}
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="h-10 rounded-full border border-border bg-card px-4 text-center text-sm tracking-[0.2em]"
              />
            </label>
          )}
          {errorMsg && <p role="alert" className="text-xs text-destructive">{errorMsg}</p>}
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-foreground py-3 text-sm font-medium text-background"
          >
            <Phone className="size-4" aria-hidden="true" />
            {otpSent ? "Verify & Sign In" : supabaseLive ? "Send SMS OTP" : "Send Demo OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleResetRequest} className="mt-6 space-y-4">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-medium">Email Address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 rounded-full border border-border bg-card px-4 text-sm"
            />
          </label>
          <button
            type="submit"
            className="w-full rounded-full bg-foreground py-3 text-sm font-medium text-background"
          >
            Send Reset Link
          </button>
          <button
            type="button"
            onClick={() => {
              setInfoMsg(null);
              setTab("signin");
            }}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
          >
            Back to sign in
          </button>
        </form>
      )}
    </section>
  );
}
