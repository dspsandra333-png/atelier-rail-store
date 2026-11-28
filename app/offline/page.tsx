import Link from "next/link";

export default function OfflinePage() {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
        Offline
      </p>
      <h1 className="mt-2 text-2xl font-medium tracking-tight">You appear to be offline.</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Check your internet connection to browse live stock, complete checkout, or use photo try-on.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background"
      >
        Retry home
      </Link>
    </section>
  );
}

