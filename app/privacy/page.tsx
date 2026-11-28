import Link from "next/link";

export default function PrivacyPage() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-6 px-4 py-16 sm:px-6">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          DPDP Act &amp; Global Privacy Notice
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Privacy Policy</h1>
      </header>
      <div className="space-y-4 rounded-3xl border border-border bg-card p-6 text-sm leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Data Collected:</strong> Name, delivery address, contact details, and order records solely to fulfil apparel orders, issue GST invoices, and handle returns or grievances.
        </p>
        <p>
          <strong className="text-foreground">Virtual Try-On Privacy:</strong> Live camera video stays strictly on your device. Uploaded preview photos require explicit adult consent (18+), are not stored by default, are never used for AI training or marketing, and never run face recognition.
        </p>
        <p>
          <strong className="text-foreground">Your Rights:</strong> Access, export, correct, withdraw consent, or request account deletion anytime in{" "}
          <Link href="/account/orders" className="font-medium text-foreground underline underline-offset-4">
            Account &amp; DPDP Controls
          </Link>
          .
        </p>
      </div>
    </article>
  );
}
