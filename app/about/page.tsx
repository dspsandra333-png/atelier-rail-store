import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";

export default function AboutPage() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-16 sm:px-6">
      <header className="text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          About Us · Single-Seller Studio
        </p>
        <h1 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">
          Calm, tactile apparel built for everyday wear.
        </h1>
      </header>

      <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
        <p>
          {SITE_CONFIG.storeName} is a single-seller online clothing store focused strictly on shirts, t-shirts, denims, jeans, knitwear, outerwear, and baggy silhouettes — with zero footwear clutter.
        </p>
        <p>
          Every garment listing discloses full fabric weight, country of origin, inclusive GST pricing, and honest care instructions. Buyers can inspect pieces on our interactive rail, check real-time variant stock, and preview tops through privacy-first virtual try-on.
        </p>
        <p>
          While <strong>DEMO MODE</strong> is active, store identity ({SITE_CONFIG.legalEntityName}) and demo inventory act as placeholders editable by the owner inside <Link href="/admin" className="text-foreground underline underline-offset-4">/admin</Link>.
        </p>
      </div>
    </article>
  );
}
