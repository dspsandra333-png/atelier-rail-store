# CLAUDE.md: Single-seller fashion store with virtual try-on

## 0. How to work with me
- I am a student and a beginner. I know a little Python; TypeScript and React are new to me.
- Explain in simple English. Work on ONE small task, then stop and wait.
- Before editing: say which files will change and why. After: explain, then ask me one check question.
- Run type check, lint, tests and build before saying "done". Show the real output.
- Never invent a library API, price, law or test result. If unsure, check the official docs or say so.
- Ask before: adding a paid service, a new dependency, deleting files, or changing the database shape.
- Keep PROGRESS.md: done, broken, next step, open questions.

## 1. Product
- A real online clothing shop for ONE seller (the owner). Buyers browse, try on and buy.
- Sells shirts, t-shirts and other fashion items. NO SHOES.
- Market: India (INR). International buyers pay by PayPal.
- I am not the owner. The owner must add and manage everything without editing code.
- No product photos yet. Never hard-code products, prices, brand names or shop details.

## 2. DESIGN LOCK (highest priority)
- Source of truth: `components/ui/product-rail-gallery.tsx` and `demo.tsx`, pasted by me unchanged.
- NEVER edit, reformat, "improve" or replace these two designs: theme, animation, physics, layout, style.
- Feed the component through its props only. Wrap it; do not modify it.
- If it fails to compile or needs a change, STOP, show the error and the smallest fix, and wait for my yes.
- If the files are missing, ask me to paste them. Do not recreate them from memory.
- demo.tsx is a reference. Real pages pass real data; its images, brands and $ prices must not ship.
- Do not swap its built-in SVG icons for another icon library. Use lucide-react only in new pages.

### Design language for all NEW pages (inspired by the rail)
- Use only theme tokens: background, foreground, muted-foreground, card, border, ring. Light and dark.
- Calm, editorial look: generous space, centred headings, small uppercase eyebrow with wide tracking.
- Headings medium weight, tight tracking. Pill buttons and chips. Thin borders, soft shadows.
- Underline-grow tabs (like Front / Back), 300-700 ms eased motion, hang-tag style price labels.
- Respect prefers-reduced-motion. No new colour palette or animation library without asking.

### Facts about the component (work around them, do not edit)
- Needs React, TypeScript, Tailwind CSS v4, shadcn tokens, and `tw-animate-css` for `animate-in`.
- Needs a client component. Keep the `items` array reference stable (memoise it).
- Built-in drawings (`kind`: tee, knit, hoodie, shirt, jacket, coat) are placeholders when `image` is absent.
- Photos: transparent cut-outs on a 200x310 canvas; front, back and side share canvas and scale.
- Empty `items` has no empty state: render one outside it.
- Show about 8-12 featured items on the rail. Full catalogue goes in a grid with pagination.
- Its detail view has no "Add to cart". Offer "View product" outside it (use `onOpenChange` to remember
  the item, show the link after closing). A button inside the view requires my approval first.
- The demo "Shop the edit" button does nothing: pass a real link through the `action` prop.
- Items without a suitable drawing (trousers, dresses) need a photo. Never mislabel them with a wrong shape.

## 3. Tech
- Next.js (App Router), TypeScript strict, Tailwind v4, shadcn/ui, Zod, React Hook Form.
- Tests: Vitest (logic), Playwright (user flows).
- Setup: `npx create-next-app@latest`, then `npx shadcn@latest init`. Component folder: `components/ui`
  (shadcn imports expect `@/components/ui`).
- Folders: `app/` routes, `components/` UI, `lib/` logic, `lib/data/` data access, `types/`, `tests/`.

### Backend: NOT DECIDED
- Do not choose or install one without me. Put all data access behind typed interfaces in `lib/data/`
  (ProductRepo, OrderRepo, UserRepo, ImageStore, PaymentProvider).
- Build a mock adapter first. Mark the app "DEMO MODE" while the mock is active.
- Mock mode is NOT secure: no real passwords, personal data, payments or public selling.
- Before launch, remind me that we need: server, database, auth, image storage, email/SMS, payments.
- Money, stock, discounts and permissions are decided on the server. Never trust the browser.

## 4. Pages
Buyer:
- Home (rail hero + categories), catalogue (search, filter, sort), product (gallery, size, stock, try-on)
- Size guide, wishlist, cart, checkout, order success / pending / failed
- Sign in, account, addresses, order history and tracking, return/exchange request, reviews
- About, contact, grievance, shipping, returns and refunds, privacy, terms, 404, error, offline
Owner (`/admin`, protected):
- Dashboard, product add/edit/archive, variants and stock, image upload with preview, categories
- Orders (confirm, pack, ship, deliver, cancel, refund), returns, coupons, review moderation
- Shop settings: legal name, address, contact, grievance officer, GST number, shipping fees, policies
Every page needs loading, empty, error and success states.

## 5. Data rules
- Product -> variants (size + colour), each with its own SKU, stock and images.
- Money is an integer in minor units (paise, cents) with a currency code. Never use floats.
- Orders keep a SNAPSHOT of name, price, tax, discount and address at purchase time.
- Archive products that have orders; never hard-delete them.
- Store timestamps in UTC; display in the viewer's time zone.
- Order states: created, payment_pending, paid, cod_confirmed, packed, shipped, delivered,
  cancelled, return_requested, returned, refunded. Reject impossible transitions.

## 6. Owner product upload
- Guided steps: details, variants, photos (front required, back and side optional), preview, publish.
- Draft until required fields are complete. Preview on the rail before publishing.
- Accept JPG, PNG, WebP, HEIC; check real file type and size; reject SVG. Strip EXIF/GPS.
- Fix rotation, resize, compress, make thumbnails. Offer background removal with manual check.
- Warn on blur, low resolution, missing transparency or mismatched canvas.
- Missing back photo: front is reused, so tell the owner. Missing side photo: front shown turned away.
- Handle failed or interrupted uploads, duplicate SKU, negative price or stock, very long text,
  accidental publish, and two admin tabs editing the same product (version check).

## 7. Virtual try-on (both modes, tops first)
Build order: (A) photo upload with mock result, (B) live camera, (C) AI photo result.
Live camera:
- Pose detection in the browser (MediaPipe Pose Landmarker or similar) + 2D garment overlay.
- Video stays on the device. Ask for camera only after the buyer taps "Try on".
- Anchor on shoulders and hips; smooth jitter; hide overlay when confidence is low.
- Stop camera tracks on close, route change and tab hide.
Photo:
- Needs a full or upper-body photo. Show a pose example and let the buyer retake or delete.
- AI generation happens server-side only; API keys never reach the browser.
- Check the licence before using any model or API. IDM-VTON and CatVTON weights are listed as
  CC BY-NC-SA 4.0 (non-commercial), so they are not suitable for this real shop as released.
- Async job with progress, timeout, retry, cancel, rate limit and a per-day cost cap.
Always:
- Label results "Preview only; real fit and colour may differ". Never claim a size fits from an overlay.
- Explicit consent before processing. Do not store photos by default; if saved, show expiry and delete.
- Never use buyer photos for training or marketing. Do not run face recognition.
- Adults only for photo try-on; a child's data needs verifiable parental consent, so do not offer it.
- Block nudity and abusive uploads; never generate revealing output.
Handle: permission denied or later revoked, no camera, camera busy, in-app browsers (Instagram, WhatsApp),
no HTTPS, front/back switch, mirrored preview, rotation, low light, backlight, no person, several people,
side or seated pose, arms crossed, hair or bags covering clothes, loose clothing, partial body, wheelchair
users and different body shapes, all skin tones, weak phones (lower frame rate), battery and heat,
model download failure, slow network. Always keep normal shopping usable if try-on fails.

## 8. Payments
- Never see, log or store card numbers, CVV, UPI PIN or OTP. Use the provider's hosted checkout.
- India: UPI, cards, net banking through an Indian gateway (Razorpay proposed; confirm with me).
- Cash on delivery: proposed; owner can switch it off or limit by PIN code and amount (confirm with me).
- International: PayPal. PayPal does not support India-to-India payments, so never show it for them.
- PayPal checkout needs a supported foreign currency, not INR. Show the exact charged currency and amount.
  Owner sets foreign prices or an exchange rule; lock the rate on the order.
- International selling needs export setup (IEC for goods, purpose code). Remind the owner.
- Sandbox/test keys until I approve going live. Secrets only in environment variables.
- Server calculates the total. An order is paid only after a verified signature / webhook,
  with amount and currency matched.
- Webhooks: verify, process once (idempotent), tolerate duplicates, delay and wrong order.
Handle: double click, refresh, back button, closed tab, money debited but order pending, late success
after timeout, failed or cancelled payment, partial refund, double refund, chargeback, dispute,
price or stock change during checkout, expired coupon, last item bought by two people
(reserve with expiry, atomic stock update, auto-refund if oversold), COD refusal.

## 9. Legal (India first; owner must confirm with a professional)
- E-commerce rules: show legal name, address, customer care and grievance officer contacts.
  Acknowledge complaints within 48 hours, resolve within one month, give a copy of the complaint,
  issue a ticket number. Amendments apply from 1 January 2027; check the current text.
- Product page: total price with taxes and charges, MRP, country of origin, importer if imported,
  seller details, material, size, return, refund, warranty and delivery terms.
- Country-of-origin search filter for imported goods is required from 1 July 2027.
- No dark patterns: no fake timers, fake stock, preselected extras, hidden fees or hard cancellation.
- GST invoices with correct details (confirm tax rates and HSN codes with an accountant).
- DPDP Act and Rules: main duties start 13 May 2027. Build now: clear notice, consent, withdraw,
  access, correct, delete, retention limits, breach plan.
- International: privacy rights and import duties vary. Say who pays duties. Owner picks allowed countries.

## 10. Security
- Server-side authorisation on every request; users can never read another user's orders (IDOR).
- Owner account: MFA. No default admin password.
- Validate all input with Zod on server. Prevent XSS, SQL injection, CSRF, SSRF, open redirects.
- Rate limit login, OTP, signup, coupons, reviews, try-on and checkout.
- Do not reveal whether an email is registered. Expiring, single-use reset links.
- Secure cookies, security headers, CSP (allow only needed camera, payment and model sources).
- No secrets or personal data in git, URLs or logs. Audit log for admin actions.
- Backups with a tested restore. Dependency checks.

## 11. Edge-case checklist (check the relevant group for every feature)
- Input: empty, spaces only, very long, emoji, Indian languages, pasted HTML, wrong type, negative, zero.
- Network: slow, offline, timeout, retry, duplicate request, partial response, server 500, rate limited.
- Session: expired mid-checkout, two tabs, two devices, logout elsewhere, guest cart merge on login,
  blocked or full storage, cookies disabled.
- Catalogue: zero results, one item, thousands, broken image, sold out, deleted item in cart or wishlist,
  invalid URL, special characters in search.
- Cart: quantity over stock, price changed, coupon stacking, total below zero, minimum order.
- Address: invalid or unserviceable PIN code, long lines, no house number, foreign formats,
  international phone codes. Do not force Indian formats on international buyers.
- Delivery: courier delay, lost, damaged, wrong item, failed attempt, address change after order.
- Accounts: duplicate signup, unverified email, account deletion with open orders.
- Messages: email or SMS fails; order still succeeds and message retries.
- Reviews: only verified buyers, one per item, spam and abuse moderation, owner cannot fake reviews.
- Devices: 320 px width to large desktop, touch, mouse, keyboard, landscape, zoom 200%, old browsers.
- Accessibility: WCAG 2.2 AA, alt text, focus visible, screen reader labels, contrast, no colour-only meaning.
- Time: festival sale traffic, coupon expiry at midnight IST, wrong device clock.
- Failure: third-party outage, quota exhausted, free-tier limit, disk or storage full. Show a clear message.
New cases will appear. When you find one, add it to PROGRESS.md and write a test.

## 12. Quality
- Mobile first. Targets: LCP under 2.5 s, INP under 200 ms, CLS under 0.1.
- Load try-on code and models only when used. Optimised images. Rail below the fold lazy-loads.
- SEO: titles, descriptions, product structured data, sitemap; never index admin or checkout.
- Tests required for totals, tax, coupons, stock, order states, permissions and webhooks.

## 13. Build order (finish and test each before the next)
1. Setup, paste the design, run it unchanged.
2. Theme tokens, header, footer, home.
3. Types, mock data layer, catalogue and product pages.
4. Owner product upload and management.
5. Cart and wishlist.
6. Choose backend with me; auth and database.
7. Checkout, test payments, orders, invoices.
8. Try-on A, B, then C.
9. Size recommendation, reviews, tracking, returns, coupons.
10. Security, legal, accessibility, performance review; then launch checklist.
Later only if asked: outfit suggestions, AI shopping assistant.

## 14. Definition of done
Works on phone and desktop; all states handled; relevant edge cases tested; type check, lint, tests and
build pass; design lock respected; PROGRESS.md updated.