import { Router } from 'express';
import { getAdminClient } from '../supabase.js';

export const publicRouter = Router();

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * GET /api/public/catalogue
 * Returns public brands, categories, settings, and active+published products
 * with active variants and MRP-only prices effective today.
 * Basic, RTR, DLP, Net, and Dealer rates are never exposed here.
 */
publicRouter.get('/catalogue', async (_req, res) => {
  try {
    const supabase = getAdminClient();
    const today = todayIso();

    const [brandsRes, categoriesRes, settingsRes, productsRes] = await Promise.all([
      supabase.from('brands').select('id, name, description, image').order('name'),
      supabase.from('categories').select('id, name, description, image').order('name'),
      supabase.from('settings').select('name, tagline, logo, phone, whatsapp, email, address').eq('id', 1).single(),
      supabase
        .from('products')
        .select(`
          id, name, brand_id, category_id, description, images, hsn_code, material, finish, application, featured, created_at,
          variants!inner (
            id, name, sku, size, packaging, attributes, active, sort_order,
            prices ( id, type_id, amount, effective )
          )
        `)
        .eq('active', true)
        .eq('published', true)
        .eq('variants.active', true)
        .order('name'),
    ]);

    if (brandsRes.error) throw brandsRes.error;
    if (categoriesRes.error) throw categoriesRes.error;
    if (productsRes.error) throw productsRes.error;

    const products = (productsRes.data || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      brandId: p.brand_id || '',
      categoryId: p.category_id || '',
      description: p.description || '',
      images: Array.isArray(p.images) ? p.images : [],
      hsnCode: p.hsn_code || '',
      material: p.material || '',
      finish: p.finish || '',
      application: p.application || '',
      active: true,
      published: true,
      featured: Boolean(p.featured),
      created: p.created_at,
      variants: (p.variants || [])
        .filter((v: any) => v.active)
        .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((v: any) => ({
          id: v.id,
          name: v.name,
          sku: v.sku || '',
          size: v.size || '',
          packaging: v.packaging || '',
          attributes: Array.isArray(v.attributes) ? v.attributes : [],
          active: true,
          // Strictly expose MRP effective today
          prices: (v.prices || [])
            .filter((pr: any) => pr.type_id === 'mrp' && (!pr.effective || pr.effective <= today))
            .map((pr: any) => ({
              id: pr.id,
              typeId: 'mrp',
              amount: Number(pr.amount),
              effective: pr.effective || '',
            })),
        })),
    }));

    res.json({
      brands: brandsRes.data || [],
      categories: categoriesRes.data || [],
      settings: settingsRes.data || null,
      priceTypes: [{ id: 'mrp', name: 'MRP' }],
      products,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load public catalogue' });
  }
});
