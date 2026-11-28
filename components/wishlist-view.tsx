"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Heart, ShoppingBag, Trash2 } from "lucide-react";
import { GarmentPreview } from "@/components/garment-preview";
import { useStore } from "@/components/store-context";
import { mockProductRepo } from "@/lib/data/mock-repos";
import { formatMinorCurrency } from "@/lib/money";
import type { Product } from "@/types/store";

export function WishlistView() {
  const { wishlist, toggleWishlist, addToCart, products: storeProducts, supabaseLive } = useStore();
  const [mockProducts, setMockProducts] = React.useState<Product[]>([]);
  const [loading, setLoading] = React.useState(!supabaseLive);
  const products = supabaseLive ? storeProducts : mockProducts;

  React.useEffect(() => {
    if (supabaseLive) return;
    let active = true;
    void mockProductRepo.list().then((all) => {
      if (!active) return;
      setMockProducts(all);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [supabaseLive]);

  const savedItems = React.useMemo(
    () =>
      wishlist
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [wishlist, products],
  );

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Saved Pieces
        </p>
        <h1 className="text-3xl font-medium tracking-tight">Wishlist</h1>
      </header>

      {loading ? (
        <p className="mt-12 text-center text-sm text-muted-foreground">Loading wishlist...</p>
      ) : savedItems.length === 0 ? (
        <div className="mx-auto mt-12 flex max-w-md flex-col items-center gap-4 rounded-3xl border border-border bg-card p-10 text-center">
          <Heart className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-base font-medium">Your wishlist is empty.</p>
          <p className="text-sm text-muted-foreground">
            Save shirts, tees, denims, jeans, or baggy fits while browsing to compare them later.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background"
          >
            Browse apparel
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {savedItems.map((product) => {
            const firstAvailable =
              product.variants.find((v) => v.stock - v.reservedStock > 0) ?? product.variants[0];
            const inStock = Boolean(
              firstAvailable && firstAvailable.stock - firstAvailable.reservedStock > 0,
            );
            return (
              <article
                key={product.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-4"
              >
                <Link href={`/product/${product.slug}`} className="block aspect-[4/5] rounded-xl border border-border/70 bg-background">
                  <GarmentPreview product={product} className="size-full p-4" />
                </Link>
                <div className="mt-3">
                  <h2 className="font-medium text-foreground">{product.name}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {firstAvailable ? formatMinorCurrency(firstAvailable.pricePaise, "INR") : "Unavailable"}
                  </p>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={!inStock || !firstAvailable}
                    onClick={() => {
                      if (!firstAvailable) return;
                      addToCart(product.id, firstAvailable.id, 1);
                      toggleWishlist(product.id);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background disabled:opacity-40"
                  >
                    <ShoppingBag className="size-3.5" aria-hidden="true" />
                    {inStock ? `Move (${firstAvailable?.size}) to Bag` : "Out of Stock"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${product.name} from wishlist`}
                    onClick={() => toggleWishlist(product.id)}
                    className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:text-foreground"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

