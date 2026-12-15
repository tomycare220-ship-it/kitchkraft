import React, { useState, useMemo } from 'react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import {
  Search,
  Filter,
  SlidersHorizontal,
  RotateCcw,
  Flame,
  Zap,
  Check,
  LayoutGrid,
  List,
  ChevronRight,
  ShieldCheck,
  Award,
  Layers,
  Heart,
  GitCompare,
  Hash,
  X,
} from 'lucide-react';
import { Category, Product, WebsitePageContent } from '../types';
import { ProductCard } from '../components/shop/ProductCard';
import { getBrochureProductImage, getProductImageSources } from '../utils/brochureProductImages';
import { CmsPageSectionsRenderer } from '../components/common/CmsPageSectionsRenderer';
import { CinematicHeroVideoLayer } from '../components/common/CinematicHeroVideoLayer';
import { matchesSkuOrModelFilter, getSkuModelSuggestions } from '../utils/catalogSearch';

interface CatalogViewProps {
  categories: Category[];
  products: Product[];
  pageContent?: WebsitePageContent | null;
  initialCategory?: string;
  initialSearch?: string;
  onNavigate?: (view: string, params?: any) => void;
  onAddToCart: (product: Product) => void;
  onViewProductDetails: (product: Product) => void;
  onRequestQuote: (product?: Product) => void;
  wishlistIds?: string[];
  compareIds?: string[];
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  categories,
  products,
  pageContent,
  initialCategory = 'all',
  initialSearch = '',
  onNavigate,
  onAddToCart,
  onViewProductDetails,
  onRequestQuote,
  wishlistIds = [],
  compareIds = [],
  onToggleWishlist,
  onToggleCompare,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch);
  const [skuModelFilter, setSkuModelFilter] = useState<string>('');
  const [skuDropdownOpen, setSkuDropdownOpen] = useState<boolean>(false);
  const [selectedFuel, setSelectedFuel] = useState<string>('all');
  const [selectedGrade, setSelectedGrade] = useState<string>('all');
  const [quotationOnly, setQuotationOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name'>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  React.useEffect(() => {
    if (initialCategory) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory]);

  React.useEffect(() => {
    if (initialSearch !== undefined) {
      setSearchQuery(initialSearch);
    }
  }, [initialSearch]);

  // Subcategory quick items matching industrial kitchen equipment
  const subCategoryPills = [
    { title: 'Gas Cooktops', image: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=300&q=80', catId: 'cooking-range' },
    { title: 'Oven Ranges', image: 'https://images.unsplash.com/photo-1574096079513-d8259312b785?auto=format&fit=crop&w=300&q=80', catId: 'cooking-range' },
    { title: 'Chillers & Freezers', image: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=300&q=80', catId: 'refrigerator-range' },
    { title: 'Display Counters', image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=300&q=80', catId: 'display-range' },
    { title: 'SS Worktables', image: 'https://images.unsplash.com/photo-1590794056226-79ef3a8147e1?auto=format&fit=crop&w=300&q=80', catId: 'table-trolly-range' },
    { title: 'Wash Sinks', image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=300&q=80', catId: 'washing-range' },
    { title: 'Bakery Kneaders', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=300&q=80', catId: 'bakery-range' },
    { title: 'Exhaust Canopies', image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=300&q=80', catId: 'site-work' },
  ];

  // Certified Engineering & Component Brands row matching website page design.png
  const manufacturerBrands = [
    { name: 'JINDAL STAINLESS', tag: 'AISI 304 Prime' },
    { name: 'DANFOSS', tag: 'High Ambience Units' },
    { name: 'EMBRACO', tag: 'Eco Refrigeration' },
    { name: 'UNITED BURNERS', tag: 'High Pressure Jets' },
    { name: 'KITCHKRAFT FOUNDRY', tag: 'TIG Precision' },
    { name: 'FSSAI AUDIT READY', tag: 'Sanitary Grade' },
  ];

  // Filtered & sorted products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) {
        return false;
      }
      if (skuModelFilter.trim() && !matchesSkuOrModelFilter(p, skuModelFilter)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          (p.name || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.modelNumber || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.categoryName || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (selectedFuel !== 'all') {
        const fuel = (p.powerFuelType || '').toLowerCase();
        if (selectedFuel === 'gas' && !fuel.includes('gas')) return false;
        if (selectedFuel === 'electric' && !fuel.includes('electric')) return false;
        if (selectedFuel === 'passive' && !fuel.includes('passive')) return false;
      }
      if (selectedGrade !== 'all') {
        if (!(p.materialGrade || '').includes(selectedGrade)) return false;
      }
      if (quotationOnly && !p.isQuotationOnly) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    });
  }, [products, selectedCategory, skuModelFilter, searchQuery, selectedFuel, selectedGrade, quotationOnly, sortBy]);

  const skuSuggestions = useMemo(
    () => getSkuModelSuggestions(products, skuModelFilter, 6),
    [products, skuModelFilter]
  );

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setSkuModelFilter('');
    setSkuDropdownOpen(false);
    setSelectedFuel('all');
    setSelectedGrade('all');
    setQuotationOnly(false);
    setSortBy('featured');
  };

  const currentCategoryName =
    selectedCategory === 'all'
      ? pageContent?.headline?.trim() || 'Cooking & Commercial Equipment'
      : categories.find((c) => c.id === selectedCategory)?.name || 'Commercial Kitchen Equipment';

  const [hasCinematicBg, setHasCinematicBg] = useState(false);

  return (
    <div className="bg-slate-50 min-h-screen pb-16">
      {/* Category Sub-Row Visual Gallery matching website page design.png */}
      <section
        className={`relative overflow-hidden border-b border-slate-200 py-6 px-4 sm:px-6 ${
          hasCinematicBg ? 'bg-[#0B162C] text-white' : 'bg-white'
        }`}
      >
        <CinematicHeroVideoLayer pageKey="products" onActiveChange={setHasCinematicBg} />
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <CinematicHeading
                pageKey="products"
                sectionKey="products.hero"
                as="h1"
                tone={hasCinematicBg ? 'dark' : 'light'}
                animationKey={selectedCategory}
                data-testid="products-hero-heading"
                className={`text-xl sm:text-3xl font-black tracking-tight ${
                  hasCinematicBg ? 'text-white' : 'text-slate-900'
                }`}
                text={currentCategoryName}
              />
              <CinematicSubtitle
                pageKey="products"
                sectionKey="products.hero"
                tone={hasCinematicBg ? 'dark' : 'light'}
                animationKey={selectedCategory}
                data-testid="products-hero-subtitle"
                className={`text-xs sm:text-sm mt-1 max-w-3xl ${
                  hasCinematicBg ? 'text-slate-200' : 'text-slate-500'
                }`}
                text={
                  selectedCategory === 'all'
                    ? pageContent?.subheadline?.trim() ||
                      'Explore AISI 304 food-grade commercial kitchen equipment, industrial refrigeration, bakery ovens, and turnkey stainless steel systems.'
                    : categories.find((c) => c.id === selectedCategory)?.description?.trim() ||
                      `Heavy-duty ${currentCategoryName} engineered by KitchKraft Industries for commercial kitchens and food facilities.`
                }
              />
            </div>
            <div
              className={`text-xs hidden sm:block ${
                hasCinematicBg ? 'text-emerald-300' : 'text-slate-500'
              }`}
            >
              {pageContent?.badge?.trim() || 'Foundry Direct • Food Service Equipment & Machinery'}
            </div>
          </div>

          {/* Subcategory visual cards row matching reference image */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {subCategoryPills.map((sub, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedCategory(sub.catId)}
                className={`kk-3d-tile group p-2.5 rounded-xl border text-center bg-white flex flex-col items-center justify-between cursor-pointer ${
                  selectedCategory === sub.catId ? 'border-orange-500 ring-2 ring-orange-200 bg-orange-50/20' : 'border-slate-200'
                }`}
              >
                <div className="w-16 h-16 rounded-lg bg-slate-50 overflow-hidden flex items-center justify-center p-1">
                  <img
                    src={sub.image}
                    alt={sub.title}
                    className="kk-3d-img w-full h-full object-contain"
                  />
                </div>
                <div className="mt-2 text-[11px] font-bold text-slate-800 flex items-center gap-0.5 group-hover:text-orange-600 transition-colors">
                  <span>{sub.title}</span>
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-orange-600" />
                </div>
              </button>
            ))}
          </div>

          {/* Brands & Engineering Certification Row matching reference */}
          <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {manufacturerBrands.map((b, i) => (
              <div
                key={i}
                className="kk-3d-tile py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col items-center justify-center text-center"
              >
                <span className="font-mono font-black text-[11px] tracking-wider text-slate-800">
                  {b.name}
                </span>
                <span className="text-[9px] font-semibold text-slate-400 uppercase mt-0.5">
                  {b.tag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Catalog Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Left Filter Sidebar matching reference */}
          <aside className="hidden lg:block w-64 shrink-0 space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-blue-700" />
                Refine Equipment
              </span>
              <button
                onClick={handleResetFilters}
                className="text-[11px] text-blue-600 hover:text-blue-800 flex items-center gap-1 font-semibold"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            {/* Category selection */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Categories</h4>
              <div className="space-y-1">
                <button
                  onClick={() => setSelectedCategory('all')}
                  className={`w-full text-left text-xs px-2.5 py-1.5 rounded-md font-medium transition-colors flex items-center justify-between ${
                    selectedCategory === 'all'
                      ? 'bg-[#1e293b] text-white font-bold'
                      : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <span>All Categories</span>
                  <span className="text-[10px] opacity-75">{products.length}</span>
                </button>

                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`w-full text-left text-xs px-2.5 py-1.5 rounded-md font-medium transition-colors flex items-center justify-between ${
                      selectedCategory === cat.id
                        ? 'bg-[#1e293b] text-white font-bold'
                        : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span className="truncate max-w-[170px]">{cat.name}</span>
                    <span className="text-[10px] opacity-75">{cat.itemCount}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Power / Fuel Type */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Power / Fuel</h4>
              <div className="space-y-1 text-xs">
                {[
                  { label: 'All Fuel Types', value: 'all' },
                  { label: 'LPG / PNG Gas', value: 'gas' },
                  { label: 'Commercial Electric', value: 'electric' },
                  { label: 'Passive SS Fabrication', value: 'passive' },
                ].map((f) => (
                  <button
                    key={f.value}
                    onClick={() => setSelectedFuel(f.value)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors ${
                      selectedFuel === f.value ? 'bg-[#1e293b] text-white font-semibold' : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stainless Steel Grade */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Material Grade</h4>
              <div className="space-y-1 text-xs">
                {[
                  { label: 'All Grades', value: 'all' },
                  { label: 'SS 304 (Food Grade)', value: '304' },
                  { label: 'SS 316 (Acid/Corrosion)', value: '316' },
                ].map((g) => (
                  <button
                    key={g.value}
                    onClick={() => setSelectedGrade(g.value)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors ${
                      selectedGrade === g.value ? 'bg-[#1e293b] text-white font-semibold' : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Quote Only */}
            <div className="pt-2 border-t border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={quotationOnly}
                  onChange={(e) => setQuotationOnly(e.target.checked)}
                  className="rounded text-orange-600 focus:ring-orange-500 w-4 h-4"
                />
                <span>Price on Request Only</span>
              </label>
            </div>
          </aside>

          {/* Right Main Content Area */}
          <main className="flex-1">
            {/* Control Bar: View as (Grid/List), Sort by, Refine by matching reference */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xs">
              <div className="flex items-center gap-4 w-full sm:w-auto">
                {/* View as Grid vs List toggle icons matching reference */}
                <div className="flex items-center gap-1 border-r border-slate-200 pr-3">
                  <span className="text-[11px] text-slate-400 font-semibold mr-1">View as:</span>
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-md transition-colors ${
                      viewMode === 'grid' ? 'bg-[#1e293b] text-white' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    title="Grid View"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-md transition-colors ${
                      viewMode === 'list' ? 'bg-[#1e293b] text-white' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    title="List View"
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-slate-600">
                  <strong className="text-slate-900 font-bold">{filteredProducts.length}</strong> products available
                </div>
              </div>

              {/* Sort by & Refine By button matching reference */}
              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
                {/* Dedicated Quick SKU / Model Number Filter */}
                <div className="relative w-full sm:w-52">
                  <input
                    type="text"
                    placeholder="Quick SKU / Model #..."
                    aria-label="Quick search by SKU or model number"
                    data-testid="catalog-sku-model-filter"
                    value={skuModelFilter}
                    onFocus={() => setSkuDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setSkuDropdownOpen(false), 160)}
                    onChange={(e) => {
                      setSkuModelFilter(e.target.value);
                      setSkuDropdownOpen(true);
                    }}
                    className="w-full pl-7 pr-7 py-1.5 text-xs font-mono bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2D5C] rounded-lg focus:outline-hidden transition-colors placeholder:font-sans placeholder:text-slate-400"
                  />
                  <Hash className="w-3.5 h-3.5 text-[#0B2D5C] absolute left-2 top-2 pointer-events-none" />
                  {skuModelFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSkuModelFilter('');
                        setSkuDropdownOpen(false);
                      }}
                      aria-label="Clear SKU or model filter"
                      className="absolute right-2 top-1.5 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {skuDropdownOpen && skuModelFilter.trim().length > 0 && (
                    <div className="absolute left-0 right-0 sm:w-80 sm:right-0 sm:left-auto top-full mt-1.5 z-30 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
                      <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span>Matching SKU / Model Codes</span>
                        <span>{skuSuggestions.length} shown</span>
                      </div>
                      {skuSuggestions.length > 0 ? (
                        <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                          {skuSuggestions.map((match) => (
                            <li key={match.id} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-blue-50/70 transition-colors">
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setSkuModelFilter(match.modelNumber || match.sku);
                                  setSkuDropdownOpen(false);
                                }}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {match.sku && (
                                    <span className="font-mono text-[11px] font-bold text-[#0B2D5C] bg-blue-50 px-1.5 py-0.5 rounded">
                                      {match.sku}
                                    </span>
                                  )}
                                  {match.modelNumber && match.modelNumber !== match.sku && (
                                    <span className="font-mono text-[10px] text-slate-500">
                                      MOD: {match.modelNumber}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                                  {match.name}
                                </div>
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setSkuDropdownOpen(false);
                                  onViewProductDetails(match);
                                }}
                                className="shrink-0 text-[10px] font-bold text-blue-700 hover:text-blue-900 px-2 py-1 rounded bg-white border border-blue-200 hover:border-blue-400 cursor-pointer"
                              >
                                Specs
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="px-3 py-3 text-xs text-slate-500">
                          No equipment found matching <span className="font-mono font-bold text-slate-700">{skuModelFilter}</span>.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* General keyword search input */}
                <div className="relative flex-1 sm:flex-none sm:w-44">
                  <input
                    type="text"
                    placeholder="Search specs/name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-7 pr-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-hidden"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
                </div>

                {/* Sort selector matching reference */}
                <div className="flex items-center gap-1.5">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-hidden font-semibold text-slate-700"
                  >
                    <option value="featured">Sort by: Manual</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="name">Name (A-Z)</option>
                  </select>
                </div>

                {/* Refine By button matching reference */}
                <button
                  onClick={() => setShowFiltersMobile(!showFiltersMobile)}
                  className="lg:hidden px-3 py-1.5 bg-orange-600 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Refine By</span>
                </button>
              </div>
            </div>

            {/* Active Filters Row */}
            {(selectedCategory !== 'all' || selectedFuel !== 'all' || selectedGrade !== 'all' || quotationOnly || searchQuery || skuModelFilter) && (
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="text-xs text-slate-400 font-medium">Applied:</span>
                {selectedCategory !== 'all' && (
                  <span className="inline-flex items-center gap-1 text-xs bg-blue-100 text-blue-800 px-2.5 py-1 rounded-full font-semibold">
                    {categories.find((c) => c.id === selectedCategory)?.name}
                    <button onClick={() => setSelectedCategory('all')} className="hover:text-blue-900">×</button>
                  </span>
                )}
                {skuModelFilter.trim() && (
                  <span className="inline-flex items-center gap-1 text-xs bg-[#0B2D5C] text-white px-2.5 py-1 rounded-full font-mono font-semibold">
                    SKU/Model: {skuModelFilter.trim()}
                    <button
                      type="button"
                      onClick={() => setSkuModelFilter('')}
                      aria-label="Remove SKU or model filter"
                      className="hover:text-amber-300 cursor-pointer ml-0.5"
                    >
                      ×
                    </button>
                  </span>
                )}
                {selectedFuel !== 'all' && (
                  <span className="inline-flex items-center gap-1 text-xs bg-slate-200 text-slate-800 px-2.5 py-1 rounded-full font-semibold">
                    {selectedFuel.toUpperCase()}
                    <button onClick={() => setSelectedFuel('all')}>×</button>
                  </span>
                )}
                {selectedGrade !== 'all' && (
                  <span className="inline-flex items-center gap-1 text-xs bg-slate-200 text-slate-800 px-2.5 py-1 rounded-full font-semibold">
                    SS {selectedGrade}
                    <button onClick={() => setSelectedGrade('all')}>×</button>
                  </span>
                )}
                {quotationOnly && (
                  <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full font-semibold">
                    Price on Request
                    <button onClick={() => setQuotationOnly(false)}>×</button>
                  </span>
                )}
                {searchQuery.trim() && (
                  <span className="inline-flex items-center gap-1 text-xs bg-slate-200 text-slate-800 px-2.5 py-1 rounded-full font-semibold">
                    Keyword: {searchQuery.trim()}
                    <button onClick={() => setSearchQuery('')}>×</button>
                  </span>
                )}
                <button onClick={handleResetFilters} className="text-xs text-red-600 font-semibold hover:underline ml-1 cursor-pointer">
                  Clear
                </button>
              </div>
            )}

            {/* Product Display (Grid vs List) */}
            {filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                <SlidersHorizontal className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="font-bold text-slate-800 text-sm">No Equipment Matches Criteria</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Try clearing your filters or search keywords.
                </p>
                <button
                  onClick={handleResetFilters}
                  className="px-4 py-2 text-xs font-semibold bg-[#1e293b] text-white rounded-lg"
                >
                  Reset Filters
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={onAddToCart}
                    onViewDetails={onViewProductDetails}
                    onRequestQuote={onRequestQuote}
                    isWishlisted={wishlistIds.includes(product.id)}
                    isCompared={compareIds.includes(product.id)}
                    onToggleWishlist={onToggleWishlist}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>
            ) : (
              /* List View matching alternate layout */
              <div className="space-y-4">
                {filteredProducts.map((product) => {
                  const isWishlisted = wishlistIds.includes(product.id);
                  const isCompared = compareIds.includes(product.id);
                  return (
                    <div
                      key={product.id}
                      className="kk-3d-card group bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row items-center gap-4 overflow-hidden"
                    >
                      <div className="w-28 h-28 rounded-xl bg-slate-100 overflow-hidden shrink-0">
                        <img
                          src={getProductImageSources(product)[0]}
                          alt={product.name}
                          className="kk-3d-img w-full h-full object-contain bg-slate-50 p-1"
                          onError={(event) => {
                            const image = event.currentTarget;
                            if (image.dataset.fallbackApplied) {
                              image.hidden = true;
                              return;
                            }
                            image.dataset.fallbackApplied = '1';
                            image.src = getBrochureProductImage(product.name, product.categoryId);
                          }}
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-blue-700 uppercase">{product.categoryName}</span>
                          <span className="font-mono text-[10px] text-slate-400">MOD: {product.modelNumber}</span>
                        </div>
                        <h3
                          onClick={() => onViewProductDetails(product)}
                          className="font-bold text-slate-900 text-sm cursor-pointer hover:text-blue-700"
                        >
                          {product.name}
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-2">{product.description}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-1">
                          <span>Grade: <strong>{product.materialGrade}</strong></span>
                          <span>•</span>
                          <span>Dims: <strong>{product.dimensions}</strong></span>
                          <span>•</span>
                          <span>HSN: <strong className="font-mono">{product.hsnCode}</strong></span>
                        </div>
                      </div>
                      <div className="text-right sm:border-l sm:border-slate-100 sm:pl-4 space-y-2 shrink-0 w-full sm:w-44">
                        <div className="kk-price font-extrabold text-lg text-slate-900">
                          {product.isQuotationOnly ? 'Custom Quote' : `₹${product.price.toLocaleString('en-IN')}`}
                        </div>
                        <button
                          onClick={() => onAddToCart(product)}
                          className="kk-3d-btn px-4 py-2 bg-[#1e293b] hover:bg-[#1e3a8a] text-white font-bold text-xs rounded-lg w-full cursor-pointer"
                        >
                          Add to Cart
                        </button>
                        <div className="flex items-center gap-1.5">
                          {onToggleWishlist && (
                            <button
                              type="button"
                              onClick={() => onToggleWishlist(product)}
                              aria-label={isWishlisted ? `Remove ${product.name} from Wishlist` : `Add ${product.name} to Wishlist`}
                              className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                isWishlisted
                                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                                  : 'bg-white border-slate-200 text-slate-600 hover:text-rose-600'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-600 text-rose-600' : ''}`} />
                              <span>{isWishlisted ? 'Saved' : 'Wishlist'}</span>
                            </button>
                          )}
                          {onToggleCompare && (
                            <button
                              type="button"
                              onClick={() => onToggleCompare(product)}
                              aria-label={isCompared ? `Remove ${product.name} from Compare` : `Compare ${product.name}`}
                              className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                isCompared
                                  ? 'bg-blue-50 border-blue-300 text-blue-800'
                                  : 'bg-white border-slate-200 text-slate-600 hover:text-blue-700'
                              }`}
                            >
                              <GitCompare className="w-3.5 h-3.5" />
                              <span>{isCompared ? 'Added' : 'Compare'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Published Products Page CMS Custom Sections */}
      <CmsPageSectionsRenderer sections={pageContent?.sections} onNavigate={onNavigate} className="mt-8" />
    </div>
  );
};
