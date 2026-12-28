import { Product } from '../types/index.ts';

/* ============================================================================
 * KitchKraft AI Shopping Assistant — Catalog Retrieval, Multilingual Detection,
 * Honest Scoring, Comparison & Enquiry Intent Engine.
 *
 * Pure, side-effect-free helpers shared by the server AI route and unit tests.
 * It NEVER invents products, prices, stock or specifications: every field comes
 * from the live KitchKraft catalog passed in by the caller.
 * ========================================================================== */

export type AiLanguage = 'en' | 'hi' | 'hinglish';

export interface AiProductCardSpec {
  label: string;
  value: string;
}

/** Full, honest product snapshot exposed to the assistant UI (server-authoritative). */
export interface AiProductCard {
  id: string;
  name: string;
  sku: string;
  category: string;
  brand: string;
  image: string;
  price: number; // effective price in INR (0 = Price on Request)
  originalPrice: number;
  discountPercent: number;
  stockQuantity: number;
  availableStock: number;
  availability: string;
  priceOnRequest: boolean;
  purchasable: boolean;
  description: string;
  shortDescription: string;
  specifications: AiProductCardSpec[];
  productUrl: string;
  matchingScore: number; // 0..100, honest keyword + constraint score
  compatibilityStatus: 'Verified in Catalog' | 'Needs Compatibility Verification';
  compatibilityNote: string;
  usedFor?: string;
  reason?: string;
}

export interface AiComparisonRow {
  label: string;
  values: string[]; // aligned to products order, "—" when not published
}

export interface AiComparisonTable {
  productIds: string[];
  productNames: string[];
  rows: AiComparisonRow[];
}

export interface AiEnquiryDraft {
  kind: 'product' | 'bulk' | 'fabrication' | 'installation' | 'service' | 'quotation';
  kindLabel: string;
  subject: string;
  summary: string;
  productId?: string;
  productName?: string;
  suggestedBudget?: number;
}

export interface AiAssistantResponsePayload {
  reply: string;
  language: AiLanguage;
  products: AiProductCard[];
  comparison: AiComparisonTable | null;
  enquiryDraft: AiEnquiryDraft | null;
  catalogConnected: boolean;
  model: string;
  /** True when the reply was generated from the live catalog without the AI model
   *  (e.g. quota exhausted / timeout) — still real catalog data, never invented. */
  fallback?: boolean;
}

const HINDI_DEVANAGARI_RE = /[\u0900-\u097F]/;

/**
 * Lightweight romanised-Hindi dictionary used to detect Hinglish ("mujhe", "chahiye",
 * "kitne", "ka", "ke", "liye", "dikhao", "sasta", "bhai", "kya", "hai", "mein").
 */
const HINGLISH_MARKERS = new Set([
  'mujhe', 'mujhey', 'chahiye', 'chahiya', 'chahiye', 'chaiye', 'kya', 'kyaa', 'hai', 'hain', 'ha',
  'ke', 'ka', 'ki', 'ko', 'se', 'mein', 'me', 'liye', 'liy', 'dikhao', 'dikha', 'batao', 'bata',
  'sasta', 'saste', 'sabse', 'accha', 'achha', 'acha', 'kitne', 'kitna', 'kitne', 'kitni', 'kaunsa',
  'kaunsi', 'kaun', 'liye', 'milega', 'milegi', 'chahiye', 'karna', 'karo', 'krna', 'hai', 'na',
  'bhai', 'ji', 'aap', 'tum', 'hum', 'mera', 'meri', 'apna', 'apne', 'wala', 'wali', 'wale', 'aur',
  'ya', 'par', 'se', 'tak', 'kaise', 'kab', 'kahan', 'khana', 'hoga', 'hai?', 'bhejiye', 'bhej', 'do',
  'jee', 'ho', 'hoon', 'hoga', 'raha', 'rahi', 'rahe', 'bahut', 'bada', 'chhota', 'sahi', 'badhiya',
]);

export function detectLanguage(text: string): AiLanguage {
  const raw = String(text || '').trim();
  if (!raw) return 'en';
  const devanagari = HINDI_DEVANAGARI_RE.test(raw);
  const words = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s?]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const latinWords = words.filter((w) => /^[a-z]{2,}$/.test(w));
  const hinglishHits = latinWords.filter((w) => HINGLISH_MARKERS.has(w)).length;
  const hasLatin = latinWords.length > 0;

  if (devanagari && hasLatin) return 'hinglish';
  if (devanagari) return 'hi';
  if (latinWords.length >= 2 && hinglishHits >= 2) return 'hinglish';
  if (latinWords.length === 1 && hinglishHits === 1) return 'hinglish';
  return 'en';
}

/* ----------------------------------------------------------------------------
 * Query normalisation + synonym expansion (English, Hindi & Hinglish)
 * -------------------------------------------------------------------------- */

const SYNONYM_GROUPS: string[][] = [
  ['vegetable', 'veggie', 'veg', 'sabzi', 'sabji', 'cutting', 'cutter', 'chopper', 'slicer', 'dicer', 'katne'],
  ['dough', 'kneader', 'kneading', 'knead', 'gundhne', 'gundhna', 'maida'],
  ['oven', 'baking', 'bake', 'bakery', 'baker', 'bhatti', 'bhati', 'bhatthi'],
  ['fridge', 'refrigerator', 'chiller', 'freezer', 'cold', 'cooling', 'thanda', 'thanda', 'thanda'],
  ['range', 'chulha', 'chulha', 'stove', 'cooktop', 'burner', 'bhatti'],
  ['ice', 'cream', 'gelato', 'kulfi', 'softy', 'icecream'],
  ['dish', 'washing', 'wash', 'sink', 'bartan', 'bartan', 'scullery'],
  ['table', 'worktable', 'work', 'trolley', 'trolly', 'stand'],
  ['grinder', 'grinding', 'pulverizer', 'masala', 'mixi'],
  ['mixer', 'mixing', 'blender', 'mix'],
  ['display', 'showcase', 'counter', 'glass'],
  ['exhaust', 'chimney', 'hood', 'canopy', 'duct', 'smoke'],
  ['small', 'mini', 'compact', 'chhota', 'chota', 'portable'],
  ['large', 'big', 'heavy', 'industrial', 'commercial', 'bada'],
];

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'cooking-range': ['cooking range', 'range', 'bhatti', 'burner', 'cooktop', 'stove', 'chulha', 'tandoor', 'gas range', 'bhati'],
  'bakery-range': ['bakery', 'oven', 'kneader', 'mixer', 'dough', 'atta', 'maida', 'bhatti', 'divider', 'proofing', 'bakery machine'],
  'refrigerator-range': ['refrigerator', 'fridge', 'chiller', 'freezer', 'cold storage', 'cold room', 'deep freezer', 'cooler'],
  'display-range': ['display', 'showcase', 'glass counter', 'pastry display', 'sweet display', 'bain marie', 'salad counter'],
  'table-trolly-range': ['worktable', 'work table', 'trolley', 'trolly', 'tables', 'shelf', 'shelving', 'racking'],
  'washing-range': ['wash sink', 'sink', 'washing', 'dish wash', 'dishwashing', 'scullery', 'bartans', 'bartan'],
  'dining-range': ['dining', 'table set', 'chair', 'restaurant furniture', 'seating'],
  'storage-range': ['storage', 'rack', 'cabinet', 'container', 'dustbin', 'trolley storage'],
  'bar-range': ['bar', 'cocktail', 'bartender', 'ice bin', 'bar counter'],
  'food-serving-range': ['serving', 'food counter', 'canteen', 'buffet', 'chafing', 'hot case', 'display counter'],
  'fastfood-chat-counter': ['fast food', 'chaat', 'chat counter', 'food kiosk', 'pani puri', 'golgappa', 'fastfood'],
  'food-truck': ['food truck', 'mobile kitchen', 'food van', 'truck kitchen'],
  'train-themes-resto': ['train theme', 'train restaurant', 'rail'],
  'site-work': ['exhaust', 'duct', 'canopy', 'hood', 'fire', 'kitchen exhaust', 'site work'],
  'ice-cream-machine': ['ice cream', 'icecream', 'softy', 'kulfi', 'gelato', 'ice cream machine', 'churner', 'freezer machine', 'ice cream plant'],
  'industrial-machinery': ['industrial', 'factory machine', 'processing', 'machinery', 'plant machine'],
  'custom-fabrication': ['custom fabrication', 'fabricate', 'bespoke', 'taylor made', 'tailor made', 'ss fabrication'],
  'miscellaneous': ['misc', 'other'],
};

/** Kinds of commercial kitchen expertise the assistant recognises. */
export const KITCHEN_EXPERTISE_TOPICS = [
  'Commercial Kitchen Equipment',
  'Industrial Kitchen Equipment',
  'Bakery Machinery',
  'Restaurant Equipment',
  'Hotel Kitchen Equipment',
  'Food Processing Machinery',
  'Vegetable Cutting Machines',
  'Dough Kneaders',
  'Mixers',
  'Commercial Refrigeration',
  'Ice Cream Machinery',
  'Stainless Steel Fabrication',
  'Custom Kitchen Equipment',
];

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'with', 'is', 'are', 'me', 'my',
  'i', 'we', 'you', 'show', 'please', 'want', 'need', 'looking', 'find', 'best', 'good', 'give', 'tell',
  'about', 'price', 'prices', 'rate', 'under', 'below', 'above', 'between', 'budget', 'rs', 'inr', '₹',
  'mujhe', 'chahiye', 'kya', 'hai', 'ke', 'ka', 'ki', 'ko', 'se', 'mein', 'me', 'liye', 'dikhao', 'batao',
  'kaunsa', 'kaunsi', 'sasta', 'sabse', 'accha', 'achha', 'kitne', 'kitna', 'kitni', 'milega', 'milegi',
  'commercial', 'industrial', 'equipment', 'machine', 'machinery', 'for', 'small', 'business', 'setup',
]);

function tokenize(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
}

function expandTokens(tokens: string[]): Set<string> {
  const set = new Set(tokens);
  for (const group of SYNONYM_GROUPS) {
    if (group.some((g) => tokens.includes(g))) {
      group.forEach((g) => set.add(g));
    }
  }
  return set;
}

/**
 * Devanagari → English equipment keywords. The catalog is written in English, so a
 * Hindi query like "आइस क्रीम मशीन" must still retrieve real products. Each entry is
 * [Devanagari phrase, English search keywords].
 */
const HINDI_EQUIPMENT_KEYWORDS: Array<[string, string[]]> = [
  ['आइस क्रीम', ['ice', 'cream']],
  ['आइसक्रीम', ['ice', 'cream']],
  ['सब्ज़ी', ['vegetable', 'cutting']],
  ['सब्जी', ['vegetable', 'cutting']],
  ['कटर', ['cutting', 'cutter']],
  ['आटा', ['dough', 'kneader']],
  ['गूंधने', ['dough', 'kneader']],
  ['मिक्सर', ['mixer']],
  ['ओवन', ['oven', 'bakery']],
  ['बेकरी', ['bakery']],
  ['फ्रिज', ['refrigerator', 'chiller']],
  ['रेफ्रिजरेटर', ['refrigerator']],
  ['फ्रीजर', ['freezer']],
  ['चिलर', ['chiller']],
  ['चूल्हा', ['range', 'burner']],
  ['रेंज', ['range']],
  ['बर्नर', ['burner']],
  ['तंदूर', ['tandoor']],
  ['सिंक', ['sink']],
  ['बर्तन', ['washing', 'dish']],
  ['टेबल', ['table', 'worktable']],
  ['ट्रॉली', ['trolley']],
  ['डिस्प्ले', ['display', 'showcase']],
  ['काउंटर', ['counter']],
  ['ग्राइंडर', ['grinder', 'pulverizer']],
  ['पल्वराइजर', ['pulverizer']],
  ['एग्जॉस्ट', ['exhaust', 'hood', 'canopy']],
  ['चिमनी', ['chimney', 'exhaust']],
  ['मशीन', ['machine']],
  ['उपकरण', ['equipment']],
];

/** Adds English keyword equivalents for any Hindi phrases found in the query. */
export function expandHindiQueryTerms(query: string): string[] {
  const q = String(query || '');
  const extra: string[] = [];
  for (const [hindi, english] of HINDI_EQUIPMENT_KEYWORDS) {
    if (q.includes(hindi)) extra.push(...english);
  }
  return extra;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  let curr = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

function tokenMatches(token: string, haystackToken: string): boolean {
  if (!token || !haystackToken) return false;
  if (token === haystackToken) return true;
  if (token.length >= 4 && (haystackToken.startsWith(token) || token.startsWith(haystackToken))) return true;
  // Tolerate plural / simple typo differences on meaningful tokens.
  if (token.length >= 5 && haystackToken.length >= 5 && Math.abs(token.length - haystackToken.length) <= 2) {
    return levenshtein(token, haystackToken) <= 1;
  }
  return false;
}

/* ----------------------------------------------------------------------------
 * Constraint extraction (budget, capacity, power, material, brand, availability)
 * -------------------------------------------------------------------------- */

export interface ParsedConstraints {
  maxBudget?: number;
  minBudget?: number;
  minCapacityKg?: number;
  minMotorHp?: number;
  brand?: string;
  material?: string;
  inStockOnly: boolean;
  intent:
  | 'search'
  | 'compare'
  | 'enquiry'
  | 'fabrication'
  | 'service'
  | 'installation'
  | 'bulk'
  | 'general';
}

function parseIndianAmount(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : NaN;
}



export function extractConstraints(query: string): ParsedConstraints {
  const q = String(query || '').toLowerCase();
  const out: ParsedConstraints = { inStockOnly: false, intent: 'search' };

  // Budget — ₹50,000 | rs. 50k | 50000 rupees | 1.5 lakh | 2 lac
  // Note the lookahead on multiplier tokens: the multiplier must stand alone after
  // the number (whitespace / end / punctuation) so "50,000 commercial" is never read
  // as "50,000 k" → 5 crore.
  const budgetCtx =
    /(?:under|below|less than|upto|up to|within|max|maximum|budget|andar|ke andar|ke andr|se kam|tak|ने नीचे|के अंदर|तक|बजट)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*([0-9][0-9,\.]*)\s*(k|thousand|lakh|lac|लाख|हज़ार|हजार)?(?![a-z0-9])/i.exec(
      q
    ) ||
    /(?:₹|rs\.?|inr)\s*([0-9][0-9,\.]*)\s*(k|thousand|lakh|lac)?(?![a-z0-9])/i.exec(q) ||
    /([0-9][0-9,\.]*)\s*(k|thousand|lakh|lac)(?![a-z0-9])/i.exec(q);
  if (budgetCtx) {
    let amount = parseIndianAmount(budgetCtx[1]);
    const unit = String(budgetCtx[2] || '').toLowerCase();
    const full = budgetCtx[0];
    // Guard: only treat the unit as a multiplier when it is really separated from the
    // digits (covers regex flavours where lookahead behaves differently).
    const numIdx = full.indexOf(String(budgetCtx[1]));
    const afterNum = numIdx >= 0 ? full.slice(numIdx + String(budgetCtx[1]).length) : '';
    const unitStandsAlone = !!unit && new RegExp(`^\\s*${unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i').test(afterNum);
    if (Number.isFinite(amount)) {
      if (unitStandsAlone) {
        if (unit === 'k' || unit === 'thousand' || unit === 'हजार' || unit === 'हज़ार') amount *= 1000;
        if (unit === 'lakh' || unit === 'lac' || unit === 'लाख') amount *= 100000;
      }
      if (amount >= 500) out.maxBudget = Math.round(amount);
    }
  }

  // Capacity e.g. "20 kg", "50kg capacity", "30 litre"
  const cap = /(\d+(?:\.\d+)?)\s*(kg|kgs|liter|litre|ltr|l)\b/i.exec(q);
  if (cap && /kg|kgs/i.test(cap[2]) && /knead|dough|mixer|atta|maida|capacity/i.test(q)) {
    out.minCapacityKg = parseFloat(cap[1]);
  }

  // Motor power e.g. "2 hp", "1.5hp", "3 kw"
  const hp = /(\d+(?:\.\d+)?)\s*(hp)\b/i.exec(q);
  if (hp) out.minMotorHp = parseFloat(hp[1]);

  // Material
  if (/ss\s*304|304\s*ss|304\s*grade|aisi\s*304/.test(q)) out.material = 'SS 304';
  else if (/ss\s*316|316\s*grade/.test(q)) out.material = 'SS 316';
  else if (/stainless|steel|ss\b/.test(q)) out.material = 'Stainless Steel';

  // Availability
  if (/in stock|available now|ready stock|stock mein|stock me|abhi available|मौजूद|स्टॉक/.test(q)) {
    out.inStockOnly = true;
  }

  // Real catalog brands (matched case-insensitively against product.brand in searchCatalog).
  for (const brand of ['KitchKraft', 'KitchenAid', 'Hobart', 'Rational', 'BakeryPro']) {
    if (new RegExp(`\\b${brand}\\b`, 'i').test(q)) {
      out.brand = brand;
      break;
    }
  }

  // Intent detection
  if (/compare|comparison|vs\b|versus|difference between|tulna|muqabla|फर्क|अंतर/.test(q)) out.intent = 'compare';
  if (/custom fabricat|customiz|bespoke|tailor made|taylor made|banwana|banvana|banwana hai|bana hua|बनवाना/.test(q)) {
    out.intent = 'fabrication';
  }
  if (/install|installation|fit(ting)?|स्टाइल|इंस्टॉलेशन|लगवाना|lagwana/.test(q)) out.intent = 'installation';
  if (/service|repair|maintenance|spare|part|breakdown|servicing|रिपेयर|सर्विस/.test(q)) out.intent = 'service';
  if (/bulk|wholesale|quantity discount|volume pricing|10 pieces|50 pieces|bulk order|थोक/.test(q)) out.intent = 'bulk';
  if (/quote|quotation|enquiry|inquiry|rfq|estimate|quotation chahiye|कोटेशन/.test(q)) out.intent = 'enquiry';

  return out;
}

/* ----------------------------------------------------------------------------
 * Catalog search & honest scoring
 * -------------------------------------------------------------------------- */

export function getEffectiveAiPrice(product: Product): number {
  const base = Number(product.price) || 0;
  if (base <= 0) return 0;
  if (typeof product.discountPrice === 'number' && product.discountPrice > 0 && product.discountPrice < base) {
    return Math.round(product.discountPrice);
  }
  if (typeof product.discountPercent === 'number' && product.discountPercent > 0 && product.discountPercent < 100) {
    return Math.round(base * (1 - product.discountPercent / 100));
  }
  return Math.round(base);
}

export function isAiProductPurchasable(product: Product): boolean {
  if (product.archived) return false;
  if (product.isQuotationOnly) return false;
  if (product.purchaseMode === 'price_on_request' || product.purchaseMode === 'request_quote') return false;
  const p = getEffectiveAiPrice(product);
  if (!Number.isFinite(p) || p <= 0) return false;
  if (product.availability === 'Out of Stock') return false;
  return true;
}

function buildProductHaystack(p: Product): string {
  const specs = Object.entries(p.specifications || {})
    .map(([k, v]) => `${k} ${v}`)
    .join(' ');
  return [
    p.name,
    p.sku,
    p.modelNumber,
    p.categoryName,
    p.subcategory,
    p.brand,
    p.description,
    p.shortDescription,
    p.materialGrade,
    p.capacity,
    p.motorPower,
    p.powerFuelType,
    p.dimensions,
    p.size,
    p.otherDetails,
    (p.searchableKeywords || []).join(' '),
    specs,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export interface ScoredProduct {
  product: Product;
  score: number; // 0..100
  reason: string;
}

export function searchCatalog(
  products: Product[],
  rawQuery: string,
  options?: { limit?: number; excludeIds?: string[] }
): ScoredProduct[] {
  const query = String(rawQuery || '').trim();
  const constraints = extractConstraints(query);
  // Price/number tokens (e.g. "50000", "1.5") are budget constraints, never product
  // keywords — exclude them so a price can't fuzzy-match a numeric specification
  // (the sewing machine matched "50000" via a spec like "5000 stitches/min").
  const queryTokens = tokenize(query).filter(
    (t) => t.length >= 3 && !STOPWORDS.has(t) && !/^\d+(?:\.\d+)?$/.test(t) && !/^\d+[kml]$/.test(t)
  );
  const expanded = expandTokens(queryTokens);
  // Hindi (Devanagari) queries: add the English equipment keywords for any Hindi
  // phrase present so real English-named catalog products are retrieved.
  for (const term of expandHindiQueryTerms(query)) expanded.add(term);
  const limit = Math.max(1, Math.min(12, options?.limit ?? 4));
  const exclude = new Set(options?.excludeIds || []);
  const qLower = query.toLowerCase();

  // Detect requested category from keywords
  let requestedCategoryId: string | null = null;
  let bestCategoryHits = 0;
  for (const [catId, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const hits = keywords.reduce((acc, kw) => (qLower.includes(kw) ? acc + 1 : acc), 0);
    if (hits > bestCategoryHits) {
      bestCategoryHits = hits;
      requestedCategoryId = catId;
    }
  }

  const scored: ScoredProduct[] = [];
  for (const product of products) {
    if (!product || product.archived) continue;
    if (exclude.has(product.id)) continue;
    const hay = buildProductHaystack(product);
    const hayTokens = tokenize(hay);
    const haySet = new Set(hayTokens);

    let nameHits = 0;
    let specHits = 0;
    let categoryHits = 0;
    const matchedTerms: string[] = [];

    for (const term of expanded) {
      if (STOPWORDS.has(term)) continue;
      const inName = tokenize(product.name).some((t) => tokenMatches(term, t));
      if (inName) {
        nameHits++;
        matchedTerms.push(term);
        continue;
      }
      if (haySet.has(term) || hayTokens.some((t) => tokenMatches(term, t))) {
        specHits++;
      }
    }

    if (requestedCategoryId && product.categoryId === requestedCategoryId) {
      categoryHits = 2;
    } else if (requestedCategoryId && bestCategoryHits > 0) {
      // Product title/category text may mention the category even when
      // categoryId uses a legacy slug (e.g. "ice-cream-machine").
      if (String(product.categoryName || '').toLowerCase().includes(requestedCategoryId.replace(/-/g, ' '))) {
        categoryHits = 1;
      }
    }

    // constraints
    const price = getEffectiveAiPrice(product);
    let constraintScore = 0;
    let constraintTotal = 0;

    if (constraints.maxBudget) {
      constraintTotal++;
      if (price > 0 && price <= constraints.maxBudget) constraintScore++;
      else if (price === 0) {
        // price on request — cannot be confirmed within budget, no bonus
      } else if (price <= constraints.maxBudget * 1.35) {
        constraintScore += 0.35;
      }
    }
    if (constraints.material) {
      constraintTotal++;
      const mat = String(product.materialGrade || '').toLowerCase();
      if (constraints.material === 'SS 304' && /304/.test(mat)) constraintScore++;
      else if (constraints.material === 'SS 316' && /316/.test(mat)) constraintScore++;
      else if (constraints.material === 'Stainless Steel' && /(ss|stainless|304|316)/.test(mat)) constraintScore++;
    }
    if (constraints.minCapacityKg) {
      constraintTotal++;
      const capNum = parseFloat(String(product.capacity || '').replace(/[^0-9.]/g, ''));
      if (Number.isFinite(capNum) && capNum >= constraints.minCapacityKg) constraintScore++;
    }
    if (constraints.minMotorHp) {
      constraintTotal++;
      const hpNum = parseFloat(String(product.motorPower || '').replace(/[^0-9.]/g, ''));
      if (Number.isFinite(hpNum) && hpNum >= constraints.minMotorHp - 0.01) constraintScore++;
    }
    if (constraints.brand) {
      constraintTotal++;
      if (String(product.brand || '').toLowerCase().includes(constraints.brand.toLowerCase())) constraintScore++;
    }
    if (constraints.inStockOnly) {
      constraintTotal++;
      if (product.availability === 'In Stock' && Number(product.availableStock ?? product.stockQuantity ?? 0) > 0) {
        constraintScore++;
      }
    }

    // Honest score — capped at 100, decays when there are many unmatched terms.
    // Weighting: a real name match (the requested equipment appears in the product
    // name) must outrank a category-only match so the exact product is always first.
    const termScore = Math.min(70, nameHits * 30 + specHits * 6 + categoryHits * 10);
    if (termScore === 0 && constraintTotal === 0) continue; // nothing matched at all
    // A product that matched none of the requested equipment terms (name / specs /
    // category) is not a genuine recommendation — drop it, even if it satisfied a
    // budget or material constraint.
    if (nameHits === 0 && specHits === 0 && categoryHits === 0) continue;

    const constraintRatio = constraintTotal > 0 ? constraintScore / constraintTotal : 0.5;
    const constraintPart = constraintTotal > 0 ? constraintRatio * 30 : 15;

    // Relevance penalty when only constraints matched but no semantic keyword did.
    let finalScore = termScore + constraintPart;
    if (termScore === 0) finalScore *= 0.55;
    // Budget integrity: items over the customer's stated budget are visibly downgraded
    // (so genuinely in-budget alternatives rank above them), but a strong exact
    // semantic match (the actual requested product) is not buried under weak noise —
    // it stays visible with an honest "over budget" reason so the customer can see
    // the real price and the alternatives.
    if (constraints.maxBudget && price > constraints.maxBudget) {
      const over = (price - constraints.maxBudget) / constraints.maxBudget;
      // Bounded multiplicative penalty (max 30% drop) — enough to prefer in-budget
      // matches, not enough to hide the exact product.
      finalScore *= Math.max(0.70, 1 - over * 0.25);
    }
    // Availability nudge (small, honest)
    if (product.availability === 'In Stock' && isAiProductPurchasable(product)) finalScore += 4;
    finalScore = Math.max(8, Math.min(100, Math.round(finalScore)));

    // Reason text — factual
    const reasons: string[] = [];
    if (nameHits > 0) reasons.push(`name matches your search`);
    if (specHits > 0) reasons.push(`specification match`);
    if (constraints.maxBudget && price > 0 && price <= constraints.maxBudget) reasons.push(`within ₹${constraints.maxBudget.toLocaleString('en-IN')} budget`);
    if (constraints.maxBudget && price > constraints.maxBudget) {
      reasons.push(`over ₹${constraints.maxBudget.toLocaleString('en-IN')} budget by ₹${(price - constraints.maxBudget).toLocaleString('en-IN')}`);
    }
    if (constraints.material && /304|316|stainless|ss/.test(String(product.materialGrade || '').toLowerCase())) reasons.push(`material ${product.materialGrade}`);
    if (product.availability) reasons.push(product.availability);

    scored.push({
      product,
      score: finalScore,
      reason: reasons.slice(0, 3).join(' · ') || 'Related catalog item',
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const pa = getEffectiveAiPrice(a.product) || Number.MAX_SAFE_INTEGER;
    const pb = getEffectiveAiPrice(b.product) || Number.MAX_SAFE_INTEGER;
    return pa - pb;
  });

  return scored.slice(0, limit);
}

/** Converts a catalog Product + score into the honest AI card shape. */
export function buildAiProductCard(
  product: Product,
  matchedScore: number,
  reason?: string
): AiProductCard {
  const price = getEffectiveAiPrice(product);
  const basePrice = Number(product.price) || 0;
  const hasDiscount = price > 0 && basePrice > price;
  const discountPercent = hasDiscount
    ? Number(product.discountPercent) > 0
      ? Math.round(Number(product.discountPercent))
      : Math.round(((basePrice - price) / basePrice) * 100)
    : 0;

  const image =
    (product.images && product.images[0]) || product.thumbnailUrl || product.galleryImages?.[0] || '';
  const usedFor = product.subcategory || '';
  const specs: AiProductCardSpec[] = [];
  const addSpec = (label: string, value?: string | number | null) => {
    const str = value === null || value === undefined ? '' : String(value).trim();
    if (str) specs.push({ label, value: str.slice(0, 140) });
  };
  addSpec('Capacity', product.capacity);
  addSpec('Motor Power', product.motorPower);
  addSpec('Power', product.powerSupply || product.powerFuelType);
  addSpec('Material', product.materialGrade);
  addSpec('Dimensions', product.dimensions);
  addSpec('Warranty', product.warranty || (product.warrantyMonths ? `${product.warrantyMonths} months` : ''));
  addSpec('Application', usedFor || undefined);
  addSpec('Sheet Thickness', product.sheetThickness);
  addSpec('Model', product.modelNumber);

  // Compatibility status is only "Verified in Catalog" when the catalog publishes the
  // core commercial-kitchen specs (capacity + material + dimensions/power). Otherwise the
  // card stays honest and asks the customer to verify fitment.
  const hasCoreSpecs = Boolean(
    (product.capacity || product.motorPower || product.powerSupply) &&
    product.materialGrade &&
    (product.dimensions || product.specifications?.['Power'] || product.powerFuelType)
  );
  const compatibilityStatus: AiProductCard['compatibilityStatus'] =
    hasCoreSpecs ? 'Verified in Catalog' : 'Needs Compatibility Verification';
  const compatibilityNote =
    compatibilityStatus === 'Verified in Catalog'
      ? 'Specifications shown are the live KitchKraft catalog values. Confirm site electrical/plumbing fitment with our engineer before installation.'
      : 'Limited published specifications — please verify fitment with our sales engineer before ordering.';

  return {
    id: product.id,
    name: product.name,
    sku: product.sku || product.id,
    category: product.categoryName || product.categoryId,
    brand: product.brand || 'KitchKraft',
    image,
    price,
    originalPrice: hasDiscount ? basePrice : 0,
    discountPercent,
    stockQuantity: Math.max(0, Number(product.stockQuantity) || 0),
    availableStock: Math.max(0, Number(product.availableStock ?? product.stockQuantity) || 0),
    availability: product.availability || (price > 0 ? 'In Stock' : 'Price on Request'),
    priceOnRequest: price <= 0,
    purchasable: isAiProductPurchasable(product),
    description: String(product.description || product.shortDescription || '').slice(0, 700),
    shortDescription: String(product.shortDescription || '').slice(0, 200),
    specifications: specs,
    productUrl: `/product/${encodeURIComponent(product.id)}`,
    matchingScore: Math.max(0, Math.min(100, Math.round(matchedScore))),
    compatibilityStatus,
    compatibilityNote,
    usedFor: usedFor || undefined,
    reason,
  };
}

/* ----------------------------------------------------------------------------
 * Smart product comparison — uses only actual catalog fields
 * -------------------------------------------------------------------------- */

export function buildComparisonTable(products: Product[]): AiComparisonTable {
  const list = products.slice(0, 4);
  const val = (p: Product, fn: (p: Product) => string): string => {
    const v = fn(p);
    return v && v.trim() ? v.trim() : '—';
  };
  return {
    productIds: list.map((p) => p.id),
    productNames: list.map((p) => p.name),
    rows: [
      {
        label: 'Price',
        values: list.map((p) => {
          const eff = getEffectiveAiPrice(p);
          return eff > 0 ? `₹${eff.toLocaleString('en-IN')}` : 'Price on Request';
        }),
      },
      { label: 'Brand', values: list.map((p) => val(p, (x) => x.brand || 'KitchKraft')) },
      { label: 'Capacity', values: list.map((p) => val(p, (x) => x.capacity || '')) },
      { label: 'Motor Power', values: list.map((p) => val(p, (x) => x.motorPower || '')) },
      { label: 'Power / Fuel', values: list.map((p) => val(p, (x) => x.powerFuelType || x.powerSupply || '')) },
      { label: 'Dimensions', values: list.map((p) => val(p, (x) => x.dimensions || '')) },
      { label: 'Material', values: list.map((p) => val(p, (x) => x.materialGrade || '')) },
      {
        label: 'Production Capacity',
        values: list.map((p) =>
          val(p, (x) => {
            const spec = Object.entries(x.specifications || {}).find(([k]) =>
              /production|output|throughput|capacity/i.test(k)
            );
            return spec ? `${spec[0]}: ${spec[1]}` : x.capacity || '';
          })
        ),
      },
      {
        label: 'Warranty',
        values: list.map((p) =>
          val(p, (x) => x.warranty || (x.warrantyMonths ? `${x.warrantyMonths} months` : ''))
        ),
      },
      { label: 'Availability', values: list.map((p) => val(p, (x) => x.availability || '')) },
    ],
  };
}

/* ----------------------------------------------------------------------------
 * Enquiry intent + draft (always requires customer confirmation before submit)
 * -------------------------------------------------------------------------- */

export function detectEnquiryDraft(
  query: string,
  matchedProduct?: Product | null
): AiEnquiryDraft | null {
  const q = String(query || '').toLowerCase();
  const c = extractConstraints(q);

  const wantsEnquiryButNotYetConfirm =
    /\b(enquir|enquiry|inquiry|puchhna|poochna|puchna|जानकारी चाहि)\b/.test(q);

  let kind: AiEnquiryDraft['kind'] | null = null;
  if (c.intent === 'fabrication') kind = 'fabrication';
  else if (c.intent === 'service') kind = 'service';
  else if (c.intent === 'installation') kind = 'installation';
  else if (c.intent === 'bulk') kind = 'bulk';
  else if (c.intent === 'enquiry' || wantsEnquiryButNotYetConfirm) kind = 'quotation';
  if (!kind) return null;

  const kindLabel: Record<AiEnquiryDraft['kind'], string> = {
    product: 'Product Enquiry',
    bulk: 'Bulk Pricing Request',
    fabrication: 'Custom Fabrication Enquiry',
    installation: 'Installation Question',
    service: 'Service Request',
    quotation: 'Quotation Request',
  };

  const productName = matchedProduct?.name || '';
  const subjectBase = productName ? `${kindLabel[kind]} — ${productName}` : kindLabel[kind];

  return {
    kind,
    kindLabel: kindLabel[kind],
    subject: subjectBase,
    summary: `Customer message: ${String(query).trim().slice(0, 400)}`,
    productId: matchedProduct?.id,
    productName: matchedProduct?.name,
    suggestedBudget: c.maxBudget,
  };
}

/* ----------------------------------------------------------------------------
 * System prompt builder (server-side) — catalog-grounded, multilingual, honest
 * -------------------------------------------------------------------------- */

function languageInstruction(language: AiLanguage): string {
  if (language === 'hi') {
    return 'Reply in clear, natural Hindi (Devanagari script). Use simple words working Indian business customers understand. Product names/SKUs may stay in English.';
  }
  if (language === 'hinglish') {
    return 'Reply in friendly Hinglish — Romanised Hindi mixed naturally with English, the way Indian shopkeepers and B2B sales teams talk. Keep product names/SKUs in English.';
  }
  return 'Reply in clear, professional Indian English. Be concise and practical.';
}

export function buildAiSystemInstruction(params: {
  language: AiLanguage;
  companyName: string;
  phone: string;
  email: string;
  gstin: string;
  pageContext: string;
  categories: string[];
  candidateLines: string[];
  catalogSize: number;
  wantsComparison?: boolean;
  hasImage?: boolean;
  enquiryDraft?: AiEnquiryDraft | null;
}): string {
  const lines: string[] = [];
  lines.push(
    `You are the KitchKraft AI Shopping Assistant — "Your Intelligent Commercial Kitchen Equipment Shopping Expert" for ${params.companyName} (www.kitchkraft.in).`
  );
  lines.push('Market: India (Domestic) (INR) • Live Catalog Connected.');
  lines.push(languageInstruction(params.language));
  lines.push(`Current visitor page: ${params.pageContext}.`);
  lines.push(
    `Official contacts: Phone ${params.phone || '+91 9431892187 / +91 9431892177'}, Email ${params.email || 'officekitchkraft@gmail.com'}, GSTIN ${params.gstin || '10AAJCK7521N1ZF'}.`
  );
  lines.push(
    'Manufacturing Unit: Harprasad, Jandaha, Vaishali, Bihar 844505; Corporate Office: Sadhna Sadan, Anishabad, Patna, Bihar; Branch Office: Mundka, New Delhi 110041.'
  );
  if (params.categories.length) {
    lines.push(`Live catalog categories: ${params.categories.join(', ')}.`);
  }
  lines.push(`Live catalog contains ${params.catalogSize} published products.`);

  if (params.candidateLines.length) {
    lines.push('LIVE CATALOG CANDIDATES (retrieved from the KitchKraft database for this request):');
    params.candidateLines.forEach((line) => lines.push(`- ${line}`));
  } else {
    lines.push(
      'LIVE CATALOG CANDIDATES: none of the visible catalog products matched this query. Say so honestly and suggest relevant categories/alternatives from the category list above, or offer to arrange a custom fabrication enquiry.'
    );
  }

  lines.push(
    [
      'STRICT RULES (must follow):',
      '1. NEVER invent product names, prices, discounts, stock quantities, SKUs or technical specifications. Use ONLY the LIVE CATALOG CANDIDATES above or facts the user gives you.',
      '2. NEVER claim a product is compatible with the customer\'s kitchen/electrical setup unless the catalog data explicitly confirms it. Otherwise say "compatibility needs to be verified by our engineer".',
      '3. If a requested product is not available, say it honestly and recommend the closest real alternatives from the LIVE CATALOG CANDIDATES.',
      '4. Prices are in INR and ex-GST unless the catalog candidate states otherwise. Mention GST as extra if asked for totals.',
      '5. Recommend at most 3 products in your text reply; the UI will automatically show the detailed product cards, comparison table and action buttons.',
      '6. For quotations, bulk pricing, custom fabrication, installation or service — tell the customer you can help them submit an enquiry to the KitchKraft team and that they must confirm it in the form shown below the chat.',
      '7. Help customers choose by business type (restaurant, hotel, bakery, cloud kitchen, sweet shop, fast food, food truck, ice cream plant), budget, kitchen size and production capacity. You know commercial kitchen equipment, industrial kitchen equipment, bakery machinery, restaurant & hotel kitchen equipment, food processing machinery, vegetable cutting machines, dough kneaders, mixers, commercial refrigeration, ice cream machinery, stainless steel fabrication and custom kitchen equipment.',
      '8. Keep replies short and scannable (3-6 short sentences or clean bullets). Plain text only — no raw HTML, no markdown tables, no code blocks.',
    ].join('\n')
  );

  if (params.hasImage) {
    lines.push(
      'The customer attached a photo of equipment. Identify what it appears to be (if possible) and match it against the LIVE CATALOG CANDIDATES. If it is not a KitchKraft catalog item, say so honestly and suggest alternatives.'
    );
  }
  if (params.wantsComparison) {
    lines.push(
      'The customer asked to compare products. A comparison table from real catalog data will be shown automatically in the UI. Summarize the key differences factually.'
    );
  }
  if (params.enquiryDraft) {
    lines.push(
      `The customer appears to want a ${params.enquiryDraft.kindLabel}. Do NOT claim the enquiry has been submitted. Tell them a confirmation form is ready below the chat and they can review and submit it.`
    );
  }

  return lines.join('\n');
}

/** Formats a catalog product into a compact, factual candidate line for the prompt. */
export function formatCandidateForPrompt(product: Product, score: number): string {
  const price = getEffectiveAiPrice(product);
  const specs = Object.values(product.specifications || {})
    .filter(Boolean)
    .slice(0, 6)
    .join(', ');
  return [
    `ID:${product.id}`,
    `Name:"${product.name}"`,
    `SKU:${product.sku || product.id}`,
    `Brand:${product.brand || 'KitchKraft'}`,
    `Category:${product.categoryName || product.categoryId}`,
    `Price:${price > 0 ? `₹${price}` : 'Price on Request'}`,
    price > 0 && Number(product.price) > price ? `MRP:₹${product.price}` : '',
    `Stock:${Number(product.availableStock ?? product.stockQuantity ?? 0)}`,
    `Availability:${product.availability || 'N/A'}`,
    product.capacity ? `Capacity:${product.capacity}` : '',
    product.motorPower ? `Motor:${product.motorPower}` : '',
    product.materialGrade ? `Material:${product.materialGrade}` : '',
    product.dimensions ? `Dimensions:${product.dimensions}` : '',
    specs ? `Specs:${specs}` : '',
    `MatchScore:${score}`,
  ]
    .filter(Boolean)
    .join(' | ');
}
/* ----------------------------------------------------------------------------
 * Deterministic, catalog-grounded fallback reply.
 *
 * Used when the Gemini model cannot answer right now (quota exhausted, timeout,
 * network failure). The reply is built ONLY from the real KitchKraft catalog
 * cards retrieved for this request — no invented products, prices or specs —
 * so the assistant still helps the customer with accurate data instead of a
 * bare error message.
 * -------------------------------------------------------------------------- */

function formatInrCompact(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function buildCatalogFallbackReply(params: {
  language: AiLanguage;
  cards: AiProductCard[];
  wantsComparison?: boolean;
  enquiryDraft?: AiEnquiryDraft | null;
  hasImage?: boolean;
  reason?: 'quota' | 'timeout' | 'unavailable';
}): string {
  const { language, cards } = params;
  const L = (en: string, hi: string, hin: string) =>
    language === 'hi' ? hi : language === 'hinglish' ? hin : en;

  const intro =
    params.reason === 'quota'
      ? L(
        'The AI model is busy right now, but here is what I found in the live KitchKraft catalog:',
        'AI मॉडल अभी व्यस्त है, लेकिन लाइव किचक्राफ्ट कैटलॉग से मुझे यह मिला:',
        'AI model abhi busy hai, lekin live KitchKraft catalog se mujhe ye mila:'
      )
      : L(
        'I could not reach the AI model in time, but here is what I found in the live KitchKraft catalog:',
        'AI मॉडल से समय पर जवाब नहीं मिला, लेकिन लाइव किचक्राफ्ट कैटलॉग से मुझे यह मिला:',
        'AI model se time par jawab nahi mila, lekin live KitchKraft catalog se mujhe ye mila:'
      );

  if (!cards.length) {
    const none = L(
      'I could not find a matching product in the live KitchKraft catalog for that request. Try a different product name, budget or category, or use the enquiry form below so our team can quote you.',
      'इस अनुरोध के लिए लाइव किचक्राफ्ट कैटलॉग में कोई मिलती-जुलती प्रोडक्ट नहीं मिली। दूसरा प्रोडक्ट नाम, बजट या श्रेणी आज़माएँ, या नीचे दिए फ़ॉर्म से पूछताछ भेजें।',
      'Is request ke liye live KitchKraft catalog mein koi matching product nahi mili. Doosra product name, budget ya category try kijiye, ya neeche enquiry form se poochhiye.'
    );
    return none;
  }

  const lines: string[] = [];
  lines.push(intro);
  lines.push('');
  cards.slice(0, 3).forEach((card, idx) => {
    const price = card.priceOnRequest ? L('Price on Request', 'कीमत अनुरोध पर', 'Price on Request') : formatInrCompact(card.price);
    const disc = card.discountPercent > 0 ? ` (${card.discountPercent}% off)` : '';
    const avail = card.availability ? ` • ${card.availability}` : '';
    const specBits = card.specifications
      .slice(0, 3)
      .map((s) => `${s.label}: ${s.value}`)
      .join(', ');
    lines.push(
      `${idx + 1}. ${card.name} — ${price}${disc} • ${card.brand} • SKU ${card.sku}${avail}${specBits ? ` • ${specBits}` : ''}`
    );
  });
  lines.push('');
  lines.push(
    L(
      'Prices are in INR (ex-GST). Tap a product card below to view details, add to cart or request a quotation.',
      'कीमतें INR (GST अतिरिक्त) में हैं। विवरण देखने, कार्ट में जोड़ने या कोटेशन भेजने के लिए नीचे प्रोडक्ट कार्ड पर टैप करें।',
      'Prices INR (GST extra) mein hain. Details dekhne, cart mein add karne ya quote ke liye neeche product card par tap kijiye.'
    )
  );
  if (params.enquiryDraft) {
    lines.push(
      L(
        'You can review and submit the enquiry form below to send your requirement to the KitchKraft team.',
        'अपनी आवश्यकता भेजने के लिए नीचे दिया पूछताछ फ़ॉर्म भरकर सबमिट करें।',
        'Apni requirement bhejne ke liye neeche enquiry form bharke submit kijiye.'
      )
    );
  }
  return lines.join('\n');
}