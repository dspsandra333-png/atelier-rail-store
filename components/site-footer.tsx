"use client";

import Link from "next/link";
import { useStore } from "@/components/store-context";
import {
  FOOTER_LEGAL_LINKS,
  FOOTER_SHOP_LINKS,
  FOOTER_SUPPORT_LINKS,
  SITE_CONFIG,
} from "@/lib/site-config";

export function SiteFooter() {
  const { settings, supabaseLive } = useStore();

  return (
    <footer className="border-t border-border bg-card/40 text-foreground">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand & Demo / Payment summary */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium uppercase tracking-[0.26em]">
                {settings.storeName}
              </span>
              {!supabaseLive && SITE_CONFIG.isDemoMode && (
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  Demo Mode
                </span>
              )}
            </div>
            <p className="max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
              {settings.tagline}
            </p>
            <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">India:</span> UPI, Cards, Net Banking &amp; COD (INR ₹)
              </p>
              <p>
                <span className="font-medium text-foreground">International:</span> PayPal (supported foreign currencies)
              </p>
            </div>
            <div className="border-t border-border/70 pt-3 text-xs leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">{settings.legalEntityName}</p>
              <p>{settings.registeredAddress}</p>
              <p>Care: {settings.supportEmail} · {settings.supportHours}</p>
              <p>Grievance Officer: {settings.grievanceOfficerName} ({settings.grievanceEmail})</p>
            </div>
          </div>

          {/* Shop column */}
          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.26em] text-muted-foreground">
              Shop Apparel
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5">
              {FOOTER_SHOP_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Story column */}
          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.26em] text-muted-foreground">
              Studio &amp; Support
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5">
              {FOOTER_SUPPORT_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Account column */}
          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.26em] text-muted-foreground">
              Legal &amp; Account
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5">
              {FOOTER_LEGAL_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Copyright & Compliance Bottom Row */}
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>
            © {SITE_CONFIG.copyrightYear} {settings.legalEntityName}. All rights reserved.
          </p>
          <p>
            Apparel only (no footwear) · Prices inclusive of applicable taxes at checkout.
          </p>
        </div>
      </div>
    </footer>
  );
}
