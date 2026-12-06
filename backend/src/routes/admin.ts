import { Router } from 'express';
import multer from 'multer';
import { getAdminClient, getAnonClient, requireAdmin, storageBucket } from '../supabase.js';

export const adminRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

async function logActivity(message: string) {
  const supabase = getAdminClient();
  await supabase.from('activity_log').insert({ message });
}

// POST /api/admin/login — Sign in with Supabase Auth email & password
adminRouter.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  try {
    const supabase = getAnonClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      return res.status(401).json({ error: error?.message || 'Invalid credentials' });
    }
    return res.json({
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: { id: data.user.id, email: data.user.email },
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Login failed' });
  }
});

// Protect all routes below
adminRouter.use(requireAdmin);

// GET /api/admin/bootstrap — Full CMS dataset (all products, variants, all price types, history, activity)
adminRouter.get('/bootstrap', async (_req, res) => {
  try {
    const supabase = getAdminClient();
    const [brandsRes, categoriesRes, priceTypesRes, settingsRes, productsRes, historyRes, activityRes] =
      await Promise.all([
        supabase.from('brands').select('*').order('name'),
        supabase.from('categories').select('*').order('name'),
        supabase.from('price_types').select('*').order('name'),
        supabase.from('settings').select('*').eq('id', 1).single(),
        supabase
          .from('products')
          .select('*, variants(*, prices(*))')
          .order('created_at', { ascending: false }),
        supabase.from('price_history').select('*').order('changed_at', { ascending: false }).limit(200),
        supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(50),
      ]);

    for (const r of [brandsRes, categoriesRes, priceTypesRes, productsRes, historyRes, activityRes]) {
      if (r.error) throw r.error;
    }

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
      sourcePage: p.source_page,
      needsReview: Boolean(p.needs_review),
      reviewNote: p.review_note || '',
      active: Boolean(p.active),
      published: Boolean(p.published),
      featured: Boolean(p.featured),
      created: p.created_at,
      variants: (p.variants || []).map((v: any) => ({
        id: v.id,
        name: v.name,
        sku: v.sku || '',
        size: v.size || '',
        packaging: v.packaging || '',
        attributes: Array.isArray(v.attributes) ? v.attributes : [],
        active: Boolean(v.active),
        prices: (v.prices || []).map((pr: any) => ({
          id: pr.id,
          typeId: pr.type_id,
          amount: Number(pr.amount),
          effective: pr.effective || '',
        })),
      })),
    }));

    res.json({
      brands: brandsRes.data || [],
      categories: categoriesRes.data || [],
      priceTypes: priceTypesRes.data || [],
      settings: settingsRes.data || null,
      products,
      history: (historyRes.data || []).map((h: any) => ({
        id: h.id,
        product: h.product_name,
        variant: h.variant_name,
        label: h.label,
        oldAmount: h.old_amount !== null ? Number(h.old_amount) : null,
        amount: h.amount !== null ? Number(h.amount) : null,
        date: h.changed_at,
        effective: h.effective || '',
      })),
      activity: (activityRes.data || []).map((a: any) => ({
        id: a.id,
        message: a.message,
        date: a.created_at,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load admin data' });
  }
});

// PUT /api/admin/products/:id — Create or update product + variants + prices
adminRouter.put('/products/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const product = req.body;
    const productId = req.params.id || product.id;

    const { error: prodErr } = await supabase.from('products').upsert({
      id: productId,
      name: product.name,
      brand_id: product.brandId || null,
      category_id: product.categoryId || null,
      description: product.description || '',
      images: product.images || [],
      hsn_code: product.hsnCode || '',
      material: product.material || '',
      finish: product.finish || '',
      application: product.application || '',
      source_page: product.sourcePage ?? null,
      needs_review: Boolean(product.needsReview),
      review_note: product.reviewNote || '',
      active: product.active !== false,
      published: product.published !== false,
      featured: Boolean(product.featured),
      updated_at: new Date().toISOString(),
    });
    if (prodErr) throw prodErr;

    if (Array.isArray(product.variants)) {
      const keepVariantIds = product.variants.map((v: any) => v.id).filter(Boolean);
      const { data: existingVariants } = await supabase
        .from('variants')
        .select('id')
        .eq('product_id', productId);

      const toDelete = (existingVariants || [])
        .map((v: any) => v.id)
        .filter((id: string) => !keepVariantIds.includes(id));

      if (toDelete.length > 0) {
        await supabase.from('variants').delete().in('id', toDelete);
      }

      for (let idx = 0; idx < product.variants.length; idx++) {
        const v = product.variants[idx];
        const { error: varErr } = await supabase.from('variants').upsert({
          id: v.id,
          product_id: productId,
          name: v.name,
          sku: v.sku || '',
          size: v.size || '',
          packaging: v.packaging || '',
          attributes: v.attributes || [],
          active: v.active !== false,
          sort_order: idx,
        });
        if (varErr) throw varErr;

        if (Array.isArray(v.prices)) {
          await supabase.from('prices').delete().eq('variant_id', v.id);
          if (v.prices.length > 0) {
            const { error: prErr } = await supabase.from('prices').insert(
              v.prices.map((pr: any) => ({
                id: pr.id,
                variant_id: v.id,
                type_id: pr.typeId,
                amount: pr.amount,
                effective: pr.effective || null,
              }))
            );
            if (prErr) throw prErr;
          }
        }
      }
    }

    if (Array.isArray(product.priceHistory) && product.priceHistory.length > 0) {
      await supabase.from('price_history').insert(
        product.priceHistory.map((h: any) => ({
          product_name: h.product || product.name,
          variant_name: h.variant || '',
          label: h.label || 'Rate',
          old_amount: h.oldAmount ?? null,
          amount: h.amount ?? null,
          effective: h.effective || '',
        }))
      );
    }

    await logActivity(`Saved product: ${product.name}`);
    res.json({ ok: true, id: productId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save product' });
  }
});

// DELETE /api/admin/products/:id
adminRouter.delete('/products/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const { error } = await supabase.from('products').delete().eq('id', req.params.id);
    if (error) throw error;
    await logActivity(`Deleted product ${req.params.id}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete product' });
  }
});

// Brands CRUD
adminRouter.put('/brands/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const { name, description = '', image = '' } = req.body;
    const { error } = await supabase.from('brands').upsert({ id: req.params.id, name, description, image });
    if (error) throw error;
    await logActivity(`Saved brand: ${name}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save brand' });
  }
});

adminRouter.delete('/brands/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const { error } = await supabase.from('brands').delete().eq('id', req.params.id);
    if (error) throw error;
    await logActivity(`Deleted brand ${req.params.id}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete brand' });
  }
});

// Categories CRUD
adminRouter.put('/categories/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const { name, description = '', image = '' } = req.body;
    const { error } = await supabase.from('categories').upsert({ id: req.params.id, name, description, image });
    if (error) throw error;
    await logActivity(`Saved category: ${name}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save category' });
  }
});

adminRouter.delete('/categories/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const { error } = await supabase.from('categories').delete().eq('id', req.params.id);
    if (error) throw error;
    await logActivity(`Deleted category ${req.params.id}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete category' });
  }
});

// Price types CRUD
adminRouter.put('/price-types/:id', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const { name } = req.body;
    const isPublic = req.params.id === 'mrp';
    const { error } = await supabase.from('price_types').upsert({ id: req.params.id, name, is_public: isPublic });
    if (error) throw error;
    await logActivity(`Saved price type: ${name}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save price type' });
  }
});

adminRouter.delete('/price-types/:id', async (req, res) => {
  if (req.params.id === 'mrp') {
    return res.status(400).json({ error: 'Cannot delete MRP price type' });
  }
  try {
    const supabase = getAdminClient();
    const { error } = await supabase.from('price_types').delete().eq('id', req.params.id);
    if (error) throw error;
    await logActivity(`Deleted price type ${req.params.id}`);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete price type' });
  }
});

// Settings
adminRouter.put('/settings', async (req, res) => {
  try {
    const supabase = getAdminClient();
    const body = req.body || {};
    const { error } = await supabase
      .from('settings')
      .upsert({
        id: 1,
        name: body.name || 'Saraswati Agencies',
        tagline: body.tagline || '',
        logo: body.logo || '',
        phone: body.phone || '',
        whatsapp: body.whatsapp || '',
        email: body.email || '',
        address: body.address || '',
        updated_at: new Date().toISOString(),
      });
    if (error) throw error;
    await logActivity('Updated storefront settings');
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update settings' });
  }
});

// POST /api/admin/upload — Upload product/brand/category image to Supabase Storage
adminRouter.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided' });
  }
  try {
    const supabase = getAdminClient();
    const ext = (req.file.originalname.split('.').pop() || 'png').toLowerCase();
    const path = `uploads/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from(storageBucket)
      .upload(path, req.file.buffer, { contentType: req.file.mimetype, upsert: false });
    if (error) throw error;

    const { data } = supabase.storage.from(storageBucket).getPublicUrl(path);
    return res.json({ url: data.publicUrl, path });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Image upload failed' });
  }
});
