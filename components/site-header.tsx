"use client";

import * as React from "react";
import Link from "next/link";
import {
  Heart,
  Menu,
  Search,
  ShoppingBag,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { HEADER_NAV_LINKS, SITE_CONFIG } from "@/lib/site-config";
import { ThemeToggle } from "@/components/theme-toggle";
import { useStore } from "@/components/store-context";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const { cartCount, wishlistCount, user, settings, supabaseLive } = useStore();

  React.useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/90 backdrop-blur-md">
      {/* Subtle studio notice bar */}
      <div className="border-b border-border/70 bg-card/60 px-4 py-1.5 text-center text-[11px] tracking-[0.16em] text-muted-foreground">
        <span className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          {!supabaseLive && SITE_CONFIG.isDemoMode && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-foreground">
              DEMO MODE
            </span>
          )}
          <span>INDIA (INR ₹ · UPI / CARDS / COD)</span>
          <span aria-hidden="true">·</span>
          <span>INTERNATIONAL (PAYPAL)</span>
        </span>
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Mobile menu button + Store wordmark */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-store-nav"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            {menuOpen ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
          </button>

          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-full px-1 py-1 text-sm font-medium uppercase tracking-[0.26em] text-foreground transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>{settings.storeName}</span>
          </Link>
        </div>

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {HEADER_NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="group relative py-1 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors duration-300 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              {link.label}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-foreground transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
              />
            </Link>
          ))}
        </nav>

        {/* Utility actions */}
        <div className="flex items-center gap-2">
          <Link
            href="/shop#search"
            aria-label="Search garments"
            className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
          >
            <Search className="size-4" aria-hidden="true" />
          </Link>

          <Link
            href="/wishlist"
            aria-label={`Wishlist (${wishlistCount})`}
            className="relative hidden size-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex motion-reduce:transition-none"
          >
            <Heart className="size-4" aria-hidden="true" />
            {wishlistCount > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-medium text-background">
                {wishlistCount}
              </span>
            )}
          </Link>

          <Link
            href="/cart"
            aria-label={`Shopping bag (${cartCount})`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
          >
            <ShoppingBag className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Bag</span>
            {cartCount > 0 && (
              <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-foreground px-1.5 py-0.5 text-[10px] leading-none text-background">
                {cartCount}
              </span>
            )}
          </Link>

          <Link
            href={user ? "/account/orders" : "/signin"}
            aria-label={user ? "Account" : "Sign in or account"}
            className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex motion-reduce:transition-none"
          >
            <User className="size-3.5" aria-hidden="true" />
            <span>{user ? "Account" : "Sign In"}</span>
          </Link>

          <Link
            href="/admin"
            aria-label="Owner dashboard"
            title="Owner Dashboard"
            className="hidden h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-muted-foreground transition-colors duration-300 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex motion-reduce:transition-none"
          >
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>Owner</span>
          </Link>

          <ThemeToggle />
        </div>
      </div>

      {/* Mobile navigation panel */}
      {menuOpen && (
        <div
          id="mobile-store-nav"
          className="border-t border-border bg-background px-4 pb-6 pt-4 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {HEADER_NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-full px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-4">
              <Link
                href="/wishlist"
                onClick={() => setMenuOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Heart className="size-3.5" aria-hidden="true" />
                Wishlist
              </Link>
              <Link
                href="/signin"
                onClick={() => setMenuOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
              >
                <User className="size-3.5" aria-hidden="true" />
                Sign In / Account
              </Link>
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Owner Admin
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

