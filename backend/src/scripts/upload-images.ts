import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { getAdminClient, storageBucket } from '../supabase.js';

const imagesRoot = path.resolve(process.cwd(), 'extracted-images');
const manifestPath = path.join(imagesRoot, 'manifest.json');
const cleanPath = path.resolve(process.cwd(), 'db/clean-catalogue.json');

async function main() {
  const supabase = getAdminClient();
  // Ensure bucket exists and is public
  await supabase.storage.createBucket(storageBucket, { public: true }).catch(() => {});

  const manifest: { file: string }[] = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  console.log(`Uploading ${manifest.length} images to Supabase Storage bucket "${storageBucket}"...`);

  const urlMap = new Map<string, string>();
  const batchSize = 20;
  for (let i = 0; i < manifest.length; i += batchSize) {
    const batch = manifest.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (entry) => {
        const localFile = path.join(imagesRoot, entry.file);
        if (!fs.existsSync(localFile)) return;
        const storagePath = `rate-list/${entry.file}`;
        const ext = path.extname(entry.file).toLowerCase();
        const contentType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
        const { error } = await supabase.storage
          .from(storageBucket)
          .upload(storagePath, fs.readFileSync(localFile), { contentType, upsert: true });
        if (error) {
          console.error(`Failed ${entry.file}:`, error.message);
          return;
        }
        const { data } = supabase.storage.from(storageBucket).getPublicUrl(storagePath);
        urlMap.set(entry.file, data.publicUrl);
      })
    );
    if ((i + batchSize) % 100 === 0 || i + batchSize >= manifest.length) {
      console.log(`Uploaded ${Math.min(i + batchSize, manifest.length)} / ${manifest.length}`);
    }
  }

  const data = JSON.parse(fs.readFileSync(cleanPath, 'utf8'));
  const updates = data.products
    .filter((p: any) => p.pageImages?.length && urlMap.has(p.pageImages[0]))
    .map((p: any) => ({
      id: p.id,
      images: [urlMap.get(p.pageImages[0])!],
    }));

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  const client = await pool.connect();
  try {
    await client.query(
      `UPDATE public.products AS p
       SET images = u.images
       FROM jsonb_to_recordset($1::jsonb) AS u(id text, images jsonb)
       WHERE p.id = u.id`,
      [JSON.stringify(updates)]
    );
    await client.query(
      `UPDATE public.categories c
       SET image = sub.img
       FROM (
         SELECT DISTINCT ON (p.category_id) p.category_id, p.images->>0 AS img
         FROM public.products p
         WHERE p.category_id IS NOT NULL AND jsonb_array_length(p.images) > 0
       ) sub
       WHERE c.id = sub.category_id`
    );
    console.log(`Updated ${updates.length} products and category images to Supabase Storage URLs.`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
