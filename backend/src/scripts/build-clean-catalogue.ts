import fs from 'node:fs';
import path from 'node:path';

const rawRateListPath = path.resolve(process.cwd(), '../frontend/src/data/rate-list.json');
const manifestPath = path.resolve(process.cwd(), 'extracted-images/manifest.json');
const outPath = path.resolve(process.cwd(), 'db/clean-catalogue.json');

interface RawPrice {
  type: string;
  amount: number;
}

interface RawVariant {
  name: string;
  packaging?: string;
  attributes?: { name: string; value: string }[];
  prices: RawPrice[];
}

interface RawProduct {
  name: string;
  brand: string;
  category: string;
  page: number;
  variants: RawVariant[];
}

interface ImageEntry {
  page: number;
  file: string;
  width: number;
  height: number;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function mapPriceTypeId(type: string): string {
  const t = type.trim().toLowerCase();
  if (t === 'mrp') return 'mrp';
  if (t.includes('basic')) return 'basic';
  if (t === 'rtr') return 'rtr';
  if (t === 'dlp') return 'dlp';
  if (t.includes('dealer')) return 'dealer';
  if (t.includes('sale')) return 'sale';
  return 'net';
}

function splitPage6(p: RawProduct): RawProduct[] {
  const groups: Record<string, RawVariant[]> = {
    '101 Dr. Fixit Pidiproof LW+': [],
    '301 Dr. Fixit Pidicrete URP': [],
    '100 Dr. Fixit Pidiproof LW+ Super': [],
    '302 Dr. Fixit Super Latex': [],
    '112 Dr. Fixit Pidifin 2K': [],
    '113 Dr. Fixit Fastflex': [],
  };
  for (const v of p.variants) {
    const n = v.name.toUpperCase();
    if (n.startsWith('LW+ SUPER')) groups['100 Dr. Fixit Pidiproof LW+ Super'].push(v);
    else if (n.startsWith('LW+')) groups['101 Dr. Fixit Pidiproof LW+'].push(v);
    else if (n.startsWith('URP')) groups['301 Dr. Fixit Pidicrete URP'].push(v);
    else if (n.startsWith('SBR')) groups['302 Dr. Fixit Super Latex'].push(v);
    else if (n.startsWith('PIDIFIN')) groups['112 Dr. Fixit Pidifin 2K'].push(v);
    else if (n.startsWith('FASTFLEX')) groups['113 Dr. Fixit Fastflex'].push(v);
  }
  return Object.entries(groups)
    .filter(([, variants]) => variants.length > 0)
    .map(([name, variants]) => ({ ...p, name, variants }));
}

function splitPage7(p: RawProduct): RawProduct[] {
  const groups: Record<string, RawVariant[]> = {
    'Dr. Fixit Roofseal Classic': [],
    'Dr. Fixit Roofseal Select': [],
    'Dr. Fixit Roofseal Ultra': [],
    '601 Dr. Fixit Raincoat Neo': [],
    '643 Dr. Fixit Raincoat Waterproof Coating': [],
  };
  for (const v of p.variants) {
    const n = v.name.toUpperCase();
    if (n.startsWith('RTC')) groups['Dr. Fixit Roofseal Classic'].push(v);
    else if (n.startsWith('SELECT')) groups['Dr. Fixit Roofseal Select'].push(v);
    else if (n.startsWith('ROOFSEAL ULTRA')) groups['Dr. Fixit Roofseal Ultra'].push(v);
    else if (n.startsWith('RC NEO')) groups['601 Dr. Fixit Raincoat Neo'].push(v);
    else if (n.startsWith('RAINCOAT WPC')) groups['643 Dr. Fixit Raincoat Waterproof Coating'].push(v);
  }
  return Object.entries(groups)
    .filter(([, variants]) => variants.length > 0)
    .map(([name, variants]) => ({ ...p, name, variants }));
}

function fixPage8Raincoat(p: RawProduct): RawProduct {
  const fixedVariants: RawVariant[] = [];
  for (const v of p.variants) {
    if (v.prices.length === 0 && v.attributes && v.attributes.length >= 6) {
      // Extract the right-side column values from the mis-parsed table
      const attrs = v.attributes;
      const size = attrs[0]?.value || '';
      const base = attrs[1]?.value || '';
      const pkg = attrs[2]?.value || '';
      const basic = Number(attrs[3]?.value);
      const net = Number(attrs[4]?.value);
      const mrp = Number(attrs[5]?.value);
      const prices: RawPrice[] = [];
      if (!Number.isNaN(basic) && basic > 0) prices.push({ type: 'Basic Rate', amount: basic });
      if (!Number.isNaN(net) && net > 0) prices.push({ type: 'Net Rate', amount: net });
      if (!Number.isNaN(mrp) && mrp > 0) prices.push({ type: 'MRP', amount: mrp });
      fixedVariants.push({
        name: `${size} ${base}`.trim(),
        packaging: pkg,
        attributes: [],
        prices,
      });
    } else {
      fixedVariants.push(v);
    }
  }
  return { ...p, variants: fixedVariants };
}

function page4Products(): RawProduct[] {
  const make = (name: string, mrp: number, sizes: string[]): RawProduct => ({
    name,
    brand: 'Spray Paint Range',
    category: 'spray-paints',
    page: 4,
    variants: sizes.map((s) => ({
      name: s,
      packaging: '400ml',
      attributes: [],
      prices: [{ type: 'MRP', amount: mrp }],
    })),
  });
  return [
    make('Metallic Colors (400ml)', 345, ['18k Gold', '928 Gold', '139 Brass/Green Gold', '140 Copper', '132 Bronze', '36 Silver', '2595 Gold']),
    make('Premium Metallic Colors (400ml)', 399, ['1580 Flash Silver', '1139 Silver Black', '344 Flash Red', '343 Flash Blue']),
    make('Chrome Effect (400ml)', 450, ['175 Rose Gold', '318 Bright Chrome', '319 Gold']),
    make('Hammertone (400ml)', 450, ['A00 Silver', 'A03 Brown']),
    make('Zincs (400ml)', 550, ['Zinc', '501 Bright Zinc']),
    make('High Heat (400ml)', 500, ['High Heat Silver', 'High Heat Black']),
    make('RAL Colors (400ml)', 299, ['RAL 9010', 'RAL 1015', 'RAL 7032 Siemens Grey', 'RAL 7035', 'RAL 9004', 'RAL 9005']),
    make('Primers Made in Greece (400ml)', 475, ['N344 Red', 'N345 White', 'N346 Grey']),
    make('Primer (400ml)', 299, ['89 Dark Grey']),
    make('Semi Transparent (400ml)', 299, ['03 Shiva Blue']),
    make('Fluorescent Colors (400ml)', 450, ['1002 Pink', '1005 Yellow', '1004 Blue', '1006 Orange', '1003 Green', '1008 Sunred']),
    make('Mirror Chrome (400ml)', 900, ['Mirror Chrome']),
  ];
}

function main() {
  const raw: RawProduct[] = JSON.parse(fs.readFileSync(rawRateListPath, 'utf8'));
  const manifest: ImageEntry[] = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : [];

  const imagesByPage = new Map<number, string[]>();
  for (const img of manifest) {
    const arr = imagesByPage.get(img.page) || [];
    arr.push(img.file);
    imagesByPage.set(img.page, arr);
  }

  const expanded: RawProduct[] = [];
  for (const p of raw) {
    if (p.page === 2 && p.name === '& Grey') {
      expanded.push({ ...p, name: 'M-Seal RTV Clear, Red & Grey' });
    } else if (p.page === 3 && p.name === 'Product From Page 3') {
      expanded.push({ ...p, name: 'Spray Paint Range (Solid & Neutral Colors 400ml)' });
    } else if (p.page === 5 && p.name.startsWith('Xin**')) {
      expanded.push({ ...p, name: 'Araldite XIN Epoxy Adhesive' });
    } else if (p.page === 5 && p.name === 'Epoxy Adh Esive') {
      expanded.push({ ...p, name: 'Araldite Klear 120 Epoxy Adhesive' });
    } else if (p.page === 6 && p.name === 'Product From Page 6') {
      expanded.push(...splitPage6(p));
    } else if (p.page === 7 && p.name === 'Product From Page 7') {
      expanded.push(...splitPage7(p));
    } else if (p.page === 8 && (p.name === 'Dr. Fixit Raincoat Classic' || p.name === 'Dr. Fixit Raincoat Select')) {
      expanded.push(fixPage8Raincoat(p));
    } else {
      expanded.push(p);
    }
  }

  expanded.push(...page4Products());

  const brandsMap = new Map<string, { id: string; name: string; description: string; image: string }>();
  const categoriesMap = new Map<string, { id: string; name: string; description: string; image: string }>();

  const products = expanded.map((p, idx) => {
    const brandId = slugify(p.brand || 'saraswati-catalogue');
    const categoryId = slugify(p.category || 'general');

    if (!brandsMap.has(brandId)) {
      brandsMap.set(brandId, {
        id: brandId,
        name: p.brand || 'General',
        description: `${p.brand || 'General'} hardware and building materials.`,
        image: '',
      });
    }
    if (!categoriesMap.has(categoryId)) {
      categoriesMap.set(categoryId, {
        id: categoryId,
        name: p.category.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        description: `${p.category.replace(/-/g, ' ')} range.`,
        image: '',
      });
    }

    const variants = p.variants.map((v, vIdx) => {
      const prices = (v.prices || []).map((pr, pIdx) => ({
        id: `pr-${idx + 1}-${vIdx + 1}-${pIdx + 1}`,
        typeId: mapPriceTypeId(pr.type),
        amount: Number(pr.amount) || 0,
        effective: '',
      }));
      return {
        id: `var-${idx + 1}-${vIdx + 1}`,
        name: v.name,
        sku: `SA-P${p.page}-${idx + 1}-${vIdx + 1}`,
        size: v.name,
        packaging: v.packaging || '',
        attributes: v.attributes || [],
        active: true,
        prices,
      };
    });

    const missingMrp = variants.some((v) => !v.prices.some((pr) => pr.typeId === 'mrp'));
    return {
      id: `prod-${p.page}-${slugify(p.name)}-${idx + 1}`,
      name: p.name,
      brandId,
      categoryId,
      description: `${p.name} (${p.brand}) — sourced from Rate List Page ${p.page}.`,
      sourcePage: p.page,
      pageImages: imagesByPage.get(p.page) || [],
      needsReview: missingMrp,
      reviewNote: missingMrp ? 'One or more variants do not have an MRP in the source rate list.' : '',
      active: true,
      published: true,
      featured: idx < 8,
      variants,
    };
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        brands: [...brandsMap.values()],
        categories: [...categoriesMap.values()],
        products,
      },
      null,
      2
    )
  );

  const totalVariants = products.reduce((s, p) => s + p.variants.length, 0);
  const reviewCount = products.filter((p) => p.needsReview).length;
  console.log(`Built clean catalogue: ${products.length} products, ${totalVariants} variants, ${brandsMap.size} brands, ${categoriesMap.size} categories (${reviewCount} flagged for MRP review).`);
}

main();
