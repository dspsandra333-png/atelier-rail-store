-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'buyer' check (role in ('buyer', 'owner')),
  consent_marketing boolean not null default false,
  consent_tryon boolean not null default false,
  addresses jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. Products & Variants (NO shoes)
create table if not exists public.products (
  id text primary key,
  slug text unique not null,
  name text not null,
  description text not null,
  category text not null check (category in ('shirts', 't-shirts', 'denims', 'jeans', 'knitwear', 'outerwear')),
  fit text not null,
  tags text[] not null default '{}',
  rail_kind text,
  featured_on_rail boolean not null default false,
  material text not null,
  fabric_weight text not null,
  country_of_origin text not null,
  importer_name text,
  care_instructions text not null,
  hsn_code text not null,
  gst_rate_percent integer not null default 12,
  return_window_days integer not null default 14,
  warranty_note text not null default '',
  delivery_estimate text not null default '2-5 business days across India',
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  sku text unique not null,
  size text not null,
  color_name text not null,
  color_hex text not null,
  stock integer not null default 0 check (stock >= 0),
  reserved_stock integer not null default 0 check (reserved_stock >= 0),
  price_paise integer not null check (price_paise > 0),
  mrp_paise integer not null check (mrp_paise >= price_paise),
  image_front text,
  image_back text,
  image_side text
);

-- 3. Orders (with immutable snapshots & state history)
create table if not exists public.orders (
  id text primary key,
  order_number text unique not null,
  user_id text not null,
  state text not null,
  payment_method text not null,
  payment_reference text,
  charged_currency text not null default 'INR',
  locked_rate_paise_per_unit integer not null default 100,
  charged_total_minor integer not null,
  subtotal_paise integer not null,
  discount_paise integer not null default 0,
  shipping_paise integer not null default 0,
  tax_paise integer not null default 0,
  total_paise integer not null,
  coupon_code text,
  shipping_address_snapshot jsonb not null,
  items_snapshot jsonb not null,
  tracking_carrier text,
  tracking_number text,
  invoice_number text not null,
  state_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Coupons, Reviews, Returns, Grievances, Shop Settings, Audit Logs
create table if not exists public.coupons (
  code text primary key,
  description text not null,
  discount_type text not null check (discount_type in ('percent', 'flat_paise')),
  value integer not null check (value > 0),
  min_subtotal_paise integer not null default 0,
  max_discount_paise integer,
  expires_at timestamptz not null,
  active boolean not null default true
);

create table if not exists public.reviews (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  user_id text not null,
  author_name text not null,
  rating integer not null check (rating between 1 and 5),
  title text not null,
  body text not null,
  verified_buyer boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.return_requests (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  order_number text not null,
  user_id text not null,
  type text not null check (type in ('return', 'exchange')),
  reason text not null,
  requested_size text,
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

create table if not exists public.grievance_tickets (
  id text primary key,
  ticket_number text unique not null,
  name text not null,
  email text not null,
  order_number text,
  subject text not null,
  details text not null,
  status text not null default 'acknowledged',
  acknowledged_at timestamptz not null default now(),
  resolution_due_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_settings (
  id integer primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key,
  actor_id text not null,
  action text not null,
  target_id text,
  summary text not null,
  created_at timestamptz not null default now()
);

-- 5. Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.orders enable row level security;
alter table public.coupons enable row level security;
alter table public.reviews enable row level security;
alter table public.return_requests enable row level security;
alter table public.grievance_tickets enable row level security;
alter table public.shop_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Public read policies
drop policy if exists "Public can view published products" on public.products;
create policy "Public can view published products"
  on public.products for select
  using (status = 'published');

drop policy if exists "Public can view variants of published products" on public.product_variants;
create policy "Public can view variants of published products"
  on public.product_variants for select
  using (
    exists (
      select 1 from public.products p
      where p.id = product_variants.product_id and p.status = 'published'
    )
  );

drop policy if exists "Public can view approved reviews" on public.reviews;
create policy "Public can view approved reviews"
  on public.reviews for select
  using (status = 'approved');

drop policy if exists "Public can view shop settings" on public.shop_settings;
create policy "Public can view shop settings"
  on public.shop_settings for select
  using (true);

-- Buyer personal policies (prevent IDOR)
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id);

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders"
  on public.orders for select
  using (auth.uid()::text = user_id);

-- 6. Storage bucket for garment photography
insert into storage.buckets (id, name, public)
values ('garment-photos', 'garment-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public read garment photos" on storage.objects;
create policy "Public read garment photos"
  on storage.objects for select
  using (bucket_id = 'garment-photos');

