"use client";

import type { Product, ProductVariant } from "@/types/store";

interface GarmentPreviewProps {
  product: Product;
  variant?: ProductVariant;
  side?: "front" | "back" | "side";
  className?: string;
}

/**
 * Displays uploaded product photography when present, or a truthful minimal
 * silhouette/swatch card (never mislabeling jeans/trousers as a tee).
 */
export function GarmentPreview({
  product,
  variant,
  side = "front",
  className = "",
}: GarmentPreviewProps) {
  const activeVariant = variant ?? product.variants[0];
  const colorHex = activeVariant?.colorHex ?? "#9A9A9A";

  const resolvedPhoto =
    side === "back"
      ? activeVariant?.imageBack || activeVariant?.imageFront
      : side === "side"
        ? activeVariant?.imageSide || activeVariant?.imageFront
        : activeVariant?.imageFront;

  if (resolvedPhoto) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-b from-muted/25 via-background/40 to-muted/45 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedPhoto}
          alt={`${product.name} (${side})`}
          decoding="async"
          className="h-full w-full object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.18)] transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const isBottom = product.category === "jeans" || (product.category === "denims" && !product.railKind);

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${className}`}
    >
      {isBottom ? (
        <svg
          viewBox="0 0 200 260"
          aria-hidden="true"
          className="h-4/5 w-4/5 drop-shadow-sm"
        >
          {/* Tailored/baggy trouser silhouette (distinct from tops) */}
          <path
            d="M54,28 L146,28 L156,232 L112,232 L100,108 L88,232 L44,232 Z"
            fill={colorHex}
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="56" y1="42" x2="144" y2="42" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
          <line x1="100" y1="28" x2="100" y2="74" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 200 250"
          aria-hidden="true"
          className="h-4/5 w-4/5 drop-shadow-sm"
        >
          <path
            d="M72,30 C84,40 116,40 128,30 L166,48 L180,96 L152,106 L148,88 L148,218 L52,218 L52,88 L48,106 L20,96 L34,48 Z"
            fill={colorHex}
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {product.railKind === "shirt" || product.railKind === "jacket" || product.railKind === "coat" ? (
            <line x1="100" y1="40" x2="100" y2="218" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
          ) : null}
        </svg>
      )}
      <span className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {side} preview · no photo uploaded
      </span>
    </div>
  );
}

