import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
        404 · Page Not Found
      </p>
      <h1 className="mt-3 text-balance text-3xl font-medium tracking-tight sm:text-4xl">
        That hanger is empty.
      </h1>
      <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
        The piece or page you looked for could not be found. It may have moved or been archived.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Return to clothing rail
      </Link>
    </section>
  );
}

