/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { BrandLogoProvider } from './components/brand/Logo';
import { HeadingAnimationProvider } from './contexts/HeadingAnimationContext';
import { ThemeProvider } from './contexts/ThemeContext';
import type { CustomerSection } from './views/CustomerPortalView';
import {
  createDefaultChefWelcomeConfig,
  shouldShowChefWelcomeIntro,
} from './utils/chefWelcomeConfig';
import { resolveLogoUrl } from './utils/companyProfile';
import {
  Product,
  Category,
  CartItem,
  HydratedCustomerCart,
  Order,
  WebsiteSettings,
  WebsiteCmsSectionContent,
  PublishedWebsiteBundle,
  WebsitePageKey,
  EmployeeRole,
  UserSession,
  KitchenPlannerDesign,
  ClientTestimonial,
  TestimonialsDisplaySettings,
  TrustedBrand,
  TrustedBrandsDisplaySettings,
  WelcomePopupPublicBundle,
  UnifiedUserProfile,
  ChefWelcomeConfig,
} from './types';
import { api, getAuthToken, setAuthToken } from './utils/api';
import { isProductPurchasableForCart } from './utils/cartLogic';
import { initialCategories, initialProducts, initialSettings } from './data/initialData';
import { initialMachineryProducts } from './data/initialMachineryData';
import { initialIceCreamProducts } from './data/initialIceCreamData';
import { initialCustomFabricationProducts } from './data/initialCustomFabricationData';
import { useGlobal3DTilt } from './hooks/useGlobal3DTilt';
import { useSmoothScrollPerformance } from './hooks/useSmoothScrollPerformance';
import { useOrderRealtime } from './hooks/useOrderRealtime';
import { HomeView } from './views/HomeView';

const PageLoader = () => (
  <div
    className="min-h-[40vh] max-w-5xl mx-auto px-4 py-10 space-y-4"
    aria-label="Loading page"
    role="status"
    aria-live="polite"
  >
    {/* Content-shaped skeleton so the page paints immediately instead of a spinner */}
    <div className="h-8 w-2/3 max-w-md rounded-lg bg-slate-200/70 animate-pulse" />
    <div className="h-4 w-1/2 max-w-sm rounded bg-slate-200/60 animate-pulse" />
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="aspect-[4/3] w-full rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-3 w-3/4 rounded bg-slate-200/80 animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-slate-200/60 animate-pulse" />
          <div className="h-7 w-full rounded-lg bg-slate-100 animate-pulse" />
        </div>
      ))}
    </div>
    <span className="sr-only">Loading page</span>
  </div>
);

const CatalogView = lazy(() => import('./views/CatalogView').then((m) => ({ default: m.CatalogView })));
const CheckoutView = lazy(() => import('./views/CheckoutView').then((m) => ({ default: m.CheckoutView })));
const PaymentView = lazy(() => import('./views/PaymentView').then((m) => ({ default: m.PaymentView })));
const PaymentMethodsView = lazy(() => import('./views/PaymentMethodsView').then((m) => ({ default: m.PaymentMethodsView })));
const CustomerPortalView = lazy(() => import('./views/CustomerPortalView').then((m) => ({ default: m.CustomerPortalView })));
const AboutView = lazy(() => import('./views/AboutView').then((m) => ({ default: m.AboutView })));
const ContactView = lazy(() => import('./views/ContactView').then((m) => ({ default: m.ContactView })));
const ServiceAreasView = lazy(() => import('./views/ServiceAreasView').then((m) => ({ default: m.ServiceAreasView })));
const LegalPolicyPageView = lazy(() => import('./views/LegalPolicyPageView').then((m) => ({ default: m.LegalPolicyPageView })));
const LEGAL_VIEW_KEYS = ['privacy-policy', 'terms-conditions', 'refund-cancellation-policy', 'shipping-delivery-policy'];
const ProjectsView = lazy(() => import('./views/ProjectsView').then((m) => ({ default: m.ProjectsView })));
const IndustrialMachineryView = lazy(() => import('./views/IndustrialMachineryView').then((m) => ({ default: m.IndustrialMachineryView })));
const IceCreamPlantView = lazy(() => import('./views/IceCreamPlantView').then((m) => ({ default: m.IceCreamPlantView })));
const AdminDashboardView = lazy(() => import('./views/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView })));
const Showroom3DView = lazy(() => import('./views/Showroom3DView').then((m) => ({ default: m.Showroom3DView })));
const InvoiceVerificationView = lazy(() => import('./views/InvoiceVerificationView').then((m) => ({ default: m.InvoiceVerificationView })));
const StaffDashboardView = lazy(() => import('./views/StaffDashboardView').then((m) => ({ default: m.StaffDashboardView })));
const MyProfilePanel = lazy(() => import('./components/profile/MyProfilePanel').then((m) => ({ default: m.MyProfilePanel })));
const ProductDetailModal = lazy(() => import('./components/shop/ProductDetailModal').then((m) => ({ default: m.ProductDetailModal })));
const CustomFabricationEnquiryModal = lazy(() => import('./components/customfab/CustomFabricationEnquiryModal').then((m) => ({ default: m.CustomFabricationEnquiryModal })));
const AdminLoginModal = lazy(() => import('./views/AdminLoginModal').then((m) => ({ default: m.AdminLoginModal })));
const StaffLoginModal = lazy(() => import('./views/StaffLoginModal').then((m) => ({ default: m.StaffLoginModal })));
const AuthModal = lazy(() => import('./components/common/AuthModal').then((m) => ({ default: m.AuthModal })));
const FloatingWhatsAppButton = lazy(() => import('./components/common/FloatingWhatsAppButton').then((m) => ({ default: m.FloatingWhatsAppButton })));
const FloatingAIAssistantButton = lazy(() => import('./components/common/FloatingAIAssistantButton').then((m) => ({ default: m.FloatingAIAssistantButton })));
const WelcomePopupModal = lazy(() => import('./components/common/WelcomePopupModal').then((m) => ({ default: m.WelcomePopupModal })));
const CinematicChefWelcomeIntro = lazy(() => import('./components/welcome/CinematicChefWelcomeIntro').then((m) => ({ default: m.CinematicChefWelcomeIntro })));

interface ToastState {
  message: string;
  type: 'success' | 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

interface PendingAuthAction {
  type: 'cart' | 'buy_now' | 'wishlist' | 'compare' | 'portal' | 'review';
  product?: Product;
  quantity?: number;
  targetSection?: CustomerSection;
  redirectView?: 'checkout';
}

function extractVerifyTokenFromLocation(): string | null {
  try {
    const pathname = window.location.pathname || '';
    const match = pathname.match(/^\/verify-invoice\/([A-Za-z0-9_-]{16,80})\/?$/);
    if (match?.[1]) return match[1];
    const params = new URLSearchParams(window.location.search || '');
    const qp = params.get('verifyInvoice');
    if (qp && /^[A-Za-z0-9_-]{16,80}$/.test(qp)) return qp;
  } catch {
    // ignore location parsing errors
  }
  return null;
}

export default function App() {
  useGlobal3DTilt();
  useSmoothScrollPerformance();
  const [showCinematicIntro, setShowCinematicIntro] = useState(() =>
    document.documentElement.classList.contains('kk-intro-active')
  );
  const [homeViewReady, setHomeViewReady] = useState(false);
  const handleHomeViewReady = useCallback(() => setHomeViewReady(true), []);
  const [activeView, setActiveView] = useState<string>('home');
  const [viewParams, setViewParams] = useState<any>({});
  const [invoiceVerifyToken, setInvoiceVerifyToken] = useState<string | null>(() =>
    extractVerifyTokenFromLocation()
  );

  useEffect(() => {
    if (!showCinematicIntro || !homeViewReady) return;

    const intro = document.getElementById('kk-cinematic-intro');
    if (!intro) {
      document.documentElement.classList.remove('kk-intro-active');
      setShowCinematicIntro(false);
      return;
    }

    const appRoot = document.getElementById('root');
    appRoot?.setAttribute('inert', '');

    const startedAt = Number(document.documentElement.dataset.kkIntroStartedAt);
    const remainingRevealTime = Number.isFinite(startedAt)
      ? Math.max(0, 1650 - (performance.now() - startedAt))
      : 0;
    let removeTimer: number | undefined;
    const exitTimer = window.setTimeout(() => {
      intro.classList.add('is-exiting');
      removeTimer = window.setTimeout(() => {
        intro.remove();
        document.documentElement.classList.remove('kk-intro-active');
        appRoot?.removeAttribute('inert');
        setShowCinematicIntro(false);
      }, 330);
    }, remainingRevealTime);

    return () => {
      window.clearTimeout(exitTimer);
      if (removeTimer !== undefined) window.clearTimeout(removeTimer);
    };
  }, [showCinematicIntro, homeViewReady]);

  useEffect(() => {
    const onPopState = () => {
      setInvoiceVerifyToken(extractVerifyTokenFromLocation());
      const path = (window.location.pathname || '').toLowerCase();
      const hasToken = Boolean(getAuthToken());
      if (path === '/admin' || path.startsWith('/admin/')) {
        if (!hasToken) {
          setActiveView('home');
          try {
            window.history.replaceState(null, '', '/');
          } catch {
            // ignore
          }
          setIsAdminLoginOpen(true);
        } else {
          setActiveView('admin');
        }
      } else if (path === '/staff-portal' || path === '/staff-login') {
        if (!hasToken) {
          setActiveView('home');
          try {
            window.history.replaceState(null, '', '/');
          } catch {
            // ignore
          }
          setIsStaffLoginOpen(true);
        } else {
          setActiveView('staff-portal');
        }
      } else if (path === '/my-profile') {
        if (!hasToken) {
          setActiveView('home');
          try {
            window.history.replaceState(null, '', '/');
          } catch {
            // ignore
          }
          setIsAuthModalOpen(true);
        } else {
          setActiveView('my-profile');
        }
      } else if (path === '/payments') {
        setActiveView('payments');
      } else if (path === '/service-areas') {
        setActiveView('service-areas');
      } else if (
        path === '/privacy-policy' ||
        path === '/terms-conditions' ||
        path === '/refund-cancellation-policy' ||
        path === '/shipping-delivery-policy'
      ) {
        setActiveView(path.replace(/^\//, ''));
      } else if (path === '/' || path === '') {
        setActiveView('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Core Data
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [products, setProducts] = useState<Product[]>(() => [
    ...initialProducts,
    ...initialMachineryProducts,
    ...initialIceCreamProducts,
    ...initialCustomFabricationProducts,
  ]);
  const [settings, setSettings] = useState<WebsiteSettings>(initialSettings);
  const [websiteCms, setWebsiteCms] = useState<WebsiteCmsSectionContent | null>(null);
  const [publishedWebsiteBundle, setPublishedWebsiteBundle] = useState<PublishedWebsiteBundle | null>(null);
  const [publicTestimonials, setPublicTestimonials] = useState<ClientTestimonial[]>([]);
  const [testimonialsSettings, setTestimonialsSettings] = useState<TestimonialsDisplaySettings | null>(null);
  const [trustedBrands, setTrustedBrands] = useState<TrustedBrand[]>([]);
  const [trustedBrandsSettings, setTrustedBrandsSettings] = useState<TrustedBrandsDisplaySettings | null>(null);
  const [welcomePopupBundle, setWelcomePopupBundle] = useState<WelcomePopupPublicBundle | null>(null);
  const [chefWelcomeConfig, setChefWelcomeConfig] = useState<ChefWelcomeConfig | null>(null);
  const [isChefWelcomeOpen, setIsChefWelcomeOpen] = useState<boolean>(false);
  const [reviewFormRequestedProductId, setReviewFormRequestedProductId] = useState<string | null>(null);
  // Tracks whether the server catalog has been loaded yet so the Home hero can show
  // a skeleton for product-dependent sections instead of blocking first paint.
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(false);
  const [adminLoginInitialRole, setAdminLoginInitialRole] = useState<EmployeeRole>('super_admin');

  // User & Order State
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => {
    try {
      const token = getAuthToken();
      if (!token) return null;
      const saved = localStorage.getItem('kk_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  // Customer-Wise Persistent Shopping Cart (Strictly Authenticated & DB-Backed — never public)
  const [hydratedCart, setHydratedCart] = useState<HydratedCustomerCart | null>(null);
  const [cartLoading, setCartLoading] = useState<boolean>(false);
  const cartItems: CartItem[] = currentUser && hydratedCart ? hydratedCart.items : [];

  // Wishlist & Product Comparison State (strictly per-customer, DB-backed)
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [maxCompareLimit, setMaxCompareLimit] = useState<number>(4);
  const [wishlistVersion, setWishlistVersion] = useState<number>(0);
  const [compareVersion, setCompareVersion] = useState<number>(0);

  // Modals & Toast Feedback
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [enquiryModalProduct, setEnquiryModalProduct] = useState<Product | null>(null);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isStaffLoginOpen, setIsStaffLoginOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [pendingAuthAction, setPendingAuthAction] = useState<PendingAuthAction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [gmpQuotaBanner, setGmpQuotaBanner] = useState<string | null>(null);
  const [plannerActiveDesign, setPlannerActiveDesign] = useState<KitchenPlannerDesign | null>(null);
  const [plannerSeedProduct, setPlannerSeedProduct] = useState<Product | null>(null);

  // Google Maps Platform Two-Tier Demo Key Quota Defense banner listener
  useEffect(() => {
    const onQuotaExceeded = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      setGmpQuotaBanner(
        detail?.message ||
          'Google Maps free demo quota reached or key restricted. Configure a billed Google Maps API key in Settings > Secrets for uninterrupted map access.'
      );
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      type: 'success' | 'info' | 'error' = 'success',
      actionLabel?: string,
      onAction?: () => void
    ) => {
      setToast({ message, type, actionLabel, onAction });
    },
    []
  );

  // Auto-dismiss toast after 4.5s
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Remove any legacy public localStorage cart data to enforce private DB-only customer carts
  useEffect(() => {
    try {
      localStorage.removeItem('kk_cart');
    } catch {
      // ignore storage errors
    }
  }, []);

  const syncCustomerLists = useCallback(async () => {
    setCartLoading(true);
    try {
      const [wl, cmp, cartData] = await Promise.all([
        api.getWishlist(),
        api.getCompareList(),
        api.getCustomerCart().catch(() => null),
      ]);
      setWishlistIds(wl.productIds || []);
      setCompareIds(cmp.productIds || []);
      if (cmp.maxCompareItems) setMaxCompareLimit(cmp.maxCompareItems);
      if (cartData) setHydratedCart(cartData);
      setWishlistVersion((v) => v + 1);
      setCompareVersion((v) => v + 1);
    } catch (err) {
      console.warn('Could not sync customer cart/wishlist/compare lists:', err);
    } finally {
      setCartLoading(false);
    }
  }, []);

  // Sync published page SEO title, meta description & global theme variables to document
  useEffect(() => {
    const viewToPageKey: Record<string, WebsitePageKey> = {
      home: 'home',
      about: 'about',
      catalog: 'products',
      'ice-cream-machine': 'ice-cream-machine',
      'industrial-machinery': 'industrial-machinery',
      '3d-showcase': '3d-showroom',
      '3d-planner': '3d-showroom',
      contact: 'contact',
    };
    const pageKey = viewToPageKey[activeView];
    const pageCms = pageKey ? publishedWebsiteBundle?.pages?.[pageKey] : null;
    const globalCfg = publishedWebsiteBundle?.globalSettings;

    const seoTitle =
      activeView === 'service-areas'
        ? 'Commercial Kitchen Equipment in Delhi & India | Product Search | KitchKraft'
        : pageCms?.seoTitle?.trim() ||
          (activeView === 'home' ? websiteCms?.seoTitle?.trim() : '') ||
          globalCfg?.seoDefaultTitle?.trim();
    if (seoTitle) {
      document.title = seoTitle;
    }
    const seoDesc =
      activeView === 'service-areas'
        ? 'Search commercial kitchen equipment by product name, model, SKU or category. Browse Delhi NCR, Bihar, Jharkhand and Nepal service areas and request a location-specific quotation.'
        : pageCms?.seoDescription?.trim() ||
          (activeView === 'home' ? websiteCms?.seoMetaDescription?.trim() : '') ||
          globalCfg?.seoDefaultDescription?.trim();
    if (seoDesc) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute('content', seoDesc);
      }
    }
    if (globalCfg?.primaryColor) {
      document.documentElement.style.setProperty('--kk-brand-primary', globalCfg.primaryColor);
    }
    if (globalCfg?.accentColor) {
      document.documentElement.style.setProperty('--kk-brand-accent', globalCfg.accentColor);
    }
    if (globalCfg?.fontFamily) {
      document.documentElement.style.setProperty('--kk-brand-font', globalCfg.fontFamily);
    }
  }, [websiteCms, publishedWebsiteBundle, activeView]);

  // Load backend data & validate session on startup
  useEffect(() => {
    let cancelled = false;
    async function init() {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const viewParam = (params.get('view') || '').toLowerCase();

      let verifiedUser: UserSession | null = null;
      try {
        // Critical path first: categories + products + settings are needed to render the
        // page. Everything else (CMS, testimonials, popups, welcome overlay) loads
        // asynchronously afterwards so first paint is never blocked by 6 extra requests.
        const [cats, prods, sets] = await Promise.all([
          api.getCategories(),
          api.getProducts(),
          api.getSettings(),
        ]);
        if (cancelled) return;
        if (cats && cats.length) setCategories(cats);
        if (prods && prods.length) setProducts(prods);
        if (sets) setSettings(sets);
        setCatalogLoaded(true);

        // Non-critical data — fetched in parallel, never blocks rendering.
        void Promise.all([
          api.getCompareSettings().catch(() => null),
          api.getPublishedWebsiteCms().catch(() => null),
          api.getPublishedWebsiteBundle().catch(() => null),
          api.getPublicTestimonials().catch(() => null),
          api.getPublicWelcomePopup().catch(() => null),
          api.getPublishedChefWelcomeConfig().catch(() => null),
          api.getPublicTrustedBrands().catch(() => null),
        ]).then(
          ([cmpSettings, pubCms, pubBundle, pubTestimonials, pubPopup, pubChefWelcome, pubBrands]) => {
            if (cmpSettings?.maxCompareItems) setMaxCompareLimit(cmpSettings.maxCompareItems);
            if (pubCms) setWebsiteCms(pubCms);
            if (pubBundle) setPublishedWebsiteBundle(pubBundle);
            if (pubTestimonials) {
              setPublicTestimonials(pubTestimonials.testimonials || []);
              setTestimonialsSettings(pubTestimonials.settings || null);
            }
            if (pubBrands) {
              setTrustedBrands(pubBrands.brands || []);
              setTrustedBrandsSettings(pubBrands.settings || null);
            }
            if (pubPopup) setWelcomePopupBundle(pubPopup);

            const resolvedWelcomeCfg =
              pubChefWelcome?.config || createDefaultChefWelcomeConfig(sets?.logoUrl);
            setChefWelcomeConfig(resolvedWelcomeCfg);

            const isDirectAdminOrStaff =
              path === '/admin' ||
              path.startsWith('/admin/') ||
              hash === '#admin' ||
              viewParam === 'admin' ||
              path === '/staff-login' ||
              path === '/staff-portal' ||
              viewParam === 'staff-portal' ||
              path.startsWith('/verify-invoice/');
            // Instant first paint: the full-screen cinematic welcome intro must NEVER
            // auto-open on page load (it blocks the hero behind a fixed inset-0 z-[130]
            // overlay). It now opens ONLY from the explicit "Replay Welcome" button
            // (Footer) — no localStorage/sessionStorage auto-trigger.
            void isDirectAdminOrStaff;
            void shouldShowChefWelcomeIntro;
            void resolvedWelcomeCfg;
            setIsChefWelcomeOpen(false);
          }
        );
      } catch (err) {
        if (cancelled) return;
        console.warn('Backend API warming up, using local state:', err);
        setCatalogLoaded(true);
      }

      try {
        // Verify persisted auth token against server (never blocks public render above).
        if (getAuthToken()) {
          verifiedUser = await api.getCurrentSession();
          if (verifiedUser) {
            setCurrentUser(verifiedUser);
            localStorage.setItem('kk_user', JSON.stringify(verifiedUser));
            if (verifiedUser.role === 'customer') {
              void syncCustomerLists();
            }
          } else {
            setCurrentUser(null);
            setAuthToken(null);
            localStorage.removeItem('kk_user');
          }
        }
      } catch (err) {
        if (!cancelled) console.warn('Session verification skipped:', err);
      }
      if (cancelled) return;

      // Strict URL/role guard for Admin Portal paths (/admin, /admin/super-admin, /admin/sales-manager, /admin/accountant)
      const requestedRoleFromUrl: EmployeeRole | null =
        path.includes('/admin/sales-manager') || hash.includes('admin/sales-manager')
          ? 'sales_manager'
          : path.includes('/admin/accountant') || hash.includes('admin/accountant')
          ? 'accountant'
          : path.includes('/admin/super-admin') || hash.includes('admin/super-admin')
          ? 'super_admin'
          : null;
      const isAdminUrl =
        Boolean(requestedRoleFromUrl) ||
        path === '/admin' ||
        path.startsWith('/admin/') ||
        hash === '#admin' ||
        viewParam === 'admin';

      if (isAdminUrl) {
        const isEmployee = Boolean(
          verifiedUser &&
            verifiedUser.role !== 'customer' &&
            verifiedUser.role !== 'staff'
        );
        const normalizedUserRole =
          verifiedUser?.role === 'admin' ? 'super_admin' : verifiedUser?.role;
        const roleMatches =
          !requestedRoleFromUrl || normalizedUserRole === requestedRoleFromUrl;

        if (isEmployee && roleMatches) {
          setActiveView('admin');
        } else {
          setActiveView('home');
          setAdminLoginInitialRole(requestedRoleFromUrl || 'super_admin');
          setIsAdminLoginOpen(true);
          if (isEmployee && !roleMatches) {
            showToast(
              'Access denied: Your account is not assigned to the requested role dashboard.',
              'error'
            );
          }
        }
        return;
      }

      if (path === '/staff-login' || path === '/staff-portal' || viewParam === 'staff-portal') {
        if (verifiedUser?.role === 'staff') {
          setActiveView('staff-portal');
        } else {
          setActiveView('home');
          setIsStaffLoginOpen(true);
        }
        return;
      }

      if (path === '/my-profile' || viewParam === 'my-profile') {
        if (verifiedUser) {
          setActiveView('my-profile');
        } else {
          setActiveView('home');
          try {
            window.history.replaceState(null, '', '/');
          } catch {
            // ignore
          }
          setIsAuthModalOpen(true);
        }
        return;
      }

      if (verifiedUser?.role === 'staff' && (path === '/' || path === '')) {
        setActiveView('staff-portal');
        return;
      }

      const sharedDesignToken = (params.get('sharedDesign') || '').trim();
      if (sharedDesignToken) {
        try {
          const sharedDesign = await api.getSharedPlannerDesign(sharedDesignToken);
          setPlannerActiveDesign(sharedDesign);
          setActiveView('3d-planner');
          showToast(`Loaded shared kitchen layout: ${sharedDesign.name}`, 'info');
          return;
        } catch {
          showToast('Shared kitchen layout link was not found or has expired.', 'error');
        }
      }

      if (viewParam === '3d' || path.includes('3d-showroom') || hash.includes('3d-showroom')) {
        setActiveView('3d-showcase');
      } else if (viewParam === 'planner' || path.includes('3d-planner') || hash.includes('3d-planner')) {
        setActiveView('3d-planner');
      } else if (
        viewParam === 'game' ||
        viewParam === 'ai' ||
        path.includes('kitchen-game') ||
        path.includes('ai-studio') ||
        hash.includes('kitchen-game') ||
        hash.includes('ai-studio')
      ) {
        setActiveView('home');
        window.history.replaceState(null, '', '/');
      } else if (viewParam === 'service-areas' || path === '/service-areas') {
        setActiveView('service-areas');
      } else if (viewParam === 'contact' || path.includes('/contact') || hash.includes('contact')) {
        setActiveView('contact');
      } else if (path === '/payments' || viewParam === 'payments' || hash.includes('payments')) {
        setActiveView('payments');
      } else if (path.includes('swm') || hash.includes('swm')) {
        setActiveView('catalog');
        setViewParams({ category: 'all' });
        window.history.replaceState(null, '', '/');
      } else if (path.includes('ice-cream') || hash.includes('ice-cream')) {
        setActiveView('ice-cream-machine');
      } else if (path.includes('industrial-machinery') || hash.includes('industrial-machinery')) {
        setActiveView('industrial-machinery');
      } else if (path.includes('custom-fabrication') || hash.includes('custom-fabrication')) {
        setActiveView('industrial-machinery');
        window.history.replaceState(null, '', '/industrial-machinery');
      } else if (path.includes('about') || hash.includes('about')) {
        setActiveView('about');
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [syncCustomerLists, showToast]);

  const refreshPublicProducts = useCallback(async () => {
    try {
      const [latest, latestCats] = await Promise.all([
        api.getProducts(),
        api.getCategories().catch(() => null),
      ]);
      if (Array.isArray(latest)) {
        setProducts(latest);
      }
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        setCategories(latestCats);
      }
    } catch (err) {
      console.warn('Could not refresh public products:', err);
    }
  }, []);

  // Real-time: when an admin changes a product / stock / catalogue entry, refresh the
  // public catalogue for signed-in sessions without a manual reload.
  useOrderRealtime({
    enabled: Boolean(currentUser),
    onEvent: (event) => {
      if (
        event.type === 'product:updated' ||
        event.type === 'stock:updated' ||
        event.type === 'catalogue:updated'
      ) {
        void refreshPublicProducts();
      }
    },
    onReconnect: () => {
      if (currentUser) void refreshPublicProducts();
    },
  });

  const handleNavigate = (view: string, params: any = {}) => {
    // If navigating to removed SWM category, redirect to all products
    if (params && (params.category === 'swm-products' || params.category === 'swm')) {
      params = { ...params, category: 'all' };
    }
    // Route ice cream machinery directly to dedicated plant machinery page
    if (view === 'ice-cream-machine' || (view === 'catalog' && params?.category === 'ice-cream-machine')) {
      setActiveView('ice-cream-machine');
      setViewParams(params);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    // Route industrial machinery directly to the dedicated industrial machinery page
    if (view === 'industrial-machinery' || (view === 'catalog' && params?.category === 'industrial-machinery')) {
      setActiveView('industrial-machinery');
      setViewParams(params);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    // Redirect legacy custom fabrication navigation cleanly into Industrial Machinery
    if (
      view === 'custom-fabrication' ||
      view === 'custom-fabrication-detail' ||
      (view === 'catalog' && params?.category === 'custom-fabrication')
    ) {
      setActiveView('industrial-machinery');
      setViewParams({});
      if (params?.productId) {
        const matched = products.find((item) => item.id === params.productId);
        if (matched) {
          setSelectedProduct(matched);
          setIsProductModalOpen(true);
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    setActiveView(view);
    setViewParams({ ...params, _navAt: Date.now() });
    try {
      if (view === 'admin') {
        window.history.pushState({ view: 'admin' }, '', '/admin');
      } else if (view === 'staff-portal') {
        window.history.pushState({ view: 'staff-portal' }, '', '/staff-portal');
      } else if (view === 'my-profile') {
        window.history.pushState({ view: 'my-profile' }, '', '/my-profile');
      } else if (view === 'payments') {
        window.history.pushState({ view: 'payments' }, '', '/payments');
      } else if (view === 'service-areas') {
        window.history.pushState({ view: 'service-areas' }, '', '/service-areas');
      } else if (
        view === 'privacy-policy' ||
        view === 'terms-conditions' ||
        view === 'refund-cancellation-policy' ||
        view === 'shipping-delivery-policy'
      ) {
        window.history.pushState({ view }, '', `/${view}`);
      } else if (view === 'home' && window.location.pathname !== '/') {
        window.history.replaceState({ view: 'home' }, '', '/');
      }
    } catch {
      // ignore history errors in sandboxed iframes
    }
    // Route change scroll reset: use an instant jump so the new view mounts already at the top,
    // instead of a smooth scroll that visibly runs behind the freshly mounted page.
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenProductDetails = (p: Product) => {
    setSelectedProduct(p);
    setIsProductModalOpen(true);
  };

  const handleRequestQuote = (p?: Product) => {
    if (p) {
      setEnquiryModalProduct(p);
    } else {
      handleNavigate('contact');
    }
  };

  // Customer-Wise Persistent Cart Operations (Requires Customer Login)
  const handleAddToCart = async (product: Product, quantity = 1) => {
    if (!isProductPurchasableForCart(product)) {
      const isOos = product.availability === 'Out of Stock';
      showToast(
        isOos
          ? `"${product.name}" is currently out of stock.`
          : `"${product.name}" is Price on Request. Please submit a factory quotation enquiry.`,
        'info',
        isOos ? undefined : 'Request Quote',
        isOos ? undefined : () => handleOpenProductDetails(product)
      );
      return;
    }

    if (!currentUser) {
      setPendingAuthAction({ type: 'cart', product, quantity });
      setIsAuthModalOpen(true);
      return;
    }

    try {
      const res = await api.addToCart(product.id, quantity);
      setHydratedCart(res.cart);
      const cappedMsg =
        res.reason === 'max_quantity_capped'
          ? ' (adjusted to maximum available order quantity)'
          : '';
      showToast(
        `Added "${product.name}" to My Cart${cappedMsg}.`,
        'success',
        'Open My Cart',
        () => handleNavigate('customer-portal', { section: 'cart' })
      );
    } catch (err: any) {
      showToast(err.message || 'Could not add product to cart.', 'error');
    }
  };

  const handleUpdateQuantity = async (productId: string, quantity: number) => {
    if (!currentUser) return;
    try {
      const res = await api.updateCartItemQuantity(productId, quantity);
      setHydratedCart(res.cart);
      if (res.reason === 'max_quantity_capped') {
        showToast('Quantity adjusted to the maximum available stock / order limit.', 'info');
      }
    } catch (err: any) {
      showToast(err.message || 'Could not update quantity.', 'error');
    }
  };

  const handleRemoveItem = async (productId: string) => {
    if (!currentUser) return;
    try {
      const res = await api.removeFromCart(productId);
      setHydratedCart(res.cart);
      showToast('Removed product from My Cart.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Could not remove item from cart.', 'error');
    }
  };

  const handleApplyCartCoupon = async (code: string) => {
    if (!currentUser) return;
    const res = await api.applyCartCoupon(code);
    setHydratedCart(res.cart);
    showToast(`Promo code "${code.toUpperCase()}" applied!`, 'success');
  };

  const handleRemoveCartCoupon = async () => {
    if (!currentUser) return;
    const res = await api.removeCartCoupon();
    setHydratedCart(res.cart);
    showToast('Coupon removed from cart.', 'info');
  };

  const handleCleanupCart = async () => {
    if (!currentUser) return;
    try {
      const res = await api.cleanupCart();
      setHydratedCart(res.cart);
      showToast('Unavailable items cleared from your cart.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Could not clean up cart.', 'error');
    }
  };

  const handleClearCart = async () => {
    if (!currentUser) return;
    try {
      const res = await api.clearCart();
      setHydratedCart(res.cart);
      showToast('Cleared all items from My Cart.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Could not clear cart.', 'error');
    }
  };

  const handleBuyNow = async (product: Product, quantity = 1) => {
    if (!isProductPurchasableForCart(product)) {
      showToast(
        `"${product.name}" is Price on Request. Please submit a factory quotation enquiry.`,
        'info',
        'Request Quote',
        () => handleOpenProductDetails(product)
      );
      return;
    }

    if (!currentUser) {
      setPendingAuthAction({ type: 'buy_now', product, quantity });
      setIsAuthModalOpen(true);
      return;
    }

    try {
      const res = await api.addToCart(product.id, quantity);
      setHydratedCart(res.cart);
      handleNavigate('checkout');
    } catch (err: any) {
      showToast(err.message || 'Could not add product for checkout.', 'error');
    }
  };

  // --- Wishlist & Compare Handlers ---
  const executeToggleWishlist = async (product: Product) => {
    const currentlySaved = wishlistIds.includes(product.id);
    try {
      if (currentlySaved) {
        const res = await api.removeFromWishlist(product.id);
        setWishlistIds(res.productIds);
        setWishlistVersion((v) => v + 1);
        showToast(`Removed "${product.name}" from your Wishlist.`, 'info');
      } else {
        const res = await api.addToWishlist(product.id);
        setWishlistIds(res.productIds);
        setWishlistVersion((v) => v + 1);
        showToast(
          `Saved "${product.name}" to your Wishlist.`,
          'success',
          'View Wishlist',
          () => handleNavigate('customer-portal', { section: 'wishlist' })
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Could not update Wishlist.', 'error');
    }
  };

  const handleToggleWishlist = (product: Product) => {
    if (!currentUser) {
      setPendingAuthAction({ type: 'wishlist', product });
      setIsAuthModalOpen(true);
      return;
    }
    executeToggleWishlist(product);
  };

  const handleRemoveWishlistId = async (productId: string) => {
    if (!currentUser) return;
    try {
      const res = await api.removeFromWishlist(productId);
      setWishlistIds(res.productIds);
      setWishlistVersion((v) => v + 1);
      showToast('Removed item from your Wishlist.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Could not remove item from Wishlist.', 'error');
    }
  };

  const executeToggleCompare = async (product: Product) => {
    const currentlyCompared = compareIds.includes(product.id);
    try {
      if (currentlyCompared) {
        const res = await api.removeFromCompare(product.id);
        setCompareIds(res.productIds);
        setCompareVersion((v) => v + 1);
        showToast(`Removed "${product.name}" from Compare Products.`, 'info');
      } else {
        const res = await api.addToCompare(product.id);
        setCompareIds(res.productIds);
        if (res.maxCompareItems) setMaxCompareLimit(res.maxCompareItems);
        setCompareVersion((v) => v + 1);
        if (!res.success && res.reason === 'limit_reached') {
          showToast(
            res.error || `You can compare up to ${res.maxCompareItems} products at a time.`,
            'error',
            'Manage Compare',
            () => handleNavigate('customer-portal', { section: 'compare' })
          );
          return;
        }
        showToast(
          `Added "${product.name}" to Compare (${res.count}/${res.maxCompareItems}).`,
          'success',
          'Compare Now',
          () => handleNavigate('customer-portal', { section: 'compare' })
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Could not update comparison list.', 'error');
    }
  };

  const handleToggleCompare = (product: Product) => {
    if (!currentUser) {
      setPendingAuthAction({ type: 'compare', product });
      setIsAuthModalOpen(true);
      return;
    }
    executeToggleCompare(product);
  };

  const handleRemoveCompareId = async (productId: string) => {
    if (!currentUser) return;
    try {
      const res = await api.removeFromCompare(productId);
      setCompareIds(res.productIds);
      setCompareVersion((v) => v + 1);
      showToast('Removed product from comparison table.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to remove product from comparison.', 'error');
    }
  };

  const handleClearCompare = async () => {
    if (!currentUser) return;
    try {
      const res = await api.clearCompareList();
      setCompareIds(res.productIds);
      setCompareVersion((v) => v + 1);
      showToast('Cleared all products from comparison list.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to clear comparison list.', 'error');
    }
  };

  const handleOpenWishlistFromHeader = () => {
    if (currentUser) {
      handleNavigate('customer-portal', { section: 'wishlist' });
    } else {
      setPendingAuthAction({ type: 'portal', targetSection: 'wishlist' });
      setIsAuthModalOpen(true);
    }
  };

  const handleOpenCompareFromHeader = () => {
    if (currentUser) {
      handleNavigate('customer-portal', { section: 'compare' });
    } else {
      setPendingAuthAction({ type: 'portal', targetSection: 'compare' });
      setIsAuthModalOpen(true);
    }
  };

  // Order & Payment flow
  const handleOrderPlaced = (order: Order) => {
    setActiveOrder(order);
    // Server clears the customer's DB cart on order placement; refresh local state
    api
      .getCustomerCart()
      .then((c) => setHydratedCart(c))
      .catch(() => setHydratedCart(null));
    handleNavigate('payment', { orderId: order.id });
  };

  // Auth operations
  const handleUserAuthenticated = async (user: UserSession) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('kk_user', JSON.stringify(user));
    } catch (e) {
      console.error(e);
    }

    // Load customer's saved cart, wishlist & compare lists from DB first
    await syncCustomerLists();

    // Execute any queued guest Cart/BuyNow/Wishlist/Compare/Portal action right after login
    const queued = pendingAuthAction;
    setPendingAuthAction(null);

    if (queued?.type === 'cart' && queued.product) {
      try {
        const res = await api.addToCart(queued.product.id, queued.quantity || 1);
        setHydratedCart(res.cart);
        handleNavigate('customer-portal', { section: 'cart' });
        showToast(
          `Signed in & added "${queued.product.name}" to My Cart.`,
          'success'
        );
      } catch (err: any) {
        handleNavigate('customer-portal', { section: 'cart' });
        showToast(err.message || 'Signed in, but could not add product to My Cart.', 'error');
      }
    } else if (queued?.type === 'buy_now' && queued.product) {
      try {
        const res = await api.addToCart(queued.product.id, queued.quantity || 1);
        setHydratedCart(res.cart);
        handleNavigate('checkout');
        showToast(`Signed in & added "${queued.product.name}" for checkout.`, 'success');
      } catch (err: any) {
        handleNavigate('customer-portal', { section: 'cart' });
        showToast(err.message || 'Signed in, but could not add product for checkout.', 'error');
      }
    } else if (queued?.type === 'wishlist' && queued.product) {
      try {
        const res = await api.addToWishlist(queued.product.id);
        setWishlistIds(res.productIds);
        setWishlistVersion((v) => v + 1);
        showToast(
          `Signed in & saved "${queued.product.name}" to your Wishlist.`,
          'success',
          'View Wishlist',
          () => handleNavigate('customer-portal', { section: 'wishlist' })
        );
      } catch (err: any) {
        showToast(err.message || 'Signed in, but could not add to Wishlist.', 'error');
      }
    } else if (queued?.type === 'compare' && queued.product) {
      try {
        const res = await api.addToCompare(queued.product.id);
        setCompareIds(res.productIds);
        if (res.maxCompareItems) setMaxCompareLimit(res.maxCompareItems);
        setCompareVersion((v) => v + 1);
        if (!res.success && res.reason === 'limit_reached') {
          showToast(
            res.error || `Comparison limit (${res.maxCompareItems}) reached.`,
            'error',
            'Manage Compare',
            () => handleNavigate('customer-portal', { section: 'compare' })
          );
        } else {
          showToast(
            `Signed in & added "${queued.product.name}" to Compare (${res.count}/${res.maxCompareItems}).`,
            'success',
            'Compare Now',
            () => handleNavigate('customer-portal', { section: 'compare' })
          );
        }
      } catch (err: any) {
        showToast(err.message || 'Signed in, but could not add to Compare.', 'error');
      }
    } else if (queued?.redirectView === 'checkout') {
      handleNavigate('checkout');
      showToast(`Welcome back, ${user.name}! Ready for checkout.`, 'success');
    } else if (queued?.type === 'portal' && queued.targetSection) {
      handleNavigate('customer-portal', { section: queued.targetSection });
      showToast(`Welcome back, ${user.name}!`, 'success');
    } else if (queued?.type === 'review' && queued.product) {
      // Return the customer to the product page and open the review form
      setSelectedProduct(queued.product);
      setIsProductModalOpen(true);
      setReviewFormRequestedProductId(queued.product.id);
      showToast(`Welcome back, ${user.name}! You can now write your review.`, 'success');
    } else {
      showToast(`Welcome back, ${user.name}! Your Cart, Wishlist and Compare lists are synced.`, 'success');
    }
  };

  // Adopt the customer session completed by the Google redirect fallback flow
  // (used when the sign-in popup was blocked by the browser).
  const handleUserAuthenticatedRef = useRef(handleUserAuthenticated);
  handleUserAuthenticatedRef.current = handleUserAuthenticated;
  useEffect(() => {
    const onGoogleRedirectAuth = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.user) {
        void handleUserAuthenticatedRef.current(detail.user as UserSession);
      }
    };
    window.addEventListener('kk-google-redirect-authenticated', onGoogleRedirectAuth);
    return () => window.removeEventListener('kk-google-redirect-authenticated', onGoogleRedirectAuth);
  }, []);

  const handleAdminAuthenticated = (adminUser: UserSession) => {
    setCurrentUser(adminUser);
    try {
      localStorage.setItem('kk_user', JSON.stringify(adminUser));
    } catch (e) {
      console.error(e);
    }
    handleNavigate('admin');
  };

  const handleStaffAuthenticated = (staffUser: UserSession) => {
    setCurrentUser(staffUser);
    try {
      localStorage.setItem('kk_user', JSON.stringify(staffUser));
    } catch (e) {
      console.error(e);
    }
    showToast(`Welcome, ${staffUser.name}. Signed in to Staff Portal.`, 'success');
    handleNavigate('staff-portal');
  };

  const syncCurrentUserFromProfile = useCallback((profile: UnifiedUserProfile) => {
    const profileId = profile.userId || profile.id;
    setCurrentUser((prev) => {
      if (!prev || prev.id !== profileId) return prev;
      const updated: UserSession = {
        ...prev,
        name: profile.loginDisplayName || prev.name,
        fullName: profile.fullName,
        loginDisplayName: profile.loginDisplayName,
        profilePhotoUrl: profile.profilePhotoUrl,
        phone: profile.phone ?? profile.mobile ?? prev.phone,
        department: profile.department ?? prev.department,
        designation: profile.designation ?? prev.designation,
        companyName: profile.companyName ?? prev.companyName,
        gstin: profile.gstin ?? prev.gstin,
        lastLoginAt: profile.lastLoginAt ?? prev.lastLoginAt,
        profileUpdatedAt: profile.profileUpdatedAt ?? profile.updatedAt ?? prev.profileUpdatedAt,
      };
      try {
        localStorage.setItem('kk_user', JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
  }, []);

  // Ensure protected views cannot render without an active authenticated session
  useEffect(() => {
    if (
      (activeView === 'admin' || activeView === 'staff-portal' || activeView === 'my-profile') &&
      (!currentUser || !getAuthToken())
    ) {
      setActiveView('home');
      try {
        window.history.replaceState({ view: 'home' }, '', '/');
      } catch {
        // ignore
      }
    }
  }, [activeView, currentUser]);

  const handleLogout = async () => {
    const res = await api.logout();
    setCurrentUser(null);
    setHydratedCart(null);
    setWishlistIds([]);
    setCompareIds([]);
    setPendingAuthAction(null);
    setActiveOrder(null);
    setPlannerActiveDesign(null);
    setPlannerSeedProduct(null);
    try {
      localStorage.removeItem('kk_user');
      localStorage.removeItem('kk_cart');
    } catch (e) {
      console.error(e);
    }
    try {
      window.history.replaceState({ view: 'home', loggedOut: true }, '', '/');
    } catch {
      // ignore
    }
    setActiveView('home');
    setViewParams({});
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (res?.success && res?.loggedOut) {
      showToast('You have been logged out safely.', 'success');
    } else {
      showToast(res?.error || 'Local session cleared. Please verify connection.', 'info');
    }
  };

  // Public Invoice Verification Page (QR code landing view — no login required)
  if (invoiceVerifyToken) {
    return (
      <Suspense fallback={<PageLoader />}>
      <ThemeProvider settings={settings.digitalHeader}>
      <BrandLogoProvider logoUrl={settings.logoUrl} companyName={settings.companyName}>
        <InvoiceVerificationView
          token={invoiceVerifyToken}
          onGoHome={() => {
            try {
              window.history.pushState({}, '', '/');
            } catch {
              // ignore
            }
            setInvoiceVerifyToken(null);
            setActiveView(
              currentUser && currentUser.role !== 'customer' && currentUser.role !== 'staff'
                ? 'admin'
                : currentUser?.role === 'staff'
                ? 'staff-portal'
                : 'home'
            );
          }}
        />
        <FloatingWhatsAppButton
          config={settings.whatsappChat}
          activeView="verify-invoice"
        />
        <FloatingAIAssistantButton
          whatsappConfig={settings.whatsappChat}
          activeView="verify-invoice"
        />
      </BrandLogoProvider>
      </ThemeProvider>
      </Suspense>
    );
  }

  // Dedicated Self-Only Staff Portal (Strictly isolated from Admin Panel & Customer Portal)
  if (activeView === 'staff-portal' && currentUser && currentUser.role === 'staff') {
    return (
      <Suspense fallback={<PageLoader />}>
      <ThemeProvider settings={settings.digitalHeader}>
      <BrandLogoProvider logoUrl={settings.logoUrl} companyName={settings.companyName}>
        <StaffDashboardView
          currentUser={currentUser}
          onLogout={handleLogout}
          onNavigateWebsite={() => handleNavigate('home')}
          onProfileSynced={syncCurrentUserFromProfile}
        />
      </BrandLogoProvider>
      </ThemeProvider>
      </Suspense>
    );
  }

  // If in admin view, render AdminDashboardView in full width (Strictly non-customer & non-staff)
  if (
    activeView === 'admin' &&
    currentUser &&
    currentUser.role !== 'customer' &&
    currentUser.role !== 'staff'
  ) {
    return (
      <Suspense fallback={<PageLoader />}>
      <ThemeProvider settings={settings.digitalHeader}>
      <BrandLogoProvider logoUrl={settings.logoUrl} companyName={settings.companyName}>
        <AdminDashboardView
          currentUser={currentUser}
          settings={settings}
          categories={categories}
          onLogout={handleLogout}
          onNavigateWebsite={(view) => {
            refreshPublicProducts();
            api.getSettings().then((s) => setSettings(s)).catch(() => {});
            api.getPublishedWebsiteCms().then((c) => setWebsiteCms(c)).catch(() => {});
            api.getPublishedWebsiteBundle().then((b) => setPublishedWebsiteBundle(b)).catch(() => {});
            api
              .getPublicTestimonials()
              .then((t) => {
                setPublicTestimonials(t.testimonials || []);
                setTestimonialsSettings(t.settings || null);
              })
              .catch(() => {});
            handleNavigate(view || 'home');
          }}
          onSettingsUpdated={(newSettings) => setSettings(newSettings)}
          onCmsPublished={(published) => setWebsiteCms(published)}
          onWebsiteBundlePublished={(bundle) => setPublishedWebsiteBundle(bundle)}
          onCompareLimitUpdated={(limit) => setMaxCompareLimit(limit)}
          onProductsUpdated={(updatedPublicProducts) => setProducts(updatedPublicProducts)}
          onCategoriesUpdated={(updatedCategories) => setCategories(updatedCategories)}
          onTestimonialsUpdated={() => {
            api
              .getPublicTestimonials()
              .then((t) => {
                setPublicTestimonials(t.testimonials || []);
                setTestimonialsSettings(t.settings || null);
              })
              .catch(() => {});
          }}
          onWelcomePopupUpdated={() => {
            api
              .getPublicWelcomePopup()
              .then((p) => setWelcomePopupBundle(p))
              .catch(() => {});
          }}
          onChefWelcomePublished={(cfg) => setChefWelcomeConfig(cfg)}
          onOpenInvoiceVerification={(token) => {
            try {
              window.history.pushState({}, '', `/verify-invoice/${encodeURIComponent(token)}`);
            } catch {
              // ignore history error
            }
            setInvoiceVerifyToken(token);
          }}
          onProfileSynced={syncCurrentUserFromProfile}
        />
      </BrandLogoProvider>
      </ThemeProvider>
      </Suspense>
    );
  }

  // Full-viewport Unified 3D Showroom (Explore 3D Equipment + Integrated 3D Kitchen Setup Planner)
  if (activeView === '3d-showcase' || activeView === '3d-planner') {
    return (
      <Suspense fallback={<PageLoader />}>
      <ThemeProvider settings={settings.digitalHeader}>
      <HeadingAnimationProvider settings={publishedWebsiteBundle?.globalSettings?.headingAnimation}>
      <BrandLogoProvider logoUrl={settings.logoUrl} companyName={settings.companyName}>
        <Showroom3DView
          products={products}
          categories={categories}
          settings={settings}
          pageContent={publishedWebsiteBundle?.pages?.['3d-showroom'] || null}
          currentUser={currentUser}
          wishlistIds={wishlistIds}
          compareIds={compareIds}
          initialTab={activeView === '3d-planner' ? 'planner' : 'explore'}
          initialDesign={plannerActiveDesign}
          initialProductToAdd={plannerSeedProduct}
          onAddToCart={(product, qty = 1) => handleAddToCart(product, qty)}
          onToggleWishlist={handleToggleWishlist}
          onToggleCompare={handleToggleCompare}
          onRequireLogin={() => {
            setPendingAuthAction(null);
            setIsAuthModalOpen(true);
          }}
          onOpenCustomerDesigns={() => handleNavigate('customer-portal', { section: 'designs', _navAt: Date.now() })}
          onExit={() => {
            setPlannerActiveDesign(null);
            setPlannerSeedProduct(null);
            handleNavigate('home');
          }}
          onNotify={(message, type = 'info') => showToast(message, type)}
          onLogout={handleLogout}
          onOpenProfile={() => handleNavigate('my-profile')}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => {
            setIsAuthModalOpen(false);
            setPendingAuthAction(null);
          }}
          onAuthenticated={handleUserAuthenticated}
          contextNotice={
            pendingAuthAction
              ? {
                  type: pendingAuthAction.type === 'buy_now' ? 'cart' : pendingAuthAction.type,
                  productName: pendingAuthAction.product?.name,
                }
              : null
          }
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-24 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 p-4 flex items-start gap-3 animate-fade-in"
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            ) : toast.type === 'info' ? (
              <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0 text-xs">
              <p className="font-medium leading-relaxed">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <FloatingWhatsAppButton
          config={settings.whatsappChat}
          activeView={activeView}
        />
        <FloatingAIAssistantButton
          whatsappConfig={settings.whatsappChat}
          activeView={activeView}
          onNavigate={handleNavigate}
          products={products}
          categories={categories}
          currentUser={currentUser}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onViewProduct={handleOpenProductDetails}
          onToggleCompare={handleToggleCompare}
          compareIds={compareIds}
        />
      </BrandLogoProvider>
      </HeadingAnimationProvider>
      </ThemeProvider>
      </Suspense>
    );
  }

  return (
    <Suspense
      fallback={
        activeView === 'home'
          ? null
          : <PageLoader />
      }
    >
    <ThemeProvider settings={settings.digitalHeader}>
    <HeadingAnimationProvider settings={publishedWebsiteBundle?.globalSettings?.headingAnimation}>
    <BrandLogoProvider logoUrl={settings.logoUrl} companyName={settings.companyName}>
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Google Maps Demo Key Quota Defense Sticky Banner */}
      {gmpQuotaBanner && (
        <div
          role="alert"
          className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2 max-w-6xl mx-auto">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Google Maps Demo Key Notice:</strong> {gmpQuotaBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setGmpQuotaBanner(null)}
            aria-label="Dismiss Google Maps notice"
            className="text-amber-700 hover:text-amber-950 p-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Public Navbar */}
      <Navbar
        categories={categories}
        cartItems={cartItems}
        settings={settings}
        globalSettings={publishedWebsiteBundle?.globalSettings || null}
        currentUser={currentUser}
        activeView={activeView}
        wishlistCount={wishlistIds.length}
        compareCount={compareIds.length}
        onNavigate={handleNavigate}
        onOpenAuth={() => {
          setPendingAuthAction(null);
          setIsAuthModalOpen(true);
        }}
        onOpenWishlist={handleOpenWishlistFromHeader}
        onOpenCompare={handleOpenCompareFromHeader}
        onLogout={handleLogout}
        onSearch={(query) => handleNavigate('catalog', { search: query })}
      />

      {/* Optional Global Reusable Promotional Banner */}
      {publishedWebsiteBundle?.globalSettings?.commonBannerEnabled &&
        publishedWebsiteBundle.globalSettings.commonBannerText?.trim() && (
          <div className="bg-[#0F294D] text-white text-xs px-4 py-2.5 border-b border-slate-800">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-3 text-center">
              <span className="font-bold">{publishedWebsiteBundle.globalSettings.commonBannerText}</span>
              {publishedWebsiteBundle.globalSettings.commonBannerCtaText?.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    handleNavigate(
                      (publishedWebsiteBundle.globalSettings.commonBannerCtaLink || 'contact').replace(/^\/+/, '')
                    )
                  }
                  className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer"
                >
                  {publishedWebsiteBundle.globalSettings.commonBannerCtaText}
                </button>
              )}
            </div>
          </div>
        )}

      {/* Main View Router */}
      <main className="flex-1">
        <div key={activeView} className="kk-view-enter">
        {activeView === 'home' && (
          <HomeView
            onReady={handleHomeViewReady}
            categories={categories}
            products={products}
            catalogLoaded={catalogLoaded}
            settings={settings}
            websiteCms={websiteCms}
            pageContent={publishedWebsiteBundle?.pages?.home || null}
            testimonials={publicTestimonials}
            testimonialsSettings={testimonialsSettings}
            trustedBrands={trustedBrands}
            trustedBrandsSettings={trustedBrandsSettings}
            onNavigate={handleNavigate}
            onAddToCart={handleAddToCart}
            onViewProductDetails={handleOpenProductDetails}
            onRequestQuote={(p) => handleRequestQuote(p)}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
          />
        )}

        {activeView === 'catalog' && (
          <CatalogView
            categories={categories}
            products={products}
            pageContent={publishedWebsiteBundle?.pages?.products || null}
            initialCategory={viewParams.category || 'all'}
            initialSearch={viewParams.search || ''}
            onNavigate={handleNavigate}
            onAddToCart={handleAddToCart}
            onViewProductDetails={handleOpenProductDetails}
            onRequestQuote={(p) => handleRequestQuote(p)}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
          />
        )}

        {activeView === 'checkout' && (
          <CheckoutView
            items={cartItems}
            hydratedCart={hydratedCart}
            currentUser={currentUser}
            settings={settings}
            onOrderPlaced={handleOrderPlaced}
            onBackToCart={() => handleNavigate('customer-portal', { section: 'cart' })}
            onRequireLogin={() => {
              setPendingAuthAction({ type: 'portal', redirectView: 'checkout' });
              setIsAuthModalOpen(true);
            }}
          />
        )}

        {activeView === 'payment' && (
          <PaymentView
            order={
              activeOrder || {
                id: 'ord-101',
                orderNumber: 'KK-ORD-2026-001',
                createdAt: new Date().toISOString(),
                customer: {
                  fullName: 'Vikram Rajput',
                  companyName: 'Royal Spice Fine Dine & Banquets',
                  phone: '+91 98790 54321',
                  email: 'vikram.rajput@royalspice.in',
                  street: 'Satellite Road',
                  city: 'Ahmedabad',
                  state: 'Gujarat',
                  pinCode: '380015',
                },
                items: [],
                taxableAmount: 75075,
                cgstAmount: 6756.75,
                sgstAmount: 6756.75,
                igstAmount: 0,
                totalGst: 13513.5,
                shippingCharge: 0,
                grossAmount: 88588.5,
                netPayable: 88589,
                orderStatus: 'Payment Submitted',
                paymentStatus: 'Submitted',
              }
            }
            settings={settings}
            onPaymentSubmitted={(updated) => setActiveOrder(updated)}
            onNavigateHome={() => handleNavigate('home')}
            onNavigateOrders={() => handleNavigate('customer-portal', { section: 'orders' })}
          />
        )}

        {activeView === 'payments' && <PaymentMethodsView />}

        {activeView === 'customer-portal' && (
          <CustomerPortalView
            currentUser={currentUser}
            settings={settings}
            cartItems={cartItems}
            hydratedCart={hydratedCart}
            cartLoading={cartLoading}
            initialSection={viewParams.section || 'dashboard'}
            sectionRequestKey={viewParams._navAt}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            maxCompareItems={maxCompareLimit}
            wishlistVersion={wishlistVersion}
            compareVersion={compareVersion}
            onNavigateHome={() => handleNavigate('home')}
            onNavigateCatalog={() => handleNavigate('catalog', { category: 'all' })}
            onProceedToCheckout={() => handleNavigate('checkout')}
            onUpdateCartQuantity={handleUpdateQuantity}
            onRemoveCartItem={handleRemoveItem}
            onApplyCartCoupon={handleApplyCartCoupon}
            onRemoveCartCoupon={handleRemoveCartCoupon}
            onCleanupCart={handleCleanupCart}
            onClearCart={handleClearCart}
            onAddToCart={handleAddToCart}
            onViewProductDetails={handleOpenProductDetails}
            onRequestQuote={(p) => handleRequestQuote(p)}
            onToggleWishlist={handleToggleWishlist}
            onRemoveWishlistId={handleRemoveWishlistId}
            onToggleCompare={handleToggleCompare}
            onRemoveCompareId={handleRemoveCompareId}
            onClearCompare={handleClearCompare}
            onViewOrderPayment={(order) => {
              setActiveOrder(order);
              handleNavigate('payment');
            }}
            onUserUpdated={(updatedUser) => {
              setCurrentUser(updatedUser);
              localStorage.setItem('kk_user', JSON.stringify(updatedUser));
            }}
            onLoginRequest={() => {
              setPendingAuthAction({ type: 'portal', targetSection: viewParams.section || 'dashboard' });
              setIsAuthModalOpen(true);
            }}
            onLogout={handleLogout}
            onProfileSynced={syncCurrentUserFromProfile}
            onOpenDesignInPlanner={(design) => {
              setPlannerActiveDesign(design);
              setPlannerSeedProduct(null);
              handleNavigate('3d-planner');
            }}
            onNavigatePlanner={() => {
              setPlannerActiveDesign(null);
              handleNavigate('3d-planner');
            }}
          />
        )}

        {activeView === 'my-profile' && currentUser && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
            <MyProfilePanel
              onProfileSynced={syncCurrentUserFromProfile}
              onNotify={(msg, type) => showToast(msg, type === 'error' ? 'error' : 'success')}
              onLogout={handleLogout}
              onBackToDashboard={
                currentUser.role !== 'customer' && currentUser.role !== 'staff'
                  ? () => handleNavigate('admin')
                  : currentUser.role === 'staff'
                  ? () => handleNavigate('staff-portal')
                  : () => handleNavigate('customer-portal')
              }
              onSessionExpired={() => {
                handleLogout();
                setIsAuthModalOpen(true);
              }}
            />
          </div>
        )}

        {activeView === 'projects' && (
          <ProjectsView
            onNavigateCustom={() => handleNavigate('industrial-machinery')}
          />
        )}

        {activeView === 'about' && (
          <AboutView
            settings={settings}
            pageContent={publishedWebsiteBundle?.pages?.about || null}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'industrial-machinery' && (
          <IndustrialMachineryView
            products={products}
            settings={settings}
            pageContent={publishedWebsiteBundle?.pages?.['industrial-machinery'] || null}
            onNavigate={handleNavigate}
            onAddToCart={handleAddToCart}
            onViewProductDetails={handleOpenProductDetails}
            onRequestQuote={(p) => handleRequestQuote(p)}
            onNavigateHome={() => handleNavigate('home')}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
          />
        )}

        {activeView === 'ice-cream-machine' && (
          <IceCreamPlantView
            products={products}
            settings={settings}
            pageContent={publishedWebsiteBundle?.pages?.['ice-cream-machine'] || null}
            onNavigate={handleNavigate}
            onAddToCart={handleAddToCart}
            onViewProductDetails={handleOpenProductDetails}
            onRequestQuote={(p) => handleRequestQuote(p)}
            onNavigateHome={() => handleNavigate('home')}
            onNavigateCatalog={(cat) => handleNavigate('catalog', { category: cat })}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
          />
        )}

        {activeView === 'contact' && (
          <ContactView
            settings={settings}
            pageContent={publishedWebsiteBundle?.pages?.contact || null}
            initialCity={viewParams.city}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'service-areas' && (
          <ServiceAreasView products={products} onNavigate={handleNavigate} />
        )}

        {LEGAL_VIEW_KEYS.includes(activeView) && (
          <LegalPolicyPageView
            pageKey={activeView as any}
            settings={settings}
            onNavigate={handleNavigate}
          />
        )}
        </div>
      </main>

      {/* Public Footer with Discreet Staff Site Login & Admin Login Links */}
      <Footer
        settings={settings}
        categories={categories}
        websiteCms={websiteCms}
        globalSettings={publishedWebsiteBundle?.globalSettings || null}
        hideBankingInfo={activeView === 'payments'}
        onNavigate={handleNavigate}
        onOpenStaffLogin={() => {
          if (currentUser?.role === 'staff') {
            handleNavigate('staff-portal');
          } else {
            setIsStaffLoginOpen(true);
          }
        }}
        onOpenAdminLogin={() => {
          setAdminLoginInitialRole('super_admin');
          setIsAdminLoginOpen(true);
        }}
        onReplayChefWelcome={
          chefWelcomeConfig?.enabled && chefWelcomeConfig?.frequency?.showReplayButton
            ? () => setIsChefWelcomeOpen(true)
            : undefined
        }
      />

      {/* Product Technical Details Modal */}
      <ProductDetailModal
        product={selectedProduct}
        allProducts={products}
        isOpen={isProductModalOpen}
        onClose={() => {
          setIsProductModalOpen(false);
          setReviewFormRequestedProductId(null);
        }}
        onSelectProduct={(rel) => setSelectedProduct(rel)}
        onAddToCart={(p, qty) => handleAddToCart(p, qty)}
        onBuyNow={(p, qty) => handleBuyNow(p, qty)}
        onRequestQuote={(p) => handleRequestQuote(p)}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        isCompared={selectedProduct ? compareIds.includes(selectedProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        settings={settings}
        currentUser={currentUser}
        autoOpenReviewForProductId={reviewFormRequestedProductId}
        onRequestReviewLogin={(p) => {
          setPendingAuthAction({ type: 'review', product: p });
          setIsAuthModalOpen(true);
        }}
      />

      {/* Global Product Enquiry / Commercial Quotation Modal */}
      <CustomFabricationEnquiryModal
        product={enquiryModalProduct}
        settings={settings}
        isOpen={Boolean(enquiryModalProduct)}
        onClose={() => setEnquiryModalProduct(null)}
        defaultContact={
          currentUser
            ? {
                name: currentUser.name,
                email: currentUser.email,
                phone: currentUser.phone,
                companyName: currentUser.companyName,
              }
            : undefined
        }
      />

      {/* Discreet Admin Login Modal */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        initialRole={adminLoginInitialRole}
        onClose={() => setIsAdminLoginOpen(false)}
        onAdminAuthenticated={handleAdminAuthenticated}
      />

      {/* Isolated Staff Site Login Modal */}
      <StaffLoginModal
        isOpen={isStaffLoginOpen}
        onClose={() => setIsStaffLoginOpen(false)}
        onStaffAuthenticated={handleStaffAuthenticated}
      />

      {/* Customer Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setPendingAuthAction(null);
        }}
        onAuthenticated={handleUserAuthenticated}
        contextNotice={
          pendingAuthAction
            ? {
                type: pendingAuthAction.type === 'buy_now' ? 'cart' : pendingAuthAction.type,
                productName: pendingAuthAction.product?.name,
              }
            : null
        }
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 p-4 flex items-start gap-3 animate-fade-in"
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          ) : toast.type === 'info' ? (
            <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-medium leading-relaxed">{toast.message}</p>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction!();
                  setToast(null);
                }}
                className="mt-2 inline-flex items-center px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-[11px] transition-colors cursor-pointer"
              >
                {toast.actionLabel} →
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Global Floating WhatsApp Live Chat Button (Visible on Every Public Page) */}
      <FloatingWhatsAppButton
        config={settings.whatsappChat}
        activeView={activeView}
        activeCategory={viewParams?.category}
      />

      {/* Global KitchKraft AI Shopping Assistant (Automatically Opposite WhatsApp) */}
      <FloatingAIAssistantButton
        whatsappConfig={settings.whatsappChat}
        activeView={activeView}
        activeCategory={viewParams?.category}
        onNavigate={handleNavigate}
        hidden={Boolean(chefWelcomeConfig && isChefWelcomeOpen)}
        products={products}
        categories={categories}
        currentUser={currentUser}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        onViewProduct={handleOpenProductDetails}
        onToggleCompare={handleToggleCompare}
        compareIds={compareIds}
      />

      {/* 3D Cinematic Chef Welcome Introduction Overlay (Configurable in Super Admin) */}
      {chefWelcomeConfig && isChefWelcomeOpen && (
        <CinematicChefWelcomeIntro
          config={chefWelcomeConfig}
          companyLogoUrl={resolveLogoUrl(settings.logoUrl)}
          isOpen={isChefWelcomeOpen}
          onComplete={() => setIsChefWelcomeOpen(false)}
        />
      )}

      {/* Global Premium 3D Cinematic Welcome Popup, Latest Offers & Announcements (Deferred until 3D Chef Intro closes) */}
      {!isChefWelcomeOpen && (
        <WelcomePopupModal
          bundle={welcomePopupBundle}
          activeView={activeView}
          products={products}
          whatsappNumber={settings.whatsappChat?.phoneNumber || '919431892187'}
          onNavigate={(view, categoryId) =>
            handleNavigate(view, categoryId ? { category: categoryId } : {})
          }
          onOpenProduct={(product) => {
            setSelectedProduct(product);
            setIsProductModalOpen(true);
          }}
        />
      )}
    </div>
    </BrandLogoProvider>
    </HeadingAnimationProvider>
    </ThemeProvider>
    </Suspense>
  );
}
