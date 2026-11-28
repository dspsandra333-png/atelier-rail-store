import type { GarmentKind } from "@/components/ui/product-rail-gallery";

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

/**
 * Apparel-only categories. Footwear/shoes are strictly excluded.
 */
export type ApparelCategory =
  | "shirts"
  | "t-shirts"
  | "denims"
  | "jeans"
  | "knitwear"
  | "outerwear";

export type FitType =
  | "regular"
  | "relaxed"
  | "boxy"
  | "oversized"
  | "baggy"
  | "straight"
  | "wide-leg";

export type ProductTag = "trending" | "popular" | "gen-z" | "new";

export type ProductStatus = "draft" | "published" | "archived";

export type GarmentSize = "XS" | "S" | "M" | "L" | "XL" | "XXL" | "28" | "30" | "32" | "34" | "36";

export interface ProductVariant {
  id: string;
  sku: string;
  size: GarmentSize;
  colorName: string;
  colorHex: string;
  stock: number;
  reservedStock: number;
  pricePaise: number;
  mrpPaise: number;
  imageFront?: string;
  imageBack?: string;
  imageSide?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ApparelCategory;
  fit: FitType;
  tags: ProductTag[];
  /** Built-in rail illustration kind ONLY for tops/outerwear when no photo is uploaded. */
  railKind?: GarmentKind;
  featuredOnRail: boolean;
  material: string;
  fabricWeight: string;
  countryOfOrigin: string;
  importerName?: string;
  careInstructions: string;
  hsnCode: string;
  gstRatePercent: number;
  returnWindowDays: number;
  warrantyNote: string;
  deliveryEstimate: string;
  status: ProductStatus;
  version: number;
  createdAtUtc: string;
  updatedAtUtc: string;
  variants: ProductVariant[];
}

export type OrderState =
  | "created"
  | "payment_pending"
  | "paid"
  | "cod_confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "return_requested"
  | "returned"
  | "refunded";

export interface Address {
  id: string;
  fullName: string;
  phoneCountryCode: string;
  phoneNumber: string;
  line1: string;
  line2?: string;
  city: string;
  stateOrRegion: string;
  postalCode: string;
  countryCode: string;
  isDefault?: boolean;
}

export interface OrderItemSnapshot {
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  size: GarmentSize;
  colorName: string;
  unitPricePaise: number;
  mrpPaise: number;
  gstRatePercent: number;
  quantity: number;
  lineTotalPaise: number;
  taxPaise: number;
}

export type PaymentMethod = "razorpay_upi_card" | "cod" | "paypal";

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  state: OrderState;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  /** Currency charged to the buyer (INR for India; USD/EUR/GBP for PayPal). */
  chargedCurrency: CurrencyCode;
  /** Exchange rate locked at purchase: 1 unit of chargedCurrency in INR paise (100 for INR). */
  lockedRatePaisePerUnit: number;
  chargedTotalMinor: number;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  couponCode?: string;
  shippingAddressSnapshot: Address;
  itemsSnapshot: OrderItemSnapshot[];
  trackingCarrier?: string;
  trackingNumber?: string;
  invoiceNumber: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  stateHistory: { state: OrderState; atUtc: string; note?: string }[];
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
  addedAtUtc: string;
}

export interface Coupon {
  code: string;
  description: string;
  discountType: "percent" | "flat_paise";
  value: number;
  minSubtotalPaise: number;
  maxDiscountPaise?: number;
  expiresAtUtc: string;
  active: boolean;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  body: string;
  verifiedBuyer: boolean;
  status: "pending" | "approved" | "rejected";
  createdAtUtc: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  type: "return" | "exchange";
  reason: string;
  requestedSize?: GarmentSize;
  status: "requested" | "approved" | "received" | "refunded" | "rejected";
  createdAtUtc: string;
}

export interface GrievanceTicket {
  id: string;
  ticketNumber: string;
  name: string;
  email: string;
  orderNumber?: string;
  subject: string;
  details: string;
  status: "acknowledged" | "in_review" | "resolved";
  acknowledgedAtUtc: string;
  resolutionDueUtc: string;
  createdAtUtc: string;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: "buyer" | "owner";
  emailVerified: boolean;
  mfaEnabled: boolean;
  consentMarketing: boolean;
  consentTryOn: boolean;
  addresses: Address[];
  createdAtUtc: string;
}

export interface ShopSettings {
  storeName: string;
  tagline: string;
  legalEntityName: string;
  registeredAddress: string;
  gstNumber: string;
  supportEmail: string;
  supportHours: string;
  grievanceOfficerName: string;
  grievanceEmail: string;
  codEnabled: boolean;
  codMaxOrderPaise: number;
  codBlockedPrefixes: string[];
  domesticShippingPaise: number;
  freeShippingThresholdPaise: number;
  internationalShippingPaise: number;
  allowedCountries: string[];
  paypalCurrencies: Exclude<CurrencyCode, "INR">[];
  /** Minor units of INR per 1 unit of foreign currency (e.g. USD = 8500 -> ₹85.00). */
  fxRatesInrPaise: Record<Exclude<CurrencyCode, "INR">, number>;
  updatedAtUtc: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetId?: string;
  summary: string;
  atUtc: string;
}

