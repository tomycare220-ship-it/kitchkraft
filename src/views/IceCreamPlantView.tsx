import React, { useState, useMemo, useEffect } from 'react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import {
  Search,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  FileText,
  PhoneCall,
  Store,
  Building2,
  Truck,
  Snowflake,
  Package,
  Mail,
} from 'lucide-react';
import {
  Product,
  WebsitePageContent,
  WebsiteSettings,
  IceCreamProcessStage,
  IceCreamComparisonData,
  IceCreamPageLayoutConfig,
  IceCreamCategoryNavButton,
  IceCreamSectionContentConfig,
} from '../types';
import { IceCreamMachineCard } from '../components/icecream/IceCreamMachineCard';
import { IceCreamSectionVideoPlayer } from '../components/icecream/IceCreamSectionVideoPlayer';
import { ProcessFlowSection } from '../components/icecream/ProcessFlowSection';
import { PlantComparisonTable } from '../components/icecream/PlantComparisonTable';
import { CinematicHeroVideoLayer } from '../components/common/CinematicHeroVideoLayer';
import { CompletePlantQuotationModal } from '../components/icecream/CompletePlantQuotationModal';
import { CmsPageSectionsRenderer } from '../components/common/CmsPageSectionsRenderer';
import { api } from '../utils/api';
import { initialProcessStages, initialComparisonData } from '../data/initialIceCreamData';
import { toMailtoHref, toTelHref } from '../utils/companyProfile';
import {
  createDefaultIceCreamPageConfig,
  getOrderedVisibleSections,
  isMobileFreezerProduct,
  isVendingCartProduct,
  sanitizeIceCreamPageLayoutConfig,
} from '../utils/iceCreamPageConfig';

interface IceCreamPlantViewProps {
  products: Product[];
  settings: WebsiteSettings;
  pageContent?: WebsitePageContent | null;
  overridePageConfig?: IceCreamPageLayoutConfig | null;
  onNavigate?: (view: string, params?: any) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
  onViewProductDetails: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  onNavigateHome: () => void;
  onNavigateCatalog?: (category: string) => void;
  wishlistIds?: string[];
  compareIds?: string[];
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

export const IceCreamPlantView: React.FC<IceCreamPlantViewProps> = ({
  products,
  settings,
  pageContent,
  overridePageConfig,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [activePlantFilter, setActivePlantFilter] = useState<'all' | 'small' | 'medium' | 'vending'>('all');
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('all');
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteModalScale, setQuoteModalScale] = useState<'small' | 'medium' | 'custom'>('small');
  const [quoteModalProduct, setQuoteModalProduct] = useState<Product | null>(null);

  // CMS data for process flow, comparison, and Ice Cream Machinery Page Manager
  const [processStages, setProcessStages] = useState<IceCreamProcessStage[]>(initialProcessStages);
  const [comparisonData, setComparisonData] = useState<IceCreamComparisonData>(initialComparisonData);
  const [pageLayoutConfig, setPageLayoutConfig] = useState<IceCreamPageLayoutConfig>(() =>
    overridePageConfig
      ? sanitizeIceCreamPageLayoutConfig(overridePageConfig)
      : createDefaultIceCreamPageConfig()
  );

  useEffect(() => {
    if (overridePageConfig) {
      setPageLayoutConfig(sanitizeIceCreamPageLayoutConfig(overridePageConfig));
      return;
    }
    let mounted = true;
    async function loadCMS() {
      try {
        const [stages, comp, pageCfg] = await Promise.all([
          api.getIceCreamProcessFlow().catch(() => null),
          api.getIceCreamComparison().catch(() => null),
          api.getPublishedIceCreamPageConfig().catch(() => null),
        ]);
        if (!mounted) return;
        if (stages && stages.length) setProcessStages(stages);
        if (comp && comp.rows && comp.rows.length) setComparisonData(comp);
        if (pageCfg?.config) {
          setPageLayoutConfig(sanitizeIceCreamPageLayoutConfig(pageCfg.config));
        }
      } catch (err) {
        console.warn('Using seeded ice cream CMS data:', err);
      }
    }
    loadCMS();
    return () => {
      mounted = false;
    };
  }, [overridePageConfig]);

  // Filter products belonging to ice cream machine category
  const iceCreamMachines = useMemo(() => {
    return products.filter((p) => p.categoryId === 'ice-cream-machine');
  }, [products]);

  const smallPlantMachines = useMemo(() => {
    return iceCreamMachines.filter((p) => p.plantType === 'small' || p.plantType === 'both');
  }, [iceCreamMachines]);

  const mediumPlantMachines = useMemo(() => {
    return iceCreamMachines.filter((p) => p.plantType === 'medium' || p.plantType === 'both');
  }, [iceCreamMachines]);

  const vendingEquipment = useMemo(() => {
    return iceCreamMachines.filter((p) => p.plantType === 'vending');
  }, [iceCreamMachines]);

  const vendingCartProducts = useMemo(() => {
    return vendingEquipment.filter((p) => isVendingCartProduct(p));
  }, [vendingEquipment]);

  const mobileFreezerProducts = useMemo(() => {
    return vendingEquipment.filter((p) => isMobileFreezerProduct(p));
  }, [vendingEquipment]);

  const filteredMachines = useMemo(() => {
    return iceCreamMachines.filter((p) => {
      const matchSearch =
        searchQuery === '' ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.subcategory && p.subcategory.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchPlant =
        activePlantFilter === 'all' ||
        p.plantType === activePlantFilter ||
        p.plantType === 'both';

      const matchSection =
        activeSectionFilter === 'all' || p.plantSection === activeSectionFilter;

      return matchSearch && matchPlant && matchSection;
    });
  }, [iceCreamMachines, searchQuery, activePlantFilter, activeSectionFilter]);

  const scrollToSection = (id: string) => {
    const cleanId = id.replace(/^#/, '');
    // If filtered view is active, clear filters first so target section is mounted
    if (searchQuery !== '' || activePlantFilter !== 'all') {
      setSearchQuery('');
      setActivePlantFilter('all');
      setActiveSectionFilter('all');
      window.setTimeout(() => {
        const el = document.getElementById(cleanId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    const el = document.getElementById(cleanId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenQuotation = (scale: 'small' | 'medium' | 'custom' = 'small') => {
    setQuoteModalProduct(null);
    setQuoteModalScale(scale);
    setQuoteModalOpen(true);
  };

  const handleMachineQuote = (product: Product) => {
    onRequestQuote?.(product);
    setQuoteModalProduct(product);
    if (product.plantType === 'small') {
      setQuoteModalScale('small');
    } else if (product.plantType === 'medium') {
      setQuoteModalScale('medium');
    } else {
      setQuoteModalScale('custom');
    }
    setQuoteModalOpen(true);
  };

  const handleDestinationAction = (destination: string, actionType?: IceCreamCategoryNavButton['actionType']) => {
    const dest = (destination || '').trim();
    if (dest.startsWith('quotation:') || actionType === 'quotation') {
      const scale = dest.split(':')[1];
      if (scale === 'small' || scale === 'medium' || scale === 'custom') {
        handleOpenQuotation(scale);
      } else {
        handleOpenQuotation('custom');
      }
      return;
    }
    if (dest.startsWith('#') || actionType === 'anchor') {
      scrollToSection(dest);
      return;
    }
    if (/^https?:\/\//i.test(dest)) {
      window.location.assign(dest);
    }
  };

  const visibleNavButtons = useMemo(
    () => pageLayoutConfig.navButtons.filter((b) => b.enabled),
    [pageLayoutConfig.navButtons]
  );

  const orderedSections = useMemo(
    () => getOrderedVisibleSections(pageLayoutConfig),
    [pageLayoutConfig]
  );

  const getNavIcon = (id: IceCreamCategoryNavButton['id']) => {
    switch (id) {
      case 'small_scale':
        return Store;
      case 'medium_scale':
        return Building2;
      case 'vending_cart':
        return Truck;
      case 'mobile_freezer':
        return Snowflake;
      case 'complete_plant':
      default:
        return FileText;
    }
  };

  const renderSectionTwoColumnIntro = (
    section: IceCreamSectionContentConfig,
    sectionId: string,
    headingTestId: string,
    sectionAnimKey: string
  ) => {
    const videoOnLeft = section.video.position === 'left';
    return (
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10 mb-8 shadow-xs"
        data-testid={`ice-cream-section-showcase-${section.key}`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Text & Technical Overview Column */}
          <div
            className={`lg:col-span-6 space-y-5 ${
              videoOnLeft ? 'lg:order-2' : 'lg:order-1'
            }`}
          >
            <div className="space-y-2.5">
              <div className="text-xs font-semibold tracking-wide text-[#07834B] dark:text-emerald-400">
                {section.kicker}
              </div>
              <CinematicHeading
                pageKey="ice-cream-machine"
                sectionKey={sectionAnimKey}
                as="h2"
                tone="light"
                data-testid={headingTestId}
                className="text-2xl sm:text-3xl font-black text-[#0B2D5C] dark:text-white tracking-tight leading-tight text-balance"
                text={section.heading}
              />
              <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {section.description}
              </p>
            </div>

            {section.highlights && section.highlights.length > 0 && (
              <ul className="space-y-2 pt-1">
                {section.highlights.map((item, idx) => (
                  <li
                    key={`${sectionId}-hl-${idx}`}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#07834B] dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleDestinationAction(section.ctaDestination)}
                data-testid={`ice-cream-section-cta-${section.key}`}
                className="kk-3d-btn min-h-[44px] px-5 py-2.5 bg-[#07834B] hover:bg-[#066d3e] text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>{section.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href={toTelHref(settings.phone)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[#0B2D5C] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors"
              >
                <PhoneCall className="w-4 h-4 text-[#07834B]" />
                <span className="font-mono tabular-nums">{settings.phone}</span>
              </a>
            </div>
          </div>

          {/* Independent Cinematic Video / Showcase Frame Column */}
          <div
            className={`lg:col-span-6 ${
              videoOnLeft ? 'lg:order-1' : 'lg:order-2'
            }`}
          >
            <IceCreamSectionVideoPlayer
              video={section.video}
              sectionLabel={section.heading}
            />
          </div>
        </div>
      </div>
    );
  };

  const renderSmallScaleMachineryGrids = () => (
    <div className="space-y-12">
      {/* A. Mix Preparation and Processing */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            A
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Mix Preparation &amp; Processing
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {smallPlantMachines.filter((p) => p.plantSection === 'mix_prep').length} Essential Units
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {smallPlantMachines
            .filter((p) => p.plantSection === 'mix_prep')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* B. Freezing */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            B
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Freezing Equipment
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {smallPlantMachines.filter((p) => p.plantSection === 'freezing').length} Units
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {smallPlantMachines
            .filter((p) => p.plantSection === 'freezing')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* C. Filling & Forming */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            C
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Filling &amp; Forming Machines
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {smallPlantMachines.filter((p) => p.plantSection === 'filling').length} Units
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {smallPlantMachines
            .filter((p) => p.plantSection === 'filling')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* D. Hardening & Storage */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            D
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Hardening &amp; Cold Storage
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {smallPlantMachines.filter((p) => p.plantSection === 'hardening').length} Units
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {smallPlantMachines
            .filter((p) => p.plantSection === 'hardening')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* E. Supporting Utilities & Plant Accessories */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-slate-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
            E
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Supporting Utilities &amp; Plant Accessories
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {smallPlantMachines.filter((p) => p.plantSection === 'utilities').length} Essential Utilities
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {smallPlantMachines
            .filter((p) => p.plantSection === 'utilities')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>
    </div>
  );

  const renderMediumScaleMachineryGrids = () => (
    <div className="space-y-12">
      {/* A. Mix Preparation and Continuous Processing */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            A
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Mix Preparation &amp; Continuous Processing
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {mediumPlantMachines.filter((p) => p.plantSection === 'mix_prep').length} Advanced Units
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {mediumPlantMachines
            .filter((p) => p.plantSection === 'mix_prep')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* B. Continuous Freezing Lines */}
      <div>
        <div className="flex flex-wrap items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            B
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Continuous Freezing Lines
          </h3>
          <span className="text-xs text-[#07834B] dark:text-emerald-400 font-semibold ml-auto">
            Configurable 100 / 300 / 500 / 1,000 LPH
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {mediumPlantMachines
            .filter((p) => p.plantSection === 'freezing')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* C. Automated Filling & Forming Lines */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            C
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Automated Filling &amp; Forming Lines
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {mediumPlantMachines.filter((p) => p.plantSection === 'filling').length} Packaging Machines
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {mediumPlantMachines
            .filter((p) => p.plantSection === 'filling')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* D. Hardening & Deep Cold Storage */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
            D
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Industrial Hardening &amp; Deep Cold Storage
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {mediumPlantMachines.filter((p) => p.plantSection === 'hardening').length} Heavy-Duty Units
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {mediumPlantMachines
            .filter((p) => p.plantSection === 'hardening')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>

      {/* E. Industrial Plant Utilities */}
      <div>
        <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-7 h-7 rounded-lg bg-slate-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
            E
          </span>
          <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
            Industrial Plant Utilities &amp; Automated CIP
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
            {mediumPlantMachines.filter((p) => p.plantSection === 'utilities').length} Infrastructure Systems
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {mediumPlantMachines
            .filter((p) => p.plantSection === 'utilities')
            .map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
        </div>
      </div>
    </div>
  );

  const renderVendingAndMobileGrids = () => (
    <div className="space-y-12">
      {/* Sub-section 1: Ice Cream Vending Carts */}
      {vendingCartProducts.length > 0 && (
        <div id="vending-carts" className="scroll-mt-36">
          <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <span className="w-7 h-7 rounded-lg bg-[#07834B] text-white flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
              Ice Cream Vending Carts &amp; Battery E-Karts
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
              {vendingCartProducts.length} Models
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {vendingCartProducts.map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </div>
      )}

      {/* Sub-section 2: Mobile Freezers & Glycol Systems */}
      {mobileFreezerProducts.length > 0 && (
        <div id="mobile-freezers" className="scroll-mt-36">
          <div className="flex items-center gap-2.5 mb-5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white flex items-center justify-center shrink-0">
              <Snowflake className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-[#0B2D5C] dark:text-white text-base sm:text-lg">
              Mobile Freezers, Glycol Eutectic Units &amp; Churners
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto font-mono tabular-nums">
              {mobileFreezerProducts.length} Models
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {mobileFreezerProducts.map((prod) => (
              <IceCreamMachineCard
                key={prod.id}
                product={prod}
                onAddToCart={onAddToCart}
                onViewDetails={onViewProductDetails}
                onRequestQuote={handleMachineQuote}
                isWishlisted={wishlistIds.includes(prod.id)}
                isCompared={compareIds.includes(prod.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </div>
      )}

      {/* Anchor fallback if product catalog had only one subset */}
      {vendingCartProducts.length === 0 && <div id="vending-carts" className="scroll-mt-36" />}
      {mobileFreezerProducts.length === 0 && <div id="mobile-freezers" className="scroll-mt-36" />}

      <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
        <ShieldCheck className="w-4 h-4 text-[#07834B] shrink-0" />
        <span>
          All vending carts and mobile freezers are fabricated with food-grade AISI 304 stainless steel contact surfaces and high-density PUF insulation.
        </span>
      </div>
    </div>
  );

  const heroBadgeText =
    pageContent?.badge?.trim() || pageLayoutConfig.introBadge;
  const heroHeadlineText =
    pageContent?.headline?.trim() || pageLayoutConfig.introHeading;
  const heroSubheadlineText =
    pageContent?.subheadline?.trim() || pageLayoutConfig.introSubheadline;
  const heroDescriptionText =
    pageContent?.plantSetupIntro?.trim() || pageLayoutConfig.introDescription;

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-800 dark:text-slate-100 antialiased">
      {/* A. HERO & INTRODUCTION SECTION */}
      <section className="bg-[#0B2D5C] text-white pt-10 pb-14 px-4 sm:px-6 lg:px-8 border-b border-slate-800 relative overflow-hidden">
        {/* Dynamic Admin-Managed Cinematic Background Video */}
        <CinematicHeroVideoLayer pageKey="ice-cream-machine" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B2D5C]/85 via-[#0B2D5C]/75 to-[#091F40]/95 pointer-events-none z-[1]" />

        <div className="max-w-7xl mx-auto relative z-10">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-slate-300 mb-6"
          >
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Home
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-emerald-300 font-semibold">Ice Cream Machinery &amp; Plant Setup</span>
          </nav>

          {/* Page Heading & Introduction */}
          <div className="max-w-4xl space-y-4">
            <div className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
              {heroBadgeText}
            </div>

            <CinematicHeading
              pageKey="ice-cream-machine"
              sectionKey="ice_cream.hero"
              as="h1"
              tone="dark"
              data-testid="ice-cream-hero-heading"
              className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight text-balance"
              text={heroHeadlineText}
            />

            <CinematicSubtitle
              pageKey="ice-cream-machine"
              sectionKey="ice_cream.hero"
              tone="dark"
              data-testid="ice-cream-hero-subtitle"
              className="text-base sm:text-lg font-medium text-slate-200 leading-relaxed"
              text={heroSubheadlineText}
            />

            <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed max-w-3xl">
              {heroDescriptionText}
            </p>
          </div>

          {/* B. MACHINERY CATEGORY NAVIGATION — Single Clean Sequence Row (including Vending Cart, Mobile Freezer & Request Complete Plant Setup) */}
          <div className="mt-8 pt-6 border-t border-white/15">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-3">
              Select Plant Capacity or Equipment Category
            </div>
            <div
              data-testid="ice-cream-category-nav-row"
              className="flex flex-col sm:grid sm:grid-cols-2 lg:flex lg:flex-row lg:items-stretch lg:justify-between gap-2.5"
            >
              {visibleNavButtons.map((btn) => {
                const Icon = getNavIcon(btn.id);
                const isProminent = Boolean(btn.prominent || btn.id === 'complete_plant');
                return (
                  <button
                    key={btn.id}
                    type="button"
                    data-testid={`ice-cream-nav-btn-${btn.id}`}
                    onClick={() => handleDestinationAction(btn.destination, btn.actionType)}
                    className={`kk-3d-btn min-h-[48px] px-3.5 xl:px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer text-center leading-snug lg:flex-auto xl:whitespace-nowrap ${
                      isProminent
                        ? 'bg-[#07834B] hover:bg-[#066d3e] text-white border border-emerald-400/50 shadow-lg shadow-emerald-950/30'
                        : 'bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-xs'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isProminent ? 'text-white' : 'text-emerald-300'}`} />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Engineering Specifications Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-8 pt-6 border-t border-white/10 text-xs">
            <div className="bg-white/5 px-4 py-3 rounded-xl border border-white/10">
              <span className="text-slate-300 block mb-0.5">Sanitary Standard</span>
              <span className="font-bold text-white text-sm">AISI 304 / 316 Stainless</span>
            </div>
            <div className="bg-white/5 px-4 py-3 rounded-xl border border-white/10">
              <span className="text-slate-300 block mb-0.5">Plant Capacities</span>
              <span className="font-bold text-white text-sm font-mono tabular-nums">50 – 1,000+ LPH</span>
            </div>
            <div className="bg-white/5 px-4 py-3 rounded-xl border border-white/10">
              <span className="text-slate-300 block mb-0.5">Certified Quality</span>
              <span className="font-bold text-white text-sm">ISO 9001:2015 &amp; CE</span>
            </div>
            <div className="bg-white/5 px-4 py-3 rounded-xl border border-white/10">
              <span className="text-slate-300 block mb-0.5">Engineering Support</span>
              <span className="font-bold text-white text-sm">Turnkey Layout &amp; Setup</span>
            </div>
          </div>
        </div>
      </section>

      {/* FILTER & SEARCH BAR (Preserved Existing Equipment Filtering) */}
      <div className="relative z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-3.5 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActivePlantFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activePlantFilter === 'all'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All Machines ({iceCreamMachines.length})
            </button>
            <button
              type="button"
              onClick={() => setActivePlantFilter('small')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activePlantFilter === 'small'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Small Plant ({smallPlantMachines.length})
            </button>
            <button
              type="button"
              onClick={() => setActivePlantFilter('medium')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activePlantFilter === 'medium'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Medium Plant ({mediumPlantMachines.length})
            </button>
            <button
              type="button"
              onClick={() => setActivePlantFilter('vending')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activePlantFilter === 'vending'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Vending &amp; Mobile ({vendingEquipment.length})
            </button>
          </div>

          <div className="relative w-full md:w-80">
            <input
              type="text"
              aria-label="Search ice cream machinery"
              placeholder="Search pasteurizer, continuous freezer, filler..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-[#07834B] focus:outline-hidden bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          </div>
        </div>
      </div>

      {/* MAIN CONTENT BODY */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
        {searchQuery !== '' || activePlantFilter !== 'all' ? (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-black text-[#0B2D5C] dark:text-white">
                  Filtered Equipment Results ({filteredMachines.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Showing matching ice cream manufacturing machinery
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActivePlantFilter('all');
                  setActiveSectionFilter('all');
                }}
                className="text-xs font-bold text-[#07834B] hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            </div>

            {filteredMachines.length === 0 ? (
              <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
                <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="font-bold text-slate-800 dark:text-white text-base mb-1">
                  No machines matched your search
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Try searching with a broader term or reset filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActivePlantFilter('all');
                  }}
                  className="px-4 py-2 bg-[#0B2D5C] text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredMachines.map((prod) => (
                  <IceCreamMachineCard
                    key={prod.id}
                    product={prod}
                    onAddToCart={onAddToCart}
                    onViewDetails={onViewProductDetails}
                    onRequestQuote={handleMachineQuote}
                    isWishlisted={wishlistIds.includes(prod.id)}
                    isCompared={compareIds.includes(prod.id)}
                    onToggleWishlist={onToggleWishlist}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* DYNAMICALLY ORDERED SECTIONS (C: Small Scale, D: Medium Scale, E: Vending & Mobile) */}
            {orderedSections.map((section) => {
              if (section.key === 'small_scale') {
                return (
                  <section
                    key="small_scale"
                    id="small-plant"
                    className="scroll-mt-44"
                  >
                    {renderSectionTwoColumnIntro(
                      section,
                      'small-plant',
                      'ice-cream-small-plant-heading',
                      'ice_cream.small_plant'
                    )}
                    {renderSmallScaleMachineryGrids()}
                  </section>
                );
              }
              if (section.key === 'medium_scale') {
                return (
                  <section
                    key="medium_scale"
                    id="medium-plant"
                    className="scroll-mt-44"
                  >
                    {renderSectionTwoColumnIntro(
                      section,
                      'medium-plant',
                      'ice-cream-medium-plant-heading',
                      'ice_cream.medium_plant'
                    )}
                    {renderMediumScaleMachineryGrids()}
                  </section>
                );
              }
              return (
                <section
                  key="vending_mobile"
                  id="vending-mobile"
                  className="scroll-mt-44"
                >
                  {renderSectionTwoColumnIntro(
                    section,
                    'vending-mobile',
                    'ice-cream-vending-heading',
                    'ice_cream.vending'
                  )}
                  {renderVendingAndMobileGrids()}
                </section>
              );
            })}

            {/* SECTION 4: ICE CREAM PRODUCTION PROCESS FLOW (13 STAGES) */}
            <ProcessFlowSection stages={processStages} />

            {/* SECTION 5: SMALL VS MEDIUM PLANT COMPARISON TABLE */}
            <PlantComparisonTable
              data={comparisonData}
              onRequestQuote={() => handleOpenQuotation('medium')}
            />
          </>
        )}

        {/* BOTTOM CONSULTATION BANNER */}
        <section className="bg-[#0B2D5C] rounded-2xl p-8 sm:p-10 text-white shadow-xl relative overflow-hidden border border-slate-800">
          <div className="max-w-3xl relative z-10 space-y-4">
            <div className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
              KitchKraft Industrial Food Engineering
            </div>
            <CinematicHeading
              pageKey="ice-cream-machine"
              sectionKey="ice_cream.process_comparison"
              as="h2"
              tone="dark"
              data-testid="ice-cream-cta-heading"
              className="text-2xl sm:text-3xl font-black text-white tracking-tight text-balance"
              text="Planning a New Ice Cream Brand or Factory Expansion?"
            />
            <p className="text-sm text-slate-300 leading-relaxed">
              Our dairy process engineers will help you size your pasteurizer, calculate refrigeration tonnage, configure your continuous freezer overrun, design piping P&amp;ID schematics, and optimize machine layouts for maximum food-grade hygiene and lowest electrical power consumption.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleOpenQuotation('custom')}
                className="kk-3d-btn min-h-[44px] px-5 py-2.5 bg-[#07834B] hover:bg-[#066d3e] text-white font-bold text-xs sm:text-sm rounded-xl shadow-md flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Request Custom Turnkey Plant Proposal</span>
              </button>

              <a
                href={toTelHref(settings.phone)}
                className="min-h-[44px] px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm rounded-xl border border-white/20 flex items-center gap-2"
              >
                <PhoneCall className="w-4 h-4 text-emerald-300" />
                <span className="font-mono tabular-nums">Call {settings.phone}</span>
              </a>
              {settings.altPhone && (
                <a
                  href={toTelHref(settings.altPhone)}
                  className="min-h-[44px] px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm rounded-xl border border-white/20 flex items-center gap-2"
                >
                  <PhoneCall className="w-4 h-4 text-emerald-300" />
                  <span className="font-mono tabular-nums">{settings.altPhone}</span>
                </a>
              )}
              <a
                href={toMailtoHref(settings.email)}
                className="min-h-[44px] px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm rounded-xl border border-white/20 flex items-center gap-2"
              >
                <Mail className="w-4 h-4 text-emerald-300" />
                <span>{settings.email}</span>
              </a>
            </div>
          </div>
        </section>

        {/* Published Ice Cream Page Custom Sections */}
        <CmsPageSectionsRenderer sections={pageContent?.sections} onNavigate={onNavigate} />
      </div>

      {/* COMPLETE PLANT SETUP QUOTATION MODAL */}
      <CompletePlantQuotationModal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        products={iceCreamMachines}
        settings={settings}
        initialPlantScale={quoteModalScale}
        initialProduct={quoteModalProduct}
      />
    </div>
  );
};
