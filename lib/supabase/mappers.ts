import type {
  ApparelCategory,
  FitType,
  GarmentSize,
  Product,
  ProductStatus,
  ProductTag,
  ProductVariant,
} from "@/types/store";
import type { GarmentKind } from "@/components/ui/product-rail-gallery";

export interface DbProductRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  fit: string;
  tags: string[];
  rail_kind: string | null;
  featured_on_rail: boolean;
  material: string;
  fabric_weight: string;
  country_of_origin: string;
  importer_name: string | null;
  care_instructions: string;
  hsn_code: string;
  gst_rate_percent: number;
  return_window_days: number;
  warranty_note: string;
  delivery_estimate: string;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
  product_variants?: DbVariantRow[];
}

export interface DbVariantRow {
  id: string;
  product_id: string;
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock: number;
  reserved_stock: number;
  price_paise: number;
  mrp_paise: number;
  image_front: string | null;
  image_back: string | null;
  image_side: string | null;
}

export function mapDbProductToDomain(row: DbProductRow): Product {
  const variants: ProductVariant[] = (row.product_variants ?? []).map((v) => ({
    id: v.id,
    sku: v.sku,
    size: v.size as GarmentSize,
    colorName: v.color_name,
    colorHex: v.color_hex,
    stock: v.stock,
    reservedStock: v.reserved_stock,
    pricePaise: v.price_paise,
    mrpPaise: v.mrp_paise,
    imageFront: v.image_front ?? undefined,
    imageBack: v.image_back ?? undefined,
    imageSide: v.image_side ?? undefined,
  }));

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category as ApparelCategory,
    fit: row.fit as FitType,
    tags: (row.tags ?? []) as ProductTag[],
    railKind: (row.rail_kind as GarmentKind | null) ?? undefined,
    featuredOnRail: row.featured_on_rail,
    material: row.material,
    fabricWeight: row.fabric_weight,
    countryOfOrigin: row.country_of_origin,
    importerName: row.importer_name ?? undefined,
    careInstructions: row.care_instructions,
    hsnCode: row.hsn_code,
    gstRatePercent: row.gst_rate_percent,
    returnWindowDays: row.return_window_days,
    warrantyNote: row.warranty_note,
    deliveryEstimate: row.delivery_estimate,
    status: row.status as ProductStatus,
    version: row.version,
    createdAtUtc: row.created_at,
    updatedAtUtc: row.updated_at,
    variants,
  };
}

export function mapDomainProductToDb(product: Product) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    category: product.category,
    fit: product.fit,
    tags: product.tags,
    rail_kind: product.railKind ?? null,
    featured_on_rail: product.featuredOnRail,
    material: product.material,
    fabric_weight: product.fabricWeight,
    country_of_origin: product.countryOfOrigin,
    importer_name: product.importerName ?? null,
    care_instructions: product.careInstructions,
    hsn_code: product.hsnCode,
    gst_rate_percent: product.gstRatePercent,
    return_window_days: product.returnWindowDays,
    warranty_note: product.warrantyNote,
    delivery_estimate: product.deliveryEstimate,
    status: product.status,
    version: product.version,
    updated_at: new Date().toISOString(),
  };
}

export function mapDomainVariantToDb(productId: string, variant: ProductVariant): DbVariantRow {
  return {
    id: variant.id,
    product_id: productId,
    sku: variant.sku.trim().toUpperCase(),
    size: variant.size,
    color_name: variant.colorName,
    color_hex: variant.colorHex,
    stock: variant.stock,
    reserved_stock: variant.reservedStock,
    price_paise: variant.pricePaise,
    mrp_paise: variant.mrpPaise,
    image_front: variant.imageFront ?? null,
    image_back: variant.imageBack ?? null,
    image_side: variant.imageSide ?? null,
  };
}

