"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Globe,
  Heart,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import ClothingRailHero, { type RailGarment } from "@/components/ui/product-rail-gallery";
import { GarmentPreview } from "@/components/garment-preview";
import { useStore } from "@/components/store-context";
import { HOME_CATEGORY_TILES, HOME_COLLECTION_TABS, type HomeCollectionTab } from "@/lib/home-data";
import { formatMinorCurrency, getMinPricePaiseCompat } from "@/lib/home-helpers";
import type { Product } from "@/types/store";

const SPECIAL_PILLARS = [
  {
    icon: Sparkles,
    title: "Curated Apparel Only",
    description:
      "Shirts, tees, denims, jeans, knits, and baggy silhouettes crafted for everyday wear — focused purely on clothing with zero footwear clutter.",
  },
  {
    icon: Camera,
    title: "Virtual Try-On Ready",
    description:
      "Built for live camera overlay and photo try-on previews. Live video stays on your device, with clear consent and no sneaky storage.",
  },
  {
    icon: Globe,
    title: "India First, Global Ready",
    description:
      "UPI, cards, net banking, and Cash on Delivery across India in INR — plus transparent foreign-currency PayPal checkout for global buyers.",
  },
  {
    icon: ShieldCheck,
    title: "Honest Terms & Details",
    description:
      "Clear MRP, taxes, fabric GSM, country of origin, and straightforward returns with zero dark patterns or countdown tricks.",
  },
] as const;

function matchesHomeTab(product: Product, tab: HomeCollectionTab): boolean {
  switch (tab) {
    case "all":
      return true;
    case "trending":
      return product.tags.includes("trending");
    case "popular":
      return product.tags.includes("popular");
    case "gen-z":
      return product.tags.includes("gen-z");
    case "shirts-tees":
      return product.category === "shirts" || product.category === "t-shirts";
    case "denims-jeans":
      return product.category === "denims" || product.category === "jeans";
    case "baggy":
      return (
        product.fit === "baggy" ||
        product.fit === "oversized" ||
        product.fit === "wide-leg"
      );
  }
}

export function HomeStorefront() {
  const { products, settings, isWishlisted, toggleWishlist } = useStore();
  const [activeTab, setActiveTab] = React.useState<HomeCollectionTab>("all");
  const [lastInspectedIndex, setLastInspectedIndex] = React.useState<number | null>(null);
  const [isModalOpen, setIsModalOpen] = React.useState(false);

  const publishedProducts = React.useMemo(
    () => products.filter((p) => p.status === "published"),
    [products],
  );

  // Products eligible for the locked rail: either have an uploaded photo or a valid built-in top drawing.
  const railSourceProducts = React.useMemo(
    () =>
      publishedProducts
        .filter((p) => {
          if (!p.featuredOnRail) return false;
          const primary = p.variants[0];
          return Boolean(primary?.imageFront || p.railKind);
        })
        .slice(0, 12),
    [publishedProducts],
  );

  // Design-lock rule: memoize items array passed into ClothingRailHero.
  const railItems = React.useMemo<RailGarment[]>(
    () =>
      railSourceProducts.map((p) => {
        const primary = p.variants[0];
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          kind: primary?.imageFront ? undefined : p.railKind,
          color: primary?.colorHex,
          image: primary?.imageFront,
          backImage: primary?.imageBack,
          sideImage: primary?.imageSide,
          tag: formatMinorCurrency(getMinPricePaiseCompat(p), "INR"),
          details: [p.material, p.fabricWeight, `${p.fit} fit`],
        };
      }),
    [railSourceProducts],
  );

  const visiblePieces = React.useMemo(
    () => publishedProducts.filter((p) => matchesHomeTab(p, activeTab)).slice(0, 12),
    [publishedProducts, activeTab],
  );

  const inspectedItem =
    lastInspectedIndex !== null ? railSourceProducts[lastInspectedIndex] ?? null : null;

  return (
    <div className="flex flex-col">
      {/* 1. Hero Rail (Design-Locked Component Wrapped Unchanged) */}
      <section aria-label="Featured clothing rail" className="relative border-b border-border">
        {railItems.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-6 py-24 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
              The Rail
            </p>
            <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">
              No pieces hung on the rail yet.
            </h1>
            <p className="text-sm text-muted-foreground">
              The store owner can publish featured shirts, tees, knits, and jackets from the Owner Admin panel.
            </p>
            <Link
              href="/shop"
              className="rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background transition-transform hover:-translate-y-px"
            >
              Browse full catalogue
            </Link>
          </div>
        ) : (
          <ClothingRailHero
            items={railItems}
            hanger="wood"
            eyebrow={`${settings.storeName} · Featured Rail (${railItems.length} Pieces)`}
            heading="Handle the pieces before you wear them."
            caption="Brush along the rail, slide a hanger, or lift any piece to inspect the back. Seller uploads appear here live."
            autoplay={true}
            onOpenChange={(index) => {
              if (index !== null) {
                setLastInspectedIndex(index);
                setIsModalOpen(true);
              } else {
                setIsModalOpen(false);
              }
            }}
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background shadow-sm outline-none transition-[transform,box-shadow] duration-300 hover:-translate-y-px hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
                >
                  <span>Shop the full edit</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="#collections"
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors duration-300 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  Explore Denims &amp; Baggy
                </Link>
              </div>
            }
          />
        )}

        {/* Outside-component "View product" link remembered via onOpenChange */}
        {inspectedItem && !isModalOpen && (
          <div className="mx-auto mb-8 flex max-w-xl items-center justify-between gap-4 rounded-full border border-border bg-card px-5 py-2.5 text-sm shadow-sm">
            <div className="min-w-0 truncate">
              <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                Last inspected ·{" "}
              </span>
              <span className="font-medium text-foreground">{inspectedItem.name}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                {formatMinorCurrency(getMinPricePaiseCompat(inspectedItem), "INR")}
              </span>
            </div>
            <Link
              href={`/product/${inspectedItem.slug}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1 text-xs font-medium text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View product
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      {/* 2. Shop by Category (Shirts, T-Shirts, Denims, Jeans, Baggy, Trending) */}
      <section aria-labelledby="categories-heading" className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            Categories · Apparel Only
          </p>
          <h2 id="categories-heading" className="text-balance text-2xl font-medium tracking-tight sm:text-3xl">
            Shirts, tees, denims, jeans &amp; baggy fits.
          </h2>
          <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
            Browse every silhouette curated by the studio. Uploaded owner photography appears directly on the rail, in these cards, and in the catalogue.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HOME_CATEGORY_TILES.map((tile) => (
            <Link
              key={tile.slug}
              href={tile.href}
              className="group flex flex-col justify-between gap-6 rounded-2xl border border-border bg-card p-6 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-border bg-background px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  {tile.badge}
                </span>
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform duration-300 group-hover:translate-x-1 group-hover:text-foreground motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h3 className="text-lg font-medium tracking-tight text-foreground">
                  {tile.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {tile.subtitle}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Live Trending / Popular / Gen-Z / Baggy / Denims Edit Grid */}
      <section
        id="collections"
        aria-labelledby="collections-heading"
        className="border-y border-border bg-card/30 py-20"
      >
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
              Curated Edits · Live Studio Feed
            </p>
            <h2 id="collections-heading" className="text-balance text-2xl font-medium tracking-tight sm:text-3xl">
              Trending, Gen-Z &amp; wide-fit essentials.
            </h2>

            {/* Underline-grow tabs matching the rail's Front / Back interaction */}
            <div
              role="tablist"
              aria-label="Filter home edits"
              className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-3"
            >
              {HOME_COLLECTION_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative pb-2 text-sm outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${
                      selected ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-px origin-left bg-foreground transition-transform duration-300 motion-reduce:transition-none ${
                        selected ? "scale-x-100" : "scale-x-0"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {visiblePieces.length === 0 ? (
            <div className="mt-12 rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No pieces in this edit right now.
            </div>
          ) : (
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visiblePieces.map((product) => {
                const wishlisted = isWishlisted(product.id);
                const minPrice = getMinPricePaiseCompat(product);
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
                        {/* Hang-tag label inspired by the rail */}
                        <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-[4px] border border-foreground/10 bg-card px-2 py-1 text-xs font-semibold tracking-wide text-card-foreground shadow-sm">
                          {formatMinorCurrency(minPrice, "INR")}
                        </span>
                        <button
                          type="button"
                          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
                          aria-pressed={wishlisted}
                          onClick={() => toggleWishlist(product.id)}
                          className="absolute left-2.5 top-2.5 inline-flex size-8 items-center justify-center rounded-full border border-border bg-background/90 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Heart className={`size-3.5 ${wishlisted ? "fill-foreground" : ""}`} aria-hidden="true" />
                        </button>
                        <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full border border-border bg-background/90 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                          {product.fit} fit
                        </span>
                      </div>

                      <div className="mt-4">
                        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                          {product.category}
                        </p>
                        <h3 className="mt-1 text-base font-medium tracking-tight text-foreground">
                          <Link
                            href={`/product/${product.slug}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {product.name}
                          </Link>
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {product.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                      <span className="truncate text-[11px] text-muted-foreground">
                        {product.fabricWeight} · {product.countryOfOrigin}
                      </span>
                      <Link
                        href={`/product/${product.slug}`}
                        className="shrink-0 text-xs font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        View
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="mt-10 flex justify-center">
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-6 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Open full catalogue with filters &amp; search
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. Virtual Try-On Teaser */}
      <section aria-labelledby="tryon-heading" className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-8 rounded-3xl border border-border bg-card p-8 sm:p-12 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="flex flex-col gap-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
              Virtual Try-On · Tops First
            </p>
            <h2 id="tryon-heading" className="text-balance text-2xl font-medium tracking-tight sm:text-3xl">
              Try garments live on camera or with a photo.
            </h2>
            <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
              Live camera detection runs in your browser so your video never leaves your device, and photo try-on runs only with your explicit consent. Preview only — real fit and colour may differ.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link
                href="/try-on"
                className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Camera className="size-4" aria-hidden="true" />
                Open Virtual Fitting Room
              </Link>
              <Link
                href="/size-guide"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Check size guide
              </Link>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-2xl border border-border bg-background p-4">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Mode 01 · Live Camera
              </p>
              <p className="mt-1 text-sm text-foreground">
                Real-time shoulder-and-hip garment overlay directly on your device.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-background p-4">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Mode 02 · Photo Preview
              </p>
              <p className="mt-1 text-sm text-foreground">
                Adults-only server-side render with instant delete and zero training reuse.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. What Makes Us Special */}
      <section
        id="special"
        aria-labelledby="special-heading"
        className="border-t border-border bg-card/30 py-20"
      >
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
              What Makes Us Special
            </p>
            <h2 id="special-heading" className="text-balance text-2xl font-medium tracking-tight sm:text-3xl">
              Quiet design, real-world care.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SPECIAL_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6"
                >
                  <div className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-background text-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-medium tracking-tight text-foreground">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. About the Studio */}
      <section id="about" aria-labelledby="about-heading" className="mx-auto w-full max-w-4xl px-4 py-20 text-center sm:px-6">
        <div className="flex flex-col items-center gap-4">
          <div className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground">
            <Layers className="size-4" aria-hidden="true" />
          </div>
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            About Us · Single-Seller Studio
          </p>
          <h2 id="about-heading" className="text-balance text-2xl font-medium tracking-tight sm:text-3xl">
            One independent clothing label, managed without compromise.
          </h2>
          <p className="max-w-[58ch] text-sm leading-relaxed text-muted-foreground">
            Every shirt, tee, denim piece, jean, and baggy fit in this storefront is curated and fulfilled directly by {settings.legalEntityName}. The owner can upload product photos, edit prices, and manage shop details inside <Link href="/admin" className="text-foreground underline underline-offset-4">/admin</Link>.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Link
              href="/about"
              className="rounded-full border border-border bg-card px-5 py-2 text-xs font-medium uppercase tracking-[0.18em] text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Read studio story
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-border px-5 py-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Contact &amp; Grievance
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
