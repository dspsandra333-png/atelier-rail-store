"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { GarmentPreview } from "@/components/garment-preview";
import { useStore } from "@/components/store-context";
import {
  filterAndSortProducts,
  getAvailableOrigins,
  getMinPricePaise,
  getTotalAvailableStock,
  paginateProducts,
  parseCatalogueQuery,
  type CatalogueQueryState,
  type CatalogueSort,
} from "@/lib/catalogue";
import { mockProductRepo } from "@/lib/data/mock-repos";
import { formatMinorCurrency } from "@/lib/money";
import type { Product } from "@/types/store";

const CATEGORIES = [
  { id: "", label: "All Apparel" },
  { id: "shirts", label: "Shirts" },
  { id: "t-shirts", label: "T-Shirts" },
  { id: "denims", label: "Denims" },
  { id: "jeans", label: "Jeans" },
  { id: "knitwear", label: "Knitwear" },
  { id: "outerwear", label: "Outerwear" },
];

const FITS = [
  { id: "", label: "Any Fit" },
  { id: "baggy", label: "Baggy" },
  { id: "oversized", label: "Oversized" },
  { id: "boxy", label: "Boxy" },
  { id: "relaxed", label: "Relaxed" },
  { id: "straight", label: "Straight" },
  { id: "wide-leg", label: "Wide-leg" },
];

const TAGS = [
  { id: "", label: "All Edits" },
  { id: "trending", label: "Trending" },
  { id: "popular", label: "Popular" },
  { id: "gen-z", label: "Gen-Z" },
  { id: "new", label: "New Arrivals" },
];

export function CatalogueView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isWishlisted, toggleWishlist, products: storeProducts, supabaseLive, refreshProducts } = useStore();

  const [mockProducts, setMockProducts] = React.useState<Product[]>([]);
  const [loading, setLoading] = React.useState(!supabaseLive);
  const [error, setError] = React.useState<string | null>(null);
  const [searchDraft, setSearchDraft] = React.useState(searchParams.get("q") ?? "");
  const allProducts = supabaseLive ? storeProducts : mockProducts;

  const query = React.useMemo<CatalogueQueryState>(
    () =>
      parseCatalogueQuery({
        q: searchParams.get("q") ?? undefined,
        category: searchParams.get("category") ?? undefined,
        fit: searchParams.get("fit") ?? undefined,
        size: searchParams.get("size") ?? undefined,
        tag: searchParams.get("tag") ?? undefined,
        origin: searchParams.get("origin") ?? undefined,
        inStockOnly: searchParams.get("inStockOnly") ?? undefined,
        sort: searchParams.get("sort") ?? undefined,
        page: searchParams.get("page") ?? undefined,
        pageSize: 8,
      }),
    [searchParams],
  );

  React.useEffect(() => {
    if (supabaseLive) {
      return;
    }
    let active = true;
    void mockProductRepo
      .list()
      .then((list) => {
        if (!active) return;
        setMockProducts(list);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load the catalogue right now. Please try again.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [supabaseLive]);

  const retryLoad = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (supabaseLive) {
        await refreshProducts();
        return;
      }
      const list = await mockProductRepo.list();
      setMockProducts(list);
    } catch {
      setError("Could not load the catalogue right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [refreshProducts, supabaseLive]);

  const updateUrl = React.useCallback(
    (patch: Partial<CatalogueQueryState>) => {
      const next: CatalogueQueryState = {
        ...query,
        ...patch,
        page: patch.page ?? 1,
      };
      const params = new URLSearchParams();
      if (next.q) params.set("q", next.q);
      if (next.category) params.set("category", next.category);
      if (next.fit) params.set("fit", next.fit);
      if (next.size) params.set("size", next.size);
      if (next.tag) params.set("tag", next.tag);
      if (next.origin) params.set("origin", next.origin);
      if (next.inStockOnly) params.set("inStockOnly", "true");
      if (next.sort !== "featured") params.set("sort", next.sort);
      if (next.page > 1) params.set("page", String(next.page));
      const qs = params.toString();
      router.replace(qs ? `/shop?${qs}` : "/shop", { scroll: false });
    },
    [query, router],
  );

  const origins = React.useMemo(() => getAvailableOrigins(allProducts), [allProducts]);
  const filtered = React.useMemo(() => filterAndSortProducts(allProducts, query), [allProducts, query]);
  const paged = React.useMemo(
    () => paginateProducts(filtered, query.page, query.pageSize),
    [filtered, query.page, query.pageSize],
  );

  const hasActiveFilters = Boolean(
    query.q || query.category || query.fit || query.size || query.tag || query.origin || query.inStockOnly,
  );

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Catalogue · Apparel Only (No Shoes)
        </p>
        <h1 className="text-balance text-3xl font-medium tracking-tight sm:text-4xl">
          Every silhouette in one quiet rack.
        </h1>
        <p className="max-w-[54ch] text-sm leading-relaxed text-muted-foreground">
          Filter shirts, t-shirts, denims, jeans, baggy fits, and Gen-Z drops — with Country of Origin transparency and live stock counts.
        </p>
      </header>

      {/* Search + Sort + Origin Bar */}
      <div
        id="search"
        className="mt-10 flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateUrl({ q: searchDraft.trim() });
            }}
            className="relative flex-1"
          >
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => {
                const val = e.target.value;
                setSearchDraft(val);
                if (val === "") updateUrl({ q: "" });
              }}
              aria-label="Search apparel by name, fabric, fit, or origin"
              placeholder="Search shirts, baggy jeans, 260 gsm tee, India..."
              className="h-10 w-full rounded-full border border-border bg-background pl-10 pr-20 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-foreground px-3.5 py-1 text-xs font-medium text-background transition-opacity hover:opacity-90"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3.5 py-2 text-xs text-foreground">
              <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">Country of origin</span>
              <select
                aria-label="Filter by country of origin"
                value={query.origin}
                onChange={(e) => updateUrl({ origin: e.target.value })}
                className="bg-transparent text-xs outline-none"
              >
                <option value="">All Origins</option>
                {origins.map((origin) => (
                  <option key={origin} value={origin}>
                    Origin: {origin}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3.5 py-2 text-xs text-foreground">
              <select
                aria-label="Sort products"
                value={query.sort}
                onChange={(e) => updateUrl({ sort: e.target.value as CatalogueSort })}
                className="bg-transparent text-xs outline-none"
              >
                <option value="featured">Sort: Featured Rail</option>
                <option value="trending">Sort: Trending</option>
                <option value="popular">Sort: Popular</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Sort: Newest</option>
              </select>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-background px-3.5 py-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={query.inStockOnly}
                onChange={(e) => updateUrl({ inStockOnly: e.target.checked })}
                className="size-3.5 accent-foreground"
              />
              <span>In stock only</span>
            </label>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Category:
          </span>
          {CATEGORIES.map((cat) => {
            const active = query.category === cat.id;
            return (
              <button
                key={cat.label}
                type="button"
                aria-pressed={active}
                onClick={() => updateUrl({ category: cat.id })}
                className={`rounded-full px-3.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-foreground font-medium text-background"
                    : "border border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Fit & Edit Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Fit:
          </span>
          {FITS.map((fit) => {
            const active = query.fit === fit.id;
            return (
              <button
                key={fit.label}
                type="button"
                aria-pressed={active}
                onClick={() => updateUrl({ fit: fit.id })}
                className={`rounded-full px-3 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-foreground font-medium text-background"
                    : "border border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {fit.label}
              </button>
            );
          })}

          <span className="ml-2 mr-1 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Edit:
          </span>
          {TAGS.map((tag) => {
            const active = query.tag === tag.id;
            return (
              <button
                key={tag.label}
                type="button"
                aria-pressed={active}
                onClick={() => updateUrl({ tag: tag.id })}
                className={`rounded-full px-3 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-foreground font-medium text-background"
                    : "border border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {tag.label}
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchDraft("");
                router.replace("/shop", { scroll: false });
              }}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Result Count */}
      <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
        <p aria-live="polite">
          {loading
            ? "Loading catalogue..."
            : `Showing ${paged.items.length} of ${paged.totalCount} pieces (page ${paged.page} of ${paged.totalPages})`}
        </p>
      </div>

      {/* States: Loading / Error / Empty / Grid */}
      {loading ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-80 animate-pulse rounded-2xl border border-border bg-card/50 motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : error ? (
        <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-10 text-center">
          <p className="text-sm font-medium text-foreground">{error}</p>
          <button
            type="button"
            onClick={() => void retryLoad()}
            className="rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background"
          >
            Retry
          </button>
        </div>
      ) : paged.items.length === 0 ? (
        <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-12 text-center">
          <p className="text-base font-medium text-foreground">No matching garments found.</p>
          <p className="max-w-[44ch] text-sm text-muted-foreground">
            Try clearing a fit, origin, or search keyword to see all published shirts, tees, denims, and jeans.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchDraft("");
              router.replace("/shop", { scroll: false });
            }}
            className="mt-2 rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background"
          >
            Show all apparel
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {paged.items.map((product) => {
            const minPrice = getMinPricePaise(product);
            const totalStock = getTotalAvailableStock(product);
            const wishlisted = isWishlisted(product.id);
            return (
              <article
                key={product.id}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-4 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none"
              >
                <div>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-border/70 bg-background">
                    <Link
                      href={`/product/${product.slug}`}
                      className="block size-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <GarmentPreview product={product} className="size-full p-4" />
                    </Link>
                    {/* Hang-tag price */}
                    <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-[4px] border border-foreground/10 bg-card px-2 py-1 text-xs font-semibold text-card-foreground shadow-sm">
                      {formatMinorCurrency(minPrice, "INR")}
                    </span>
                    <button
                      type="button"
                      aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
                      aria-pressed={wishlisted}
                      onClick={() => toggleWishlist(product.id)}
                      className="absolute left-2.5 top-2.5 inline-flex size-8 items-center justify-center rounded-full border border-border bg-background/90 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Heart
                        className={`size-3.5 ${wishlisted ? "fill-foreground" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {totalStock <= 0 && (
                      <span className="absolute bottom-2.5 left-2.5 rounded-full border border-border bg-background/95 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                        Sold out
                      </span>
                    )}
                  </div>

                  <div className="mt-3.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      <span>{product.category}</span>
                      <span>{product.fit}</span>
                    </div>
                    <h2 className="mt-1 text-base font-medium tracking-tight text-foreground">
                      <Link
                        href={`/product/${product.slug}`}
                        className="hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {product.name}
                      </Link>
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {product.fabricWeight} · Origin: {product.countryOfOrigin}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                  <span className="text-muted-foreground">
                    {product.variants.length} {product.variants.length === 1 ? "option" : "options"}
                  </span>
                  <Link
                    href={`/product/${product.slug}`}
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    View &amp; Try On
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {paged.totalPages > 1 && (
        <nav
          aria-label="Catalogue pagination"
          className="mt-10 flex items-center justify-center gap-3"
        >
          <button
            type="button"
            disabled={paged.page <= 1}
            onClick={() => updateUrl({ page: paged.page - 1 })}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            Previous
          </button>
          <span className="text-xs text-muted-foreground">
            Page {paged.page} of {paged.totalPages}
          </span>
          <button
            type="button"
            disabled={paged.page >= paged.totalPages}
            onClick={() => updateUrl({ page: paged.page + 1 })}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
          >
            Next
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}

