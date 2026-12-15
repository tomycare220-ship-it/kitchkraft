import {
  IndustrialMachineryCategoryRecord,
  IndustrialMachineryFacetOption,
  IndustrialMachineryFacets,
  IndustrialMachinerySearchParams,
  IndustrialMachinerySearchResponse,
  IndustrialMachinerySortOption,
  IndustrialMachinerySuggestion,
  Product,
} from '../types';

export const DEFAULT_MACHINERY_PAGE_SIZE = 12;

export function slugifyMachineryCategory(name: string): string {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Canonical spelling & synonym normalization for industrial machinery search.
 * Handles common Indian/UK/US industrial spelling variants and plural forms.
 */
const SYNONYM_EQUIVALENTS: Array<[RegExp, string]> = [
  [/\bpulverisers?\b/g, 'pulverizer'],
  [/\bpulverizers?\b/g, 'pulverizer'],
  [/\bpulverising\b/g, 'pulverizer'],
  [/\bpulverizing\b/g, 'pulverizer'],
  [/\bpacking\b/g, 'packaging'],
  [/\bpackers?\b/g, 'packaging'],
  [/\bdriers?\b/g, 'dryer'],
  [/\bdryers?\b/g, 'dryer'],
  [/\bmillers?\b/g, 'milling'],
  [/\bmills?\b/g, 'milling'],
  [/\bmixers?\b/g, 'mixing'],
  [/\bblenders?\b/g, 'blending'],
  [/\broasters?\b/g, 'roasting'],
  [/\bsealers?\b/g, 'sealing'],
  [/\bcutters?\b/g, 'cutting'],
  [/\bslicers?\b/g, 'slicing'],
  [/\bgrinders?\b/g, 'grinding'],
  [/\bfryers?\b/g, 'frying'],
  [/\bextruders?\b/g, 'extruding'],
  [/\bpresses\b/g, 'press'],
  [/\bmachines\b/g, 'machine'],
  [/\bmachinery\b/g, 'machine'],
  [/\bplants\b/g, 'plant'],
  [/\bstainless\s+steel\b/g, 'ss'],
  [/\bs\.?\s*s\.?\s*304\b/g, 'ss304'],
  [/\bs\.?\s*s\.?\s*202\b/g, 'ss202'],
  [/\b3\s*phase\b/g, 'threephase'],
  [/\bthree\s*phase\b/g, 'threephase'],
  [/\b1\s*phase\b/g, 'singlephase'],
  [/\bsingle\s*phase\b/g, 'singlephase'],
  [/\bautomatic\b/g, 'auto'],
  [/\bsemi[\s-]*automatic\b/g, 'semiauto'],
];

export function normalizeSearchText(input: string): string {
  let text = String(input || '')
    .toLowerCase()
    .replace(/[_\-/.,()[\]+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of SYNONYM_EQUIVALENTS) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/\s+/g, ' ').trim();
}

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized.split(' ').filter((t) => t.length > 0);
}

/**
 * Simple Levenshtein distance bounded to <= 2 for sensible typo tolerance on tokens >= 5 chars.
 */
function isWithinOneTypo(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length < 5 || b.length < 5) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) {
        i += 1;
      } else if (b.length > a.length) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
  }
  return true;
}

export function isPublishedIndustrialMachinery(product: Product): boolean {
  if (!product) return false;
  if (product.categoryId !== 'industrial-machinery') return false;
  if (product.archived === true) return false;
  if (product.visibility === 'Unpublished' || product.visibility === 'Draft') return false;
  if (product.productStatus === 'Draft' || product.productStatus === 'Inactive') return false;
  return true;
}

export function getProductMachineryCategoryName(product: Product): string {
  const raw = String(product.subcategory || '').trim();
  return raw || 'General Industrial Machinery';
}

/**
 * Syncs Super Admin stored categories with real database products.
 * Preserves all real category names from existing products, applies custom displayOrder and active flags.
 */
export function buildManagedMachineryCategories(
  storedCategories: IndustrialMachineryCategoryRecord[] | undefined,
  products: Product[]
): IndustrialMachineryCategoryRecord[] {
  const publishedMachinery = products.filter(isPublishedIndustrialMachinery);
  const countByNameLower = new Map<string, { displayName: string; count: number }>();

  for (const p of publishedMachinery) {
    const rawSub = String(p.subcategory || '').trim();
    if (!rawSub) continue;
    const key = rawSub.toLowerCase();
    const existing = countByNameLower.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      countByNameLower.set(key, { displayName: rawSub, count: 1 });
    }
  }

  const byKey = new Map<string, IndustrialMachineryCategoryRecord>();
  const orderedInput = Array.isArray(storedCategories) ? storedCategories : [];

  orderedInput.forEach((cat, idx) => {
    const cleanName = String(cat.name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const matched = countByNameLower.get(key);
    byKey.set(key, {
      id: cat.id || `im-cat-${slugifyMachineryCategory(cleanName)}`,
      name: cleanName,
      slug: cat.slug || slugifyMachineryCategory(cleanName),
      displayOrder: Number.isFinite(Number(cat.displayOrder)) ? Number(cat.displayOrder) : idx + 1,
      active: cat.active !== false,
      description: cat.description,
      productCount: matched ? matched.count : 0,
      updatedAt: cat.updatedAt,
      updatedBy: cat.updatedBy,
    });
  });

  // Auto-discover any real category present on products that isn't yet in storedCategories
  let nextOrder =
    Array.from(byKey.values()).reduce((max, c) => Math.max(max, c.displayOrder || 0), 0) + 1;

  const discovered = Array.from(countByNameLower.entries()).sort((a, b) => {
    if (b[1].count !== a[1].count) return b[1].count - a[1].count;
    return a[1].displayName.localeCompare(b[1].displayName);
  });

  for (const [key, info] of discovered) {
    if (!byKey.has(key)) {
      const slug = slugifyMachineryCategory(info.displayName);
      byKey.set(key, {
        id: `im-cat-${slug}`,
        name: info.displayName,
        slug,
        displayOrder: nextOrder,
        active: true,
        productCount: info.count,
      });
      nextOrder += 1;
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return a.name.localeCompare(b.name);
  });
}

// --- Attribute Bucket Extractors (strictly from real populated product data) ---

export function extractPriceRangeBucket(product: Product): { value: string; label: string } | null {
  const price = Number(product.discountPrice && product.discountPrice > 0 ? product.discountPrice : product.price);
  if (!Number.isFinite(price) || price <= 0) {
    return { value: 'on-request', label: 'Price on Request' };
  }
  if (price < 50000) return { value: 'under-50k', label: 'Under ₹50,000' };
  if (price <= 150000) return { value: '50k-150k', label: '₹50,000 – ₹1.5 Lakh' };
  if (price <= 500000) return { value: '150k-500k', label: '₹1.5 Lakh – ₹5 Lakh' };
  return { value: 'above-500k', label: 'Above ₹5 Lakh' };
}

export function extractPowerTypeBuckets(product: Product): Array<{ value: string; label: string }> {
  const combined = `${product.powerSupply || ''} ${product.powerFuelType || ''} ${product.motorPower || ''}`.toLowerCase();
  const buckets: Array<{ value: string; label: string }> = [];
  if (!combined.trim()) return buckets;

  if (/3[\s-]*phase|three[\s-]*phase|415\s*v|440\s*v/.test(combined)) {
    buckets.push({ value: '3-phase', label: '3-Phase Electric' });
  }
  if (/single[\s-]*phase|1[\s-]*phase|220\s*v|230\s*v/.test(combined)) {
    buckets.push({ value: 'single-phase', label: 'Single Phase Electric' });
  }
  if (/diesel|petrol|engine/.test(combined)) {
    buckets.push({ value: 'diesel-engine', label: 'Diesel / Engine' });
  }
  if (/gas|lpg|png/.test(combined)) {
    buckets.push({ value: 'gas-lpg', label: 'Gas / LPG' });
  }
  if (/manual|hand/.test(combined)) {
    buckets.push({ value: 'manual', label: 'Manual' });
  }
  if (buckets.length === 0 && /electric|hp|kw|watt|volt/.test(combined)) {
    buckets.push({ value: 'electric', label: 'Electric Powered' });
  }
  return buckets;
}

export function extractMaterialBucket(product: Product): { value: string; label: string } | null {
  const mat = String(product.materialGrade || '').trim();
  if (!mat) return null;
  const lower = mat.toLowerCase();
  if (/ss\s*304|stainless\s*steel\s*304|304\s*food\s*grade/.test(lower)) {
    return { value: 'ss-304', label: 'SS 304 (Food Grade)' };
  }
  if (/ss\s*202|stainless\s*steel|ss\b/.test(lower)) {
    return { value: 'stainless-steel', label: 'Stainless Steel' };
  }
  if (/mild\s*steel|\bms\b|powder\s*coated|heavy\s*steel/.test(lower)) {
    return { value: 'mild-steel', label: 'Mild Steel / Heavy Steel' };
  }
  if (/cast\s*iron|aluminum|aluminium|alloy/.test(lower)) {
    return { value: 'cast-alloy', label: 'Cast Iron / Aluminum Alloy' };
  }
  if (/carbon\s*steel|tool\s*steel|tensile|reinforced\s*steel|hardened\s*steel/.test(lower)) {
    return { value: 'hardened-tool-steel', label: 'Carbon / Hardened Steel' };
  }
  if (mat.length > 28) {
    return { value: 'industrial-grade-steel', label: 'Industrial Grade Frame' };
  }
  return { value: slugifyMachineryCategory(mat), label: mat };
}

export function extractCapacityBucket(product: Product): { value: string; label: string } | null {
  const cap = String(product.capacity || '').trim();
  if (!cap) return null;
  const lower = cap.toLowerCase();
  if (/kg\/hr|kg\/hour|kg per hour/.test(lower)) {
    const nums = lower.match(/\d+(\.\d+)?/g)?.map(Number) || [];
    const maxNum = nums.length > 0 ? Math.max(...nums) : 0;
    if (maxNum > 0 && maxNum <= 50) return { value: 'up-to-50-kghr', label: 'Up to 50 kg/hr' };
    if (maxNum > 50 && maxNum <= 200) return { value: '50-200-kghr', label: '50 – 200 kg/hr' };
    if (maxNum > 200) return { value: 'above-200-kghr', label: '200+ kg/hr' };
    return { value: 'kg-per-hour', label: 'Hourly Production (kg/hr)' };
  }
  if (/lph|ltr|liter|litre/.test(lower)) {
    return { value: 'liquid-lph', label: 'Liquid / Litre Capacity' };
  }
  if (/pouch|pcs|pieces|unit|pack|bag|brick|bottle|cup/.test(lower)) {
    return { value: 'unit-pack-output', label: 'Unit / Pouch Output' };
  }
  if (/ton|tpd|batch/.test(lower)) {
    return { value: 'batch-tonnage', label: 'Batch / High Tonnage' };
  }
  return { value: 'commercial-output', label: 'Commercial Output' };
}

export function extractAvailabilityBucket(product: Product): { value: string; label: string } | null {
  const avail = String(product.availability || '').trim();
  if (!avail) return null;
  return { value: slugifyMachineryCategory(avail), label: avail };
}

function buildSearchCorpus(product: Product): {
  titleNorm: string;
  modelNorm: string;
  categoryNorm: string;
  fullNorm: string;
  words: string[];
} {
  const specsText = product.specifications
    ? Object.entries(product.specifications)
        .map(([k, v]) => `${k} ${v}`)
        .join(' ')
    : '';
  const keywordsText = Array.isArray(product.searchableKeywords)
    ? product.searchableKeywords.join(' ')
    : '';

  const titleNorm = normalizeSearchText(product.name || '');
  const modelNorm = normalizeSearchText(`${product.modelNumber || ''} ${product.sku || ''}`);
  const categoryNorm = normalizeSearchText(`${product.subcategory || ''} ${product.categoryName || ''}`);
  const fullNorm = normalizeSearchText(
    [
      product.name,
      product.modelNumber,
      product.sku,
      product.subcategory,
      product.categoryName,
      product.brand,
      product.shortDescription,
      product.description,
      product.capacity,
      product.motorPower,
      product.powerSupply,
      product.powerFuelType,
      product.materialGrade,
      product.availability,
      keywordsText,
      specsText,
    ]
      .filter(Boolean)
      .join(' ')
  );

  const words = Array.from(new Set(fullNorm.split(' ').filter(Boolean)));
  return { titleNorm, modelNorm, categoryNorm, fullNorm, words };
}

/**
 * Returns relevance score (> 0 means match, 0 means no match).
 */
export function scoreProductMatch(product: Product, rawQuery: string): number {
  const tokens = tokenizeSearchQuery(rawQuery);
  if (tokens.length === 0) return 1;

  const corpus = buildSearchCorpus(product);
  const normalizedPhrase = tokens.join(' ');
  let totalScore = 0;

  for (const token of tokens) {
    let tokenScore = 0;

    if (corpus.titleNorm.includes(token)) {
      tokenScore = Math.max(tokenScore, 40);
      if (corpus.titleNorm.startsWith(token)) tokenScore += 15;
    }
    if (corpus.modelNorm.includes(token)) {
      tokenScore = Math.max(tokenScore, 35);
    }
    if (corpus.categoryNorm.includes(token)) {
      tokenScore = Math.max(tokenScore, 24);
    }
    if (corpus.fullNorm.includes(token)) {
      tokenScore = Math.max(tokenScore, 14);
    }

    // Fallback: singular/plural suffix strip or single-typo tolerance
    if (tokenScore === 0) {
      const stem = token.length > 4 && token.endsWith('s') ? token.slice(0, -1) : token;
      if (stem !== token && corpus.fullNorm.includes(stem)) {
        tokenScore = 10;
      } else if (token.length >= 5) {
        const fuzzyHit = corpus.words.some((w) => isWithinOneTypo(token, w));
        if (fuzzyHit) tokenScore = 8;
      }
    }

    if (tokenScore === 0) return 0; // All search tokens must match (AND semantics)
    totalScore += tokenScore;
  }

  if (corpus.titleNorm.includes(normalizedPhrase)) {
    totalScore += 30;
  }
  return totalScore;
}

function buildFacetsFromProducts(items: Product[]): IndustrialMachineryFacets {
  const priceMap = new Map<string, IndustrialMachineryFacetOption>();
  const powerMap = new Map<string, IndustrialMachineryFacetOption>();
  const materialMap = new Map<string, IndustrialMachineryFacetOption>();
  const capacityMap = new Map<string, IndustrialMachineryFacetOption>();
  const availabilityMap = new Map<string, IndustrialMachineryFacetOption>();
  let featuredCount = 0;

  const inc = (map: Map<string, IndustrialMachineryFacetOption>, item: { value: string; label: string }) => {
    const existing = map.get(item.value);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(item.value, { value: item.value, label: item.label, count: 1 });
    }
  };

  for (const p of items) {
    const priceBucket = extractPriceRangeBucket(p);
    if (priceBucket) inc(priceMap, priceBucket);

    const seenPower = new Set<string>();
    for (const pb of extractPowerTypeBuckets(p)) {
      if (!seenPower.has(pb.value)) {
        seenPower.add(pb.value);
        inc(powerMap, pb);
      }
    }

    const matBucket = extractMaterialBucket(p);
    if (matBucket) inc(materialMap, matBucket);

    const capBucket = extractCapacityBucket(p);
    if (capBucket) inc(capacityMap, capBucket);

    const availBucket = extractAvailabilityBucket(p);
    if (availBucket) inc(availabilityMap, availBucket);

    if (p.featured) featuredCount += 1;
  }

  const priceOrder = ['under-50k', '50k-150k', '150k-500k', 'above-500k', 'on-request'];
  const priceRanges = Array.from(priceMap.values()).sort(
    (a, b) => priceOrder.indexOf(a.value) - priceOrder.indexOf(b.value)
  );
  const sortByCount = (arr: IndustrialMachineryFacetOption[]) =>
    arr.sort((a, b) => (b.count !== a.count ? b.count - a.count : a.label.localeCompare(b.label)));

  return {
    priceRanges,
    powerTypes: sortByCount(Array.from(powerMap.values())),
    materials: sortByCount(Array.from(materialMap.values())),
    capacities: sortByCount(Array.from(capacityMap.values())),
    availabilities: sortByCount(Array.from(availabilityMap.values())),
    featuredCount,
  };
}

function getEffectivePrice(p: Product): number {
  const dp = Number(p.discountPrice);
  if (Number.isFinite(dp) && dp > 0) return dp;
  const price = Number(p.price);
  return Number.isFinite(price) && price > 0 ? price : 0;
}

function getTimestampValue(p: Product): number {
  const ts = Date.parse(p.createdAt || p.updatedAt || '');
  return Number.isFinite(ts) ? ts : 0;
}

export function queryIndustrialMachinery(
  allProducts: Product[],
  storedCategories: IndustrialMachineryCategoryRecord[] | undefined,
  params: IndustrialMachinerySearchParams = {}
): IndustrialMachinerySearchResponse {
  const managedCategories = buildManagedMachineryCategories(storedCategories, allProducts);
  const activeCategories = managedCategories.filter((c) => c.active);
  const inactiveCategoryNames = new Set(
    managedCategories.filter((c) => !c.active).map((c) => c.name.toLowerCase())
  );

  // Published Industrial Machinery products whose category is not explicitly deactivated
  const allPublished = allProducts.filter((p) => {
    if (!isPublishedIndustrialMachinery(p)) return false;
    const sub = String(p.subcategory || '').trim().toLowerCase();
    if (sub && inactiveCategoryNames.has(sub)) return false;
    return true;
  });

  // Resolve requested category (matches either exact name or slug)
  const rawCategory = String(params.category || 'all').trim();
  let activeCategory = 'all';
  if (rawCategory && rawCategory.toLowerCase() !== 'all') {
    const matchedCat = activeCategories.find(
      (c) =>
        c.name.toLowerCase() === rawCategory.toLowerCase() ||
        c.slug.toLowerCase() === rawCategory.toLowerCase()
    );
    if (matchedCat) {
      activeCategory = matchedCat.name;
    } else {
      // Allow matching a raw subcategory if it exists on published products
      const existsOnProduct = allPublished.some(
        (p) => String(p.subcategory || '').trim().toLowerCase() === rawCategory.toLowerCase()
      );
      if (existsOnProduct) {
        activeCategory = rawCategory;
      }
    }
  }

  // Step 1: Category filter
  const categoryFiltered =
    activeCategory === 'all'
      ? allPublished
      : allPublished.filter(
          (p) => String(p.subcategory || '').trim().toLowerCase() === activeCategory.toLowerCase()
        );

  // Step 2: Keyword search within category (or all)
  const rawQuery = String(params.q || '').trim();
  const scored: Array<{ product: Product; score: number }> = [];
  for (const product of categoryFiltered) {
    const score = scoreProductMatch(product, rawQuery);
    if (score > 0) {
      scored.push({ product, score });
    }
  }

  // Suggestions derived from category + keyword results (top 6 matches)
  const suggestions: IndustrialMachinerySuggestion[] = rawQuery
    ? [...scored]
        .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
        .slice(0, 6)
        .map(({ product }) => ({
          id: product.id,
          name: product.name,
          modelNumber: product.modelNumber,
          category: getProductMachineryCategoryName(product),
          price: getEffectivePrice(product) || undefined,
          image: product.thumbnailUrl || product.images?.[0],
        }))
    : [];

  // Facets calculated on category + keyword matches so users see real counts for available refinements
  const facets = buildFacetsFromProducts(scored.map((s) => s.product));

  // Step 3: Advanced filters
  const priceSet = new Set((params.priceRanges || []).filter(Boolean));
  const powerSet = new Set((params.powerTypes || []).filter(Boolean));
  const materialSet = new Set((params.materials || []).filter(Boolean));
  const capacitySet = new Set((params.capacities || []).filter(Boolean));
  const availabilitySet = new Set((params.availabilities || []).filter(Boolean));
  const featuredOnly = Boolean(params.featuredOnly);

  const filteredScored = scored.filter(({ product }) => {
    if (featuredOnly && !product.featured) return false;

    if (priceSet.size > 0) {
      const pb = extractPriceRangeBucket(product);
      if (!pb || !priceSet.has(pb.value)) return false;
    }

    if (powerSet.size > 0) {
      const pbs = extractPowerTypeBuckets(product);
      if (!pbs.some((b) => powerSet.has(b.value))) return false;
    }

    if (materialSet.size > 0) {
      const mb = extractMaterialBucket(product);
      if (!mb || !materialSet.has(mb.value)) return false;
    }

    if (capacitySet.size > 0) {
      const cb = extractCapacityBucket(product);
      if (!cb || !capacitySet.has(cb.value)) return false;
    }

    if (availabilitySet.size > 0) {
      const ab = extractAvailabilityBucket(product);
      if (!ab || !availabilitySet.has(ab.value)) return false;
    }

    return true;
  });

  // Step 4: Sorting
  const sort: IndustrialMachinerySortOption =
    params.sort && ['featured', 'newest', 'name-asc', 'name-desc', 'price-asc', 'price-desc'].includes(params.sort)
      ? params.sort
      : 'featured';

  filteredScored.sort((a, b) => {
    if (sort === 'name-asc') return a.product.name.localeCompare(b.product.name);
    if (sort === 'name-desc') return b.product.name.localeCompare(a.product.name);
    if (sort === 'price-asc') {
      const pa = getEffectivePrice(a.product) || Number.MAX_SAFE_INTEGER;
      const pb = getEffectivePrice(b.product) || Number.MAX_SAFE_INTEGER;
      return pa !== pb ? pa - pb : a.product.name.localeCompare(b.product.name);
    }
    if (sort === 'price-desc') {
      const pa = getEffectivePrice(a.product);
      const pb = getEffectivePrice(b.product);
      return pa !== pb ? pb - pa : a.product.name.localeCompare(b.product.name);
    }
    if (sort === 'newest') {
      const ta = getTimestampValue(a.product);
      const tb = getTimestampValue(b.product);
      return ta !== tb ? tb - ta : a.product.name.localeCompare(b.product.name);
    }
    // Default / Featured: if searching, prioritize relevance score first, then featured & sortOrder
    if (rawQuery && b.score !== a.score) return b.score - a.score;
    const fa = a.product.featured ? 1 : 0;
    const fb = b.product.featured ? 1 : 0;
    if (fa !== fb) return fb - fa;
    const soA = Number.isFinite(Number(a.product.sortOrder)) ? Number(a.product.sortOrder) : 9999;
    const soB = Number.isFinite(Number(b.product.sortOrder)) ? Number(b.product.sortOrder) : 9999;
    if (soA !== soB) return soA - soB;
    return a.product.name.localeCompare(b.product.name);
  });

  // Step 5: Pagination
  const totalCount = filteredScored.length;
  const pageSize = Math.max(1, Math.min(100, Number(params.pageSize) || DEFAULT_MACHINERY_PAGE_SIZE));
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const requestedPage = Math.max(1, Number(params.page) || 1);
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  const items = filteredScored.slice(start, start + pageSize).map((s) => s.product);

  // Recalculate active categories with live published counts
  const categoriesWithCounts = activeCategories.filter((c) => (c.productCount || 0) >= 0);

  return {
    items,
    totalCount,
    allPublishedCount: allPublished.length,
    page,
    pageSize,
    totalPages,
    activeCategory,
    categories: categoriesWithCounts,
    facets,
    suggestions,
  };
}

export function serializeMachineryQueryToParams(params: IndustrialMachinerySearchParams): URLSearchParams {
  const sp = new URLSearchParams();
  if (params.category && params.category !== 'all') sp.set('cat', params.category);
  if (params.q && params.q.trim()) sp.set('q', params.q.trim());
  if (params.sort && params.sort !== 'featured') sp.set('sort', params.sort);
  if (params.page && params.page > 1) sp.set('page', String(params.page));
  if (params.priceRanges && params.priceRanges.length > 0) sp.set('price', params.priceRanges.join(','));
  if (params.powerTypes && params.powerTypes.length > 0) sp.set('power', params.powerTypes.join(','));
  if (params.materials && params.materials.length > 0) sp.set('material', params.materials.join(','));
  if (params.capacities && params.capacities.length > 0) sp.set('capacity', params.capacities.join(','));
  if (params.availabilities && params.availabilities.length > 0) sp.set('avail', params.availabilities.join(','));
  if (params.featuredOnly) sp.set('featured', '1');
  return sp;
}

export function parseMachineryQueryFromSearch(search: string): IndustrialMachinerySearchParams {
  const sp = new URLSearchParams(search || '');
  const splitList = (key: string) =>
    (sp.get(key) || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const rawSort = sp.get('sort') as IndustrialMachinerySortOption | null;
  const sort: IndustrialMachinerySortOption =
    rawSort && ['featured', 'newest', 'name-asc', 'name-desc', 'price-asc', 'price-desc'].includes(rawSort)
      ? rawSort
      : 'featured';

  const parsedPage = Number(sp.get('page'));

  return {
    category: sp.get('cat') || 'all',
    q: sp.get('q') || '',
    sort,
    page: Number.isFinite(parsedPage) && parsedPage > 0 ? Math.floor(parsedPage) : 1,
    priceRanges: splitList('price'),
    powerTypes: splitList('power'),
    materials: splitList('material'),
    capacities: splitList('capacity'),
    availabilities: splitList('avail'),
    featuredOnly: sp.get('featured') === '1',
  };
}
