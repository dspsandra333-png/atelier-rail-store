export interface NavLink {
  label: string;
  href: string;
}

export interface SiteConfig {
  isDemoMode: boolean;
  storeName: string;
  tagline: string;
  legalEntityName: string;
  registeredAddress: string;
  supportEmail: string;
  supportHours: string;
  grievanceOfficerName: string;
  grievanceEmail: string;
  copyrightYear: number;
  currencyCode: "INR";
  currencySymbol: "₹";
}

/**
 * Central placeholder store settings while in DEMO MODE.
 * Once the owner panel (/admin) and database are wired, these come from ShopSettings.
 */
export const SITE_CONFIG: SiteConfig = {
  isDemoMode: true,
  storeName: "ATELIER RAIL",
  tagline: "Calm essentials — shirts, tees, denims, jeans & baggy silhouettes.",
  legalEntityName: "Demo Fashion Studio Pvt. Ltd. (Placeholder)",
  registeredAddress: "Shop Details Set by Owner in Admin (India)",
  supportEmail: "care@example-store.demo",
  supportHours: "Mon–Sat, 10:00–18:00 IST",
  grievanceOfficerName: "Owner / Designated Officer (Demo)",
  grievanceEmail: "grievance@example-store.demo",
  copyrightYear: 2026,
  currencyCode: "INR",
  currencySymbol: "₹",
};

export const HEADER_NAV_LINKS: NavLink[] = [
  { label: "Shop All", href: "/shop" },
  { label: "Trending", href: "/#collections" },
  { label: "Gen-Z", href: "/#collections" },
  { label: "Denims & Baggy", href: "/#collections" },
  { label: "Special", href: "/#special" },
  { label: "About", href: "/#about" },
];

export const FOOTER_SHOP_LINKS: NavLink[] = [
  { label: "All Apparel", href: "/shop" },
  { label: "Shirts", href: "/shop?category=shirts" },
  { label: "T-Shirts", href: "/shop?category=t-shirts" },
  { label: "Denims", href: "/shop?category=denims" },
  { label: "Jeans", href: "/shop?category=jeans" },
  { label: "Baggy Fits", href: "/shop?fit=baggy" },
  { label: "Gen-Z Edit", href: "/shop?tag=gen-z" },
  { label: "Trending & Popular", href: "/shop?sort=trending" },
];

export const FOOTER_SUPPORT_LINKS: NavLink[] = [
  { label: "About Us", href: "/about" },
  { label: "What Makes Us Special", href: "/#special" },
  { label: "Size Guide", href: "/size-guide" },
  { label: "Contact Us", href: "/contact" },
  { label: "Grievance Redressal", href: "/grievance" },
  { label: "Order Tracking", href: "/account/orders" },
];

export const FOOTER_LEGAL_LINKS: NavLink[] = [
  { label: "Shipping Policy", href: "/shipping" },
  { label: "Returns & Refunds", href: "/returns" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Service", href: "/terms" },
  { label: "Sign In / Register", href: "/signin" },
  { label: "Owner Portal", href: "/admin" },
];

/**
 * Formats integer minor units (paise) into INR display text without floats.
 */
export function formatInrFromPaise(amountPaise: number): string {
  const safePaise = Math.max(0, Math.round(amountPaise));
  const rupees = Math.floor(safePaise / 100);
  const paise = safePaise % 100;
  const formattedRupees = rupees.toLocaleString("en-IN");
  return paise === 0
    ? `₹${formattedRupees}`
    : `₹${formattedRupees}.${String(paise).padStart(2, "0")}`;
}

