import type { RailGarment } from "@/components/ui/product-rail-gallery";
import { formatInrFromPaise } from "@/lib/site-config";

export type HomeCollectionTab =
  | "all"
  | "trending"
  | "popular"
  | "gen-z"
  | "shirts-tees"
  | "denims-jeans"
  | "baggy";

export interface HomeFeaturedItem {
  id: string;
  slug: string;
  name: string;
  categoryLabel: string;
  fitLabel: string;
  pricePaise: number;
  description: string;
  fabricNote: string;
  collections: Exclude<HomeCollectionTab, "all">[];
  /** Built-in drawing kind when showing on the rail without uploaded photos. */
  railKind?: RailGarment["kind"];
  colorHex: string;
  trimHex?: string;
  details: string[];
}

export interface CategoryTile {
  slug: string;
  title: string;
  subtitle: string;
  badge: string;
  href: string;
}

export const HOME_COLLECTION_TABS: { id: HomeCollectionTab; label: string }[] = [
  { id: "all", label: "All Edits" },
  { id: "trending", label: "Trending" },
  { id: "popular", label: "Popular" },
  { id: "gen-z", label: "Gen-Z" },
  { id: "shirts-tees", label: "Shirts & Tees" },
  { id: "denims-jeans", label: "Denims & Jeans" },
  { id: "baggy", label: "Baggy Fits" },
];

/**
 * Placeholder DEMO MODE items for Step 2.
 * Notice: NO shoes, NO $ prices, NO mirror demo brands, and NO trousers mislabeled
 * with a shirt SVG on the rail. Bottoms (Denims/Jeans/Baggy trousers) appear in
 * the editorial collection grid below until real owner photos are uploaded.
 */
export const HOME_RAIL_PREVIEW_ITEMS: HomeFeaturedItem[] = [
  {
    id: "demo-boxy-tee-bone",
    slug: "boxy-heavyweight-tee-bone",
    name: "Boxy Heavyweight Tee · Bone",
    categoryLabel: "T-Shirts",
    fitLabel: "Baggy Fit",
    pricePaise: 129900,
    description: "260 gsm combed Indian cotton with dropped shoulders and a relaxed drape.",
    fabricNote: "260 gsm cotton · Made in India",
    collections: ["trending", "popular", "gen-z", "shirts-tees", "baggy"],
    railKind: "tee",
    colorHex: "#ECE7DD",
    trimHex: "#DDD5C7",
    details: ["260 gsm cotton", "Dropped shoulder", "Baggy drape"],
  },
  {
    id: "demo-oxford-sky",
    slug: "relaxed-oxford-shirt-sky",
    name: "Relaxed Oxford Shirt · Sky",
    categoryLabel: "Shirts",
    fitLabel: "Relaxed",
    pricePaise: 219900,
    description: "Breathable brushed oxford weave cut slightly wide for humid Indian summers.",
    fabricNote: "100% cotton oxford · Made in India",
    collections: ["popular", "shirts-tees"],
    railKind: "shirt",
    colorHex: "#A6CBE0",
    trimHex: "#87B1C9",
    details: ["Oxford weave", "Button-down collar", "Relaxed cut"],
  },
  {
    id: "demo-denim-overshirt",
    slug: "selvedge-denim-overshirt-indigo",
    name: "Raw Indigo Denim Overshirt",
    categoryLabel: "Denims",
    fitLabel: "Boxy",
    pricePaise: 329900,
    description: "Mid-weight indigo denim work jacket built for layering over heavyweight tees.",
    fabricNote: "12 oz cotton denim · Made in India",
    collections: ["trending", "gen-z", "denims-jeans"],
    railKind: "jacket",
    colorHex: "#30445C",
    trimHex: "#202E40",
    details: ["12 oz denim", "Utility pockets", "Layering fit"],
  },
  {
    id: "demo-charcoal-tee",
    slug: "everyday-heavy-tee-charcoal",
    name: "Everyday Heavy Tee · Charcoal",
    categoryLabel: "T-Shirts",
    fitLabel: "Regular",
    pricePaise: 119900,
    description: "Enzyme-washed charcoal jersey with a thick ribbed collar that holds its shape.",
    fabricNote: "240 gsm jersey · Made in India",
    collections: ["popular", "shirts-tees"],
    railKind: "tee",
    colorHex: "#25272A",
    trimHex: "#18191B",
    details: ["240 gsm", "Enzyme washed", "Ribbed neck"],
  },
  {
    id: "demo-baggy-hoodie",
    slug: "fleece-box-hoodie-ash",
    name: "Boxy Fleece Hoodie · Ash",
    categoryLabel: "Gen-Z",
    fitLabel: "Baggy Fit",
    pricePaise: 269900,
    description: "420 gsm French terry hoodie with double-lined hood and cropped boxy hem.",
    fabricNote: "420 gsm terry · Made in India",
    collections: ["trending", "gen-z", "baggy"],
    railKind: "hoodie",
    colorHex: "#9DA2A8",
    trimHex: "#80858C",
    details: ["420 gsm terry", "Boxy cropped", "Double hood"],
  },
  {
    id: "demo-linen-shirt-sand",
    slug: "washed-linen-shirt-sand",
    name: "Washed Linen Shirt · Sand",
    categoryLabel: "Shirts",
    fitLabel: "Relaxed",
    pricePaise: 249900,
    description: "Airy cotton-linen blend shirt tailored for effortless day-to-evening wear.",
    fabricNote: "Linen-cotton · Made in India",
    collections: ["popular", "shirts-tees"],
    railKind: "shirt",
    colorHex: "#D6CBB8",
    trimHex: "#BFB29B",
    details: ["Linen-cotton", "Mother-of-pearl buttons", "Breathable"],
  },
  {
    id: "demo-olive-knit",
    slug: "waffle-knit-crew-olive",
    name: "Waffle Knit Crew · Olive",
    categoryLabel: "Popular",
    fitLabel: "Relaxed",
    pricePaise: 239900,
    description: "Textured olive knit pullover with articulated sleeves and ribbed cuffs.",
    fabricNote: "Combed cotton knit · Made in India",
    collections: ["popular", "gen-z"],
    railKind: "knit",
    colorHex: "#6A754E",
    trimHex: "#555E3D",
    details: ["Waffle texture", "Soft cotton", "Ribbed trim"],
  },
  {
    id: "demo-terracotta-tee",
    slug: "garment-dyed-tee-terracotta",
    name: "Garment-Dyed Tee · Clay",
    categoryLabel: "T-Shirts",
    fitLabel: "Oversized",
    pricePaise: 139900,
    description: "Sun-faded clay tone tee with generous sleeve drop for Gen-Z street layering.",
    fabricNote: "250 gsm organic cotton · Made in India",
    collections: ["trending", "gen-z", "shirts-tees", "baggy"],
    railKind: "tee",
    colorHex: "#AE5B44",
    trimHex: "#8E4734",
    details: ["Garment dyed", "Oversized", "250 gsm"],
  },
  {
    id: "demo-washed-denim-jacket",
    slug: "stone-washed-denim-trucker",
    name: "Stone-Washed Denim Jacket",
    categoryLabel: "Denims",
    fitLabel: "Boxy",
    pricePaise: 369900,
    description: "Vintage stone-washed denim jacket with contrast topstitching and matte hardware.",
    fabricNote: "13 oz cotton denim · Made in India",
    collections: ["trending", "popular", "denims-jeans"],
    railKind: "jacket",
    colorHex: "#627A94",
    trimHex: "#495E75",
    details: ["13 oz denim", "Stone washed", "Boxy cut"],
  },
  {
    id: "demo-trench-oat",
    slug: "lightweight-duster-coat-oat",
    name: "Tailored Duster Coat · Oat",
    categoryLabel: "Outerwear",
    fitLabel: "Longline",
    pricePaise: 449900,
    description: "Unlined cotton-twill coat crafted to layer cleanly over baggy denim and tees.",
    fabricNote: "Cotton twill · Made in India",
    collections: ["trending", "gen-z"],
    railKind: "coat",
    colorHex: "#C7BCA8",
    trimHex: "#A89C87",
    details: ["Cotton twill", "Unlined drape", "Horn buttons"],
  },
];

/**
 * Additional catalogue items shown in the Home editorial collections grid,
 * including Denims, Jeans, and Baggy trousers (which await owner photos before appearing on the rail).
 */
export const HOME_BOTTOMS_AND_EDITS: HomeFeaturedItem[] = [
  {
    id: "demo-baggy-jeans-indigo",
    slug: "wide-baggy-jeans-raw-indigo",
    name: "Wide Baggy Jeans · Raw Indigo",
    categoryLabel: "Jeans",
    fitLabel: "Baggy Fit",
    pricePaise: 279900,
    description: "High-stack wide-leg baggy denim cut for an effortless Gen-Z street silhouette.",
    fabricNote: "13.5 oz non-stretch denim · Photo slot ready in /admin",
    collections: ["trending", "gen-z", "denims-jeans", "baggy"],
    colorHex: "#27374D",
    details: ["13.5 oz denim", "Wide leg", "Baggy stack"],
  },
  {
    id: "demo-carpenter-denim-ecru",
    slug: "baggy-carpenter-denim-ecru",
    name: "Baggy Carpenter Jeans · Ecru",
    categoryLabel: "Denims",
    fitLabel: "Baggy Fit",
    pricePaise: 299900,
    description: "Double-knee carpenter denim in undyed natural ecru with utility loop.",
    fabricNote: "12.5 oz bull denim · Photo slot ready in /admin",
    collections: ["trending", "popular", "gen-z", "denims-jeans", "baggy"],
    colorHex: "#E6DFD1",
    details: ["Undyed ecru", "Utility loop", "Relaxed baggy"],
  },
  {
    id: "demo-straight-jeans-washed",
    slug: "everyday-straight-jeans-washed",
    name: "Everyday Straight Jeans · Vintage Wash",
    categoryLabel: "Jeans",
    fitLabel: "Straight",
    pricePaise: 249900,
    description: "Classic five-pocket straight denim washed for day-one softness.",
    fabricNote: "12 oz cotton denim · Photo slot ready in /admin",
    collections: ["popular", "denims-jeans"],
    colorHex: "#5B748F",
    details: ["Straight leg", "Five pocket", "Vintage wash"],
  },
  {
    id: "demo-parachute-baggy-cargo",
    slug: "baggy-pleated-trouser-slate",
    name: "Baggy Pleated Trouser · Slate",
    categoryLabel: "Baggy Fits",
    fitLabel: "Baggy Fit",
    pricePaise: 259900,
    description: "Double-pleated wide trouser in crisp cotton twill with adjustable waist tabs.",
    fabricNote: "280 gsm twill · Photo slot ready in /admin",
    collections: ["trending", "gen-z", "baggy"],
    colorHex: "#484D52",
    details: ["Double pleat", "Wide drape", "Waist tabs"],
  },
];

export const HOME_CATEGORY_TILES: CategoryTile[] = [
  {
    slug: "shirts",
    title: "Shirts",
    subtitle: "Relaxed oxfords, washed linens & boxy overshirts",
    badge: "Everyday & Tailored",
    href: "/shop?category=shirts",
  },
  {
    slug: "t-shirts",
    title: "T-Shirts",
    subtitle: "240–260 gsm heavyweight, boxy & garment-dyed tees",
    badge: "Core Staples",
    href: "/shop?category=t-shirts",
  },
  {
    slug: "denims",
    title: "Denims",
    subtitle: "Raw indigo jackets, carpenter cuts & stone-washed sets",
    badge: "12–13.5 oz",
    href: "/shop?category=denims",
  },
  {
    slug: "jeans",
    title: "Jeans",
    subtitle: "Straight, wide-leg & high-stack everyday jeans",
    badge: "All Fits",
    href: "/shop?category=jeans",
  },
  {
    slug: "baggy",
    title: "Baggy Fits",
    subtitle: "Dropped shoulders, wide legs & oversized silhouettes",
    badge: "Gen-Z Favourite",
    href: "/shop?fit=baggy",
  },
  {
    slug: "trending",
    title: "Trending & Popular",
    subtitle: "Most tried-on pieces & seasonal studio picks",
    badge: "Updated Weekly",
    href: "/shop?sort=trending",
  },
];

export function toRailGarments(items: HomeFeaturedItem[]): RailGarment[] {
  return items
    .filter((item) => item.railKind !== undefined)
    .map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      kind: item.railKind,
      color: item.colorHex,
      trim: item.trimHex,
      tag: formatInrFromPaise(item.pricePaise),
      details: item.details,
    }));
}

export function filterHomeCollection(
  items: HomeFeaturedItem[],
  tab: HomeCollectionTab,
): HomeFeaturedItem[] {
  if (tab === "all") return items;
  return items.filter((item) => item.collections.includes(tab));
}

