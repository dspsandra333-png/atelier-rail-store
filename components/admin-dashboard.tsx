"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Lock,
  PackagePlus,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import ClothingRailHero, { type GarmentKind, type RailGarment } from "@/components/ui/product-rail-gallery";
import { useStore } from "@/components/store-context";
import {
  mockExtrasRepo,
  mockOrderRepo,
  mockProductRepo,
  mockUserRepo,
  validateImageMagicBytes,
} from "@/lib/data/mock-repos";
import { DEFAULT_SHOP_SETTINGS } from "@/lib/data/mock-store";
import { processGarmentPhoto } from "@/lib/garment-cutout";
import { formatMinorCurrency } from "@/lib/money";
import { getAllowedNextOrderStates } from "@/lib/order-state";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ApparelCategory,
  AuditLogEntry,
  Coupon,
  FitType,
  GarmentSize,
  Order,
  OrderState,
  Product,
  ProductTag,
  ProductVariant,
  Review,
  ShopSettings,
} from "@/types/store";

type AdminTab = "products" | "upload" | "orders" | "coupons" | "settings";

const CATEGORIES: ApparelCategory[] = ["shirts", "t-shirts", "denims", "jeans", "knitwear", "outerwear"];
const FITS: FitType[] = ["regular", "relaxed", "boxy", "oversized", "baggy", "straight", "wide-leg"];
const SIZES: GarmentSize[] = ["XS", "S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36"];
const RAIL_KINDS: GarmentKind[] = ["tee", "shirt", "knit", "hoodie", "jacket", "coat"];

function makeBlankProduct(isNewAction = false): Product {
  const stamp = isNewAction ? String(Date.now()) : "draft";
  return {
    id: `prod-custom-${stamp}`,
    slug: "",
    name: "",
    description: "",
    category: "shirts",
    fit: "relaxed",
    tags: ["new"],
    railKind: "shirt",
    featuredOnRail: true,
    material: "100% Cotton",
    fabricWeight: "220 gsm",
    countryOfOrigin: "India",
    careInstructions: "Cold gentle wash inside out.",
    hsnCode: "6205",
    gstRatePercent: 12,
    returnWindowDays: 14,
    warrantyNote: "30-day stitch guarantee.",
    deliveryEstimate: "2–5 business days across India",
    status: "draft",
    version: 1,
    createdAtUtc: "",
    updatedAtUtc: "",
    variants: [
      {
        id: `var-${stamp}`,
        sku: `AR-NEW-${isNewAction ? stamp.slice(-4) : "0001"}`,
        size: "M",
        colorName: "Bone",
        colorHex: "#ECE7DD",
        stock: 10,
        reservedStock: 0,
        pricePaise: 179900,
        mrpPaise: 199900,
      },
    ],
  };
}

export function AdminDashboard() {
  const { user, refreshUser, refreshProducts, supabaseLive, supabaseHealth: storeHealth } = useStore();
  const [mfaCode, setMfaCode] = React.useState("");
  const [authError, setAuthError] = React.useState<string | null>(null);

  const [tab, setTab] = React.useState<AdminTab>("products");
  const [products, setProducts] = React.useState<Product[]>([]);
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [coupons, setCoupons] = React.useState<Coupon[]>([]);
  const [reviews, setReviews] = React.useState<Review[]>([]);
  const [settings, setSettings] = React.useState<ShopSettings | null>(null);
  const [auditLogs, setAuditLogs] = React.useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [seeding, setSeeding] = React.useState(false);
  const [statusBanner, setStatusBanner] = React.useState<string | null>(null);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);
  const supabaseHealth = storeHealth;

  // Guided 5-step product upload state
  const [wizardStep, setWizardStep] = React.useState<1 | 2 | 3 | 4 | 5>(1);
  const [draft, setDraft] = React.useState<Product>(() => makeBlankProduct(false));
  const [editingVersion, setEditingVersion] = React.useState<number | undefined>(undefined);
  const [photoWarnings, setPhotoWarnings] = React.useState<string[]>([]);
  const [autoRemoveBg, setAutoRemoveBg] = React.useState(true);
  const [cutoutTolerance, setCutoutTolerance] = React.useState(26);
  const [processingPhoto, setProcessingPhoto] = React.useState(false);
  const rawPhotoFilesRef = React.useRef<Partial<Record<"imageFront" | "imageBack" | "imageSide", Blob>>>({});
  React.useEffect(() => {
    rawPhotoFilesRef.current = {};
  }, [draft.id]);
  const [trackingDrafts, setTrackingDrafts] = React.useState<Record<string, { carrier: string; number: string }>>({});

  // Coupon quick form
  const [newCouponCode, setNewCouponCode] = React.useState("");
  const [newCouponValue, setNewCouponValue] = React.useState(15);

  const fetchLiveWorkspace = React.useCallback(async () => {
    const [prodRes, ordRes, coupRes, setRes, auditRes, revRes] = await Promise.all([
      fetch("/api/products?includeAll=1", { cache: "no-store" }),
      fetch("/api/orders", { cache: "no-store" }),
      fetch("/api/extras?kind=coupons", { cache: "no-store" }),
      fetch("/api/settings", { cache: "no-store" }),
      fetch("/api/extras?kind=audit", { cache: "no-store" }),
      fetch("/api/extras?kind=reviews", { cache: "no-store" }),
    ]);
    const [prodJson, ordJson, coupJson, setJson, auditJson, revJson] = (await Promise.all([
      prodRes.json(),
      ordRes.json(),
      coupRes.json(),
      setRes.json(),
      auditRes.json(),
      revRes.json(),
    ])) as [
      { products?: Product[] },
      { orders?: Order[] },
      { coupons?: Coupon[] },
      { settings?: ShopSettings | null },
      { logs?: AuditLogEntry[] },
      { reviews?: Review[] },
    ];
    return {
      prods: prodJson.products ?? [],
      ords: ordJson.orders ?? [],
      coups: coupJson.coupons ?? [],
      shopSet: setJson.settings ?? DEFAULT_SHOP_SETTINGS,
      logs: auditJson.logs ?? [],
      allRevs: revJson.reviews ?? [],
    };
  }, []);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      if (supabaseLive) {
        const live = await fetchLiveWorkspace();
        setProducts(live.prods);
        setOrders(live.ords);
        setCoupons(live.coups);
        setSettings(live.shopSet);
        setAuditLogs(live.logs);
        setReviews(live.allRevs);
        return;
      }
      const [prods, ords, coups, shopSet, logs] = await Promise.all([
        mockProductRepo.list({ includeArchived: true, includeDrafts: true }),
        mockOrderRepo.listAll(),
        mockExtrasRepo.listCoupons(),
        mockExtrasRepo.getSettings(),
        mockExtrasRepo.listAuditLogs(),
      ]);
      const allRevs = (
        await Promise.all(prods.map((p) => mockExtrasRepo.listReviews(p.id, true)))
      ).flat();
      setProducts(prods);
      setOrders(ords);
      setCoupons(coups);
      setSettings(shopSet);
      setAuditLogs(logs);
      setReviews(allRevs);
    } catch {
      setErrorBanner("Failed to load owner workspace.");
    } finally {
      setLoading(false);
    }
  }, [fetchLiveWorkspace, supabaseLive]);

  React.useEffect(() => {
    if (user?.role !== "owner") return;
    let active = true;

    if (supabaseLive) {
      void fetchLiveWorkspace()
        .then((live) => {
          if (!active) return;
          setProducts(live.prods);
          setOrders(live.ords);
          setCoupons(live.coups);
          setSettings(live.shopSet);
          setAuditLogs(live.logs);
          setReviews(live.allRevs);
        })
        .catch(() => {
          if (active) setErrorBanner("Failed to load owner workspace.");
        });
      return () => {
        active = false;
      };
    }

    void Promise.all([
      mockProductRepo.list({ includeArchived: true, includeDrafts: true }),
      mockOrderRepo.listAll(),
      mockExtrasRepo.listCoupons(),
      mockExtrasRepo.getSettings(),
      mockExtrasRepo.listAuditLogs(),
    ])
      .then(async ([prods, ords, coups, shopSet, logs]) => {
        const allRevs = (
          await Promise.all(prods.map((p) => mockExtrasRepo.listReviews(p.id, true)))
        ).flat();
        if (!active) return;
        setProducts(prods);
        setOrders(ords);
        setCoupons(coups);
        setSettings(shopSet);
        setAuditLogs(logs);
        setReviews(allRevs);
      })
      .catch(() => {
        if (active) setErrorBanner("Failed to load owner workspace.");
      });
    return () => {
      active = false;
    };
  }, [fetchLiveWorkspace, supabaseLive, user]);

  const handleOwnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supabaseLive) return;
    setAuthError(null);
    if (mfaCode.trim() !== "123456") {
      setAuthError("Enter the Demo MFA code 123456 to unlock the owner portal.");
      return;
    }
    await mockUserRepo.signInDemo("owner");
    await refreshUser();
  };

  const handleSignOut = async () => {
    if (supabaseLive) {
      const supabase = createSupabaseBrowserClient();
      await supabase?.auth.signOut();
      await refreshUser();
      return;
    }
    await mockUserRepo.signOut();
    await refreshUser();
  };

  const previewRailItems = React.useMemo<RailGarment[]>(() => {
    const primary = draft.variants[0];
    const hasPhoto = Boolean(primary?.imageFront);
    return [
      {
        id: draft.id,
        name: draft.name || "Untitled Piece",
        description: draft.description || "Draft product preview",
        kind: hasPhoto ? undefined : draft.railKind ?? "shirt",
        color: primary?.colorHex ?? "#D6CBB8",
        image: primary?.imageFront,
        backImage: primary?.imageBack,
        sideImage: primary?.imageSide,
        tag: primary ? formatMinorCurrency(primary.pricePaise, "INR") : "₹0",
        details: [draft.material, draft.fabricWeight, `Origin: ${draft.countryOfOrigin}`],
      },
    ];
  }, [draft]);

  if (!user || user.role !== "owner") {
    if (supabaseLive) {
      return (
        <section className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-20 text-center">
          <div className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-card">
            <Lock className="size-4" aria-hidden="true" />
          </div>
          <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            Owner Portal · Protected Route
          </p>
          <h1 className="mt-2 text-2xl font-medium tracking-tight">
            {user ? "Owner Access Required" : "Sign In as Store Owner"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {user
              ? `You are signed in as ${user.email}, which is a buyer account. Only the registered store owner email can edit products, stock, and orders.`
              : "Sign in with the store owner email to add products, upload cut-out photos, adjust stock, and manage live orders."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!user ? (
              <Link
                href="/signin?next=/admin"
                className="rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background hover:opacity-90"
              >
                Sign In as Owner
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="rounded-full border border-border bg-card px-6 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                Sign Out to Switch Account
              </button>
            )}
          </div>
        </section>
      );
    }

    return (
      <section className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-20 text-center">
        <div className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-card">
          <Lock className="size-4" aria-hidden="true" />
        </div>
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Owner Portal · Protected Route
        </p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight">Owner Sign-In (Demo Mode)</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {storeHealth?.message ??
            "In production, this route requires real owner authentication. In Demo Mode, enter MFA code "}
          {!storeHealth?.connected && (
            <>
              <span className="font-mono font-medium text-foreground">123456</span> to test product uploads and order controls.
            </>
          )}
        </p>

        <form onSubmit={handleOwnerLogin} className="mt-6 flex w-full flex-col gap-3">
          <input
            type="text"
            inputMode="numeric"
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="Demo MFA code: 123456"
            aria-label="Owner Demo MFA code"
            className="h-11 rounded-full border border-border bg-card px-5 text-center text-sm tracking-[0.2em] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {authError && (
            <p className="text-xs text-destructive" role="alert">
              {authError}
            </p>
          )}
          <button
            type="submit"
            className="rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background hover:opacity-90"
          >
            Unlock Owner Portal
          </button>
        </form>
      </section>
    );
  }

  const processAndUploadSide = async (
    side: "imageFront" | "imageBack" | "imageSide",
    sourceBlob: Blob,
    options?: { removeBg?: boolean; tolerance?: number; skipIfAlreadyTransparent?: boolean },
  ) => {
    const view: "front" | "back" | "side" =
      side === "imageBack" ? "back" : side === "imageSide" ? "side" : "front";
    const processed = await processGarmentPhoto(sourceBlob, {
      view,
      removeBackground: options?.removeBg ?? autoRemoveBg,
      tolerance: options?.tolerance ?? cutoutTolerance,
      enhanceClarity: true,
      skipIfAlreadyTransparent: options?.skipIfAlreadyTransparent ?? true,
    });
    setPhotoWarnings(processed.warnings);

    let finalUrl = processed.dataUrl;
    let storageLabel = "local Demo Mode (1000×1550 studio cut-out)";

    if (supabaseLive || (supabaseHealth?.connected && supabaseHealth?.bucketReady)) {
      try {
        const cleanFile = new File([processed.blob], `${side.toLowerCase()}-cutout.png`, {
          type: "image/png",
        });
        const fd = new FormData();
        fd.append("file", cleanFile);
        fd.append("productId", draft.id);
        fd.append("side", side.replace("image", "").toLowerCase());
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const json = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !json.url) {
          if (supabaseLive) {
            throw new Error(json.error ?? "Could not upload image to Supabase Storage.");
          }
        } else {
          finalUrl = json.url;
          storageLabel = "Supabase Storage (1000×1550 cut-out PNG)";
        }
      } catch (err) {
        if (supabaseLive) {
          throw err instanceof Error ? err : new Error("Image upload failed. Please try again.");
        }
      }
    }

    setDraft((prev) => ({
      ...prev,
      variants: prev.variants.map((v, idx) =>
        idx === 0 ? { ...v, [side]: finalUrl } : v,
      ),
    }));
    return storageLabel;
  };

  const handlePhotoUpload = async (
    side: "imageFront" | "imageBack" | "imageSide",
    file: File | undefined,
  ) => {
    if (!file) return;
    setErrorBanner(null);
    setProcessingPhoto(true);
    try {
      const check = await validateImageMagicBytes(file);
      if (!check.ok) {
        setErrorBanner(check.reason ?? "Invalid image file.");
        return;
      }
      rawPhotoFilesRef.current[side] = file;
      const storageLabel = await processAndUploadSide(side, file);
      setStatusBanner(`Processed ${side.replace("image", "")} photo via ${storageLabel}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleReprocessAllPhotos = async () => {
    const primary = draft.variants[0];
    if (!primary) return;
    const sides = (["imageFront", "imageBack", "imageSide"] as const).filter(
      (s) => Boolean(rawPhotoFilesRef.current[s] || primary[s]),
    );
    if (sides.length === 0) return;

    setErrorBanner(null);
    setProcessingPhoto(true);
    try {
      let processedCount = 0;
      for (const side of sides) {
        let sourceBlob = rawPhotoFilesRef.current[side];
        const existingUrl = primary[side];
        if (!sourceBlob && existingUrl) {
          if (existingUrl.startsWith("data:")) {
            sourceBlob = await fetch(existingUrl).then((r) => r.blob());
          } else {
            const proxyRes = await fetch(`/api/upload?fetch=${encodeURIComponent(existingUrl)}`);
            if (proxyRes.ok) {
              sourceBlob = await proxyRes.blob();
            } else {
              sourceBlob = await fetch(existingUrl).then((r) => r.blob());
            }
          }
          rawPhotoFilesRef.current[side] = sourceBlob;
        }
        if (sourceBlob) {
          await processAndUploadSide(side, sourceBlob, {
            removeBg: autoRemoveBg,
            tolerance: cutoutTolerance,
            skipIfAlreadyTransparent: false,
          });
          processedCount++;
        }
      }
      setStatusBanner(
        `Re-cut ${processedCount} photo(s) into crisp transparent 1000×1550 studio PNGs. Save or Publish to update the storefront.`,
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not re-process existing photo(s).");
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSaveProduct = async (publish: boolean) => {
    setErrorBanner(null);
    setStatusBanner(null);
    const cleanName = draft.name.trim();
    const cleanSlug =
      (draft.slug.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")).replace(/^-|-$/g, "");
    if (!cleanName || !cleanSlug || draft.description.trim().length < 10) {
      setErrorBanner("Enter a product name, slug, and description (at least 10 characters).");
      return;
    }
    if (draft.variants.length === 0) {
      setErrorBanner("Add at least one size/colour variant before saving.");
      return;
    }
    try {
      const uniqueId =
        draft.id === "prod-custom-draft" ? `prod-custom-${Date.now()}` : draft.id;
      const payloadProduct: Product = {
        ...draft,
        id: uniqueId,
        name: cleanName,
        slug: cleanSlug,
        status: publish ? "published" : "draft",
      };

      let saved = payloadProduct;
      if (supabaseLive) {
        const res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ product: payloadProduct, expectedVersion: editingVersion }),
        });
        const json = (await res.json()) as { product?: Product; error?: string };
        if (!res.ok || !json.product) {
          throw new Error(json.error ?? "Could not save product to Supabase.");
        }
        saved = json.product;
        await refreshProducts();
      } else {
        saved = await mockProductRepo.save(payloadProduct, editingVersion);
        await mockExtrasRepo.appendAuditLog({
          actorId: user.id,
          action: publish ? "PRODUCT_PUBLISHED" : "PRODUCT_DRAFT_SAVED",
          targetId: saved.id,
          summary: `${publish ? "Published" : "Saved draft"} "${saved.name}" (v${saved.version})`,
        });
      }

      setStatusBanner(
        publish
          ? `Published "${saved.name}" (v${saved.version}). Visible in /shop now.`
          : `Saved draft "${saved.name}" (v${saved.version}).`,
      );
      setDraft(makeBlankProduct(true));
      setEditingVersion(undefined);
      setWizardStep(1);
      setTab("products");
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not save product.");
    }
  };

  const handleStatusToggle = async (product: Product, nextStatus: Product["status"]) => {
    setErrorBanner(null);
    try {
      if (supabaseLive) {
        const res = await fetch("/api/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: product.id, status: nextStatus, expectedVersion: product.version }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Status update failed.");
        await refreshProducts();
        setStatusBanner(`Updated "${product.name}" to ${nextStatus}.`);
      } else {
        const updated = await mockProductRepo.setStatus(product.id, nextStatus, product.version);
        await mockExtrasRepo.appendAuditLog({
          actorId: user.id,
          action: `PRODUCT_${nextStatus.toUpperCase()}`,
          targetId: updated.id,
          summary: `Changed "${updated.name}" status to ${nextStatus}`,
        });
        setStatusBanner(`Updated "${updated.name}" to ${nextStatus}.`);
      }
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Status update failed.");
    }
  };

  const handleQuickStockAdjust = async (product: Product, variant: ProductVariant, nextStock: number) => {
    if (nextStock < 0) return;
    setErrorBanner(null);
    try {
      if (supabaseLive) {
        const res = await fetch("/api/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: product.id,
            variantId: variant.id,
            stock: nextStock,
            expectedVersion: product.version,
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Stock update failed.");
        await refreshProducts();
      } else {
        const updatedVariants = product.variants.map((v) =>
          v.id === variant.id ? { ...v, stock: nextStock } : v,
        );
        await mockProductRepo.save({ ...product, variants: updatedVariants }, product.version);
      }
      setStatusBanner(`Updated ${product.name} (${variant.size}) stock to ${nextStock}.`);
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not update stock.");
    }
  };

  const handleRemoveProduct = async (product: Product) => {
    setErrorBanner(null);
    try {
      if (supabaseLive) {
        const res = await fetch(`/api/products?id=${encodeURIComponent(product.id)}`, {
          method: "DELETE",
        });
        const json = (await res.json()) as { deleted?: boolean; archivedInstead?: boolean; message?: string; error?: string };
        if (!res.ok) throw new Error(json.error ?? "Could not remove product.");
        await refreshProducts();
        setStatusBanner(
          json.archivedInstead
            ? (json.message ?? `Archived "${product.name}" because it has customer orders.`)
            : `Removed "${product.name}".`,
        );
      } else {
        await mockProductRepo.setStatus(product.id, "archived", product.version);
        setStatusBanner(`Archived "${product.name}".`);
      }
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not remove product.");
    }
  };

  const handleSeedStarter = async () => {
    setErrorBanner(null);
    setSeeding(true);
    try {
      const res = await fetch("/api/admin/seed", { method: "POST" });
      const json = (await res.json()) as { seeded?: boolean; count?: number; message?: string; error?: string };
      if (!res.ok) throw new Error(json.error ?? "Seeding failed.");
      await refreshProducts();
      await loadAll();
      setStatusBanner(json.message ?? `Seeded ${json.count ?? 0} starter pieces into Supabase.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not seed starter items.");
    } finally {
      setSeeding(false);
    }
  };

  const handleOrderTransition = async (order: Order, nextState: OrderState) => {
    setErrorBanner(null);
    const tracking = trackingDrafts[order.id];
    try {
      if (supabaseLive) {
        const res = await fetch("/api/orders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: order.id,
            nextState,
            note: `Updated by owner (${user.email})`,
            trackingCarrier: nextState === "shipped" && tracking?.number ? tracking.carrier || "Courier" : undefined,
            trackingNumber: nextState === "shipped" && tracking?.number ? tracking.number : undefined,
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Order state update failed.");
        await refreshProducts();
        setStatusBanner(`Order ${order.orderNumber} updated to ${nextState}.`);
        await loadAll();
        return;
      }

      await mockOrderRepo.transitionState(
        order.id,
        nextState,
        `Updated by owner (${user.email})`,
        nextState === "shipped" && tracking?.number
          ? { carrier: tracking.carrier || "Standard Courier", number: tracking.number }
          : undefined,
      );
      if (nextState === "cancelled" || nextState === "refunded") {
        await mockProductRepo.restoreStock(
          order.itemsSnapshot.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        );
      }
      await mockExtrasRepo.appendAuditLog({
        actorId: user.id,
        action: "ORDER_STATE_CHANGED",
        targetId: order.id,
        summary: `${order.orderNumber}: ${order.state} → ${nextState}`,
      });
      setStatusBanner(`Order ${order.orderNumber} updated to ${nextState}.`);
      await loadAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Transition failed.");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setErrorBanner(null);
    if (supabaseLive) {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = (await res.json()) as { settings?: ShopSettings; error?: string };
      if (!res.ok) {
        setErrorBanner(json.error ?? "Could not save shop settings.");
        return;
      }
      if (json.settings) setSettings(json.settings);
      await refreshProducts();
      setStatusBanner("Shop settings saved to Supabase.");
      await loadAll();
      return;
    }
    const saved = await mockExtrasRepo.saveSettings(settings);
    await mockExtrasRepo.appendAuditLog({
      actorId: user.id,
      action: "SETTINGS_UPDATED",
      summary: `Updated shop settings for "${saved.storeName}"`,
    });
    setSettings(saved);
    setStatusBanner("Shop settings saved in Demo Mode.");
    await loadAll();
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;
    const payload = {
      code: newCouponCode.trim().toUpperCase(),
      description: `${newCouponValue}% off storewide`,
      discountType: "percent" as const,
      value: Math.max(1, Math.min(70, newCouponValue)),
      minSubtotalPaise: 99900,
      expiresAtUtc: "2027-12-31T18:29:59.000Z",
      active: true,
    };
    if (supabaseLive) {
      const res = await fetch("/api/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "coupon", payload }),
      });
      if (!res.ok) {
        setErrorBanner("Could not save coupon.");
        return;
      }
    } else {
      await mockExtrasRepo.saveCoupon(payload);
    }
    setNewCouponCode("");
    setStatusBanner("Coupon saved.");
    await loadAll();
  };

  const primaryVariant = draft.variants[0];
  const hasFrontPhoto = Boolean(primaryVariant?.imageFront);

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            Owner Studio Management · {supabaseLive ? "Live Database" : "DEMO MODE"}
          </p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight">Store Administration</h1>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
        >
          {supabaseLive ? "Sign Out Owner" : "Lock Owner Portal"}
        </button>
      </div>

      {/* Underline-grow Tabs */}
      <div role="tablist" aria-label="Admin sections" className="mt-6 flex flex-wrap gap-6 border-b border-border/70">
        {(
          [
            { id: "products", label: `Catalogue (${products.length})`, icon: PackagePlus },
            { id: "upload", label: editingVersion ? "Edit Product" : "Guided Upload", icon: Upload },
            { id: "orders", label: `Orders (${orders.length})`, icon: ClipboardList },
            { id: "coupons", label: "Coupons & Reviews", icon: Tag },
            { id: "settings", label: "Shop Settings & Audit", icon: Settings },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const selected = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(t.id)}
              className={`relative inline-flex items-center gap-2 pb-3 text-xs font-medium uppercase tracking-[0.18em] transition-colors ${
                selected ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {t.label}
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 bottom-0 h-px origin-left bg-foreground transition-transform duration-300 ${
                  selected ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </button>
          );
        })}
      </div>

      {supabaseHealth && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs">
          <span className="font-medium text-foreground">
            Backend Status:{" "}
            {supabaseHealth.connected && supabaseHealth.tablesReady && supabaseHealth.bucketReady
              ? "Supabase Live (Postgres + Storage)"
              : "Demo Mode Fallback (Supabase keys saved)"}
          </span>
          <span className="text-muted-foreground">{supabaseHealth.message}</span>
        </div>
      )}

      {statusBanner && (
        <div role="status" className="mt-5 flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-foreground">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{statusBanner}</span>
        </div>
      )}
      {errorBanner && (
        <div role="alert" className="mt-5 flex items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
          <span>{errorBanner}</span>
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading studio workspace...</p>
      ) : tab === "products" ? (
        <div className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium tracking-tight">All Products (Published, Draft &amp; Archived)</h2>
            <div className="flex flex-wrap gap-2">
              {supabaseLive && products.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedStarter()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  {seeding ? "Seeding..." : "Seed Starter Apparel"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDraft(makeBlankProduct(true));
                  setEditingVersion(undefined);
                  setWizardStep(1);
                  setTab("upload");
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                New Product
              </button>
            </div>
          </div>
          {products.length === 0 && !loading && (
            <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No products in your store yet. Click <strong>New Product</strong> or <strong>Seed Starter Apparel</strong> to populate your catalogue.
            </div>
          )}
          <div className="grid gap-3">
            {products.map((p) => {
              const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em]">
                        {p.status}
                      </span>
                      <span className="text-[11px] text-muted-foreground">v{p.version}</span>
                      <span className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                        {p.category} · {p.fit}
                      </span>
                    </div>
                    <p className="font-medium text-foreground">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.variants.length} variants · {totalStock} units total · {p.countryOfOrigin}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {p.variants.map((v) => (
                        <div
                          key={v.id}
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px]"
                        >
                          <span>{v.size}</span>
                          <button
                            type="button"
                            aria-label={`Decrease stock for ${p.name} ${v.size}`}
                            onClick={() => void handleQuickStockAdjust(p, v, Math.max(0, v.stock - 1))}
                            className="px-1 text-muted-foreground hover:text-foreground"
                          >
                            −
                          </button>
                          <span className="font-mono font-medium">{v.stock}</span>
                          <button
                            type="button"
                            aria-label={`Increase stock for ${p.name} ${v.size}`}
                            onClick={() => void handleQuickStockAdjust(p, v, v.stock + 1)}
                            className="px-1 text-muted-foreground hover:text-foreground"
                          >
                            +
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(structuredClone(p));
                        setEditingVersion(p.version);
                        setWizardStep(1);
                        setTab("upload");
                      }}
                      className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium hover:bg-muted"
                    >
                      Edit
                    </button>
                    {p.status !== "archived" ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusToggle(p, "archived")}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-3.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Archive className="size-3" aria-hidden="true" />
                        Archive
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatusToggle(p, "published")}
                        className="rounded-full border border-border px-3.5 py-1.5 text-xs text-foreground hover:bg-muted"
                      >
                        Restore &amp; Publish
                      </button>
                    )}
                    {supabaseLive && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveProduct(p)}
                        className="inline-flex items-center gap-1 rounded-full border border-destructive/30 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="size-3" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === "upload" ? (
        <div className="mt-8 space-y-6 rounded-3xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-muted-foreground">
                Guided Upload · Step {wizardStep} of 5
              </p>
              <h2 className="mt-1 text-xl font-medium tracking-tight">
                {wizardStep === 1 && "1. Garment Details"}
                {wizardStep === 2 && "2. Size, Colour & SKU Variants"}
                {wizardStep === 3 && "3. Photos & Canvas Check"}
                {wizardStep === 4 && "4. Live Rail Preview"}
                {wizardStep === 5 && "5. Review & Publish"}
              </h2>
            </div>
            <div className="flex gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setWizardStep(s)}
                  className={`rounded-full px-3 py-1 text-xs ${
                    wizardStep === s
                      ? "bg-foreground font-medium text-background"
                      : "border border-border bg-background text-muted-foreground"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {wizardStep === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">Product Name *</span>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="e.g. Heavyweight Boxy Tee · Olive"
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">URL Slug</span>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                  placeholder="auto-generated-from-name"
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">Category (Apparel only — No shoes)</span>
                <select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value as ApparelCategory })
                  }
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">Fit</span>
                <select
                  value={draft.fit}
                  onChange={(e) => setDraft({ ...draft, fit: e.target.value as FitType })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                >
                  {FITS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-xs sm:col-span-2">
                <span className="font-medium">Description *</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="Fabric feel, cut, GSM, and styling notes..."
                  className="rounded-2xl border border-border bg-background p-4 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">Material &amp; Weight</span>
                <input
                  type="text"
                  value={draft.material}
                  onChange={(e) => setDraft({ ...draft, material: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">Country of Origin *</span>
                <input
                  type="text"
                  value={draft.countryOfOrigin}
                  onChange={(e) => setDraft({ ...draft, countryOfOrigin: e.target.value })}
                  className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <span className="text-xs font-medium">Collection Tags:</span>
                {(["trending", "popular", "gen-z", "new"] as ProductTag[]).map((tag) => {
                  const has = draft.tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          tags: has ? draft.tags.filter((t) => t !== tag) : [...draft.tags, tag],
                        })
                      }
                      className={`rounded-full px-3 py-1 text-xs ${
                        has
                          ? "bg-foreground text-background"
                          : "border border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={draft.featuredOnRail}
                    onChange={(e) => setDraft({ ...draft, featuredOnRail: e.target.checked })}
                  />
                  <span>Feature on Home Page Clothing Rail (requires top drawing or uploaded photo)</span>
                </label>
              </div>
              {draft.category !== "jeans" && (
                <label className="flex flex-col gap-1.5 text-xs">
                  <span className="font-medium">Placeholder Rail Drawing (when no photo)</span>
                  <select
                    value={draft.railKind ?? "shirt"}
                    onChange={(e) =>
                      setDraft({ ...draft, railKind: e.target.value as GarmentKind })
                    }
                    className="h-10 rounded-full border border-border bg-background px-4 text-sm"
                  >
                    {RAIL_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {wizardStep === 2 && (
            <div className="space-y-4">
              {draft.variants.map((v, idx) => (
                <div
                  key={v.id}
                  className="grid items-end gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-7"
                >
                  <label className="flex flex-col gap-1 text-xs">
                    <span>SKU *</span>
                    <input
                      type="text"
                      value={v.sku}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          variants: draft.variants.map((item, i) =>
                            i === idx ? { ...item, sku: e.target.value } : item,
                          ),
                        })
                      }
                      className="h-9 rounded-full border border-border bg-card px-3 font-mono text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Size</span>
                    <select
                      value={v.size}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          variants: draft.variants.map((item, i) =>
                            i === idx ? { ...item, size: e.target.value as GarmentSize } : item,
                          ),
                        })
                      }
                      className="h-9 rounded-full border border-border bg-card px-3 text-xs"
                    >
                      {SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Colour Name</span>
                    <input
                      type="text"
                      value={v.colorName}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          variants: draft.variants.map((item, i) =>
                            i === idx ? { ...item, colorName: e.target.value } : item,
                          ),
                        })
                      }
                      className="h-9 rounded-full border border-border bg-card px-3 text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Price (₹ INR)</span>
                    <input
                      type="number"
                      min={1}
                      value={Math.round(v.pricePaise / 100)}
                      onChange={(e) => {
                        const rupees = Math.max(1, Number(e.target.value) || 1);
                        const nextPrice = Math.round(rupees * 100);
                        setDraft({
                          ...draft,
                          variants: draft.variants.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  pricePaise: nextPrice,
                                  mrpPaise: Math.max(item.mrpPaise, nextPrice),
                                }
                              : item,
                          ),
                        });
                      }}
                      className="h-9 rounded-full border border-border bg-card px-3 text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>MRP (₹ INR)</span>
                    <input
                      type="number"
                      min={1}
                      value={Math.round(v.mrpPaise / 100)}
                      onChange={(e) => {
                        const rupees = Math.max(1, Number(e.target.value) || 1);
                        setDraft({
                          ...draft,
                          variants: draft.variants.map((item, i) =>
                            i === idx ? { ...item, mrpPaise: Math.round(rupees * 100) } : item,
                          ),
                        });
                      }}
                      className="h-9 rounded-full border border-border bg-card px-3 text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Stock</span>
                    <input
                      type="number"
                      min={0}
                      value={v.stock}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          variants: draft.variants.map((item, i) =>
                            i === idx ? { ...item, stock: Math.max(0, Number(e.target.value)) } : item,
                          ),
                        })
                      }
                      className="h-9 rounded-full border border-border bg-card px-3 text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={draft.variants.length <= 1}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        variants: draft.variants.filter((_, i) => i !== idx),
                      })
                    }
                    className="inline-flex h-9 items-center justify-center rounded-full border border-border text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const nextVar: ProductVariant = {
                    id: `var-${Date.now()}`,
                    sku: `AR-SKU-${String(Date.now()).slice(-5)}`,
                    size: "L",
                    colorName: "Charcoal",
                    colorHex: "#25272A",
                    stock: 5,
                    reservedStock: 0,
                    pricePaise: draft.variants[0]?.pricePaise ?? 179900,
                    mrpPaise: draft.variants[0]?.mrpPaise ?? 199900,
                  };
                  setDraft({ ...draft, variants: [...draft.variants, nextVar] });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium hover:bg-muted"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add Variant
              </button>
            </div>
          )}

          {wizardStep === 3 && (
            <div className="space-y-5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Upload any garment photo (white backdrop, wall, bed, or studio). Our processor automatically removes the background, sharpens fabric detail, trims margins, and exports a crisp <strong>1000×1550</strong> transparent cut-out for both dark &amp; light themes.
                {!primaryVariant?.imageBack && " Missing back photo: front is reused automatically."}
                {!primaryVariant?.imageSide && " Missing side photo: front is shown turned away."}
              </p>

              {/* Background Removal & Clarity Manual Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-background p-4 text-xs">
                <label className="inline-flex items-center gap-2 font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={autoRemoveBg}
                    onChange={(e) => setAutoRemoveBg(e.target.checked)}
                  />
                  <span>Auto Remove Background (Recommended)</span>
                </label>

                <label className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  <span>Cut-Out Sensitivity ({cutoutTolerance})</span>
                  <input
                    type="range"
                    min={12}
                    max={52}
                    value={cutoutTolerance}
                    onChange={(e) => setCutoutTolerance(Number(e.target.value))}
                    className="w-28 accent-foreground"
                  />
                </label>

                {(primaryVariant?.imageFront || primaryVariant?.imageBack || primaryVariant?.imageSide) && (
                  <button
                    type="button"
                    disabled={processingPhoto}
                    onClick={() => void handleReprocessAllPhotos()}
                    className="rounded-full border border-border bg-card px-3.5 py-1.5 font-medium text-foreground hover:bg-muted disabled:opacity-40"
                  >
                    {processingPhoto ? "Processing..." : "Re-Cut Uploaded Photos"}
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    { key: "imageFront", label: "Front Photo (Recommended)" },
                    { key: "imageBack", label: "Back Photo (Optional)" },
                    { key: "imageSide", label: "Side Photo (Optional)" },
                  ] as const
                ).map((slot) => {
                  const previewUrl = primaryVariant?.[slot.key];
                  return (
                    <div key={slot.key} className="flex flex-col gap-2">
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-background p-6 text-center hover:bg-muted/40">
                        <Upload className="size-5 text-muted-foreground" aria-hidden="true" />
                        <span className="text-xs font-medium">{slot.label}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {processingPhoto
                            ? "Cutting out background..."
                            : previewUrl
                              ? "Ready (click to replace)"
                              : "JPG, PNG, WebP, HEIC"}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/heic"
                          className="sr-only"
                          onChange={(e) => void handlePhotoUpload(slot.key, e.target.files?.[0])}
                        />
                      </label>

                      {previewUrl && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex aspect-[200/310] items-center justify-center rounded-xl border border-border bg-[#0e0e0f] p-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={previewUrl} alt={`${slot.label} on dark rail`} className="size-full object-contain" />
                          </div>
                          <div className="flex aspect-[200/310] items-center justify-center rounded-xl border border-border bg-[#f6f5f2] p-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={previewUrl} alt={`${slot.label} on light card`} className="size-full object-contain" />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {photoWarnings.length > 0 && (
                <ul className="space-y-1 rounded-2xl border border-border bg-background p-4 text-xs text-muted-foreground">
                  {photoWarnings.map((w) => (
                    <li key={w}>• {w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {wizardStep === 4 && (
            <div className="overflow-hidden rounded-2xl border border-border bg-background">
              {draft.category === "jeans" && !hasFrontPhoto ? (
                <div className="p-10 text-center text-sm text-muted-foreground">
                  Bottoms (jeans) need an uploaded cut-out photo before appearing on the rail, so they are never mislabeled with a shirt drawing.
                </div>
              ) : (
                <ClothingRailHero
                  items={previewRailItems}
                  hanger={hasFrontPhoto ? "none" : "wood"}
                  eyebrow="Owner Rail Preview"
                  heading={draft.name || "Draft Preview"}
                  caption="Inspect how this piece swings and opens before publishing."
                />
              )}
            </div>
          )}

          {wizardStep === 5 && (
            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                Ready to save <strong>{draft.name || "(missing name)"}</strong> with{" "}
                <strong>{draft.variants.length}</strong> variant(s).
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleSaveProduct(false)}
                  className="rounded-full border border-border bg-background px-5 py-2.5 text-xs font-medium hover:bg-muted"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveProduct(true)}
                  className="rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background hover:opacity-90"
                >
                  Publish to Storefront
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-between border-t border-border pt-4">
            <button
              type="button"
              disabled={wizardStep === 1}
              onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}
              className="rounded-full border border-border px-4 py-1.5 text-xs disabled:opacity-40"
            >
              Previous Step
            </button>
            <button
              type="button"
              disabled={wizardStep === 5}
              onClick={() => setWizardStep((s) => (s < 5 ? ((s + 1) as 1 | 2 | 3 | 4 | 5) : s))}
              className="rounded-full bg-foreground px-4 py-1.5 text-xs font-medium text-background disabled:opacity-40"
            >
              Next Step
            </button>
          </div>
        </div>
      ) : tab === "orders" ? (
        <div className="mt-8 space-y-4">
          <h2 className="text-lg font-medium tracking-tight">Orders &amp; Fulfilment</h2>
          {orders.map((ord) => {
            const allowedNext = getAllowedNextOrderStates(ord.state);
            const draftTrk = trackingDrafts[ord.id] ?? {
              carrier: ord.trackingCarrier ?? "Demo Courier",
              number: ord.trackingNumber ?? "",
            };
            return (
              <div key={ord.id} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-medium">{ord.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {ord.shippingAddressSnapshot.fullName} · {ord.shippingAddressSnapshot.city},{" "}
                      {ord.shippingAddressSnapshot.countryCode} ·{" "}
                      {formatMinorCurrency(ord.chargedTotalMinor, ord.chargedCurrency)}
                    </p>
                  </div>
                  <span className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium uppercase tracking-[0.16em]">
                    {ord.state}
                  </span>
                </div>

                {allowedNext.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                    {allowedNext.includes("shipped") && (
                      <input
                        type="text"
                        placeholder="Tracking # (for ship)"
                        value={draftTrk.number}
                        onChange={(e) =>
                          setTrackingDrafts({
                            ...trackingDrafts,
                            [ord.id]: { ...draftTrk, number: e.target.value },
                          })
                        }
                        className="h-8 rounded-full border border-border bg-background px-3 text-xs"
                      />
                    )}
                    {allowedNext.map((next) => (
                      <button
                        key={next}
                        type="button"
                        onClick={() => void handleOrderTransition(ord, next)}
                        className="rounded-full border border-border bg-background px-3.5 py-1 text-xs font-medium hover:bg-muted"
                      >
                        Mark {next.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : tab === "coupons" ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-lg font-medium tracking-tight">Coupons</h2>
            <form onSubmit={handleAddCoupon} className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Code e.g. FESTIVE15"
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value)}
                className="h-9 flex-1 rounded-full border border-border bg-card px-4 text-xs uppercase"
              />
              <input
                type="number"
                min={1}
                max={70}
                value={newCouponValue}
                onChange={(e) => setNewCouponValue(Number(e.target.value))}
                className="h-9 w-20 rounded-full border border-border bg-card px-3 text-xs"
              />
              <button
                type="submit"
                className="rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background"
              >
                Add % Coupon
              </button>
            </form>
            <ul className="space-y-2">
              {coupons.map((c) => (
                <li
                  key={c.code}
                  className="flex items-center justify-between rounded-2xl border border-border bg-card p-3.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold">{c.code}</span>
                    <p className="text-muted-foreground">{c.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (supabaseLive) {
                        void fetch("/api/extras", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ kind: "coupon", payload: { ...c, active: !c.active } }),
                        }).then(() => loadAll());
                      } else {
                        void mockExtrasRepo
                          .saveCoupon({ ...c, active: !c.active })
                          .then(() => loadAll());
                      }
                    }}
                    className="rounded-full border border-border px-3 py-1"
                  >
                    {c.active ? "Active (Disable)" : "Inactive (Enable)"}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-medium tracking-tight">Review Moderation</h2>
            <ul className="space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-2xl border border-border bg-card p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">
                      {r.authorName} · {r.rating}/5
                    </span>
                    <span className="uppercase tracking-[0.16em] text-muted-foreground">
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-foreground">{r.title}</p>
                  <p className="mt-1 text-muted-foreground">{r.body}</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (supabaseLive) {
                          void fetch("/api/extras", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ kind: "review", reviewId: r.id, status: "approved" }),
                          }).then(() => loadAll());
                        } else {
                          void mockExtrasRepo.moderateReview(r.id, "approved").then(() => loadAll());
                        }
                      }}
                      className="rounded-full border border-border px-3 py-1 hover:bg-muted"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (supabaseLive) {
                          void fetch("/api/extras", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ kind: "review", reviewId: r.id, status: "rejected" }),
                          }).then(() => loadAll());
                        } else {
                          void mockExtrasRepo.moderateReview(r.id, "rejected").then(() => loadAll());
                        }
                      }}
                      className="rounded-full border border-border px-3 py-1 text-muted-foreground hover:text-foreground"
                    >
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          {settings && (
            <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-border bg-card p-6 text-xs">
              <h2 className="text-lg font-medium tracking-tight">Legal, Tax &amp; Shipping Settings</h2>
              <label className="flex flex-col gap-1">
                <span>Store Display Name</span>
                <input
                  type="text"
                  value={settings.storeName}
                  onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                  className="h-9 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Legal Entity Name</span>
                <input
                  type="text"
                  value={settings.legalEntityName}
                  onChange={(e) => setSettings({ ...settings, legalEntityName: e.target.value })}
                  className="h-9 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>GST Number</span>
                <input
                  type="text"
                  value={settings.gstNumber}
                  onChange={(e) => setSettings({ ...settings, gstNumber: e.target.value })}
                  className="h-9 rounded-full border border-border bg-background px-4 font-mono text-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Grievance Officer &amp; Email</span>
                <input
                  type="text"
                  value={settings.grievanceOfficerName}
                  onChange={(e) =>
                    setSettings({ ...settings, grievanceOfficerName: e.target.value })
                  }
                  className="h-9 rounded-full border border-border bg-background px-4 text-sm"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.codEnabled}
                  onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
                />
                <span>Allow Cash on Delivery (India)</span>
              </label>
              <button
                type="submit"
                className="block rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background"
              >
                Save Settings
              </button>
            </form>
          )}

          <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
            <h2 className="text-lg font-medium tracking-tight">Admin Audit Log</h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No admin actions recorded yet in this session.</p>
            ) : (
              <ul className="max-h-96 space-y-2 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <li key={log.id} className="rounded-xl border border-border bg-background p-3">
                    <span className="font-mono text-[10px] text-muted-foreground">{log.action}</span>
                    <p className="mt-0.5 text-foreground">{log.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

