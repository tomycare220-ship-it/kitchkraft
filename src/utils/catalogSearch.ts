import { Product } from '../types';

/**
 * Normalizes a SKU or model code for hyphen-, space-, and slash-insensitive lookup
 * (e.g., "kk 4b" or "KK-4B" both normalize to "kk4b").
 */
export function normalizeCodeToken(value: string | undefined | null): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\s\-_/]+/g, '')
    .trim();
}

/**
 * Checks whether a product matches a quick-search SKU or Model Number filter.
 * Matches against `sku`, `modelNumber`, and `hsnCode` with both direct substring
 * and separator-insensitive token comparison.
 */
export function matchesSkuOrModelFilter(
  product: Pick<Product, 'sku' | 'modelNumber' | 'hsnCode'>,
  rawFilter: string
): boolean {
  const query = rawFilter.trim().toLowerCase();
  if (!query) return true;

  const compactQuery = normalizeCodeToken(query);
  const candidates = [product.sku, product.modelNumber, product.hsnCode]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);

  return candidates.some((candidate) => {
    const lower = candidate.toLowerCase();
    if (lower.includes(query)) return true;
    if (compactQuery && normalizeCodeToken(candidate).includes(compactQuery)) return true;
    return false;
  });
}

/**
 * Returns ranked quick-search product suggestions prioritized by exact code match,
 * prefix match, and then substring match on SKU or model number.
 */
export function getSkuModelSuggestions(
  products: Product[],
  rawFilter: string,
  limit = 6
): Product[] {
  const query = rawFilter.trim().toLowerCase();
  if (!query) return [];
  const compactQuery = normalizeCodeToken(query);

  const scored: Array<{ product: Product; score: number }> = [];

  for (const product of products) {
    if (!matchesSkuOrModelFilter(product, query)) continue;
    const sku = String(product.sku ?? '').toLowerCase();
    const model = String(product.modelNumber ?? '').toLowerCase();
    const cSku = normalizeCodeToken(sku);
    const cModel = normalizeCodeToken(model);

    let score = 3;
    if (sku === query || model === query || (compactQuery && (cSku === compactQuery || cModel === compactQuery))) {
      score = 0;
    } else if (
      sku.startsWith(query) ||
      model.startsWith(query) ||
      (compactQuery && (cSku.startsWith(compactQuery) || cModel.startsWith(compactQuery)))
    ) {
      score = 1;
    } else if (sku.includes(query) || model.includes(query)) {
      score = 2;
    }
    scored.push({ product, score });
  }

  return scored
    .sort((a, b) => a.score - b.score || a.product.name.localeCompare(b.product.name))
    .slice(0, limit)
    .map((entry) => entry.product);
}
