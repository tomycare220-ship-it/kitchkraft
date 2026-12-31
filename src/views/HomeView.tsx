import React from 'react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import { CinematicLogo3D } from '../components/common/CinematicLogo3D';
import {
  ArrowRight,
  ShieldCheck,
  Flame,
  Award,
  Layers,
  Wrench,
  CheckCircle2,
  Building,
  PhoneCall,
  Sparkles,
  Truck,
  FileCheck,
  Mail,
  MapPin,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Category,
  ClientTestimonial,
  Product,
  TestimonialsDisplaySettings,
  TrustedBrand,
  TrustedBrandsDisplaySettings,
  WebsiteCmsSectionContent,
  WebsitePageContent,
  WebsiteSettings,
} from '../types';
import { CinematicHeroVideoLayer } from '../components/common/CinematicHeroVideoLayer';
import { ProductCard } from '../components/shop/ProductCard';
import { CmsPageSectionsRenderer } from '../components/common/CmsPageSectionsRenderer';
import { VerifiedClientsTestimonialsCarousel } from '../components/common/VerifiedClientsTestimonialsCarousel';
import { TrustedBrandsCarousel } from '../components/common/TrustedBrandsCarousel';
import { getCompanyOffices, toMailtoHref, toTelHref } from '../utils/companyProfile';

interface HomeViewProps {
  categories: Category[];
  products: Product[];
  /** False until the live server catalog has loaded — lets below-the-fold sections shimmer */
  catalogLoaded?: boolean;
  settings: WebsiteSettings;
  websiteCms?: WebsiteCmsSectionContent | null;
  pageContent?: WebsitePageContent | null;
  testimonials?: ClientTestimonial[];
  testimonialsSettings?: TestimonialsDisplaySettings | null;
  trustedBrands?: TrustedBrand[];
  trustedBrandsSettings?: TrustedBrandsDisplaySettings | null;
  onNavigate: (view: string, params?: any) => void;
  onAddToCart: (product: Product) => void;
  onViewProductDetails: (product: Product) => void;
  onRequestQuote: (product?: Product) => void;
  wishlistIds?: string[];
  compareIds?: string[];
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

const CROP_POSITION_CLASS: Record<string, string> = {
  center: 'object-center',
  top: 'object-top',
  bottom: 'object-bottom',
  left: 'object-left',
  right: 'object-right',
};

const brochureImageRange = (start: number, end: number): number[] =>
  Array.from({ length: end - start + 1 }, (_, index) => start + index);

// Optimized responsive tiles (~12x smaller than the original 4K masters, identical framing).
// Paths point at the pre-generated 400px / 800px JPEGs; the 4K files stay in place as originals.
const BROCHURE_CATEGORY_TILES: Record<string, string> = {
  'food-truck': '/images/category-tiles/web/food-truck',
  'train-themes-resto': '/images/category-tiles/web/train-themes-resto',
  'cooking-range': '/images/category-tiles/web/cooking-range',
  'refrigerator-range': '/images/category-tiles/web/refrigerator-range',
  'display-range': '/images/category-tiles/web/display-range',
  'table-trolly-range': '/images/category-tiles/web/table-trolly-range',
  'washing-range': '/images/category-tiles/web/washing-range',
  'dining-range': '/images/category-tiles/web/dining-range',
  'bakery-range': '/images/category-tiles/web/bakery-range',
  'storage-range': '/images/category-tiles/web/storage-range',
  'bar-range': '/images/category-tiles/web/bar-range',
  'food-serving-range': '/images/category-tiles/web/food-serving-range',
  'site-work': '/images/category-tiles/web/site-work',
  'fastfood-chat-counter': '/images/category-tiles/web/fastfood-chat-counter',
  miscellaneous: '/images/category-tiles/web/miscellaneous',
  'ice-cream-machine': '/images/category-tiles/web/ice-cream-machine',
  'industrial-machinery': '/images/category-tiles/web/industrial-machinery',
};

const BROCHURE_CATEGORY_IMAGES: Record<string, string> = {
  'food-truck': '/images/category-tiles/food-truck-4k.jpg',
  'train-themes-resto': '/images/category-tiles/train-themes-resto-4k.jpg',
  'cooking-range': '/images/category-tiles/cooking-range-4k.jpg',
  'refrigerator-range': '/images/category-tiles/refrigerator-range-4k.jpg',
  'display-range': '/images/category-tiles/display-range-4k.jpg',
  'table-trolly-range': '/images/category-tiles/table-trolly-range-4k.jpg',
  'washing-range': '/images/category-tiles/washing-range-4k.jpg',
  'dining-range': '/images/category-tiles/dining-range-4k.jpg',
  'bakery-range': '/images/category-tiles/bakery-range-4k.jpg',
  'storage-range': '/images/category-tiles/storage-range-4k.jpg',
  'bar-range': '/images/category-tiles/bar-range-4k.jpg',
  'food-serving-range': '/images/category-tiles/food-serving-range-4k.jpg',
  'site-work': '/images/category-tiles/site-work-4k.jpg',
  'fastfood-chat-counter': '/images/category-tiles/fastfood-chat-counter-4k.jpg',
  miscellaneous: '/images/category-tiles/miscellaneous-4k.jpg',
  'ice-cream-machine': '/images/category-tiles/ice-cream-machine-4k.jpg',
  'industrial-machinery': '/images/category-tiles/industrial-machinery-4k.jpg',
};

const BROCHURE_GALLERY_CATEGORIES = [
  { title: 'Kitchens & Projects', imageNumbers: [1, 2, 3, 4, 7] },
  { title: 'Hot Equipment', imageNumbers: brochureImageRange(8, 18) },
  { title: 'Burners & Ovens', imageNumbers: brochureImageRange(19, 28) },
  { title: 'Bakery Equipment', imageNumbers: brochureImageRange(29, 40) },
  { title: 'Display Counters', imageNumbers: brochureImageRange(41, 51) },
  { title: 'Refrigeration', imageNumbers: brochureImageRange(52, 66) },
  { title: 'Food Processing', imageNumbers: brochureImageRange(67, 78) },
  { title: 'Other Equipment', imageNumbers: brochureImageRange(79, 93) },
  { title: 'Dishwashing', imageNumbers: brochureImageRange(94, 104) },
  { title: 'Tables & Trolleys', imageNumbers: brochureImageRange(105, 127) },
  { title: 'Fabricated Equipment', imageNumbers: brochureImageRange(128, 136) },
  { title: 'Mobile Restaurants', imageNumbers: brochureImageRange(137, 150) },
];

const BROCHURE_GALLERY_PHOTOS = BROCHURE_GALLERY_CATEGORIES.flatMap((category) =>
  category.imageNumbers.map((imageNumber) => ({
    id: `brochure-image-${imageNumber}`,
    src: `/images/brochure/brochure-image-${String(imageNumber).padStart(3, '0')}.jpg`,
    category: category.title,
    alt: `${category.title} from the KitchKraft Industries brochure`,
  }))
);

export const HomeView: React.FC<HomeViewProps> = ({
  categories,
  products,
  catalogLoaded = true,
  settings,
  websiteCms,
  pageContent,
  testimonials = [],
  testimonialsSettings = null,
  trustedBrands = [],
  trustedBrandsSettings = null,
  onNavigate,
  onAddToCart,
  onViewProductDetails,
  onRequestQuote,
  wishlistIds = [],
  compareIds = [],
  onToggleWishlist,
  onToggleCompare,
}) => {
  const featuredProducts =
    pageContent?.featuredProductIds && pageContent.featuredProductIds.length > 0
      ? pageContent.featuredProductIds
          .map((id) => products.find((p) => p.id === id))
          .filter((p): p is Product => Boolean(p))
          .slice(0, 8)
      : products.filter((p) => p.featured).slice(0, 4);
  const activeBanners = (websiteCms?.banners || []).filter((b) => b.enabled && b.title?.trim());
  const activeCustomSections = (websiteCms?.customSections || []).filter(
    (sec) => sec.enabled && (sec.title?.trim() || sec.body?.trim())
  );
  const heroStats: Array<{ value: string; label: string }> =
    pageContent?.heroStats && pageContent.heroStats.length > 0
      ? pageContent.heroStats
      : websiteCms?.heroStats && websiteCms.heroStats.length > 0
      ? websiteCms.heroStats
      : [
          { value: '15+ Years', label: 'Engineering Excellence' },
          { value: '500+ Kitchens', label: 'Delivered Across India' },
          { value: 'SS 304 Prime', label: '100% Food-Grade Guarantee' },
        ];
  const heroCropClass =
    CROP_POSITION_CLASS[(websiteCms?.heroImageCropPosition || 'center').toLowerCase()] || 'object-center';
  const [selectedBrochureCategory, setSelectedBrochureCategory] = React.useState('All equipment');
  const [visibleBrochureImageCount, setVisibleBrochureImageCount] = React.useState(12);
  const [activeFactorySlide, setActiveFactorySlide] = React.useState(0);
  const factorySlides = [
    {
      src: '/images/rekk/indian-train-dining-experience.png',
      webp960: '/images/rekk/indian-train-dining-experience-960.webp',
      webp1600: '/images/rekk/indian-train-dining-experience-1600.webp',
      alt: 'Indian train-themed restaurant with a miniature train serving dishes',
      title: 'Train-Themed Restaurant',
      caption: 'An Indian dining experience with a miniature locomotive serving guests.',
    },
    {
      src: '/images/rekk/stainless-display-dessert-showcase.png',
      webp960: '/images/rekk/stainless-display-dessert-showcase-960.webp',
      webp1600: '/images/rekk/stainless-display-dessert-showcase-1600.webp',
      alt: 'Stainless-steel dessert display counter with cakes and pastries',
      title: 'Stainless-Steel Display Counter',
      caption: 'An illuminated stainless-steel display counter for cakes and pastries.',
    },
    {
      src: '/images/rekk/three-burner-commercial-range-500x500.jpg',
      webp960: '',
      webp1600: '',
      alt: 'Stainless-steel three-burner commercial cooking range',
      title: 'Three-Burner Commercial Range',
      caption: 'A heavy-duty stainless-steel three-burner range for commercial kitchens.',
    },
    {
      src: '/images/industrial-machinery/dairy-plant-setup.jpg',
      webp960: '/images/industrial-machinery/dairy-plant-setup-960.webp',
      webp1600: '/images/industrial-machinery/dairy-plant-setup-1600.webp',
      alt: 'Stainless steel tanks and equipment in a dairy processing plant',
      title: 'Food-Grade Processing Lines',
      caption: 'Stainless steel processing equipment designed for food production.',
    },
    {
      src: '/images/industrial-machinery/food-kart.jpg',
      webp960: '/images/industrial-machinery/food-kart-960.webp',
      webp1600: '/images/industrial-machinery/food-kart-1600.webp',
      alt: 'Custom stainless steel mobile food service cart',
      title: 'Custom Food Cart Fabrication',
      caption: 'A mobile stainless steel kitchen built for custom service requirements.',
    },
  ];
  const currentFactorySlide = activeFactorySlide % factorySlides.length;
  const goToFactorySlide = (nextIndex: number) => {
    setActiveFactorySlide(((nextIndex % factorySlides.length) + factorySlides.length) % factorySlides.length);
  };
  // Touch swipe support for the 5-image hero slider on phones/tablets.
  const slideTouchStartXRef = React.useRef<number | null>(null);
  const handleSlideTouchStart = (e: React.TouchEvent) => {
    slideTouchStartXRef.current = e.touches[0]?.clientX ?? null;
  };
  const handleSlideTouchEnd = (e: React.TouchEvent) => {
    const startX = slideTouchStartXRef.current;
    slideTouchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const delta = endX - startX;
    if (Math.abs(delta) < 40) return;
    goToFactorySlide(delta < 0 ? currentFactorySlide + 1 : currentFactorySlide - 1);
  };
  const selectedBrochurePhotos =
    selectedBrochureCategory === 'All equipment'
      ? BROCHURE_GALLERY_PHOTOS
      : BROCHURE_GALLERY_PHOTOS.filter((photo) => photo.category === selectedBrochureCategory);
  const visibleBrochurePhotos = selectedBrochurePhotos.slice(0, visibleBrochureImageCount);

  // The brochure gallery sits far below the fold. Only render its first photos once the
  // section is near the viewport so the initial network + decode work stays small and the
  // hero/above-the-fold content can paint immediately on slow mobile connections.
  const brochureSectionRef = React.useRef<HTMLElement | null>(null);
  const [brochureGalleryInView, setBrochureGalleryInView] = React.useState(false);
  React.useEffect(() => {
    const el = brochureSectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setBrochureGalleryInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setBrochureGalleryInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Auto-advance the 5 hero slides; pauses while hovering, while the tab is hidden, and on
  // reduced-motion devices so the slideshow never forces background 3D-tilt work off-screen.
  const [factorySlidePaused, setFactorySlidePaused] = React.useState(false);
  const [documentVisible, setDocumentVisible] = React.useState<boolean>(
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  React.useEffect(() => {
    const onVisibility = () => setDocumentVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  React.useEffect(() => {
    if (factorySlidePaused || !documentVisible) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveFactorySlide((current) => (current + 1) % factorySlides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [factorySlides.length, factorySlidePaused, documentVisible]);

  return (
    <div className="space-y-16 pb-16">
      {/* Live Published Announcement Strip (Managed via Super Admin Website CMS) */}
      {websiteCms?.announcementEnabled && websiteCms.announcementText?.trim() && (
        <div className="bg-[#1e3a8a] text-white text-xs px-4 py-2.5 border-b border-blue-800">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-3 text-center">
            <span className="font-semibold">{websiteCms.announcementText}</span>
            {websiteCms.announcementLinkText?.trim() && (
              <button
                type="button"
                onClick={() => onNavigate(websiteCms.announcementTarget || 'catalog')}
                className="underline font-bold text-emerald-300 hover:text-white cursor-pointer"
              >
                {websiteCms.announcementLinkText} →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-slate-950 via-[#0f172a] to-[#1e3a8a] text-white overflow-hidden overflow-x-clip pt-6 pb-10 sm:pt-8 sm:pb-12 lg:pt-10 lg:pb-14">
        {/* Dynamic Admin-Managed Cinematic Background Video */}
        <CinematicHeroVideoLayer pageKey="home" />
        {/* Subtle grid background pattern */}
        <div className="absolute inset-0 z-[1] pointer-events-none opacity-10 bg-[radial-gradient(#93c5fd_1px,transparent_1px)] [background-size:24px_24px]" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-900/60 border border-blue-500/40 text-blue-200 text-xs font-semibold backdrop-blur-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {pageContent?.badge?.trim() ||
                  websiteCms?.heroBadge ||
                  'Certified AISI 304 Food-Grade Commercial Kitchen Manufacturer'}
              </span>
            </div>

            <CinematicHeading
              pageKey="home"
              sectionKey="home.hero"
              as="h1"
              tone="dark"
              data-testid="home-hero-heading"
              className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.08] text-white"
              segments={[
                {
                  text: `${
                    pageContent?.headline?.trim() ||
                    websiteCms?.heroHeadline ||
                    'Engineered Commercial Kitchen Equipment'
                  } `,
                },
                {
                  text:
                    pageContent?.highlightText?.trim() ||
                    websiteCms?.heroHighlightText ||
                    'Krafting Your Needs.',
                  className: 'text-emerald-400',
                },
              ]}
            />

            <CinematicSubtitle
              pageKey="home"
              sectionKey="home.hero"
              tone="dark"
              data-testid="home-hero-subtitle"
              className="text-sm sm:text-[15px] text-slate-300 max-w-2xl leading-relaxed"
              text={
                pageContent?.subheadline?.trim() ||
                websiteCms?.heroSubheadline ||
                'KitchKraft Industries manufactures heavy-duty cooking ranges, industrial refrigeration, bakery systems, and custom turnkey stainless steel kitchen layouts for premier hotels, restaurants, banquets, and cloud kitchens across India.'
              }
            />

            {/* CTA Buttons */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 pt-1">
              <button
                onClick={() => onNavigate('catalog')}
                data-testid="hero-cta-catalog"
                className="kk-3d-btn px-6 py-3 sm:py-3.5 bg-[#FFC107] hover:bg-[#FFCA2C] text-slate-950 font-bold rounded-xl shadow-lg shadow-amber-950/30 flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer transition-colors duration-200"
              >
                <span>{websiteCms?.heroPrimaryCta || 'Browse Equipment Catalog'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => onRequestQuote()}
                data-testid="hero-cta-quote"
                className="kk-3d-btn px-6 py-3 sm:py-3.5 bg-[#07834B] hover:bg-[#05683B] text-white font-bold rounded-xl shadow-lg shadow-emerald-950/30 flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer transition-colors duration-200"
              >
                <FileCheck className="w-4 h-4 text-white" />
                <span>{websiteCms?.heroSecondaryCta || 'Request Custom Layout Quote'}</span>
              </button>
            </div>

            {/* Industrial Metrics Ticker */}
            <div className="pt-4 border-t border-slate-800/80 grid grid-cols-3 gap-4">
              {heroStats.slice(0, 3).map((stat, idx) => (
                <div key={idx}>
                  <div
                    className={`text-xl sm:text-2xl font-black font-heading ${
                      idx === 2 ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {stat.value}
                  </div>
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Hero Visual Card */}
          <div className="lg:col-span-5 relative min-w-0 max-w-full">
            <div className="absolute -top-5 -right-2 z-20 hidden sm:flex items-center gap-2 rounded-full border border-emerald-300/30 bg-slate-950/90 px-3 py-2 text-[10px] font-bold text-emerald-300 shadow-xl backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5" />
              Factory-verified fabrication
            </div>
            <div
              role="region"
              aria-label="Factory fabrication image gallery"
              aria-roledescription="carousel"
              className="kk-3d-card-dark relative rounded-2xl overflow-hidden shadow-2xl border border-slate-700/60 bg-slate-900 group max-w-full"
              onMouseEnter={() => setFactorySlidePaused(true)}
              onMouseLeave={() => setFactorySlidePaused(false)}
              onTouchStart={() => setFactorySlidePaused(true)}
              onTouchEnd={() => setFactorySlidePaused(false)}
            >
              {/* 5-image sliding stage: fixed-aspect box so every slide fills it edge to edge */}
              <div
                className="relative w-full aspect-[4/3] sm:aspect-[16/11] lg:aspect-[4/3] overflow-hidden"
                onTouchStart={handleSlideTouchStart}
                onTouchEnd={handleSlideTouchEnd}
              >
                <div
                  className="flex h-full transition-transform duration-700 ease-in-out"
                  style={{
                    width: `${factorySlides.length * 100}%`,
                    transform: `translateX(-${(currentFactorySlide * 100) / factorySlides.length}%)`,
                  }}
                >
                  {factorySlides.map((slide, index) => (
                    <div
                      key={slide.src}
                      className="relative h-full shrink-0 overflow-hidden bg-slate-950"
                      style={{ width: `${100 / factorySlides.length}%` }}
                      aria-hidden={currentFactorySlide !== index}
                    >
                      <picture className="relative z-10 block h-full w-full">
                        {/* Responsive WebP variants (960w on phones, 1600w on desktop) are
                            generated by scripts/optimize-hero-slides.mjs; the <img> below
                            keeps the original as a fallback for older browsers. */}
                        {slide.webp960 && slide.webp1600 && (
                          <source
                            type="image/webp"
                            srcSet={`${slide.webp960} 960w, ${slide.webp1600} 1600w`}
                            sizes="(max-width: 1023px) 100vw, 50vw"
                          />
                        )}
                        <img
                          src={slide.src}
                          loading={index === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          fetchPriority={index === 0 ? 'high' : 'low'}
                          draggable={false}
                          onError={(event) => {
                            const image = event.currentTarget;
                            if (image.dataset.fallbackApplied) {
                              image.hidden = true;
                              return;
                            }
                            image.dataset.fallbackApplied = '1';
                            image.src = '/images/rekk/kitche%20photo.jpg';
                          }}
                          alt={slide.alt}
                          className={`h-full w-full object-cover ${heroCropClass}`}
                        />
                      </picture>
                    </div>
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                <button
                  type="button"
                  onClick={() => goToFactorySlide(currentFactorySlide - 1)}
                  aria-label="Previous factory fabrication image"
                  className="absolute left-2 sm:left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/30 bg-slate-950/70 p-2 text-white shadow-lg transition hover:bg-slate-950 active:scale-95"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => goToFactorySlide(currentFactorySlide + 1)}
                  aria-label="Next factory fabrication image"
                  className="absolute right-2 sm:right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/30 bg-slate-950/70 p-2 text-white shadow-lg transition hover:bg-slate-950 active:scale-95"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
                <span className="absolute top-3 right-3 z-10 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-mono font-semibold text-emerald-300 border border-emerald-400/30">
                  {currentFactorySlide + 1} / {factorySlides.length}
                </span>
              </div>

              {/* Caption + dots live outside the image so the photo is never covered on small screens */}
              <div className="relative z-10 border-t border-slate-700/70 bg-slate-900/95 px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex items-center justify-between gap-3 text-xs mb-1">
                  <span className="font-bold text-white uppercase tracking-wider truncate">
                    {factorySlides[currentFactorySlide].title}
                  </span>
                  <span className="text-emerald-400 font-mono font-semibold shrink-0 text-[10px] sm:text-xs">
                    {websiteCms?.heroCardSubtitle || 'Factory Fabrication'}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs leading-snug text-slate-300 line-clamp-2">
                  {factorySlides[currentFactorySlide].caption}
                </p>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-[10px] font-mono text-slate-400">
                    Slide {currentFactorySlide + 1} of {factorySlides.length}
                  </span>
                  <div className="flex items-center gap-1.5" aria-label="Choose factory fabrication image">
                    {factorySlides.map((slide, index) => (
                      <button
                        key={slide.src}
                        type="button"
                        onClick={() => goToFactorySlide(index)}
                        aria-label={`Show ${slide.title} image`}
                        aria-pressed={index === currentFactorySlide}
                        className={`h-2 rounded-full transition-all ${index === currentFactorySlide ? 'w-6 bg-emerald-400' : 'w-2 bg-white/40 hover:bg-white/70'}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact Trust Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-6 relative z-20">
        <div className="grid grid-cols-1 sm:grid-cols-3 rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {[
            { Icon: Award, title: 'AISI 304 Food-Grade', detail: 'Prime stainless steel' },
            { Icon: Truck, title: 'Pan-India Delivery', detail: 'Factory-direct logistics' },
            { Icon: Wrench, title: 'Turnkey Installation', detail: 'Design to commissioning' },
          ].map(({ Icon, title, detail }) => (
            <div key={title} className="flex items-center gap-3 px-5 py-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900">{title}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{detail}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Active Promotional Banners (Managed via Website CMS) */}
      {activeBanners.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
          <div className={`grid grid-cols-1 ${activeBanners.length > 1 ? 'md:grid-cols-2' : ''} gap-6`}>
            {activeBanners.map((banner, idx) => (
              <div
                key={banner.id}
                className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 text-white min-h-44 flex items-center"
              >
                {banner.imageUrl && (
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                )}
                <div className="relative z-10 p-6 sm:p-8 space-y-2.5 max-w-xl">
                  <CinematicHeading
                    pageKey="home"
                    sectionKey="home.categories"
                    as="h3"
                    tone="dark"
                    staggerIndex={idx}
                    className="text-lg sm:text-xl font-black tracking-tight text-white"
                    text={banner.title}
                  />
                  {banner.subtitle && <p className="text-xs sm:text-sm text-slate-200">{banner.subtitle}</p>}
                  {banner.ctaText && (
                    <button
                      type="button"
                      onClick={() => onNavigate(banner.ctaTarget || 'catalog')}
                      className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{banner.ctaText}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Equipment Categories Section */}
      <section className="max-w-[1600px] mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8">
          <div>
            <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
              {websiteCms?.categoriesSubheading || 'Direct Factory Product Lines'}
            </span>
            <CinematicHeading
              pageKey="home"
              sectionKey="home.categories"
              as="h2"
              tone="light"
              data-testid="home-categories-heading"
              className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1"
              text={websiteCms?.categoriesHeading || 'Commercial Kitchen Equipment Categories'}
            />
          </div>
          <button
            onClick={() => onNavigate('catalog')}
            className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 mt-2 md:mt-0"
          >
            <span>View All Categories</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 justify-items-stretch gap-4 sm:gap-6">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('catalog', { category: cat.id })}
              className="kk-3d-card group relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-white cursor-pointer flex flex-col text-left shadow-sm transition-[box-shadow,border-color] hover:border-blue-200 hover:shadow-xl hover:shadow-slate-900/10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 h-full"
            >
              <div className="aspect-square w-full bg-slate-100 overflow-hidden relative">
                <img
                  src={
                    BROCHURE_CATEGORY_TILES[cat.id]
                      ? `${BROCHURE_CATEGORY_TILES[cat.id]}-800.jpg`
                      : BROCHURE_CATEGORY_IMAGES[cat.id] || cat.bannerImage
                  }
                  srcSet={
                    BROCHURE_CATEGORY_TILES[cat.id]
                      ? `${BROCHURE_CATEGORY_TILES[cat.id]}-400.jpg 400w, ${BROCHURE_CATEGORY_TILES[cat.id]}-800.jpg 800w`
                      : undefined
                  }
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  alt={cat.name}
                  loading="lazy"
                  decoding="async"
                  className="kk-3d-img absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                <span className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-xs text-slate-900 font-bold text-[11px] px-2.5 py-0.5 rounded-md shadow-xs">
                  {cat.itemCount} Machinery Models
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm group-hover:text-blue-700 transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {cat.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center text-xs font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
                  <span>Explore Line</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Industrial Machinery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8">
          <div>
            <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
              {websiteCms?.featuredSubheading || 'Industry Standard Precision'}
            </span>
            <CinematicHeading
              pageKey="home"
              sectionKey="home.featured"
              as="h2"
              tone="light"
              data-testid="home-featured-heading"
              className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1"
              text={websiteCms?.featuredHeading || 'Featured Commercial Equipment'}
            />
          </div>
          <button
            onClick={() => onNavigate('catalog')}
            className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 mt-2 md:mt-0"
          >
            <span>See Full Inventory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredProducts.map((product) => (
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
      </section>

      {/* Brochure Product Gallery */}
      <section id="brochure-gallery" ref={brochureSectionRef} className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
          <div>
            <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
              Product inspiration from our brochure
            </span>
            <CinematicHeading
              pageKey="home"
              sectionKey="home.featured"
              as="h2"
              tone="light"
              className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1"
              text="Explore the KitchKraft Photo Gallery"
            />
            <p className="text-xs sm:text-sm text-slate-500 mt-2">
              Browse 148 product, kitchen, food, and mobile restaurant photos by category.
            </p>
          </div>
          <span className="shrink-0 text-xs font-bold text-slate-600">
            {selectedBrochurePhotos.length} photos
          </span>
        </div>

        <div className="flex flex-wrap gap-2 mb-6" aria-label="Filter brochure photos by category">
          <button
            type="button"
            aria-pressed={selectedBrochureCategory === 'All equipment'}
            onClick={() => {
              setSelectedBrochureCategory('All equipment');
              setVisibleBrochureImageCount(12);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
              selectedBrochureCategory === 'All equipment'
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700'
            }`}
          >
            All equipment ({BROCHURE_GALLERY_PHOTOS.length})
          </button>
          {BROCHURE_GALLERY_CATEGORIES.map((category) => (
            <button
              key={category.title}
              type="button"
              aria-pressed={selectedBrochureCategory === category.title}
              onClick={() => {
                setSelectedBrochureCategory(category.title);
                setVisibleBrochureImageCount(12);
              }}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                selectedBrochureCategory === category.title
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700'
              }`}
            >
              {category.title} ({category.imageNumbers.length})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {(brochureGalleryInView ? visibleBrochurePhotos : []).map((photo) => (
            <figure
              key={photo.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex h-40 sm:h-48 items-center justify-center bg-slate-50 p-3">
                <img
                  src={photo.src}
                  alt={photo.alt}
                  loading="lazy"
                  decoding="async"
                  width={400}
                  height={400}
                  className="h-full w-full object-contain"
                />
              </div>
              <figcaption className="border-t border-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-600">
                {photo.category}
              </figcaption>
            </figure>
          ))}
          {!brochureGalleryInView &&
            Array.from({ length: 12 }).map((_, i) => (
              <div
                key={`brochure-skeleton-${i}`}
                className="h-[208px] sm:h-[248px] rounded-xl border border-slate-200 bg-slate-50 animate-pulse"
                aria-hidden="true"
              />
            ))}
        </div>

        {visibleBrochureImageCount < selectedBrochurePhotos.length && (
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setVisibleBrochureImageCount((count) => count + 12)}
              className="rounded-lg border border-blue-200 bg-white px-5 py-2.5 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-50"
            >
              Show more photos
            </button>
          </div>
        )}
      </section>

      {/* Turnkey Fabrication & Custom Theme Kitchens Feature */}
      <section className="bg-slate-900 text-white py-16 px-4 sm:px-6 relative overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">
              {websiteCms?.customFabSubheading || 'Turnkey Commercial Kitchen Solutions'}
            </span>
            <CinematicHeading
              pageKey="home"
              sectionKey="home.custom_fab"
              as="h2"
              tone="dark"
              data-testid="home-custom-fab-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight leading-snug text-white"
              text={websiteCms?.customFabHeading || 'Custom Stainless Steel Kitchen Fabrication & Food Trucks'}
            />
            <CinematicSubtitle
              pageKey="home"
              sectionKey="home.custom_fab"
              tone="dark"
              className="text-sm text-slate-300 leading-relaxed"
              text={
                websiteCms?.customFabDescription ||
                'Every hospitality kitchen has unique spatial, ventilation, and culinary workflows. Our in-house design engineering department works with your CAD drawings to fabricate tailored commercial cooking ranges, customized Bain-Maries, cold rooms, and self-contained mobile kitchen trucks.'
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">Laser-Cut & Seamless TIG Welded AISI 304</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">FSSAI & HACCP Sanitation Compliant</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">CFM Engineered Exhaust & Fire Dampers</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">On-Site Commissioning by Factory Engineers</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={() => onNavigate('industrial-machinery')}
                className="kk-3d-btn px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                <span>Explore Industrial Machinery &amp; Custom Quotes</span>
              </button>
            </div>
          </div>

          <div className="kk-3d-card-dark group relative rounded-2xl overflow-hidden border border-slate-700 shadow-2xl">
            <img
              src={
                websiteCms?.customFabImageUrl ||
                '/images/manufacturing/stainless-steel-laser-fabrication.jpg'
              }
              alt="Stainless steel laser fabrication"
              loading="lazy"
              decoding="async"
              className="kk-3d-img w-full h-80 sm:h-96 object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent flex items-end p-6">
              <div className="text-white space-y-1">
                <div className="text-xs font-mono text-emerald-400 font-semibold uppercase tracking-wider">Manufacturing Unit</div>
                <div className="font-bold text-sm sm:text-base whitespace-pre-line leading-snug">
                  {settings.manufacturingUnitAddress}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Custom Published CMS Sections (Super Admin Managed) */}
      {activeCustomSections.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          {activeCustomSections.map((sec, idx) => (
            <div
              key={sec.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
            >
              <div className={sec.imageUrl ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 space-y-3'}>
                <CinematicHeading
                  pageKey="home"
                  sectionKey="home.featured"
                  as="h2"
                  tone="light"
                  staggerIndex={idx}
                  className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight"
                  text={sec.title}
                />
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {sec.body}
                </p>
              </div>
              {sec.imageUrl && (
                <div className="lg:col-span-5">
                  <img
                    src={sec.imageUrl}
                    alt={sec.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-56 object-cover rounded-xl border border-slate-200"
                  />
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Sectors We Serve */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
            Institutional & Commercial Clients
          </span>
          <CinematicHeading
            pageKey="home"
            sectionKey="home.sectors"
            as="h2"
            tone="light"
            data-testid="home-sectors-heading"
            className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1"
            text="Industries & Culinary Sectors We Power"
          />
          <p className="text-xs sm:text-sm text-slate-500 mt-2">
            Supplying heavy-duty kitchen systems engineered to withstand intense 16-hour continuous daily commercial operations.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { name: 'Hotels & Resorts', Icon: Building },
            { name: 'Cloud Kitchens', Icon: Flame },
            { name: 'Banquets & Caterers', Icon: Layers },
            { name: 'Artisan Bakeries', Icon: Award },
            { name: 'Food Trucks', Icon: Truck },
            { name: 'Hospital Canteens', Icon: ShieldCheck },
          ].map(({ name, Icon }, i) => (
            <div
              key={i}
              className="kk-3d-tile p-5 rounded-2xl border border-slate-200 bg-white text-center flex flex-col items-center justify-center space-y-2.5 group"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-800">{name}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Published Page-Wise CMS Sections (Commercial Kitchen, Industrial Setup, Services, Banners)
          NOTE: The four "Industries & Culinary Sectors We Power" content blocks are intentionally
          hidden from the Home Page display only (their data, pages, links and admin settings remain
          fully intact). Any other enabled sections/banners still render here. */}
      <CmsPageSectionsRenderer
        sections={(pageContent?.sections || []).filter((s) => {
          const hiddenHomeTypes = ['commercial_kitchen', 'industrial_setup', 'restaurant_interior', 'services'];
          return !hiddenHomeTypes.includes(String(s.sectionType || ''));
        })}
        onNavigate={onNavigate}
      />

      {/* Verified Hospitality & Industrial Clients — Live DB-Driven Carousel */}
      <VerifiedClientsTestimonialsCarousel
        testimonials={testimonials}
        settings={testimonialsSettings}
      />

      {/* Trusted by Leading Brands — 1:1 Square 3D Logo Slider */}
      <TrustedBrandsCarousel brands={trustedBrands} settings={trustedBrandsSettings} />

      {/* Factory Contact, Official Locations & Quick Hotline Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-8 sm:p-10 space-y-8 shadow-xl border border-slate-800">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left min-w-0 max-w-full">
              <CinematicLogo3D pageKey="home" sectionKey="footer.logo" size="md" variant="white" className="shrink-0" />
              <div className="space-y-2">
                <CinematicHeading
                  pageKey="home"
                  sectionKey="home.consultation"
                  as="h3"
                  tone="dark"
                  data-testid="home-consultation-heading"
                  className="text-xl sm:text-2xl font-black text-white"
                  text="Need a Site Visit or Direct Factory Consultation?"
                />
                <p className="text-xs sm:text-sm text-blue-100 max-w-xl">
                  Connect with our senior commercial kitchen and industrial machinery engineers for turnkey blueprints, equipment sizing, and bulk institutional quotations across India.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-end gap-2.5 min-w-0 max-w-full">
              <a
                href={toTelHref(settings.phone)}
                className="kk-3d-btn px-4 py-2.5 bg-white text-slate-900 font-bold rounded-xl hover:bg-slate-100 flex items-center gap-2 text-xs max-w-full"
              >
                <PhoneCall className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-mono">{settings.phone}</span>
              </a>
              {settings.altPhone && (
                <a
                  href={toTelHref(settings.altPhone)}
                  className="kk-3d-btn px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-bold rounded-xl border border-white/25 flex items-center gap-2 text-xs max-w-full"
                >
                  <PhoneCall className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-mono">{settings.altPhone}</span>
                </a>
              )}
              <a
                href={toMailtoHref(settings.email)}
                className="kk-3d-btn px-4 py-2.5 bg-blue-800/80 hover:bg-blue-700 text-white font-bold rounded-xl border border-blue-400/40 flex items-center gap-2 text-xs max-w-full min-w-0"
              >
                <Mail className="w-4 h-4 text-blue-300 shrink-0" />
                <span className="min-w-0 break-all">{settings.email}</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-white/15 text-xs">
            {getCompanyOffices(settings).map((office) => (
              <div key={office.key} className="kk-3d-card-dark bg-white/5 border border-white/10 rounded-xl p-4 space-y-1.5">
                <div className="font-bold text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{office.heading}</span>
                </div>
                <p className="text-slate-200 leading-relaxed whitespace-pre-line">{office.address}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
