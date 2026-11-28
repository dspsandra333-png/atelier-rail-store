import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/shop", "/product/", "/about", "/size-guide", "/contact", "/grievance"],
        disallow: ["/admin", "/cart", "/checkout", "/signin", "/account"],
      },
    ],
    sitemap: "/sitemap.xml",
  };
}

