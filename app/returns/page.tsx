export default function ReturnsPage() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-6 px-4 py-16 sm:px-6">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          After-Sales Care
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">
          Returns, Exchanges &amp; Refunds
        </h1>
      </header>
      <div className="space-y-4 rounded-3xl border border-border bg-card p-6 text-sm leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Return Window:</strong> Unworn garments with original hang-tags intact may be returned or exchanged within 14 days of delivery from your Order History page.
        </p>
        <p>
          <strong className="text-foreground">Defective or Wrong Item:</strong> Damaged, defective, or incorrect items qualify for full replacement or refund including any delivery fee paid.
        </p>
        <p>
          <strong className="text-foreground">Refund Timeline:</strong> Refunds return to the original payment method (UPI/card/PayPal) or bank transfer for COD orders after inspection, with zero hidden deductions.
        </p>
      </div>
    </article>
  );
}
