import { z } from "zod";
import type { Product } from "@/types/store";

export type CatalogueSort = "featured" | "trending" | "popular" | "price-asc" | "price-desc" | "newest";

export interface CatalogueQueryState {
  q: string;
  category: string;
  fit: string;
  size: string;
  tag: string;
  origin: string;
  inStockOnly: boolean;
  sort: CatalogueSort;
  page: number;
  pageSize: number;
}

const VALID_CATEGORIES = new Set(["shirts", "t-shirts", "denims", "jeans", "knitwear", "outerwear"]);
const VALID_FITS = new Set(["regular", "relaxed", "boxy", "oversized", "baggy", "straight", "wide-leg"]);
const VALID_TAGS = new Set(["trending", "popular", "gen-z", "new"]);
const VALID_SORTS = new Set<CatalogueSort>(["featured", "trending", "popular", "price-asc", "price-desc", "newest"]);

const RawQuerySchema = z.object({
  q: z.string().max(120).optional(),
  category: z.string().max(40).optional(),
  fit: z.string().max(40).optional(),
  size: z.string().max(10).optional(),
  tag: z.string().max(30).optional(),
  origin: z.string().max(60).optional(),
  inStockOnly: z.union([z.boolean(), z.string()]).optional(),
  sort: z.string().max(30).optional(),
  page: z.coerce.number().int().finite().optional(),
  pageSize: z.coerce.number().int().finite().optional(),
});

export function parseCatalogueQuery(raw: Record<string, unknown>): CatalogueQueryState {
  const parsed = RawQuerySchema.safeParse(raw);
  const data = parsed.success ? parsed.data : {};

  const category = data.category && VALID_CATEGORIES.has(data.category.toLowerCase())
    ? data.category.toLowerCase()
    : "";
  const fit = data.fit && VALID_FITS.has(data.fit.toLowerCase()) ? data.fit.toLowerCase() : "";
  const tag = data.tag && VALID_TAGS.has(data.tag.toLowerCase()) ? data.tag.toLowerCase() : "";
  const sort = data.sort && VALID_SORTS.has(data.sort as CatalogueSort)
    ? (data.sort as CatalogueSort)
    : "featured";

  const pageSize = Math.max(4, Math.min(24, data.pageSize ?? 8));
  const page = Math.max(1, data.page ?? 1);

  return {
    q: (data.q ?? "").trim(),
    category,
    fit,
    size: (data.size ?? "").trim().toUpperCase(),
    tag,
    origin: (data.origin ?? "").trim(),
    inStockOnly: data.inStockOnly === true || data.inStockOnly === "true" || data.inStockOnly === "1",
    sort,
    page,
    pageSize,
  };
}

export function getMinPricePaise(product: Product): number {
  if (product.variants.length === 0) return 0;
  return Math.min(...product.variants.map((v) => v.pricePaise));
}

export function getTotalAvailableStock(product: Product): number {
  return product.variants.reduce((sum, v) => sum + Math.max(0, v.stock - v.reservedStock), 0);
}

export function getAvailableOrigins(products: Product[]): string[] {
  return [...new Set(products.map((p) => p.countryOfOrigin))].sort((a, b) => a.localeCompare(b));
}

export function filterAndSortProducts(products: Product[], query: CatalogueQueryState): Product[] {
  const filtered = products.filter((p) => {
    if (p.status !== "published") return false;
    if (query.category && p.category !== query.category) return false;
    if (query.fit && p.fit !== query.fit) return false;
    if (query.tag && !p.tags.includes(query.tag as Product["tags"][number])) return false;
    if (query.origin && p.countryOfOrigin.toLowerCase() !== query.origin.toLowerCase()) return false;
    if (query.size) {
      const hasSize = p.variants.some((v) => v.size === query.size && v.stock - v.reservedStock > 0);
      if (!hasSize) return false;
    }
    if (query.inStockOnly && getTotalAvailableStock(p) <= 0) return false;
    if (query.q) {
      const needle = query.q.toLowerCase();
      const hay = `${p.name} ${p.description} ${p.category} ${p.fit} ${p.material} ${p.countryOfOrigin} ${p.tags.join(" ")}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (query.sort) {
      case "price-asc":
        return getMinPricePaise(a) - getMinPricePaise(b);
      case "price-desc":
        return getMinPricePaise(b) - getMinPricePaise(a);
      case "trending":
        return Number(b.tags.includes("trending")) - Number(a.tags.includes("trending"));
      case "popular":
        return Number(b.tags.includes("popular")) - Number(a.tags.includes("popular"));
      case "newest":
        return Date.parse(b.createdAtUtc) - Date.parse(a.createdAtUtc);
      case "featured":
      default:
        return Number(b.featuredOnRail) - Number(a.featuredOnRail);
    }
  });

  return sorted;
}

export function paginateProducts(
  items: Product[],
  requestedPage: number,
  pageSize: number,
): { items: Product[]; page: number; totalPages: number; totalCount: number } {
  const safeSize = Math.max(1, pageSize);
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
  const page = Math.max(1, Math.min(requestedPage, totalPages));
  const start = (page - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page,
    totalPages,
    totalCount,
  };
}

