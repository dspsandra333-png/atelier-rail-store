import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";

export default function ContactPage() {
  return (
    <section className="mx-auto w-full max-w-3xl space-y-8 px-4 py-16 sm:px-6">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Customer Care
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Contact the Studio</h1>
      </header>

      <div className="grid gap-4 rounded-3xl border border-border bg-card p-6 text-sm sm:grid-cols-2">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Support Email</p>
          <p className="mt-1 font-medium text-foreground">{SITE_CONFIG.supportEmail}</p>
          <p className="mt-1 text-xs text-muted-foreground">{SITE_CONFIG.supportHours}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Registered Seller</p>
          <p className="mt-1 font-medium text-foreground">{SITE_CONFIG.legalEntityName}</p>
          <p className="mt-1 text-xs text-muted-foreground">{SITE_CONFIG.registeredAddress}</p>
        </div>
      </div>

      <div className="rounded-3xl border border-border bg-card p-6 text-xs leading-relaxed text-muted-foreground">
        <p>
          For formal complaints under India Consumer Protection (E-Commerce) Rules, please submit a ticket through{" "}
          <Link href="/grievance" className="font-medium text-foreground underline underline-offset-4">
            Grievance Redressal
          </Link>{" "}
          for a 48-hour acknowledgement and ticket number.
        </p>
      </div>
    </section>
  );
}
