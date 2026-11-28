"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Check,
  Heart,
  Ruler,
  ShoppingBag,
  Star,
} from "lucide-react";
import { GarmentPreview } from "@/components/garment-preview";
import { useStore } from "@/components/store-context";
import { mockExtrasRepo, mockProductRepo } from "@/lib/data/mock-repos";
import { extractInclusiveGstPaise, formatMinorCurrency } from "@/lib/money";
import { SITE_CONFIG } from "@/lib/site-config";
import type { Product, Review, ShopSettings } from "@/types/store";

export function ProductDetailView({ slug }: { slug: string }) {
  const {
    addToCart,
    isWishlisted,
    toggleWishlist,
    user,
    storeReady,
    supabaseLive,
    products: liveProducts,
    settings: liveSettings,
  } = useStore();

  const [product, setProduct] = React.useState<Product | null>(null);
  const [settings, setSettings] = React.useState<ShopSettings | null>(null);
  const [reviews, setReviews] = React.useState<Review[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedVariantId, setSelectedVariantId] = React.useState<string>("");
  const [activeSide, setActiveSide] = React.useState<"front" | "back" | "side">("front");
  const [quantity, setQuantity] = React.useState(1);
  const [addedFeedback, setAddedFeedback] = React.useState(false);

  // Review form state
  const [reviewRating, setReviewRating] = React.useState<1 | 2 | 3 | 4 | 5>(5);
  const [reviewTitle, setReviewTitle] = React.useState("");
  const [reviewBody, setReviewBody] = React.useState("");
  const [reviewMessage, setReviewMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!storeReady) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (supabaseLive) {
          const matched = liveProducts.find((p) => p.slug === slug && p.status !== "archived") ?? null;
          setProduct(matched);
          setSettings(liveSettings);
          if (matched) {
            const firstInStock =
              matched.variants.find((v) => v.stock - v.reservedStock > 0) ?? matched.variants[0];
            setSelectedVariantId(firstInStock?.id ?? "");
            const revRes = await fetch(
              `/api/extras?kind=reviews&productId=${encodeURIComponent(matched.id)}`,
              { cache: "no-store" },
            );
            const revJson = (await revRes.json()) as { reviews?: Review[] };
            if (active) setReviews(revJson.reviews ?? []);
          }
          if (active) setLoading(false);
          return;
        }

        const [prod, shopSettings] = await Promise.all([
          mockProductRepo.getBySlug(slug),
          mockExtrasRepo.getSettings(),
        ]);
        if (!active) return;
        if (!prod || prod.status === "archived") {
          setProduct(null);
        } else {
          setProduct(prod);
          const firstInStock =
            prod.variants.find((v) => v.stock - v.reservedStock > 0) ?? prod.variants[0];
          setSelectedVariantId(firstInStock?.id ?? "");
          const revs = await mockExtrasRepo.listReviews(prod.id);
          if (active) setReviews(revs);
        }
        setSettings(shopSettings);
      } catch {
        if (active) setError("Could not load product details. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [liveProducts, liveSettings, slug, storeReady, supabaseLive]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2">
          <div className="aspect-[4/5] animate-pulse rounded-3xl border border-border bg-card/60 motion-reduce:animate-none" />
          <div className="space-y-4">
            <div className="h-4 w-32 animate-pulse rounded bg-card/60" />
            <div className="h-10 w-3/4 animate-pulse rounded bg-card/60" />
            <div className="h-24 w-full animate-pulse rounded bg-card/60" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm font-medium text-foreground">{error}</p>
        <Link
          href="/shop"
          className="mt-4 inline-flex rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background"
        >
          Back to catalogue
        </Link>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Unavailable
        </p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight">Product not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This piece may have been archived by the owner or moved.
        </p>
        <Link
          href="/shop"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-xs font-medium text-background"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Browse catalogue
        </Link>
      </div>
    );
  }

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const availableStock = activeVariant
    ? Math.max(0, activeVariant.stock - activeVariant.reservedStock)
    : 0;
  const wishlisted = isWishlisted(product.id);
  const inclusiveGst = activeVariant
    ? extractInclusiveGstPaise(activeVariant.pricePaise, product.gstRatePercent)
    : 0;
  const isTopTryOnSupported =
    product.category === "shirts" ||
    product.category === "t-shirts" ||
    product.category === "knitwear" ||
    product.category === "outerwear" ||
    Boolean(product.railKind);

  const handleAddToBag = () => {
    if (!activeVariant || availableStock <= 0) return;
    addToCart(product.id, activeVariant.id, Math.min(quantity, availableStock));
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 2200);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMessage(null);
    if (!user) {
      setReviewMessage("Sign in from a verified buyer account to submit a review.");
      return;
    }
    if (reviewTitle.trim().length < 3 || reviewBody.trim().length < 8) {
      setReviewMessage("Please enter a short headline and at least 8 characters.");
      return;
    }
    try {
      if (supabaseLive) {
        const res = await fetch("/api/extras", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "review",
            payload: {
              productId: product.id,
              rating: reviewRating,
              title: reviewTitle.trim(),
              body: reviewBody.trim(),
            },
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Could not submit review.");
        const submittedTitle = reviewTitle.trim();
        setReviewTitle("");
        setReviewBody("");
        setReviewMessage(
          `Thank you! Review "${submittedTitle}" submitted for owner moderation in /admin.`,
        );
        return;
      }

      const created = await mockExtrasRepo.addReview({
        id: `rev-${Date.now()}`,
        productId: product.id,
        userId: user.id,
        authorName: user.name,
        rating: reviewRating,
        title: reviewTitle.trim(),
        body: reviewBody.trim(),
        verifiedBuyer: true,
        status: "pending",
        createdAtUtc: new Date().toISOString(),
      });
      setReviewTitle("");
      setReviewBody("");
      setReviewMessage(
        `Thank you! Review "${created.title}" submitted for owner moderation in /admin.`,
      );
    } catch (err) {
      setReviewMessage(err instanceof Error ? err.message : "Could not submit review.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/shop"
        className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to catalogue
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Left: Visual gallery + Front/Back/Side underline tabs */}
        <div className="flex flex-col gap-4">
          <div className="relative aspect-[4/5] overflow-hidden rounded-3xl border border-border bg-card p-6">
            <GarmentPreview
              product={product}
              variant={activeVariant}
              side={activeSide}
              className="size-full"
            />
            {activeVariant && (
              <span className="absolute right-4 top-4 rounded-[4px] border border-foreground/10 bg-background px-3 py-1.5 text-sm font-semibold text-foreground shadow-sm">
                {formatMinorCurrency(activeVariant.pricePaise, "INR")}
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Garment angle"
            className="flex justify-center gap-8 border-b border-border/70 pb-1"
          >
            {(["front", "back", "side"] as const).map((side) => {
              const selected = activeSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveSide(side)}
                  className={`relative pb-2 text-xs font-medium uppercase tracking-[0.2em] outline-none transition-colors ${
                    selected ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {side}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-px origin-left bg-foreground transition-transform duration-300 ${
                      selected ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Variant selection, stock, actions, legal info */}
        <div className="flex flex-col gap-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-muted-foreground">
              {product.category} · {product.fit} fit
            </p>
            <h1 className="mt-2 text-balance text-3xl font-medium tracking-tight text-foreground">
              {product.name}
            </h1>
            {activeVariant && (
              <div className="mt-3 flex flex-wrap items-baseline gap-3">
                <span className="text-2xl font-medium text-foreground">
                  {formatMinorCurrency(activeVariant.pricePaise, "INR")}
                </span>
                {activeVariant.mrpPaise > activeVariant.pricePaise && (
                  <span className="text-sm text-muted-foreground line-through">
                    MRP {formatMinorCurrency(activeVariant.mrpPaise, "INR")}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  Inclusive of {product.gstRatePercent}% GST ({formatMinorCurrency(inclusiveGst, "INR")})
                </span>
              </div>
            )}
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          {/* Variant Selector */}
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Size &amp; Colour · {activeVariant?.colorName}
              </span>
              <Link
                href="/size-guide"
                className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                <Ruler className="size-3.5" aria-hidden="true" />
                Size guide
              </Link>
            </div>

            <div className="flex flex-wrap gap-2">
              {product.variants.map((variant) => {
                const stock = Math.max(0, variant.stock - variant.reservedStock);
                const selected = variant.id === activeVariant?.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setSelectedVariantId(variant.id);
                      setQuantity(1);
                    }}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      selected
                        ? "bg-foreground text-background"
                        : "border border-border bg-background text-foreground hover:bg-muted"
                    } ${stock === 0 ? "opacity-50" : ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-3 rounded-full border border-border"
                      style={{ backgroundColor: variant.colorHex }}
                    />
                    <span>{variant.size}</span>
                    {stock === 0 && <span className="text-[10px]">(Out)</span>}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-muted-foreground">
                SKU: <span className="font-mono text-foreground">{activeVariant?.sku}</span>
              </span>
              <span
                className={`font-medium ${
                  availableStock > 0 ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {availableStock > 0 ? `${availableStock} in stock` : "Currently out of stock"}
              </span>
            </div>
          </div>

          {/* Quantity + Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-full border border-border bg-card">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3.5 py-2.5 text-sm text-foreground hover:bg-muted rounded-l-full"
              >
                −
              </button>
              <span className="min-w-8 text-center text-sm font-medium" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, availableStock), q + 1))}
                className="px-3.5 py-2.5 text-sm text-foreground hover:bg-muted rounded-r-full"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={handleAddToBag}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {addedFeedback ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  <span>Added to Bag</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="size-4" aria-hidden="true" />
                  <span>{availableStock > 0 ? "Add to Bag" : "Out of Stock"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
              aria-pressed={wishlisted}
              onClick={() => toggleWishlist(product.id)}
              className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
            >
              <Heart className={`size-4 ${wishlisted ? "fill-foreground" : ""}`} aria-hidden="true" />
            </button>
          </div>

          {/* Virtual Try-On Trigger */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card/50 p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-foreground">
                Virtual Try-On {isTopTryOnSupported ? "· Tops Supported" : "· Tops First"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {isTopTryOnSupported
                  ? "Preview this garment via live camera or photo upload. Preview only; real fit and colour may differ."
                  : "Live camera & AI try-on currently support tops first; normal sizing guide applies for bottoms."}
              </p>
            </div>
            <Link
              href={`/try-on?product=${encodeURIComponent(product.slug)}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
            >
              <Camera className="size-3.5" aria-hidden="true" />
              Try On
            </Link>
          </div>

          {/* India Legal & Product Disclosure Table */}
          <div className="rounded-2xl border border-border bg-card p-5 text-xs">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">
              Product &amp; Compliance Details
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              <div>
                <dt className="text-muted-foreground">Material &amp; Weight</dt>
                <dd className="font-medium text-foreground">
                  {product.material} ({product.fabricWeight})
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Country of Origin</dt>
                <dd className="font-medium text-foreground">{product.countryOfOrigin}</dd>
              </div>
              {product.importerName && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Imported &amp; Marketed By</dt>
                  <dd className="font-medium text-foreground">{product.importerName}</dd>
                </div>
              )}
              <div>
                <dt className="text-muted-foreground">Seller</dt>
                <dd className="font-medium text-foreground">
                  {settings?.legalEntityName ?? SITE_CONFIG.legalEntityName}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">HSN / Tax</dt>
                <dd className="font-medium text-foreground">
                  HSN {product.hsnCode} · {product.gstRatePercent}% GST incl.
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Delivery</dt>
                <dd className="font-medium text-foreground">{product.deliveryEstimate}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Returns &amp; Warranty</dt>
                <dd className="font-medium text-foreground">
                  {product.returnWindowDays}-day return · {product.warrantyNote}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-foreground">Care</dt>
                <dd className="font-medium text-foreground">{product.careInstructions}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Verified Buyer Reviews */}
      <section aria-labelledby="reviews-heading" className="mt-16 border-t border-border pt-12">
        <div className="grid gap-10 lg:grid-cols-[1fr_1fr]">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-muted-foreground">
              Verified Reviews
            </p>
            <h2 id="reviews-heading" className="mt-2 text-2xl font-medium tracking-tight">
              Buyer Feedback ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                No approved reviews yet for this garment.
              </p>
            ) : (
              <ul className="mt-6 space-y-4">
                {reviews.map((rev) => (
                  <li key={rev.id} className="rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">{rev.authorName}</span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                        <Star className="size-3 fill-foreground text-foreground" aria-hidden="true" />
                        {rev.rating}/5 · Verified Buyer
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-foreground">{rev.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{rev.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6"
          >
            <h3 className="text-base font-medium tracking-tight">Write a verified review</h3>
            <p className="text-xs text-muted-foreground">
              Reviews are moderated by the owner before appearing publicly.
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Rating:</span>
              {([1, 2, 3, 4, 5] as const).map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`${star} stars`}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    reviewRating === star
                      ? "bg-foreground text-background"
                      : "border border-border bg-background text-muted-foreground"
                  }`}
                >
                  {star}★
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              maxLength={80}
              placeholder="Short summary (e.g. Great heavyweight cotton)"
              className="h-10 rounded-full border border-border bg-background px-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <textarea
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Share fit, fabric feel, and wash durability..."
              className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {reviewMessage && (
              <p className="text-xs text-foreground" aria-live="polite">
                {reviewMessage}
              </p>
            )}
            <button
              type="submit"
              className="self-start rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background hover:opacity-90"
            >
              Submit review
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

