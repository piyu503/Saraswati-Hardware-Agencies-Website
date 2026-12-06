import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const SCHEMA_SQL = `
create extension if not exists "pgcrypto";

create table if not exists public.brands (
  id text primary key,
  name text not null,
  description text not null default '',
  image text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  description text not null default '',
  image text not null default '',
  created_at timestamptz not null default now()
);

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

create table if not exists public.prices (
  id text primary key default gen_random_uuid()::text,
  variant_id text not null references public.variants(id) on delete cascade,
  type_id text not null references public.price_types(id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 0),
  effective date,
  created_at timestamptz not null default now(),
  unique (variant_id, type_id, effective)
);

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

create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  name text not null default 'Saraswati Agencies',
  tagline text not null default 'Hardware. Materials. Possibilities.',
  logo text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  address text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.activity_log (
  id text primary key default gen_random_uuid()::text,
  message text not null,
  created_at timestamptz not null default now()
);
`;

export async function initDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.warn('DATABASE_URL not set — skipping auto-schema & auto-seed.');
    return;
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  const client = await pool.connect();
  try {
    console.log('Running auto-schema (CREATE TABLE IF NOT EXISTS)...');
    await client.query(SCHEMA_SQL);

    const { rows } = await client.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM public.products'
    );
    if (rows[0].count === 0) {
      const cleanPath = path.resolve(process.cwd(), 'db/clean-catalogue.json');
      if (fs.existsSync(cleanPath)) {
        const data = JSON.parse(fs.readFileSync(cleanPath, 'utf8'));
        console.log(`Products table is empty — auto-seeding ${data.products.length} products...`);
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO public.brands (id, name, description, image)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, name text, description text, image text)
           ON CONFLICT (id) DO NOTHING`,
          [JSON.stringify(data.brands)]
        );
        await client.query(
          `INSERT INTO public.categories (id, name, description, image)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, name text, description text, image text)
           ON CONFLICT (id) DO NOTHING`,
          [JSON.stringify(data.categories)]
        );

        const baseUrl = process.env.PUBLIC_BACKEND_URL || `http://localhost:${process.env.PORT || 4000}`;
        const productRows = data.products.map((p: any) => ({
          id: p.id,
          name: p.name,
          brand_id: p.brandId || null,
          category_id: p.categoryId || null,
          description: p.description || '',
          images: p.pageImages?.length ? [`${baseUrl}/images/${p.pageImages[0]}`] : [],
          source_page: p.sourcePage ?? null,
          needs_review: Boolean(p.needsReview),
          review_note: p.reviewNote || '',
          active: p.active !== false,
          published: p.published !== false,
          featured: Boolean(p.featured),
        }));
        await client.query(
          `INSERT INTO public.products (id, name, brand_id, category_id, description, images, source_page, needs_review, review_note, active, published, featured)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, name text, brand_id text, category_id text, description text, images jsonb, source_page int, needs_review bool, review_note text, active bool, published bool, featured bool)
           ON CONFLICT (id) DO NOTHING`,
          [JSON.stringify(productRows)]
        );

        const variantRows = data.products.flatMap((p: any) =>
          (p.variants || []).map((v: any, idx: number) => ({
            id: v.id,
            product_id: p.id,
            name: v.name,
            sku: v.sku || '',
            size: v.size || '',
            packaging: v.packaging || '',
            attributes: v.attributes || [],
            active: v.active !== false,
            sort_order: idx,
          }))
        );
        await client.query(
          `INSERT INTO public.variants (id, product_id, name, sku, size, packaging, attributes, active, sort_order)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, product_id text, name text, sku text, size text, packaging text, attributes jsonb, active bool, sort_order int)
           ON CONFLICT (id) DO NOTHING`,
          [JSON.stringify(variantRows)]
        );

        const priceRows = data.products.flatMap((p: any) =>
          (p.variants || []).flatMap((v: any) =>
            (v.prices || []).map((pr: any) => ({
              id: pr.id,
              variant_id: v.id,
              type_id: pr.typeId,
              amount: pr.amount,
              effective: pr.effective || null,
            }))
          )
        );
        await client.query(
          `INSERT INTO public.prices (id, variant_id, type_id, amount, effective)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, variant_id text, type_id text, amount numeric, effective date)
           ON CONFLICT (id) DO NOTHING`,
          [JSON.stringify(priceRows)]
        );

        await client.query(
          `INSERT INTO public.activity_log (message) VALUES ($1)`,
          [`Auto-seeded ${data.products.length} products on startup`]
        );
        await client.query('COMMIT');
        console.log('Auto-seed complete.');
      }
    } else {
      // Backfill image URLs if products were seeded before /images was enabled
      const cleanPath = path.resolve(process.cwd(), 'db/clean-catalogue.json');
      if (fs.existsSync(cleanPath)) {
        const { rows: emptyImgs } = await client.query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM public.products WHERE jsonb_array_length(images) = 0`
        );
        if (emptyImgs[0].count > 0) {
          const data = JSON.parse(fs.readFileSync(cleanPath, 'utf8'));
          const baseUrl = process.env.PUBLIC_BACKEND_URL || `http://localhost:${process.env.PORT || 4000}`;
          const updates = data.products
            .filter((p: any) => p.pageImages?.length)
            .map((p: any) => ({
              id: p.id,
              images: [`${baseUrl}/images/${p.pageImages[0]}`],
            }));
          await client.query(
            `UPDATE public.products AS p
             SET images = u.images
             FROM jsonb_to_recordset($1::jsonb) AS u(id text, images jsonb)
             WHERE p.id = u.id AND jsonb_array_length(p.images) = 0`,
            [JSON.stringify(updates)]
          );
          console.log(`Backfilled images for ${updates.length} products.`);
        }
      }
    }

    // Backfill category images from their products if empty
    await client.query(
      `UPDATE public.categories c
       SET image = sub.img
       FROM (
         SELECT DISTINCT ON (p.category_id) p.category_id, p.images->>0 AS img
         FROM public.products p
         WHERE p.category_id IS NOT NULL AND jsonb_array_length(p.images) > 0
       ) sub
       WHERE c.id = sub.category_id AND (c.image IS NULL OR c.image = '')`
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('initDb error:', err);
  } finally {
    client.release();
    await pool.end();
  }
}
