"use client";

import * as React from "react";
import {
  mockExtrasRepo,
  mockProductRepo,
  mockUserRepo,
  STORE_EVENTS,
} from "@/lib/data/mock-repos";
import { DEFAULT_SHOP_SETTINGS, INITIAL_PRODUCTS } from "@/lib/data/mock-store";
import { processGarmentPhoto } from "@/lib/garment-cutout";
import type { CartItem, Product, ShopSettings, UserAccount } from "@/types/store";

const CART_KEY = "atelier_demo_cart_v1";
const WISHLIST_KEY = "atelier_demo_wishlist_v1";
const CART_EVENT = "atelier-cart-change";
const WISHLIST_EVENT = "atelier-wishlist-change";

const EMPTY_CART: CartItem[] = [];
const EMPTY_WISHLIST: string[] = [];

let cachedCartRaw: string | null = null;
let cachedCartVal: CartItem[] = EMPTY_CART;
let cachedWishRaw: string | null = null;
let cachedWishVal: string[] = EMPTY_WISHLIST;

function readCartSnapshot(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_CART;
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    if (!raw) {
      cachedCartRaw = null;
      cachedCartVal = EMPTY_CART;
      return EMPTY_CART;
    }
    if (raw === cachedCartRaw) return cachedCartVal;
    cachedCartRaw = raw;
    cachedCartVal = JSON.parse(raw) as CartItem[];
    return cachedCartVal;
  } catch {
    return cachedCartVal;
  }
}

function readWishlistSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_WISHLIST;
  try {
    const raw = window.localStorage.getItem(WISHLIST_KEY);
    if (!raw) {
      cachedWishRaw = null;
      cachedWishVal = EMPTY_WISHLIST;
      return EMPTY_WISHLIST;
    }
    if (raw === cachedWishRaw) return cachedWishVal;
    cachedWishRaw = raw;
    cachedWishVal = JSON.parse(raw) as string[];
    return cachedWishVal;
  } catch {
    return cachedWishVal;
  }
}

function getServerCart(): CartItem[] {
  return EMPTY_CART;
}

function getServerWishlist(): string[] {
  return EMPTY_WISHLIST;
}

function subscribeCart(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CART_KEY) cb();
  };
  window.addEventListener(CART_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CART_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribeWishlist(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === WISHLIST_KEY) cb();
  };
  window.addEventListener(WISHLIST_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(WISHLIST_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

function writeCart(items: CartItem[]): void {
  const raw = JSON.stringify(items);
  cachedCartRaw = raw;
  cachedCartVal = items;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CART_KEY, raw);
    } catch {
      // Ignore blocked storage
    }
    window.dispatchEvent(new Event(CART_EVENT));
  }
}

function writeWishlist(items: string[]): void {
  const raw = JSON.stringify(items);
  cachedWishRaw = raw;
  cachedWishVal = items;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(WISHLIST_KEY, raw);
    } catch {
      // Ignore blocked storage
    }
    window.dispatchEvent(new Event(WISHLIST_EVENT));
  }
}

interface SupabaseHealthState {
  configured: boolean;
  connected: boolean;
  tablesReady: boolean;
  bucketReady: boolean;
  message: string;
}

interface StoreContextValue {
  cart: CartItem[];
  wishlist: string[];
  user: UserAccount | null;
  products: Product[];
  settings: ShopSettings;
  storeReady: boolean;
  supabaseLive: boolean;
  supabaseHealth: SupabaseHealthState | null;
  cartCount: number;
  wishlistCount: number;
  addToCart: (productId: string, variantId: string, quantity?: number) => void;
  updateCartQty: (productId: string, variantId: string, quantity: number) => void;
  removeFromCart: (productId: string, variantId: string) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => boolean;
  isWishlisted: (productId: string) => boolean;
  refreshUser: () => Promise<UserAccount | null>;
  refreshProducts: () => Promise<void>;
}

const StoreContext = React.createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const cart = React.useSyncExternalStore(subscribeCart, readCartSnapshot, getServerCart);
  const wishlist = React.useSyncExternalStore(subscribeWishlist, readWishlistSnapshot, getServerWishlist);
  const [user, setUser] = React.useState<UserAccount | null>(null);
  const [products, setProducts] = React.useState<Product[]>(INITIAL_PRODUCTS);
  const [settings, setSettings] = React.useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [supabaseHealth, setSupabaseHealth] = React.useState<SupabaseHealthState | null>(null);
  const supabaseHealthRef = React.useRef<SupabaseHealthState | null>(null);
  const cutoutCacheRef = React.useRef<Map<string, string>>(new Map());
  const [storeReady, setStoreReady] = React.useState(false);

  const applyCachedCutouts = React.useCallback((list: Product[]): Product[] => {
    const cache = cutoutCacheRef.current;
    if (cache.size === 0) return list;
    return list.map((p) => ({
      ...p,
      variants: p.variants.map((v) => ({
        ...v,
        imageFront: (v.imageFront && cache.get(`front:${v.imageFront}`)) ?? v.imageFront,
        imageBack: (v.imageBack && cache.get(`back:${v.imageBack}`)) ?? v.imageBack,
        imageSide: (v.imageSide && cache.get(`side:${v.imageSide}`)) ?? v.imageSide,
      })),
    }));
  }, []);

  const upgradeOpaquePhotosInBackground = React.useCallback(
    async (list: Product[], isActive: () => boolean) => {
      const jobs: { view: "front" | "back" | "side"; url: string; key: string }[] = [];
      const seen = new Set<string>();
      for (const p of list) {
        if (p.status !== "published") continue;
        for (const v of p.variants) {
          const entries: ["front" | "back" | "side", string | undefined][] = [
            ["front", v.imageFront],
            ["back", v.imageBack],
            ["side", v.imageSide],
          ];
          for (const [view, url] of entries) {
            const key = `${view}:${url}`;
            if (
              url &&
              url.startsWith("http") &&
              /\.(jpe?g)(\?|$)/i.test(url) &&
              !cutoutCacheRef.current.has(key) &&
              !seen.has(key)
            ) {
              seen.add(key);
              jobs.push({ view, url, key });
            }
          }
        }
      }
      if (jobs.length === 0) return;

      let changed = false;
      await Promise.all(
        jobs.map(async ({ view, url, key }) => {
          try {
            const processed = await processGarmentPhoto(url, {
              view,
              removeBackground: true,
              tolerance: 24,
              enhanceClarity: true,
            });
            cutoutCacheRef.current.set(key, processed.dataUrl);
            changed = true;
          } catch {
            // Keep original URL safely if processing fails
          }
        }),
      );
      if (changed && isActive()) {
        setProducts((prev) => applyCachedCutouts(prev));
      }
    },
    [applyCachedCutouts],
  );

  const supabaseLive = Boolean(supabaseHealth?.connected && supabaseHealth?.tablesReady);

  const refreshUser = React.useCallback(async (): Promise<UserAccount | null> => {
    try {
      const authRes = await fetch("/api/auth/me", {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      const authJson = (await authRes.json()) as { mode: string; user: UserAccount | null };
      if (authJson.user) {
        setUser(authJson.user);
        return authJson.user;
      }
      if (authJson.mode === "supabase") {
        let health = supabaseHealthRef.current;
        if (!health) {
          const healthRes = await fetch("/api/health/supabase", {
            cache: "no-store",
            signal: AbortSignal.timeout(4000),
          });
          health = (await healthRes.json()) as SupabaseHealthState;
          supabaseHealthRef.current = health;
          setSupabaseHealth(health);
        }
        if (health.connected && health.tablesReady) {
          setUser(null);
          return null;
        }
      }
    } catch {
      // Fallback to Demo Mode user
    }
    const localUser = await mockUserRepo.getCurrentUser();
    setUser(localUser);
    return localUser;
  }, []);

  const refreshProducts = React.useCallback(async () => {
    try {
      const res = await fetch("/api/products", {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { source: string; products: Product[] };
      if (json.source === "supabase") {
        const mapped = applyCachedCutouts(json.products);
        setProducts(mapped);
        void upgradeOpaquePhotosInBackground(json.products, () => true);
        return;
      }
    } catch {
      // Fallback below
    }
    const local = await mockProductRepo.list();
    setProducts(local);
  }, [applyCachedCutouts, upgradeOpaquePhotosInBackground]);

  React.useEffect(() => {
    let active = true;
    const syncAll = async () => {
      const [rawHealth, authJson, localUser, localProds, localShop] = await Promise.all([
        fetch("/api/health/supabase", { cache: "no-store", signal: AbortSignal.timeout(5000) })
          .then((r) => r.json() as Promise<SupabaseHealthState>)
          .catch(() => null),
        fetch("/api/auth/me", { cache: "no-store", signal: AbortSignal.timeout(5000) })
          .then((r) => r.json() as Promise<{ mode: string; user: UserAccount | null }>)
          .catch(() => ({ mode: "unconfigured", user: null })),
        mockUserRepo.getCurrentUser(),
        mockProductRepo.list(),
        mockExtrasRepo.getSettings(),
      ]);
      if (!active) return;

      const health: SupabaseHealthState = rawHealth ?? {
        configured: true,
        connected: false,
        tablesReady: false,
        bucketReady: false,
        message: "Could not reach Supabase right now. Running in Demo Mode.",
      };
      supabaseHealthRef.current = health;
      setSupabaseHealth(health);
      const liveTables = Boolean(health.connected && health.tablesReady);

      if (authJson.user) {
        setUser(authJson.user);
      } else if (liveTables) {
        setUser(null);
      } else {
        setUser(localUser);
      }

      if (!liveTables) {
        setProducts((prev) =>
          JSON.stringify(prev) === JSON.stringify(localProds) ? prev : localProds,
        );
        setSettings((prev) =>
          JSON.stringify(prev) === JSON.stringify(localShop) ? prev : localShop,
        );
        setStoreReady(true);
        return;
      }

      const [remoteProds, remoteShop] = await Promise.all([
        fetch("/api/products", { cache: "no-store", signal: AbortSignal.timeout(6000) })
          .then((r) => r.json() as Promise<{ source: string; products: Product[] }>)
          .catch(() => ({ source: "demo", products: [] })),
        fetch("/api/settings", { cache: "no-store", signal: AbortSignal.timeout(6000) })
          .then((r) => r.json() as Promise<{ source: string; settings: ShopSettings | null }>)
          .catch(() => ({ source: "demo", settings: null })),
      ]);
      if (!active) return;

      const nextProdsRaw = remoteProds.source === "supabase" ? remoteProds.products : localProds;
      const nextProds = applyCachedCutouts(nextProdsRaw);
      setProducts((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextProds) ? prev : nextProds,
      );
      if (remoteProds.source === "supabase") {
        void upgradeOpaquePhotosInBackground(nextProdsRaw, () => active);
      }

      const nextShop =
        remoteShop.source === "supabase" && remoteShop.settings ? remoteShop.settings : localShop;
      setSettings((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextShop) ? prev : nextShop,
      );
      setStoreReady(true);
    };

    void syncAll();

    const onProducts = () => {
      void refreshProducts();
    };
    const onSettings = () => {
      void fetch("/api/settings", { cache: "no-store", signal: AbortSignal.timeout(6000) })
        .then((r) => r.json())
        .then((res) => {
          if (active && res?.source === "supabase" && res.settings) {
            setSettings(res.settings as ShopSettings);
          } else {
            void mockExtrasRepo.getSettings().then((s) => {
              if (active) setSettings(s);
            });
          }
        })
        .catch(() => {
          void mockExtrasRepo.getSettings().then((s) => {
            if (active) setSettings(s);
          });
        });
    };
    const onUser = () => {
      void refreshUser();
    };
    const onStorage = () => syncAll();

    window.addEventListener(STORE_EVENTS.products, onProducts);
    window.addEventListener(STORE_EVENTS.settings, onSettings);
    window.addEventListener(STORE_EVENTS.user, onUser);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener(STORE_EVENTS.products, onProducts);
      window.removeEventListener(STORE_EVENTS.settings, onSettings);
      window.removeEventListener(STORE_EVENTS.user, onUser);
      window.removeEventListener("storage", onStorage);
    };
  }, [applyCachedCutouts, refreshProducts, refreshUser, upgradeOpaquePhotosInBackground]);

  const addToCart = React.useCallback((productId: string, variantId: string, quantity = 1) => {
    const safeQty = Math.max(1, Math.min(10, Math.floor(quantity)));
    const prev = readCartSnapshot();
    const idx = prev.findIndex((i) => i.productId === productId && i.variantId === variantId);
    const next = [...prev];
    if (idx >= 0) {
      const existing = next[idx]!;
      next[idx] = { ...existing, quantity: Math.min(10, existing.quantity + safeQty) };
    } else {
      next.push({
        productId,
        variantId,
        quantity: safeQty,
        addedAtUtc: new Date().toISOString(),
      });
    }
    writeCart(next);
  }, []);

  const updateCartQty = React.useCallback((productId: string, variantId: string, quantity: number) => {
    const prev = readCartSnapshot();
    const next =
      quantity <= 0
        ? prev.filter((i) => !(i.productId === productId && i.variantId === variantId))
        : prev.map((i) =>
          i.productId === productId && i.variantId === variantId
            ? { ...i, quantity: Math.min(10, Math.floor(quantity)) }
            : i,
        );
    writeCart(next);
  }, []);

  const removeFromCart = React.useCallback((productId: string, variantId: string) => {
    const prev = readCartSnapshot();
    writeCart(prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  }, []);

  const clearCart = React.useCallback(() => {
    writeCart([]);
  }, []);

  const toggleWishlist = React.useCallback((productId: string) => {
    const prev = readWishlistSnapshot();
    const exists = prev.includes(productId);
    const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
    writeWishlist(next);
    return !exists;
  }, []);

  const isWishlisted = React.useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist],
  );

  const value = React.useMemo<StoreContextValue>(
    () => ({
      cart,
      wishlist,
      user,
      products,
      settings,
      storeReady,
      supabaseLive,
      supabaseHealth,
      cartCount: cart.reduce((sum, item) => sum + item.quantity, 0),
      wishlistCount: wishlist.length,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted,
      refreshUser,
      refreshProducts,
    }),
    [
      cart,
      wishlist,
      user,
      products,
      settings,
      storeReady,
      supabaseLive,
      supabaseHealth,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted,
      refreshUser,
      refreshProducts,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = React.useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider.");
  return ctx;
}
