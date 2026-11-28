import type {
  AuditLogEntry,
  Coupon,
  CurrencyCode,
  GrievanceTicket,
  Order,
  OrderState,
  PaymentMethod,
  Product,
  ProductStatus,
  ReturnRequest,
  Review,
  ShopSettings,
  UserAccount,
} from "@/types/store";

export interface ProductQuery {
  q?: string;
  category?: string;
  fit?: string;
  size?: string;
  tag?: string;
  origin?: string;
  inStockOnly?: boolean;
  includeArchived?: boolean;
  includeDrafts?: boolean;
}

export interface ProductRepo {
  list(query?: ProductQuery): Promise<Product[]>;
  getBySlug(slug: string): Promise<Product | null>;
  getById(id: string): Promise<Product | null>;
  save(product: Product, expectedVersion?: number): Promise<Product>;
  setStatus(id: string, status: ProductStatus, expectedVersion?: number): Promise<Product>;
  reserveAndDecrementStock(lines: { productId: string; variantId: string; quantity: number }[]): Promise<void>;
  restoreStock(lines: { productId: string; variantId: string; quantity: number }[]): Promise<void>;
}

export interface OrderRepo {
  listAll(): Promise<Order[]>;
  listForUser(userId: string): Promise<Order[]>;
  getByIdForUser(orderId: string, userId: string): Promise<Order | null>;
  getByOrderNumber(orderNumber: string): Promise<Order | null>;
  create(order: Order): Promise<Order>;
  transitionState(
    orderId: string,
    nextState: OrderState,
    note?: string,
    tracking?: { carrier: string; number: string },
  ): Promise<Order>;
}

export interface UserRepo {
  getCurrentUser(): Promise<UserAccount | null>;
  signInDemo(role: "buyer" | "owner", email?: string): Promise<UserAccount>;
  signUpDemo(params: {
    name: string;
    email: string;
    phoneCountryCode?: string;
    phoneNumber?: string;
    consentMarketing: boolean;
  }): Promise<UserAccount>;
  signInWithProviderDemo(provider: "google" | "facebook" | "phone"): Promise<UserAccount>;
  signOut(): Promise<void>;
  updateProfile(userId: string, patch: Partial<Pick<UserAccount, "name" | "consentMarketing" | "consentTryOn" | "addresses">>): Promise<UserAccount>;
  deleteAccount(userId: string): Promise<{ deleted: boolean; reason?: string }>;
}

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  width?: number;
  height?: number;
  hasTransparency?: boolean;
}

export interface ImageStore {
  validateAndPrepare(file: File): Promise<ImageValidationResult & { dataUrl?: string }>;
}

export interface PaymentIntentResult {
  reference: string;
  provider: PaymentMethod;
  status: "authorized" | "pending" | "failed";
  chargedCurrency: CurrencyCode;
  chargedMinor: number;
  message?: string;
}

export interface PaymentProvider {
  createAndVerifyDemoPayment(params: {
    method: PaymentMethod;
    countryCode: string;
    totalPaise: number;
    chargedCurrency: CurrencyCode;
    chargedMinor: number;
    simulateOutcome?: "success" | "pending" | "failed";
  }): Promise<PaymentIntentResult>;
}

export interface StoreExtrasRepo {
  getSettings(): Promise<ShopSettings>;
  saveSettings(settings: ShopSettings): Promise<ShopSettings>;
  listCoupons(): Promise<Coupon[]>;
  findCoupon(code: string): Promise<Coupon | null>;
  saveCoupon(coupon: Coupon): Promise<Coupon>;
  listReviews(productId: string, includePending?: boolean): Promise<Review[]>;
  addReview(review: Review): Promise<Review>;
  moderateReview(reviewId: string, status: Review["status"]): Promise<Review>;
  listReturns(userId?: string): Promise<ReturnRequest[]>;
  createReturn(req: ReturnRequest): Promise<ReturnRequest>;
  updateReturnStatus(id: string, status: ReturnRequest["status"]): Promise<ReturnRequest>;
  listGrievances(): Promise<GrievanceTicket[]>;
  createGrievance(ticket: Omit<GrievanceTicket, "id" | "ticketNumber" | "status" | "acknowledgedAtUtc" | "resolutionDueUtc" | "createdAtUtc">): Promise<GrievanceTicket>;
  listAuditLogs(): Promise<AuditLogEntry[]>;
  appendAuditLog(entry: Omit<AuditLogEntry, "id" | "atUtc">): Promise<void>;
}

