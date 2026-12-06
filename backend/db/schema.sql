-- Saraswati Agency CMS & Catalogue Schema for Supabase (PostgreSQL)
-- Run this in Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Brands
create table if not exists public.brands (
  id text primary key,
  name text not null,
  description text not null default '',
  image text not null default '',
  created_at timestamptz not null default now()
);

-- 2. Categories
create table if not exists public.categories (
  id text primary key,
  name text not null,
  description text not null default '',
  image text not null default '',
  created_at timestamptz not null default now()
);

-- 3. Price Types (MRP is public; Basic, RTR, DLP, Net, Dealer, etc. are admin-only)
create table if not exists public.price_types (
  id text primary key,
  name text not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.price_types (id, name, is_public) values
  ('mrp', 'MRP', true),
  ('net', 'Net Rate', false),
  ('dealer', 'Dealer Rate', false),
  ('basic', 'Basic Rate', false),
  ('rtr', 'RTR', false),
  ('dlp', 'DLP', false),
  ('sale', 'Sale Rate', false)
on conflict (id) do nothing;

-- 4. Products
create table if not exists public.products (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  brand_id text references public.brands(id) on delete set null,
  category_id text references public.categories(id) on delete set null,
  description text not null default '',
  images jsonb not null default '[]'::jsonb,
  hsn_code text not null default '',
  material text not null default '',
  finish text not null default '',
  application text not null default '',
  source_page integer,
  needs_review boolean not null default false,
  review_note text not null default '',
  active boolean not null default true,
  published boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Variants
create table if not exists public.variants (
  id text primary key default gen_random_uuid()::text,
  product_id text not null references public.products(id) on delete cascade,
  name text not null,
  sku text not null default '',
  size text not null default '',
  packaging text not null default '',
  attributes jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Prices
create table if not exists public.prices (
  id text primary key default gen_random_uuid()::text,
  variant_id text not null references public.variants(id) on delete cascade,
  type_id text not null references public.price_types(id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 0),
  effective date,
  created_at timestamptz not null default now(),
  unique (variant_id, type_id, effective)
);

-- 7. Price History
create table if not exists public.price_history (
  id text primary key default gen_random_uuid()::text,
  product_name text not null,
  variant_name text not null,
  label text not null,
  old_amount numeric(12, 2),
  amount numeric(12, 2),
  effective text not null default '',
  changed_at timestamptz not null default now()
);

-- 8. Storefront Settings
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  name text not null default 'Saraswati Agency',
  tagline text not null default 'Hardware. Materials. Possibilities.',
  logo text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  address text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- 9. Activity Log
create table if not exists public.activity_log (
  id text primary key default gen_random_uuid()::text,
  message text not null,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_products_brand on public.products(brand_id);
create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_public on public.products(active, published);
create index if not exists idx_variants_product on public.variants(product_id);
create index if not exists idx_prices_variant on public.prices(variant_id);
create index if not exists idx_prices_type on public.prices(type_id);

-- Row Level Security (RLS)
alter table public.brands enable row level security;
alter table public.categories enable row level security;
alter table public.price_types enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;
alter table public.prices enable row level security;
alter table public.price_history enable row level security;
alter table public.settings enable row level security;
alter table public.activity_log enable row level security;

-- Public read policies (strictly active+published products, active variants, MRP-only prices)
create policy "Public read brands" on public.brands for select using (true);
create policy "Public read categories" on public.categories for select using (true);
create policy "Public read settings" on public.settings for select using (true);
create policy "Public read public price types" on public.price_types for select using (is_public = true);
create policy "Public read published products" on public.products for select using (active = true and published = true);
create policy "Public read active variants" on public.variants for select using (
  active = true and exists (
    select 1 from public.products p where p.id = variants.product_id and p.active = true and p.published = true
  )
);
create policy "Public read MRP prices only" on public.prices for select using (
  type_id = 'mrp'
  and (effective is null or effective <= current_date)
  and exists (
    select 1 from public.variants v
    join public.products p on p.id = v.product_id
    where v.id = prices.variant_id and v.active = true and p.active = true and p.published = true
  )
);

-- Storage bucket for product & brand images
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "Public read product images"
on storage.objects for select
using (bucket_id = 'product-images');
