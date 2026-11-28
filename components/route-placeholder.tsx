import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";

interface RoutePlaceholderProps {
  eyebrow: string;
  title: string;
  description: string;
  buildStepNote: string;
  highlights?: string[];
  primaryCta?: { label: string; href: string };
}

export function RoutePlaceholder({
  eyebrow,
  title,
  description,
  buildStepNote,
  highlights = [],
  primaryCta = { label: "Back to home rail", href: "/" },
}: RoutePlaceholderProps) {
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-20 text-center sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
        {eyebrow}
      </p>
      <h1 className="mt-3 text-balance text-3xl font-medium tracking-tight sm:text-4xl">
        {title}
      </h1>
      <p className="mt-4 max-w-[56ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
        {description}
      </p>

      {highlights.length > 0 && (
        <ul className="mt-8 flex flex-wrap justify-center gap-2.5">
          {highlights.map((item) => (
            <li
              key={item}
              className="rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground"
            >
              {item}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10 w-full max-w-xl rounded-2xl border border-border bg-card p-6 text-left">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-foreground">
            {SITE_CONFIG.isDemoMode ? "DEMO MODE" : "LIVE"}
          </span>
          <span className="text-xs text-muted-foreground">{buildStepNote}</span>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          This route is styled and linked so navigation stays seamless while we build the store step by step.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href={primaryCta.href}
          className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{primaryCta.label}</span>
        </Link>
        <Link
          href="/#collections"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>Explore collections</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

