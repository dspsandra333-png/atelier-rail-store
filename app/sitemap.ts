import type { MetadataRoute } from "next";
import { INITIAL_PRODUCTS } from "@/lib/data/mock-store";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths = [
    "",
    "/shop",
    "/about",
    "/size-guide",
    "/contact",
    "/grievance",
    "/shipping",
    "/returns",
    "/privacy",
    "/terms",
  ];

  const productPaths = INITIAL_PRODUCTS.filter((p) => p.status === "published").map(
    (p) => `/product/${p.slug}`,
  );

  return [...staticPaths, ...productPaths].map((route) => ({
    url: `https://example-store.demo${route}`,
    lastModified: new Date("2026-11-27T00:00:00.000Z"),
  }));
}

