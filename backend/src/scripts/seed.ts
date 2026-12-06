import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { getAdminClient, storageBucket } from '../supabase.js';

const cleanPath = path.resolve(process.cwd(), 'db/clean-catalogue.json');
const imagesRoot = path.resolve(process.cwd(), 'extracted-images');

async function main() {
  if (!fs.existsSync(cleanPath)) {
    throw new Error('clean-catalogue.json not found. Run: npx tsx src/scripts/build-clean-catalogue.ts');
  }
  const supabase = getAdminClient();
  const data = JSON.parse(fs.readFileSync(cleanPath, 'utf8'));

  // 1. Upload extracted images to Supabase Storage (if not already uploaded)
  const uploadedUrlMap = new Map<string, string>();
  if (fs.existsSync(imagesRoot)) {
    const manifestPath = path.join(imagesRoot, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      const manifest: { file: string }[] = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      console.log(`Uploading ${manifest.length} extracted PDF images to Supabase Storage...`);
      for (const entry of manifest) {
        const localFile = path.join(imagesRoot, entry.file);
        if (!fs.existsSync(localFile)) continue;
        const storagePath = `rate-list/${entry.file}`;
        const ext = path.extname(entry.file).toLowerCase();
        const contentType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
        await supabase.storage
          .from(storageBucket)
          .upload(storagePath, fs.readFileSync(localFile), { contentType, upsert: true });
        const { data: pub } = supabase.storage.from(storageBucket).getPublicUrl(storagePath);
        uploadedUrlMap.set(entry.file, pub.publicUrl);
      }
    }
  }

  // 2. Upsert brands & categories
  console.log(`Seeding ${data.brands.length} brands and ${data.categories.length} categories...`);
  const { error: brandErr } = await supabase.from('brands').upsert(data.brands);
  if (brandErr) throw brandErr;
  const { error: catErr } = await supabase.from('categories').upsert(data.categories);
  if (catErr) throw catErr;

  // 3. Upsert products, variants, and prices
  console.log(`Seeding ${data.products.length} products...`);
  for (const p of data.products) {
    const firstPageImg = p.pageImages?.[0] ? uploadedUrlMap.get(p.pageImages[0]) : undefined;
    const { error: prodErr } = await supabase.from('products').upsert({
      id: p.id,
      name: p.name,
      brand_id: p.brandId,
      category_id: p.categoryId,
      description: p.description,
      images: firstPageImg ? [firstPageImg] : [],
      source_page: p.sourcePage,
      needs_review: p.needsReview,
      review_note: p.reviewNote,
      active: p.active,
      published: p.published,
      featured: p.featured,
    });
    if (prodErr) throw prodErr;

    if (p.variants?.length) {
      const variantRows = p.variants.map((v: any, idx: number) => ({
        id: v.id,
        product_id: p.id,
        name: v.name,
        sku: v.sku,
        size: v.size,
        packaging: v.packaging,
        attributes: v.attributes || [],
        active: v.active !== false,
        sort_order: idx,
      }));
      const { error: varErr } = await supabase.from('variants').upsert(variantRows);
      if (varErr) throw varErr;

      const priceRows = p.variants.flatMap((v: any) =>
        (v.prices || []).map((pr: any) => ({
          id: pr.id,
          variant_id: v.id,
          type_id: pr.typeId,
          amount: pr.amount,
          effective: pr.effective || null,
        }))
      );
      if (priceRows.length) {
        const { error: prErr } = await supabase.from('prices').upsert(priceRows);
        if (prErr) throw prErr;
      }
    }
  }

  await supabase.from('activity_log').insert({
    message: `Seeded ${data.products.length} products from RATE LIST.pdf`,
  });
  console.log('Seed completed successfully.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
