"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
        Something went wrong
      </p>
      <h1 className="mt-2 text-2xl font-medium tracking-tight">We hit an unexpected snag.</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Please try reloading this view, or return to the clothing rail.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-full border border-border bg-card px-5 py-2 text-xs font-medium"
        >
          Go home
        </Link>
      </div>
    </section>
  );
}

