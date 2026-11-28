import type {
  ImageStore,
  ImageValidationResult,
  OrderRepo,
  PaymentIntentResult,
  PaymentProvider,
  ProductQuery,
  ProductRepo,
  StoreExtrasRepo,
  UserRepo,
} from "@/lib/data/interfaces";
import {
  DEFAULT_SHOP_SETTINGS,
  INITIAL_AUDIT_LOGS,
  INITIAL_COUPONS,
  INITIAL_DEMO_USER,
  INITIAL_GRIEVANCES,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_RETURNS,
  INITIAL_REVIEWS,
} from "@/lib/data/mock-store";
import { processGarmentPhoto } from "@/lib/garment-cutout";
import { assertOrderTransition } from "@/lib/order-state";
import type {
  AuditLogEntry,
  Coupon,
  GrievanceTicket,
  Order,
  OrderState,
  Product,
  ProductStatus,
  ReturnRequest,
  Review,
  ShopSettings,
  UserAccount,
} from "@/types/store";

const STORAGE_KEYS = {
  products: "atelier_demo_products_v1",
  orders: "atelier_demo_orders_v1",
  user: "atelier_demo_user_v1",
  signedIn: "atelier_demo_signed_in_v1",
  settings: "atelier_demo_settings_v1",
  coupons: "atelier_demo_coupons_v1",
  reviews: "atelier_demo_reviews_v1",
  returns: "atelier_demo_returns_v1",
  grievances: "atelier_demo_grievances_v1",
  audit: "atelier_demo_audit_v1",
} as const;

export const STORE_EVENTS = {
  products: "atelier-products-change",
  settings: "atelier-settings-change",
  user: "atelier-user-change",
} as const;

function emitStoreEvent(eventName: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(eventName));
  }
}

const memoryFallback = new Map<string, string>();

function readJson<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  if (typeof window !== "undefined") {
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      raw = memoryFallback.get(key) ?? null;
    }
  } else {
    raw = memoryFallback.get(key) ?? null;
  }
  if (!raw) return structuredClone(fallback);
  try {
    return JSON.parse(raw) as T;
  } catch {
    return structuredClone(fallback);
  }
}

function writeJson<T>(key: string, value: T): void {
  const serialized = JSON.stringify(value);
  memoryFallback.set(key, serialized);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, serialized);
    } catch {
      // Ignore quota or blocked storage errors cleanly; memory fallback still works.
    }
  }
}

export const mockProductRepo: ProductRepo = {
  async list(query: ProductQuery = {}) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    return products.filter((p) => {
      if (!query.includeArchived && p.status === "archived") return false;
      if (!query.includeDrafts && p.status === "draft") return false;
      if (query.category && p.category !== query.category) return false;
      if (query.fit && p.fit !== query.fit) return false;
      if (query.tag && !p.tags.includes(query.tag as Product["tags"][number])) return false;
      if (query.origin && p.countryOfOrigin.toLowerCase() !== query.origin.toLowerCase()) return false;
      if (query.size && !p.variants.some((v) => v.size === query.size && v.stock - v.reservedStock > 0)) {
        return false;
      }
      if (query.inStockOnly && !p.variants.some((v) => v.stock - v.reservedStock > 0)) {
        return false;
      }
      if (query.q && query.q.trim()) {
        const needle = query.q.trim().toLowerCase();
        const hay = `${p.name} ${p.description} ${p.category} ${p.fit} ${p.material} ${p.countryOfOrigin}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  },

  async getBySlug(slug: string) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    return products.find((p) => p.slug === slug) ?? null;
  },

  async getById(id: string) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    return products.find((p) => p.id === id) ?? null;
  },

  async save(product: Product, expectedVersion?: number) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    const existingIndex = products.findIndex((p) => p.id === product.id);

    // Check duplicate SKUs across other products and within this product's variants
    const seenInSelf = new Set<string>();
    for (const v of product.variants) {
      const normalizedSku = v.sku.trim().toUpperCase();
      if (!normalizedSku) throw new Error("Every variant must have a non-empty SKU.");
      if (seenInSelf.has(normalizedSku)) {
        throw new Error(`Duplicate SKU "${normalizedSku}" within this product.`);
      }
      seenInSelf.add(normalizedSku);
      if (v.pricePaise <= 0 || v.mrpPaise <= 0) {
        throw new Error("Price and MRP must be positive amounts.");
      }
      if (v.pricePaise > v.mrpPaise) {
        throw new Error(`Selling price cannot exceed MRP for SKU "${normalizedSku}".`);
      }
      if (v.stock < 0) {
        throw new Error(`Stock cannot be negative for SKU "${normalizedSku}".`);
      }
      const conflict = products.find(
        (other) =>
          other.id !== product.id &&
          other.variants.some((ov) => ov.sku.trim().toUpperCase() === normalizedSku),
      );
      if (conflict) {
        throw new Error(`SKU "${normalizedSku}" is already used by "${conflict.name}".`);
      }
    }

    const nowUtc = new Date().toISOString();
    if (existingIndex >= 0) {
      const current = products[existingIndex]!;
      if (expectedVersion !== undefined && current.version !== expectedVersion) {
        throw new Error(
          `Version conflict: "${current.name}" was updated in another tab (expected v${expectedVersion}, found v${current.version}). Reload before saving.`,
        );
      }
      const updated: Product = {
        ...product,
        version: current.version + 1,
        updatedAtUtc: nowUtc,
      };
      products[existingIndex] = updated;
      writeJson(STORAGE_KEYS.products, products);
      emitStoreEvent(STORE_EVENTS.products);
      return updated;
    }

    const created: Product = {
      ...product,
      version: 1,
      createdAtUtc: product.createdAtUtc || nowUtc,
      updatedAtUtc: nowUtc,
    };
    products.unshift(created);
    writeJson(STORAGE_KEYS.products, products);
    emitStoreEvent(STORE_EVENTS.products);
    return created;
  },

  async setStatus(id: string, status: ProductStatus, expectedVersion?: number) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    const idx = products.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error("Product not found.");
    const current = products[idx]!;
    if (expectedVersion !== undefined && current.version !== expectedVersion) {
      throw new Error("Version conflict while updating status. Please refresh.");
    }
    const updated: Product = {
      ...current,
      status,
      version: current.version + 1,
      updatedAtUtc: new Date().toISOString(),
    };
    products[idx] = updated;
    writeJson(STORAGE_KEYS.products, products);
    emitStoreEvent(STORE_EVENTS.products);
    return updated;
  },

  async reserveAndDecrementStock(lines) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    // Validate every line atomically before mutating any stock
    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId);
      if (!product || product.status !== "published") {
        throw new Error("One or more items in your bag are no longer available.");
      }
      const variant = product.variants.find((v) => v.id === line.variantId);
      if (!variant) throw new Error(`Selected variant for ${product.name} was removed.`);
      const available = variant.stock - variant.reservedStock;
      if (line.quantity <= 0 || available < line.quantity) {
        throw new Error(
          `Only ${Math.max(0, available)} left in stock for ${product.name} (${variant.size}).`,
        );
      }
    }

    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId)!;
      const variant = product.variants.find((v) => v.id === line.variantId)!;
      variant.stock = Math.max(0, variant.stock - line.quantity);
      product.updatedAtUtc = new Date().toISOString();
    }
    writeJson(STORAGE_KEYS.products, products);
  },

  async restoreStock(lines) {
    const products = readJson<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId);
      const variant = product?.variants.find((v) => v.id === line.variantId);
      if (variant) {
        variant.stock += Math.max(0, line.quantity);
      }
    }
    writeJson(STORAGE_KEYS.products, products);
  },
};

export const mockOrderRepo: OrderRepo = {
  async listAll() {
    return readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
  },

  async listForUser(userId: string) {
    const orders = readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    return orders.filter((o) => o.userId === userId);
  },

  async getByIdForUser(orderId: string, userId: string) {
    const orders = readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    // Enforce ownership check even in Demo Mode (prevents IDOR pattern)
    return orders.find((o) => o.id === orderId && o.userId === userId) ?? null;
  },

  async getByOrderNumber(orderNumber: string) {
    const orders = readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    return orders.find((o) => o.orderNumber.toUpperCase() === orderNumber.trim().toUpperCase()) ?? null;
  },

  async create(order: Order) {
    const orders = readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    orders.unshift(order);
    writeJson(STORAGE_KEYS.orders, orders);
    return order;
  },

  async transitionState(orderId: string, nextState: OrderState, note?: string, tracking?) {
    const orders = readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new Error("Order not found.");
    const current = orders[idx]!;
    assertOrderTransition(current.state, nextState);
    const nowUtc = new Date().toISOString();
    const updated: Order = {
      ...current,
      state: nextState,
      trackingCarrier: tracking?.carrier ?? current.trackingCarrier,
      trackingNumber: tracking?.number ?? current.trackingNumber,
      updatedAtUtc: nowUtc,
      stateHistory: [...current.stateHistory, { state: nextState, atUtc: nowUtc, note }],
    };
    orders[idx] = updated;
    writeJson(STORAGE_KEYS.orders, orders);
    return updated;
  },
};

export const mockUserRepo: UserRepo = {
  async getCurrentUser() {
    const signedIn = readJson<boolean>(STORAGE_KEYS.signedIn, false);
    if (!signedIn) return null;
    return readJson<UserAccount>(STORAGE_KEYS.user, INITIAL_DEMO_USER);
  },

  async signInDemo(role: "buyer" | "owner", email?: string) {
    const current = readJson<UserAccount>(STORAGE_KEYS.user, INITIAL_DEMO_USER);
    const updated: UserAccount = {
      ...current,
      id: role === "owner" ? "demo-owner-1" : "demo-buyer-1",
      role,
      email: email?.trim() || (role === "owner" ? "owner@example-store.demo" : "buyer@example-store.demo"),
      name: role === "owner" ? "Studio Owner (Demo)" : current.name || "Demo Shopper",
      mfaEnabled: role === "owner",
    };
    writeJson(STORAGE_KEYS.signedIn, true);
    writeJson(STORAGE_KEYS.user, updated);
    emitStoreEvent(STORE_EVENTS.user);
    return updated;
  },

  async signUpDemo(params) {
    const current = readJson<UserAccount>(STORAGE_KEYS.user, INITIAL_DEMO_USER);
    const updated: UserAccount = {
      ...current,
      id: "demo-buyer-1",
      role: "buyer",
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      emailVerified: false,
      mfaEnabled: false,
      consentMarketing: params.consentMarketing,
      addresses:
        params.phoneNumber && current.addresses[0]
          ? [
              {
                ...current.addresses[0],
                fullName: params.name.trim(),
                phoneCountryCode: params.phoneCountryCode || "+91",
                phoneNumber: params.phoneNumber.trim(),
              },
              ...current.addresses.slice(1),
            ]
          : current.addresses,
      createdAtUtc: new Date().toISOString(),
    };
    writeJson(STORAGE_KEYS.signedIn, true);
    writeJson(STORAGE_KEYS.user, updated);
    emitStoreEvent(STORE_EVENTS.user);
    return updated;
  },

  async signInWithProviderDemo(provider) {
    const current = readJson<UserAccount>(STORAGE_KEYS.user, INITIAL_DEMO_USER);
    const providerLabel =
      provider === "google" ? "Google" : provider === "facebook" ? "Facebook" : "Phone OTP";
    const updated: UserAccount = {
      ...current,
      id: "demo-buyer-1",
      role: "buyer",
      name: current.name && current.name !== "Demo Shopper" ? current.name : `${providerLabel} Demo User`,
      email:
        provider === "phone"
          ? current.email
          : `${provider}.shopper@example-store.demo`,
      emailVerified: true,
      mfaEnabled: false,
    };
    writeJson(STORAGE_KEYS.signedIn, true);
    writeJson(STORAGE_KEYS.user, updated);
    emitStoreEvent(STORE_EVENTS.user);
    return updated;
  },

  async signOut() {
    writeJson(STORAGE_KEYS.signedIn, false);
    emitStoreEvent(STORE_EVENTS.user);
  },

  async updateProfile(userId, patch) {
    const current = readJson<UserAccount>(STORAGE_KEYS.user, INITIAL_DEMO_USER);
    if (current.id !== userId) throw new Error("Unauthorized profile update.");
    const updated: UserAccount = { ...current, ...patch };
    writeJson(STORAGE_KEYS.user, updated);
    return updated;
  },

  async deleteAccount(userId) {
    const orders = readJson<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    const openStates: OrderState[] = ["created", "payment_pending", "paid", "cod_confirmed", "packed", "shipped", "return_requested"];
    const hasOpenOrders = orders.some((o) => o.userId === userId && openStates.includes(o.state));
    if (hasOpenOrders) {
      return {
        deleted: false,
        reason: "Cannot delete account while you have active or in-transit orders.",
      };
    }
    writeJson(STORAGE_KEYS.signedIn, false);
    writeJson(STORAGE_KEYS.user, INITIAL_DEMO_USER);
    return { deleted: true };
  },
};

/**
 * Inspects file header magic bytes to reject SVG or spoofed extensions.
 */
export async function validateImageMagicBytes(file: File): Promise<{ ok: boolean; kind?: string; reason?: string }> {
  const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
  if (file.size <= 0) return { ok: false, reason: "Image file is empty." };
  if (file.size > MAX_BYTES) return { ok: false, reason: "Image exceeds 8 MB limit." };

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const textHead = new TextDecoder().decode(header).trim().toLowerCase();
  if (textHead.startsWith("<svg") || textHead.startsWith("<?xml") || file.type === "image/svg+xml") {
    return { ok: false, reason: "SVG files are blocked for security. Upload PNG, JPG, WebP, or HEIC." };
  }

  // PNG: 89 50 4E 47
  if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) {
    return { ok: true, kind: "image/png" };
  }
  // JPEG: FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return { ok: true, kind: "image/jpeg" };
  }
  // WebP: RIFF....WEBP
  if (
    header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 &&
    header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50
  ) {
    return { ok: true, kind: "image/webp" };
  }
  // HEIC/HEIF: ....ftypheic / ftypheix / ftypmif1
  if (header[4] === 0x66 && header[5] === 0x74 && header[6] === 0x79 && header[7] === 0x70) {
    return { ok: true, kind: "image/heic" };
  }
  return { ok: false, reason: "Unsupported or corrupted image format. Use JPG, PNG, WebP, or HEIC." };
}

export const mockImageStore: ImageStore = {
  async validateAndPrepare(file: File): Promise<ImageValidationResult & { dataUrl?: string }> {
    const check = await validateImageMagicBytes(file);
    if (!check.ok) {
      return { valid: false, error: check.reason, warnings: [] };
    }

    const warnings: string[] = [];
    if (check.kind === "image/heic") {
      warnings.push("HEIC preview may require browser conversion; PNG/WebP recommended for rail cut-outs.");
      return { valid: true, warnings };
    }

    if (typeof window === "undefined") {
      return { valid: true, warnings };
    }

    try {
      const processed = await processGarmentPhoto(file, {
        removeBackground: true,
        tolerance: 26,
        enhanceClarity: true,
      });
      return {
        valid: true,
        warnings: processed.warnings,
        width: processed.width,
        height: processed.height,
        hasTransparency: processed.hasTransparency,
        dataUrl: processed.dataUrl,
      };
    } catch {
      return {
        valid: false,
        error: "Could not decode image dimensions. Try a clean PNG, JPG, or WebP file.",
        warnings: [],
      };
    }
  },
};

export const mockPaymentProvider: PaymentProvider = {
  async createAndVerifyDemoPayment(params): Promise<PaymentIntentResult> {
    if (params.method === "paypal" && params.countryCode.toUpperCase() === "IN") {
      throw new Error("PayPal is not available for India-to-India orders. Choose UPI/Card or COD.");
    }
    if (params.method === "paypal" && params.chargedCurrency === "INR") {
      throw new Error("PayPal checkout requires a supported foreign currency (USD, EUR, or GBP), not INR.");
    }
    if (params.simulateOutcome === "failed") {
      return {
        reference: `DEMO_FAIL_${Date.now()}`,
        provider: params.method,
        status: "failed",
        chargedCurrency: params.chargedCurrency,
        chargedMinor: params.chargedMinor,
        message: "Demo payment failed or cancelled by buyer. No amount was charged.",
      };
    }
    if (params.simulateOutcome === "pending") {
      return {
        reference: `DEMO_PEND_${Date.now()}`,
        provider: params.method,
        status: "pending",
        chargedCurrency: params.chargedCurrency,
        chargedMinor: params.chargedMinor,
        message: "Payment is awaiting gateway webhook confirmation (Demo Pending).",
      };
    }
    return {
      reference: `DEMO_${params.method.toUpperCase()}_${Date.now()}`,
      provider: params.method,
      status: "authorized",
      chargedCurrency: params.chargedCurrency,
      chargedMinor: params.chargedMinor,
    };
  },
};

export const mockExtrasRepo: StoreExtrasRepo = {
  async getSettings() {
    return readJson<ShopSettings>(STORAGE_KEYS.settings, DEFAULT_SHOP_SETTINGS);
  },
  async saveSettings(settings: ShopSettings) {
    const updated = { ...settings, updatedAtUtc: new Date().toISOString() };
    writeJson(STORAGE_KEYS.settings, updated);
    emitStoreEvent(STORE_EVENTS.settings);
    return updated;
  },
  async listCoupons() {
    return readJson<Coupon[]>(STORAGE_KEYS.coupons, INITIAL_COUPONS);
  },
  async findCoupon(code: string) {
    const coupons = readJson<Coupon[]>(STORAGE_KEYS.coupons, INITIAL_COUPONS);
    return coupons.find((c) => c.code.toUpperCase() === code.trim().toUpperCase()) ?? null;
  },
  async saveCoupon(coupon: Coupon) {
    const coupons = readJson<Coupon[]>(STORAGE_KEYS.coupons, INITIAL_COUPONS);
    const normalized = { ...coupon, code: coupon.code.trim().toUpperCase() };
    const idx = coupons.findIndex((c) => c.code === normalized.code);
    if (idx >= 0) coupons[idx] = normalized;
    else coupons.unshift(normalized);
    writeJson(STORAGE_KEYS.coupons, coupons);
    return normalized;
  },
  async listReviews(productId: string, includePending = false) {
    const reviews = readJson<Review[]>(STORAGE_KEYS.reviews, INITIAL_REVIEWS);
    return reviews.filter(
      (r) => r.productId === productId && (includePending || r.status === "approved"),
    );
  },
  async addReview(review: Review) {
    const reviews = readJson<Review[]>(STORAGE_KEYS.reviews, INITIAL_REVIEWS);
    const duplicate = reviews.some(
      (r) => r.productId === review.productId && r.userId === review.userId,
    );
    if (duplicate) {
      throw new Error("You have already submitted a review for this product.");
    }
    reviews.unshift(review);
    writeJson(STORAGE_KEYS.reviews, reviews);
    return review;
  },
  async moderateReview(reviewId: string, status: Review["status"]) {
    const reviews = readJson<Review[]>(STORAGE_KEYS.reviews, INITIAL_REVIEWS);
    const idx = reviews.findIndex((r) => r.id === reviewId);
    if (idx < 0) throw new Error("Review not found.");
    reviews[idx] = { ...reviews[idx]!, status };
    writeJson(STORAGE_KEYS.reviews, reviews);
    return reviews[idx]!;
  },
  async listReturns(userId?: string) {
    const returns = readJson<ReturnRequest[]>(STORAGE_KEYS.returns, INITIAL_RETURNS);
    return userId ? returns.filter((r) => r.userId === userId) : returns;
  },
  async createReturn(req: ReturnRequest) {
    const returns = readJson<ReturnRequest[]>(STORAGE_KEYS.returns, INITIAL_RETURNS);
    returns.unshift(req);
    writeJson(STORAGE_KEYS.returns, returns);
    return req;
  },
  async updateReturnStatus(id: string, status: ReturnRequest["status"]) {
    const returns = readJson<ReturnRequest[]>(STORAGE_KEYS.returns, INITIAL_RETURNS);
    const idx = returns.findIndex((r) => r.id === id);
    if (idx < 0) throw new Error("Return request not found.");
    returns[idx] = { ...returns[idx]!, status };
    writeJson(STORAGE_KEYS.returns, returns);
    return returns[idx]!;
  },
  async listGrievances() {
    return readJson<GrievanceTicket[]>(STORAGE_KEYS.grievances, INITIAL_GRIEVANCES);
  },
  async createGrievance(ticketInput) {
    const list = readJson<GrievanceTicket[]>(STORAGE_KEYS.grievances, INITIAL_GRIEVANCES);
    const now = new Date();
    const due = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const ticket: GrievanceTicket = {
      ...ticketInput,
      id: `grv-${Date.now()}`,
      ticketNumber: `GRV-${now.getUTCFullYear()}-${String(list.length + 101)}`,
      status: "acknowledged",
      acknowledgedAtUtc: now.toISOString(),
      resolutionDueUtc: due.toISOString(),
      createdAtUtc: now.toISOString(),
    };
    list.unshift(ticket);
    writeJson(STORAGE_KEYS.grievances, list);
    return ticket;
  },
  async listAuditLogs() {
    return readJson<AuditLogEntry[]>(STORAGE_KEYS.audit, INITIAL_AUDIT_LOGS);
  },
  async appendAuditLog(entry) {
    const logs = readJson<AuditLogEntry[]>(STORAGE_KEYS.audit, INITIAL_AUDIT_LOGS);
    logs.unshift({
      ...entry,
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      atUtc: new Date().toISOString(),
    });
    writeJson(STORAGE_KEYS.audit, logs.slice(0, 100));
  },
};

