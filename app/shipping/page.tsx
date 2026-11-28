export default function ShippingPage() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-6 px-4 py-16 sm:px-6">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Dispatch &amp; Delivery
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Shipping Policy</h1>
      </header>
      <div className="space-y-4 rounded-3xl border border-border bg-card p-6 text-sm leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Domestic India:</strong> Orders ship across serviceable Indian PIN codes in 2–6 business days. Free shipping applies automatically above the owner-configured threshold; Cash on Delivery may have PIN-code or order-value limits.
        </p>
        <p>
          <strong className="text-foreground">International Shipping:</strong> Available to owner-approved countries via PayPal in supported foreign currencies (USD, EUR, GBP). Any destination customs duties or import taxes are borne by the recipient upon delivery.
        </p>
        <p>
          <strong className="text-foreground">Delays &amp; Lost Parcels:</strong> Tracking numbers are shared on dispatch. If a courier shipment is delayed or lost in transit, contact Customer Care or raise a Grievance ticket for replacement or refund.
        </p>
      </div>
    </article>
  );
}
