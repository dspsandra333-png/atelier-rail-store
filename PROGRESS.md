# Progress Log

## Done (All 10 Build Steps Complete in DEMO MODE)
- **Step 1 (Setup & Design Lock):** Next.js 16.4.6 (App Router, TypeScript strict), Tailwind v4, shadcn/ui, `tw-animate-css`, `lucide-react`. `components/ui/product-rail-gallery.tsx` and `demo.tsx` preserved 100% unchanged.
- **Step 2 (Theme, Header, Footer, Home):** Light/dark `ThemeToggle` (`useSyncExternalStore`), sticky `SiteHeader` (`DEMO MODE` badge, search, wishlist/bag counters, account, owner link, mobile menu), `SiteFooter`, and `HomeStorefront` wrapping `ClothingRailHero` with INR demo items, outside `"View product"` link via `onOpenChange`, Categories (**Shirts, T-Shirts, Denims, Jeans, Baggy Fits, Trending & Popular**), underline-grow collection filters, Try-On teaser, **What Makes Us Special**, and **About Us**.
- **Step 3 (Data Layer, `/shop`, `/product/[slug]`):**
  - Strict domain types (`types/store.ts`), repository interfaces (`lib/data/interfaces.ts`: `ProductRepo`, `OrderRepo`, `UserRepo`, `ImageStore`, `PaymentProvider`, `StoreExtrasRepo`), integer minor-unit math (`lib/money.ts`), order state machine (`lib/order-state.ts`), and Demo Mode mock repos (`lib/data/mock-repos.ts`, `lib/data/mock-store.ts`).
  - Interactive `/shop` catalogue (`components/catalogue-view.tsx`) with search, category/fit/tag/origin/in-stock filters, sort, pagination, and loading/empty/error states.
  - Full `/product/[slug]` (`components/product-detail-view.tsx`) with Front/Back/Side switcher, variant picker, live stock, Add to Bag, Wishlist toggle, India legal disclosures, and verified buyer review submission.
- **Step 4 (Owner `/admin`):** MFA-gated Demo Owner portal (`components/admin-dashboard.tsx`) with 5-step guided product upload (Details, Variants/SKU validation, Magic-byte image check + EXIF strip + Canvas transparency/aspect warnings, Live `ClothingRailHero` rail preview, Draft/Publish with version conflict protection), Archive/Restore, Order state transitions + tracking, Coupon & Review moderation, Shop Settings, and Audit Log.
- **Step 5 (Cart & Wishlist):** Working `/cart` (`components/cart-view.tsx`) and `/wishlist` (`components/wishlist-view.tsx`) backed by `StoreProvider` (`useSyncExternalStore`) with live stock checks and coupon validation (`RAIL10`, `BAGGY250`, expired-coupon handling).
- **Step 6 (Demo Auth & Account/DPDP):** `/signin` (`components/signin-view.tsx`, non-enumerating password reset notice) and `/account/orders` (`components/account-view.tsx`) with order history, local timezone formatting, tracking, printable GST tax invoice modal, return/exchange requests, and DPDP data export / deletion controls.
- **Step 7 (Checkout & Payments):** `/checkout` (`components/checkout-view.tsx`) with atomic stock reservation & restore on failure, Indian gateway (Razorpay proposed) + Cash on Delivery (PIN prefix & max amount rules) for India (`INR`), and foreign-currency PayPal (`USD`/`EUR`/`GBP`, locked exchange rate, import duties notice, hidden for India-to-India orders).
- **Step 8 (Virtual Try-On):** `/try-on` (`components/tryon-studio.tsx`) with mandatory 18+ & explicit consent gates, Mode A/C photo preview (magic-byte check, async job lifecycle, cancel/retry/delete, daily cap) and Mode B live camera (starts only on tap, stops on close/unmount/tab hide, front/back flip, mirror toggle, non-HTTPS/in-app browser warnings, `"Preview only; real fit and colour may differ"`).
- **Step 9 (Size Guide, Reviews, Tracking, Returns, Coupons):** Interactive cm/inch `/size-guide` + quick top fit helper (`components/size-guide-view.tsx`), moderated reviews, order tracking, return/exchange workflow, and coupons.
- **Step 10 (Legal, Security, SEO):** Complete `/about`, `/contact`, `/grievance` (48-hour acknowledgement & ticket number + complaint copy), `/shipping`, `/returns`, `/privacy`, `/terms`, `/not-found`, `/error`, `/offline`, `app/robots.ts` (blocks `/admin`, `/cart`, `/checkout`, `/signin`, `/account`), `app/sitemap.ts`, and security headers in `next.config.ts`.

## Verification Output (After Final Edit)
- `npm run typecheck`: Passed (0 errors).
- `npm run lint`: Passed (0 errors; 2 pre-existing warnings inside locked `components/ui/product-rail-gallery.tsx`).
- `npm test` (`vitest run`): 21/21 passed across 3 files (`tests/home-data.test.ts`, `tests/catalogue.test.ts`, `tests/security-and-edge-cases.test.ts`).
- `npm run build` (`next build`): Passed (48/48 static/partial/dynamic pages & API routes generated).
- `npx playwright test --reporter=list`: 5/5 passed in real Chromium (`30.6s`), with 0 console/page errors.

## Recent Updates
- **Automatic Cut-Out & Watermark Pruning for Legacy JPGs (`components/store-context.tsx` + `lib/garment-cutout.ts`):**
  - `StoreProvider` automatically detects opaque `.jpg`/`.jpeg` garment images fetched from Supabase (including previously uploaded items), removes their backgrounds + detached watermarks/specks via connected-component pruning in memory, and renders crisp `1000×1550` transparent PNG cut-outs seamlessly on Home, `/shop`, `/product/[slug]`, and `/try-on` without requiring manual re-upload.
- **Automatic Studio Cut-Out & HD Clarity Pipeline (`lib/garment-cutout.ts` + `/admin` Step 3):**
  - Any uploaded garment photo (white backdrop, beige wall, bedroom, studio) now automatically gets its background removed via edge-seeded flood fill + Sobel edge barriers + border feathering/decontamination, trimmed to garment edges, anchored at hanger height on an HD `1000×1550` (`200:310`) transparent PNG canvas, and sharpened via foreground unsharp-mask clarity before uploading to Supabase Storage.
  - Added **Auto Remove Background** toggle, **Cut-Out Sensitivity slider**, **Dark & Light theme previews**, and 1-click **Re-Cut Uploaded Photos** inside `/admin` Guided Upload Step 3 (with safe owner-only `GET /api/upload?fetch=...` proxy so existing Supabase JPGs can be cleaned into transparent PNGs without re-selecting files).
  - Upgraded `GarmentPreview` (`components/garment-preview.tsx`) and `app/globals.css` with smooth antialiased typography, subtle studio card gradients, and soft drop shadows.
  1. **Owner sign-in redirect & live detection:** `SignInView` (`components/signin-view.tsx`) now reads `?next=/admin`, verifies live Supabase health before falling back to Demo Mode, displays **Owner Studio Sign In** when coming from `/admin`, routes `role: "owner"` straight to `/admin`, and clearly flags non-owner buyer accounts if used at `/admin`.
  2. **Cold-start India latency timeouts:** Measured `1.71s` cold latency to Supabase; raised server/client fetch timeouts (`3s`–`6s`), added `cache: "no-store"`, prevented null-health re-fetch stalls, and deduplicated `/api/health/supabase` calls so live sessions never accidentally drop into Demo buyer mode.
  3. **Variant MRP editor in `/admin`:** Added an explicit `MRP (₹ INR)` field in Guided Upload Step 2 (`components/admin-dashboard.tsx`) and auto-aligned `mrpPaise >= pricePaise` so items priced above ₹1,999 save cleanly to Postgres without violating `mrp_paise >= price_paise`.
  4. **Header/Footer Demo badge & mobile/laptop Owner link:** `SiteHeader` and `SiteFooter` hide `DEMO MODE` automatically once `supabaseLive` is true; `/try-on` and `/product/[slug]` wait for `storeReady` and load live Supabase products.
  5. **API safety guards:** `POST /api/products` checks cross-product SKU conflicts before replacing variants; `POST /api/orders` restores decremented stock if order insertion fails.

## Remaining Manual Setup Outside Code
1. **Run `supabase/schema.sql` once** inside your Supabase Dashboard -> SQL Editor (creates tables, RLS policies, and `garment-photos` public storage bucket).
2. **Auth & OAuth (Supabase Authentication -> Sign In / Providers):** Configure Redirect URL (`https://your-domain.com/auth/callback` & `http://localhost:3000/auth/callback`) and enable Google / Facebook / Phone SMS credentials if you want those buttons active.
3. **Live Online Payments:** Supply `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` (India UPI/cards) and `PAYPAL_CLIENT_ID` + `PAYPAL_CLIENT_SECRET` (international) in `.env.local` / hosting env vars before turning on non-COD checkout in live mode.
4. **AI Photo Try-On (Mode C) & Legal Review:** Choose a commercially licensed try-on API and finalize GSTIN, HSN codes, grievance officer details, IEC export code, and legal policies with professionals.
