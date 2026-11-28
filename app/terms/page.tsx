import { SITE_CONFIG } from "@/lib/site-config";

export default function TermsPage() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-6 px-4 py-16 sm:px-6">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Terms &amp; Copyright Notice
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Terms of Service</h1>
      </header>
      <div className="space-y-4 rounded-3xl border border-border bg-card p-6 text-sm leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Pricing &amp; Order Snapshots:</strong> Every confirmed order locks a snapshot of product name, unit price, applicable taxes, discount, exchange rate (if PayPal), and delivery address at the time of purchase.
        </p>
        <p>
          <strong className="text-foreground">No Dark Patterns:</strong> We do not use fake countdown timers, fabricated scarcity, preselected paid add-ons, or obstructed cancellations.
        </p>
        <p>
          <strong className="text-foreground">Copyright &amp; Intellectual Property:</strong> © {SITE_CONFIG.copyrightYear} {SITE_CONFIG.legalEntityName}. All original store copy, photography, and garment designs belong to their respective owner.
        </p>
      </div>
    </article>
  );
}
