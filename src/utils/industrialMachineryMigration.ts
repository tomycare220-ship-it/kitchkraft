import { Category, Product } from '../types';

export const INDUSTRIAL_MACHINERY_CATEGORY_ID = 'industrial-machinery' as const;
export const INDUSTRIAL_MACHINERY_CATEGORY_NAME = 'Industrial Machinery' as const;
export const LEGACY_CUSTOM_FABRICATION_CATEGORY_ID = 'custom-fabrication' as const;

export const CORE_INDUSTRIAL_SUBCATEGORIES = [
  'Food Processing & Agricultural',
  'Packaging & Paper',
  'Textile, Garment & Personal Care',
  'Construction Machinery',
] as const;

export interface ProductMigrationResult {
  products: Product[];
  migratedIds: string[];
  migratedCount: number;
}

/**
 * Losslessly migrates every product in the legacy `custom-fabrication` category
 * into `industrial-machinery` while preserving product IDs, SKUs, images, prices,
 * descriptions, specifications, and all existing Industrial Machinery products.
 * Idempotent: running multiple times produces the exact same result without duplicates.
 */
export function migrateCustomFabricationProductsToIndustrial(
  products: Product[]
): ProductMigrationResult {
  const migratedIds: string[] = [];
  const seenIds = new Set<string>();
  const result: Product[] = [];

  for (const product of products) {
    if (!product || !product.id || seenIds.has(product.id)) {
      continue;
    }
    seenIds.add(product.id);

    if (
      product.categoryId === LEGACY_CUSTOM_FABRICATION_CATEGORY_ID ||
      (product.categoryName || '').trim().toLowerCase() === 'custom fabrication'
    ) {
      migratedIds.push(product.id);
      result.push({
        ...product,
        categoryId: INDUSTRIAL_MACHINERY_CATEGORY_ID,
        categoryName: INDUSTRIAL_MACHINERY_CATEGORY_NAME,
      });
    } else {
      result.push(product);
    }
  }

  return {
    products: result,
    migratedIds,
    migratedCount: migratedIds.length,
  };
}

/**
 * Removes the deprecated `custom-fabrication` category from the categories list
 * and synchronizes the `industrial-machinery` category itemCount with the actual
 * active product count.
 */
export function migrateCategoriesRemoveCustomFabrication(
  categories: Category[],
  products: Product[]
): Category[] {
  const activeIndustrialCount = products.filter(
    (p) =>
      p.categoryId === INDUSTRIAL_MACHINERY_CATEGORY_ID &&
      !p.archived &&
      p.visibility !== 'Unpublished'
  ).length;

  return categories
    .filter(
      (cat) =>
        cat.id !== LEGACY_CUSTOM_FABRICATION_CATEGORY_ID &&
        cat.slug !== LEGACY_CUSTOM_FABRICATION_CATEGORY_ID
    )
    .map((cat) =>
      cat.id === INDUSTRIAL_MACHINERY_CATEGORY_ID
        ? {
            ...cat,
            itemCount: activeIndustrialCount > 0 ? activeIndustrialCount : cat.itemCount,
          }
        : cat
    );
}

/**
 * Builds the complete ordered list of Industrial Machinery subcategories,
 * always starting with 'All Machinery', followed by the 4 core subcategories
 * and any additional subcategories present on transferred or custom-added products.
 */
export function getIndustrialMachinerySubcategories(
  products: Product[],
  includeAllOption = true
): string[] {
  const industrialProducts = products.filter(
    (p) => p.categoryId === INDUSTRIAL_MACHINERY_CATEGORY_ID && !p.archived
  );

  const ordered: string[] = includeAllOption ? ['All Machinery'] : [];
  const seenLower = new Set<string>(ordered.map((s) => s.toLowerCase()));

  for (const core of CORE_INDUSTRIAL_SUBCATEGORIES) {
    if (!seenLower.has(core.toLowerCase())) {
      seenLower.add(core.toLowerCase());
      ordered.push(core);
    }
  }

  const extras: string[] = [];
  for (const p of industrialProducts) {
    const sub = (p.subcategory || '').trim();
    if (sub && !seenLower.has(sub.toLowerCase())) {
      seenLower.add(sub.toLowerCase());
      extras.push(sub);
    }
  }

  extras.sort((a, b) => a.localeCompare(b));
  return [...ordered, ...extras];
}

/**
 * Returns related Industrial Machinery products for a given product
 * (prioritizing same subcategory, then other visible industrial machinery products).
 */
export function getRelatedIndustrialMachines(
  product: Product,
  allProducts: Product[],
  limit = 4
): Product[] {
  const candidates = allProducts.filter(
    (p) =>
      p.id !== product.id &&
      p.categoryId === product.categoryId &&
      !p.archived &&
      p.visibility !== 'Unpublished'
  );

  const sameSubcat = product.subcategory
    ? candidates.filter(
        (p) =>
          (p.subcategory || '').toLowerCase() === product.subcategory!.toLowerCase()
      )
    : [];
  const other = candidates.filter((p) => !sameSubcat.some((s) => s.id === p.id));

  return [...sameSubcat, ...other].slice(0, limit);
}
