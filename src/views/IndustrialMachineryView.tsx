import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  ArrowUpDown,
  FileText,
  CheckCircle2,
  Phone,
  Mail,
  ShieldCheck,
  Factory,
  RefreshCw,
  X,
  Send,
  LayoutGrid,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  IndustrialMachinerySearchParams,
  IndustrialMachinerySearchResponse,
  IndustrialMachinerySortOption,
  Product,
  WebsitePageContent,
  WebsiteSettings,
} from '../types';
import { IndustrialMachineCard } from '../components/machinery/IndustrialMachineCard';
import { MachineryCategoryDropdown } from '../components/machinery/MachineryCategoryDropdown';
import { CmsPageSectionsRenderer } from '../components/common/CmsPageSectionsRenderer';
import { CinematicHeroVideoLayer } from '../components/common/CinematicHeroVideoLayer';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import { Logo } from '../components/brand/Logo';
import { api } from '../utils/api';
import { toMailtoHref, toTelHref } from '../utils/companyProfile';
import {
  DEFAULT_MACHINERY_PAGE_SIZE,
  parseMachineryQueryFromSearch,
  queryIndustrialMachinery,
  serializeMachineryQueryToParams,
} from '../utils/industrialMachinerySearch';
import {
  getBrochureProductImage,
  getExactBrochureProductImage,
  INDUSTRIAL_MACHINERY_FALLBACK_IMAGE,
} from '../utils/brochureProductImages';

interface IndustrialMachineryViewProps {
  products: Product[];
  settings: WebsiteSettings;
  pageContent?: WebsitePageContent | null;
  onNavigate?: (view: string, params?: any) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
  onViewProductDetails: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  onNavigateHome: () => void;
  wishlistIds?: string[];
  compareIds?: string[];
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

const SORT_OPTIONS: Array<{ id: IndustrialMachinerySortOption; label: string }> = [
  { id: 'featured', label: 'Default / Featured' },
  { id: 'newest', label: 'Newest First' },
  { id: 'name-asc', label: 'Name: A to Z' },
  { id: 'name-desc', label: 'Name: Z to A' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
];

export const IndustrialMachineryView: React.FC<IndustrialMachineryViewProps> = ({
  products = [],
  settings,
  pageContent,
  onNavigate,
  onAddToCart,
  onViewProductDetails,
  onRequestQuote,
  onNavigateHome,
  wishlistIds = [],
  compareIds = [],
  onToggleWishlist,
  onToggleCompare,
}) => {
  // Hydrate initial filter/search state from URL query params so Back/Forward and reloads preserve state
  const initialFromUrl = useMemo(() => {
    if (typeof window === 'undefined') return {};
    return parseMachineryQueryFromSearch(window.location.search);
  }, []);

  const [selectedCategory, setSelectedCategory] = useState<string>(initialFromUrl.category || 'all');
  const [searchInput, setSearchInput] = useState<string>(initialFromUrl.q || '');
  const [committedQuery, setCommittedQuery] = useState<string>(initialFromUrl.q || '');
  const [sortBy, setSortBy] = useState<IndustrialMachinerySortOption>(
    initialFromUrl.sort || 'featured'
  );
  const [currentPage, setCurrentPage] = useState<number>(initialFromUrl.page || 1);
  const [priceRanges, setPriceRanges] = useState<string[]>(initialFromUrl.priceRanges || []);
  const [powerTypes, setPowerTypes] = useState<string[]>(initialFromUrl.powerTypes || []);
  const [materials, setMaterials] = useState<string[]>(initialFromUrl.materials || []);
  const [capacities, setCapacities] = useState<string[]>(initialFromUrl.capacities || []);
  const [availabilities, setAvailabilities] = useState<string[]>(
    initialFromUrl.availabilities || []
  );
  const [featuredOnly, setFeaturedOnly] = useState<boolean>(Boolean(initialFromUrl.featuredOnly));

  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(
    Boolean(
      (initialFromUrl.priceRanges?.length || 0) +
        (initialFromUrl.powerTypes?.length || 0) +
        (initialFromUrl.materials?.length || 0) +
        (initialFromUrl.capacities?.length || 0) +
        (initialFromUrl.availabilities?.length || 0) >
        0 || initialFromUrl.featuredOnly
    )
  );
  const [hasCinematicBg, setHasCinematicBg] = useState(false);

  // Live suggestions while typing
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [liveSuggestions, setLiveSuggestions] = useState<
    IndustrialMachinerySearchResponse['suggestions']
  >([]);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const gridTopRef = useRef<HTMLDivElement>(null);

  // Server-driven search state (seeded immediately from shared logic so zero flash before API resolves)
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResult, setSearchResult] = useState<IndustrialMachinerySearchResponse>(() =>
    queryIndustrialMachinery(products, undefined, {
      category: initialFromUrl.category || 'all',
      q: initialFromUrl.q || '',
      sort: initialFromUrl.sort || 'featured',
      page: initialFromUrl.page || 1,
      pageSize: DEFAULT_MACHINERY_PAGE_SIZE,
      priceRanges: initialFromUrl.priceRanges || [],
      powerTypes: initialFromUrl.powerTypes || [],
      materials: initialFromUrl.materials || [],
      capacities: initialFromUrl.capacities || [],
      availabilities: initialFromUrl.availabilities || [],
      featuredOnly: Boolean(initialFromUrl.featuredOnly),
    })
  );

  // Quote modal state (preserved from existing implementation)
  const [quoteModalProduct, setQuoteModalProduct] = useState<Product | null>(null);
  const [quoteFormData, setQuoteFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    city: '',
    notes: '',
  });
  const [quoteSuccess, setQuoteSuccess] = useState(false);
  const [quoteEmailStatus, setQuoteEmailStatus] = useState<'sent' | 'failed' | 'disabled' | null>(null);
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  const activeParams = useMemo<IndustrialMachinerySearchParams>(
    () => ({
      category: selectedCategory,
      q: committedQuery,
      sort: sortBy,
      page: currentPage,
      pageSize: DEFAULT_MACHINERY_PAGE_SIZE,
      priceRanges,
      powerTypes,
      materials,
      capacities,
      availabilities,
      featuredOnly,
    }),
    [
      selectedCategory,
      committedQuery,
      sortBy,
      currentPage,
      priceRanges,
      powerTypes,
      materials,
      capacities,
      availabilities,
      featuredOnly,
    ]
  );

  // Count active filters for UI badge and noindex SEO protection
  const advancedFilterCount =
    priceRanges.length +
    powerTypes.length +
    materials.length +
    capacities.length +
    availabilities.length +
    (featuredOnly ? 1 : 0);

  const hasAnyActiveFilter =
    selectedCategory !== 'all' ||
    Boolean(committedQuery.trim()) ||
    advancedFilterCount > 0;

  // Execute server-side search whenever query state changes
  const fetchCounterRef = useRef(0);
  useEffect(() => {
    const reqId = ++fetchCounterRef.current;
    setLoading(true);
    setSearchError('');

    api
      .searchIndustrialMachinery(activeParams)
      .then((res) => {
        if (reqId !== fetchCounterRef.current) return;
        setSearchResult(res);
      })
      .catch((err) => {
        if (reqId !== fetchCounterRef.current) return;
        // Graceful fallback to shared query engine if offline/transient error
        setSearchResult(queryIndustrialMachinery(products, undefined, activeParams));
        setSearchError(err?.message || '');
      })
      .finally(() => {
        if (reqId === fetchCounterRef.current) setLoading(false);
      });
  }, [activeParams, products]);

  // Debounced live search suggestions as user types in search input
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setLiveSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .searchIndustrialMachinery({
          category: selectedCategory,
          q: trimmed,
          page: 1,
          pageSize: 6,
        })
        .then((res) => setLiveSuggestions(res.suggestions || []))
        .catch(() => {
          const fallback = queryIndustrialMachinery(products, undefined, {
            category: selectedCategory,
            q: trimmed,
            page: 1,
            pageSize: 6,
          });
          setLiveSuggestions(fallback.suggestions || []);
        });
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput, selectedCategory, products]);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    if (!suggestionsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [suggestionsOpen]);

  // Sync URL query params cleanly without altering existing routes & handle browser Back/Forward
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const sp = serializeMachineryQueryToParams(activeParams);
      const qs = sp.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    } catch {
      // ignore history errors in sandboxed frames
    }
  }, [activeParams]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const parsed = parseMachineryQueryFromSearch(window.location.search);
      setSelectedCategory(parsed.category || 'all');
      setSearchInput(parsed.q || '');
      setCommittedQuery(parsed.q || '');
      setSortBy(parsed.sort || 'featured');
      setCurrentPage(parsed.page || 1);
      setPriceRanges(parsed.priceRanges || []);
      setPowerTypes(parsed.powerTypes || []);
      setMaterials(parsed.materials || []);
      setCapacities(parsed.capacities || []);
      setAvailabilities(parsed.availabilities || []);
      setFeaturedOnly(Boolean(parsed.featuredOnly));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // SEO hygiene: avoid indexing arbitrary filter query combinations
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isFilteredUrl = hasAnyActiveFilter || sortBy !== 'featured' || currentPage > 1;
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const prevContent = meta?.getAttribute('content') ?? null;

    if (isFilteredUrl) {
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'robots';
        document.head.appendChild(meta);
      }
      meta.content = 'noindex, follow';
    } else if (meta && meta.content === 'noindex, follow') {
      meta.content = 'index, follow';
    }

    return () => {
      if (!meta) return;
      if (prevContent !== null) {
        meta.content = prevContent;
      } else if (meta.content === 'noindex, follow') {
        meta.remove();
      }
    };
  }, [hasAnyActiveFilter, sortBy, currentPage]);

  // Actions
  const handleSelectCategory = useCallback((cat: string) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  }, []);

  const handleRunSearch = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      setCommittedQuery(searchInput.trim());
      setCurrentPage(1);
      setSuggestionsOpen(false);
    },
    [searchInput]
  );

  const handleShowAllMachinery = useCallback(() => {
    setSelectedCategory('all');
    setSearchInput('');
    setCommittedQuery('');
    setPriceRanges([]);
    setPowerTypes([]);
    setMaterials([]);
    setCapacities([]);
    setAvailabilities([]);
    setFeaturedOnly(false);
    setSortBy('featured');
    setCurrentPage(1);
    setSuggestionsOpen(false);
    setLiveSuggestions([]);
  }, []);

  const toggleMultiFilter = (
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    setter(current.includes(value) ? current.filter((v) => v !== value) : [...current, value]);
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > searchResult.totalPages) return;
    setCurrentPage(nextPage);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Build active filter chips with human-readable labels from live facets
  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

    if (selectedCategory !== 'all') {
      chips.push({
        key: `cat-${selectedCategory}`,
        label: `Category: ${selectedCategory}`,
        onRemove: () => {
          setSelectedCategory('all');
          setCurrentPage(1);
        },
      });
    }
    if (committedQuery.trim()) {
      chips.push({
        key: `q-${committedQuery}`,
        label: `Search: "${committedQuery.trim()}"`,
        onRemove: () => {
          setSearchInput('');
          setCommittedQuery('');
          setCurrentPage(1);
        },
      });
    }

    const findLabel = (list: Array<{ value: string; label: string }>, val: string) =>
      list.find((o) => o.value === val)?.label || val;

    priceRanges.forEach((v) =>
      chips.push({
        key: `price-${v}`,
        label: findLabel(searchResult.facets.priceRanges, v),
        onRemove: () => toggleMultiFilter(priceRanges, setPriceRanges, v),
      })
    );
    powerTypes.forEach((v) =>
      chips.push({
        key: `power-${v}`,
        label: findLabel(searchResult.facets.powerTypes, v),
        onRemove: () => toggleMultiFilter(powerTypes, setPowerTypes, v),
      })
    );
    materials.forEach((v) =>
      chips.push({
        key: `mat-${v}`,
        label: findLabel(searchResult.facets.materials, v),
        onRemove: () => toggleMultiFilter(materials, setMaterials, v),
      })
    );
    capacities.forEach((v) =>
      chips.push({
        key: `cap-${v}`,
        label: findLabel(searchResult.facets.capacities, v),
        onRemove: () => toggleMultiFilter(capacities, setCapacities, v),
      })
    );
    availabilities.forEach((v) =>
      chips.push({
        key: `avail-${v}`,
        label: findLabel(searchResult.facets.availabilities, v),
        onRemove: () => toggleMultiFilter(availabilities, setAvailabilities, v),
      })
    );
    if (featuredOnly) {
      chips.push({
        key: 'featured',
        label: 'Featured Machinery Only',
        onRemove: () => {
          setFeaturedOnly(false);
          setCurrentPage(1);
        },
      });
    }
    return chips;
  }, [
    selectedCategory,
    committedQuery,
    priceRanges,
    powerTypes,
    materials,
    capacities,
    availabilities,
    featuredOnly,
    searchResult.facets,
  ]);

  // Quote modal handlers (preserved verbatim)
  const handleOpenQuoteModal = (product?: Product) => {
    const target = product || searchResult.items[0] || products.find((p) => p.categoryId === 'industrial-machinery');
    if (!target) return;
    setQuoteModalProduct(target);
    setQuoteSuccess(false);
    setQuoteError('');
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quoteSubmitting) return;
    if (!quoteFormData.name.trim() || !quoteFormData.phone.trim()) {
      setQuoteError('Please provide your full name and phone number.');
      return;
    }
    if (!quoteFormData.email.trim()) {
      setQuoteError('Please provide a valid email address so our team can send you the quotation.');
      return;
    }

    setQuoteSubmitting(true);
    setQuoteError('');
    try {
      const res = await api.submitProductInquiry({
        name: quoteFormData.name.trim(),
        email: quoteFormData.email.trim(),
        phone: quoteFormData.phone.trim(),
        companyName: quoteFormData.company.trim() || undefined,
        city: quoteFormData.city.trim() || undefined,
        productId: quoteModalProduct?.id,
        productName: quoteModalProduct?.name,
        equipmentInterest: quoteModalProduct?.name,
        source: 'Industrial Machinery Enquiry',
        requirements: `Machine Inquiry for ${quoteModalProduct?.name} (SKU: ${quoteModalProduct?.sku}). Notes: ${quoteFormData.notes || 'Requested commercial quote & specifications.'}`,
      });

      setQuoteEmailStatus(res.emailNotification?.status || 'failed');
      setQuoteSuccess(true);
      setQuoteFormData({ name: '', email: '', phone: '', company: '', city: '', notes: '' });
      setTimeout(() => {
        setQuoteModalProduct(null);
        setQuoteSuccess(false);
      }, 4000);
    } catch (err: any) {
      if (err?.duplicate) {
        setQuoteError(err.message || 'This enquiry was already submitted moments ago.');
      } else if (err?.status === 429) {
        setQuoteError('Too many enquiries from this connection. Please wait a moment and try again.');
      } else {
        setQuoteError(err?.message || 'Unable to submit enquiry. Please try again.');
      }
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const rangeStart =
    searchResult.totalCount === 0 ? 0 : (searchResult.page - 1) * searchResult.pageSize + 1;
  const rangeEnd = Math.min(searchResult.totalCount, searchResult.page * searchResult.pageSize);

  const hasPopulatedAdvancedFilters =
    searchResult.facets.priceRanges.length > 0 ||
    searchResult.facets.powerTypes.length > 0 ||
    searchResult.facets.materials.length > 0 ||
    searchResult.facets.capacities.length > 0 ||
    searchResult.facets.availabilities.length > 0 ||
    searchResult.facets.featuredCount > 0;

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* 1. TOP HERO & BREADCRUMB WITH GLOBAL CINEMATIC HEADING ANIMATION */}
      <div className="bg-white border-b border-slate-200">
        <div
          className={`relative overflow-hidden transition-colors ${
            hasCinematicBg ? 'bg-[#0B162C] text-white' : 'bg-gradient-to-br from-[#071A36] via-[#0B2D5C] to-[#0E366D] text-white'
          }`}
        >
          <CinematicHeroVideoLayer
            pageKey="industrial-machinery"
            onActiveChange={setHasCinematicBg}
          />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 py-10 sm:py-14">
            {/* Breadcrumb */}
            <nav
              className="flex items-center gap-2 text-xs mb-3 text-slate-300"
              aria-label="Breadcrumb"
            >
              <button
                onClick={onNavigateHome}
                className="transition-colors cursor-pointer font-medium hover:text-white"
              >
                Home
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold text-emerald-300" aria-current="page">
                Industrial Machinery
              </span>
            </nav>

            <div className="max-w-4xl space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border bg-white/10 text-emerald-300 border-white/20 backdrop-blur-xs">
                <Factory className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {pageContent?.badge?.trim() || 'Heavy Duty Commercial & Manufacturing Equipment'}
                </span>
              </div>

              <CinematicHeading
                pageKey="industrial-machinery"
                sectionKey="industrial.hero"
                as="h1"
                tone="dark"
                data-testid="industrial-machinery-hero-heading"
                className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.12]"
                text={pageContent?.headline?.trim() || 'Industrial Machinery'}
              />

              <CinematicSubtitle
                pageKey="industrial-machinery"
                sectionKey="industrial.hero"
                tone="dark"
                data-testid="industrial-machinery-hero-subtitle"
                className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-3xl"
                text={
                  pageContent?.subheadline?.trim() ||
                  'High-efficiency food processing, grinding, packaging, agro-milling, and commercial manufacturing machines engineered in heavy-gauge stainless steel for continuous industrial production.'
                }
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. CATEGORY SELECTION + ADVANCED SEARCH + ALL MACHINERY HORIZONTAL BAR */}
      <section
        aria-label="Industrial Machinery Search and Category Controls"
        className="bg-white border-b border-slate-200 shadow-xs relative z-30"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <form
            onSubmit={handleRunSearch}
            className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5"
          >
            {/* A. Searchable Category Dropdown */}
            <MachineryCategoryDropdown
              categories={searchResult.categories}
              selectedCategory={selectedCategory}
              allPublishedCount={searchResult.allPublishedCount}
              onSelectCategory={handleSelectCategory}
            />

            {/* B. Keyword Search Input with Live Suggestions */}
            <div ref={searchBoxRef} className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="machinery-search-input"
                value={searchInput}
                onFocus={() => setSuggestionsOpen(true)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setSuggestionsOpen(true);
                }}
                placeholder="Search machinery by name, model, category or keyword..."
                aria-label="Search machinery by name, model, category or keyword"
                className="w-full h-12 pl-10 pr-9 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C] transition-all"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    setSearchInput('');
                    setCommittedQuery('');
                    setLiveSuggestions([]);
                    setCurrentPage(1);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* Live Suggestions Panel */}
              {suggestionsOpen && searchInput.trim().length > 0 && liveSuggestions.length > 0 && (
                <div
                  data-testid="machinery-search-suggestions"
                  className="absolute left-0 right-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 flex items-center justify-between">
                    <span>
                      Matching Machinery
                      {selectedCategory !== 'all' ? ` in ${selectedCategory}` : ''}
                    </span>
                    <span>Press Enter for all results</span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {liveSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSearchInput(item.name);
                          setCommittedQuery(item.name);
                          setCurrentPage(1);
                          setSuggestionsOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-3 cursor-pointer"
                      >
                        <div className="relative w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          <Factory className="absolute w-4 h-4 text-slate-300" aria-hidden="true" />
                          <img
                            src={getBrochureProductImage(item.name, 'industrial-machinery')}
                            alt={
                              getExactBrochureProductImage(item.name)
                                ? item.name
                                : `${item.name} - representative factory image`
                            }
                            className="relative w-full h-full object-contain p-0.5"
                            onError={(event) => {
                              const image = event.currentTarget;
                              if (image.dataset.fallbackApplied) {
                                image.hidden = true;
                                return;
                              }
                              image.dataset.fallbackApplied = 'true';
                              image.src = INDUSTRIAL_MACHINERY_FALLBACK_IMAGE;
                            }}
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.category}
                            {item.modelNumber ? ` • ${item.modelNumber}` : ''}
                          </div>
                        </div>
                        {item.price ? (
                          <span className="text-xs font-bold text-[#0B2D5C] shrink-0">
                            ₹{item.price.toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                            On Request
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* C. Action Buttons: SEARCH + ALL MACHINERY side by side */}
            <div className="grid grid-cols-2 lg:flex items-center gap-2 shrink-0">
              <button
                type="submit"
                data-testid="machinery-search-btn"
                className="h-12 px-5 rounded-xl bg-[#0B2D5C] hover:bg-[#082247] text-white text-xs sm:text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>SEARCH</span>
              </button>

              <button
                type="button"
                data-testid="machinery-all-btn"
                onClick={handleShowAllMachinery}
                className={`h-12 px-5 rounded-xl text-xs sm:text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer whitespace-nowrap border ${
                  !hasAnyActiveFilter
                    ? 'bg-[#07834B] hover:bg-[#066d3e] text-white border-[#07834B]'
                    : 'bg-emerald-50 hover:bg-[#07834B] text-[#07834B] hover:text-white border-[#07834B]/40'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>ALL MACHINERY</span>
              </button>
            </div>
          </form>

          {/* Secondary Utility Row: Advanced Filters Toggle + Quick Count */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {hasPopulatedAdvancedFilters && (
                <button
                  type="button"
                  data-testid="machinery-advanced-filters-toggle"
                  aria-expanded={showAdvancedFilters}
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    showAdvancedFilters || advancedFilterCount > 0
                      ? 'border-[#0B2D5C] bg-[#0B2D5C]/5 text-[#0B2D5C]'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Advanced Filters</span>
                  {advancedFilterCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#0B2D5C] text-white text-[10px] font-extrabold">
                      {advancedFilterCount}
                    </span>
                  )}
                </button>
              )}

              <span className="text-slate-500 hidden sm:inline">
                {searchResult.categories.length} active machinery categories &bull;{' '}
                {searchResult.allPublishedCount} published machines
              </span>
            </div>

            {hasAnyActiveFilter && (
              <button
                type="button"
                data-testid="machinery-clear-all-btn"
                onClick={handleShowAllMachinery}
                className="text-xs font-bold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>CLEAR ALL</span>
              </button>
            )}
          </div>

          {/* Expandable Advanced Filters Panel (strictly real DB facets) */}
          {showAdvancedFilters && hasPopulatedAdvancedFilters && (
            <div
              data-testid="machinery-advanced-filters-panel"
              className="mt-3 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs"
            >
              {searchResult.facets.priceRanges.length > 0 && (
                <div className="space-y-2">
                  <div className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                    Price Range
                  </div>
                  <div className="space-y-1.5">
                    {searchResult.facets.priceRanges.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center justify-between gap-2 text-slate-700 cursor-pointer hover:text-slate-950"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={priceRanges.includes(opt.value)}
                            onChange={() =>
                              toggleMultiFilter(priceRanges, setPriceRanges, opt.value)
                            }
                            className="w-3.5 h-3.5 accent-[#0B2D5C] rounded"
                          />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          ({opt.count})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {searchResult.facets.powerTypes.length > 0 && (
                <div className="space-y-2">
                  <div className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                    Power / Phase
                  </div>
                  <div className="space-y-1.5">
                    {searchResult.facets.powerTypes.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center justify-between gap-2 text-slate-700 cursor-pointer hover:text-slate-950"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={powerTypes.includes(opt.value)}
                            onChange={() =>
                              toggleMultiFilter(powerTypes, setPowerTypes, opt.value)
                            }
                            className="w-3.5 h-3.5 accent-[#0B2D5C] rounded"
                          />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          ({opt.count})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {searchResult.facets.materials.length > 0 && (
                <div className="space-y-2">
                  <div className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                    Material Grade
                  </div>
                  <div className="space-y-1.5">
                    {searchResult.facets.materials.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center justify-between gap-2 text-slate-700 cursor-pointer hover:text-slate-950"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={materials.includes(opt.value)}
                            onChange={() =>
                              toggleMultiFilter(materials, setMaterials, opt.value)
                            }
                            className="w-3.5 h-3.5 accent-[#0B2D5C] rounded"
                          />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          ({opt.count})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {searchResult.facets.capacities.length > 0 && (
                <div className="space-y-2">
                  <div className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                    Production Capacity
                  </div>
                  <div className="space-y-1.5">
                    {searchResult.facets.capacities.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center justify-between gap-2 text-slate-700 cursor-pointer hover:text-slate-950"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={capacities.includes(opt.value)}
                            onChange={() =>
                              toggleMultiFilter(capacities, setCapacities, opt.value)
                            }
                            className="w-3.5 h-3.5 accent-[#0B2D5C] rounded"
                          />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          ({opt.count})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {(searchResult.facets.availabilities.length > 0 ||
                searchResult.facets.featuredCount > 0) && (
                <div className="space-y-2">
                  <div className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                    Availability &amp; Highlights
                  </div>
                  <div className="space-y-1.5">
                    {searchResult.facets.availabilities.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center justify-between gap-2 text-slate-700 cursor-pointer hover:text-slate-950"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={availabilities.includes(opt.value)}
                            onChange={() =>
                              toggleMultiFilter(availabilities, setAvailabilities, opt.value)
                            }
                            className="w-3.5 h-3.5 accent-[#0B2D5C] rounded"
                          />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          ({opt.count})
                        </span>
                      </label>
                    ))}

                    {searchResult.facets.featuredCount > 0 && (
                      <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[#07834B] font-bold cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={featuredOnly}
                            onChange={(e) => {
                              setFeaturedOnly(e.target.checked);
                              setCurrentPage(1);
                            }}
                            className="w-3.5 h-3.5 accent-[#07834B] rounded"
                          />
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Featured Only
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ({searchResult.facets.featuredCount})
                        </span>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 3. ALL INDUSTRIAL MACHINERY SECTION HEADER, ACTIVE CHIPS, SORTING & PRODUCT GRID */}
      <div
        ref={gridTopRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10"
      >
        {/* Section Heading + Dynamic Count + Sort Bar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <CinematicHeading
              pageKey="industrial-machinery"
              sectionKey="industrial.all_machinery"
              as="h2"
              tone="light"
              animationKey={selectedCategory}
              data-testid="all-machinery-section-heading"
              className="text-xl sm:text-2xl font-black tracking-tight text-[#0B2D5C] uppercase"
              text={
                selectedCategory !== 'all'
                  ? selectedCategory
                  : 'ALL INDUSTRIAL MACHINERY'
              }
            />
            <p
              data-testid="machinery-results-count"
              className="text-xs sm:text-sm text-slate-600 mt-1 font-medium flex items-center gap-2"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B2D5C]" />}
              {searchResult.totalCount === 0 ? (
                <span>Showing 0 Machinery Products</span>
              ) : searchResult.totalPages > 1 ? (
                <span>
                  Showing <strong>{rangeStart}&ndash;{rangeEnd}</strong> of{' '}
                  <strong>{searchResult.totalCount}</strong> Machinery Products
                </span>
              ) : (
                <span>
                  Showing <strong>{searchResult.totalCount}</strong> Machinery{' '}
                  {searchResult.totalCount === 1 ? 'Product' : 'Products'}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <ArrowUpDown className="w-4 h-4 text-slate-400 shrink-0" />
            <label htmlFor="machinery-sort-select" className="text-xs font-bold text-slate-600">
              Sort:
            </label>
            <select
              id="machinery-sort-select"
              data-testid="machinery-sort-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as IndustrialMachinerySortOption);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C] cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div
            data-testid="machinery-active-chips"
            className="flex flex-wrap items-center gap-2 pt-4"
          >
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0B2D5C]/8 border border-[#0B2D5C]/20 text-[#0B2D5C] text-xs font-bold"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove filter ${chip.label}`}
                  className="text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={handleShowAllMachinery}
              className="px-3 py-1 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
            >
              Clear All
            </button>
          </div>
        )}

        {searchError && (
          <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            Showing cached machinery catalog while reconnecting to live search ({searchError}).
          </div>
        )}

        {/* Product Grid */}
        {searchResult.items.length === 0 ? (
          <div
            data-testid="machinery-empty-state"
            className="mt-8 bg-white border border-slate-200 rounded-3xl p-10 sm:p-14 text-center max-w-2xl mx-auto shadow-xs"
          >
            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-[#0B2D5C] mx-auto flex items-center justify-center mb-4">
              <Search className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-black text-slate-900">
              No matching machinery found
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
              Try a different keyword, switch to All Categories, or click All Machinery to view our complete industrial catalog.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleShowAllMachinery}
                className="px-5 py-2.5 rounded-xl bg-[#07834B] hover:bg-[#066d3e] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>View All Machinery ({searchResult.allPublishedCount})</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenQuoteModal()}
                className="px-5 py-2.5 rounded-xl bg-[#0B2D5C] hover:bg-[#082247] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Request Custom Machine</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="machinery-product-grid"
            className={`mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 transition-opacity duration-200 ${
              loading ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {searchResult.items.map((machine) => (
              <IndustrialMachineCard
                key={machine.id}
                product={machine}
                onViewDetails={onViewProductDetails}
                onAddToCart={onAddToCart}
                onRequestQuote={(p) => handleOpenQuoteModal(p)}
                isWishlisted={wishlistIds.includes(machine.id)}
                isCompared={compareIds.includes(machine.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        )}

        {/* 4. SERVER-SIDE PAGINATION */}
        {searchResult.totalPages > 1 && (
          <nav
            aria-label="Machinery Pagination"
            data-testid="machinery-pagination"
            className="mt-10 flex flex-wrap items-center justify-center gap-2"
          >
            <button
              type="button"
              disabled={searchResult.page <= 1}
              onClick={() => handlePageChange(searchResult.page - 1)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            {Array.from({ length: searchResult.totalPages }, (_, i) => i + 1).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                aria-current={pageNum === searchResult.page ? 'page' : undefined}
                onClick={() => handlePageChange(pageNum)}
                className={`w-10 h-10 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  pageNum === searchResult.page
                    ? 'bg-[#0B2D5C] text-white shadow-xs'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              type="button"
              disabled={searchResult.page >= searchResult.totalPages}
              onClick={() => handlePageChange(searchResult.page + 1)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </nav>
        )}

        {/* 5. INDUSTRIAL MANUFACTURING SPECIFICATIONS BANNER */}
        <div className="mt-16 bg-slate-900 text-white rounded-3xl p-8 sm:p-10 border border-slate-800 shadow-xl">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[11px] font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                Custom Heavy Engineering &amp; Turnkey Plants
              </div>
              <CinematicHeading
                pageKey="industrial-machinery"
                sectionKey="industrial.custom_cta"
                as="h3"
                tone="dark"
                data-testid="industrial-custom-cta-heading"
                className="text-xl sm:text-2xl font-black text-white tracking-tight"
                text="Require Custom Capacity or Turnkey Food Processing Plant Setup?"
              />
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                KitchKraft fabricates custom high-capacity continuous processing lines, pellet plants, packaging integrations, and automated conveyors tailored to your factory power, motor specs, and floor area.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-slate-300 font-mono">
                <a
                  href={toTelHref(settings.phone)}
                  className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-bold transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{settings.phone}</span>
                </a>
                {settings.altPhone && (
                  <>
                    <span className="text-slate-600">|</span>
                    <a
                      href={toTelHref(settings.altPhone)}
                      className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-bold transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{settings.altPhone}</span>
                    </a>
                  </>
                )}
                <span className="text-slate-600">&bull;</span>
                <a
                  href={toMailtoHref(settings.email)}
                  className="inline-flex items-center gap-1.5 text-blue-300 hover:text-blue-200 font-sans font-semibold transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{settings.email}</span>
                </a>
              </div>
            </div>

            <div className="md:col-span-4 flex flex-col gap-3 justify-center">
              <button
                type="button"
                onClick={() => handleOpenQuoteModal()}
                className="kk-3d-btn w-full py-3 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Request Custom Machine Blueprint</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 6. TECHNICAL INQUIRY / QUOTE MODAL */}
      {quoteModalProduct && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setQuoteModalProduct(null)}
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <Logo size="sm" className="shrink-0" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base leading-snug">
                    Request Quotation
                  </h3>
                  <p className="text-xs text-slate-500 truncate max-w-xs">
                    {quoteModalProduct.name} ({quoteModalProduct.sku})
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close quotation request"
                onClick={() => setQuoteModalProduct(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
              <span className="font-semibold text-slate-700">Direct Desk:</span>
              <a href={toTelHref(settings.phone)} className="font-mono font-bold text-blue-700 hover:underline">
                {settings.phone}
              </a>
              {settings.altPhone && (
                <a href={toTelHref(settings.altPhone)} className="font-mono font-bold text-blue-700 hover:underline">
                  {settings.altPhone}
                </a>
              )}
              <a href={toMailtoHref(settings.email)} className="font-semibold text-slate-800 hover:text-blue-700 hover:underline">
                {settings.email}
              </a>
            </div>

            {quoteSuccess ? (
              <div className="py-10 text-center space-y-3" data-testid="industrial-quote-success">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-slate-900 text-lg">Enquiry sent successfully</h4>
                <p className="text-sm font-semibold text-emerald-800 max-w-xs mx-auto" data-testid="industrial-quote-success-message">
                  Thank you for contacting Kitchkraft. Our team will get back to you shortly.
                </p>
                <p className="text-xs text-slate-600 max-w-xs mx-auto">
                  {quoteEmailStatus === 'sent'
                    ? 'Your enquiry has been emailed to our industrial sales engineering department.'
                    : 'Your enquiry is saved and visible to our sales team. The automatic email could not be delivered right now — our team will still contact you shortly.'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitQuote} className="space-y-4 mt-4 text-xs">
                {quoteError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                    {quoteError}
                  </div>
                )}
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Patel"
                    value={quoteFormData.name}
                    onChange={(e) => setQuoteFormData({ ...quoteFormData, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. +91 98765 43210"
                      value={quoteFormData.phone}
                      onChange={(e) => setQuoteFormData({ ...quoteFormData, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. factory@example.com"
                      value={quoteFormData.email}
                      onChange={(e) => setQuoteFormData({ ...quoteFormData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Company / Mill Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Patel Agro Foods"
                      value={quoteFormData.company}
                      onChange={(e) => setQuoteFormData({ ...quoteFormData, company: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Destination City / State
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Surat, Gujarat"
                      value={quoteFormData.city}
                      onChange={(e) => setQuoteFormData({ ...quoteFormData, city: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Specific Capacity or Customization Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Mention required production volume (kg/hr), motor electrical requirements, raw materials, or delivery deadlines..."
                    value={quoteFormData.notes}
                    onChange={(e) => setQuoteFormData({ ...quoteFormData, notes: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setQuoteModalProduct(null)}
                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={quoteSubmitting}
                    className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{quoteSubmitting ? 'Submitting...' : 'Submit Quotation Request'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Published Industrial Machinery Custom Sections */}
      <CmsPageSectionsRenderer
        sections={pageContent?.sections}
        onNavigate={onNavigate}
        className="pb-12"
      />
    </div>
  );
};
