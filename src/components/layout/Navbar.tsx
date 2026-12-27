import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  ShoppingCart,
  User,
  Phone,
  ShieldCheck,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Flame,
  GitCompare,
  Heart,
  Truck,
  Layers,
  Wrench,
  Utensils,
  Snowflake,
  Eye,
  Droplets,
  Cake,
  Archive,
  Wine,
  Coffee,
  IceCream,
  Cpu,
  LayoutDashboard,
  Package,
  FileText,
  Receipt,
  MapPin,
  LogOut,
  Mail,
  Box,
  Compass,
} from 'lucide-react';
import { Logo } from '../brand/Logo';
import { Category, CartItem, Product, UserSession, WebsiteGlobalSettings, WebsiteSettings } from '../../types';
import { toMailtoHref, toTelHref } from '../../utils/companyProfile';
import { getRoleDisplayTitle } from '../../utils/erpRbac';
import { HeaderUserControls } from '../profile/HeaderUserControls';

interface NavbarProps {
  categories: Category[];
  cartItems: CartItem[];
  settings: WebsiteSettings;
  globalSettings?: WebsiteGlobalSettings | null;
  currentUser: UserSession | null;
  activeView: string;
  wishlistCount?: number;
  compareCount?: number;
  onNavigate: (view: string, params?: any) => void;
  onOpenCart?: () => void;
  onOpenAuth: () => void;
  onOpenWishlist?: () => void;
  onOpenCompare?: () => void;
  onLogout: () => void;
  onSearch: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  categories,
  cartItems,
  settings,
  globalSettings,
  currentUser,
  activeView,
  wishlistCount = 0,
  compareCount = 0,
  onNavigate,
  onOpenCart,
  onOpenAuth,
  onOpenWishlist,
  onOpenCompare,
  onLogout,
  onSearch,
}) => {
  const navConfigMap = React.useMemo(() => {
    const map: Record<string, { label: string; visible: boolean }> = {};
    for (const item of globalSettings?.navItems || []) {
      map[item.key] = { label: item.label, visible: item.visible !== false };
    }
    return map;
  }, [globalSettings]);
  const isNavVisible = (key: string) => navConfigMap[key]?.visible !== false;
  const getNavLabel = (key: string, fallback: string) => navConfigMap[key]?.label?.trim() || fallback;
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [mobileProductsOpen, setMobileProductsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Third navigation header: shared transparent-yellow zoom highlight that glides between items
  const navRowRef = useRef<HTMLDivElement | null>(null);
  const navItemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [navHoverKey, setNavHoverKey] = useState<string | null>(null);
  const [navHighlight, setNavHighlight] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const handleNavHoverStart = (key: string) => {
    const row = navRowRef.current;
    const el = navItemRefs.current[key];
    if (!row || !el) return;
    const rowRect = row.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setNavHoverKey(key);
    setNavHighlight({
      left: rect.left - rowRect.left,
      top: rect.top - rowRect.top,
      width: rect.width,
      height: rect.height,
    });
  };

  const handleNavHoverEnd = (key: string) => {
    setNavHoverKey((current) => (current === key ? null : current));
  };

  const handleNavAreaLeave = () => {
    setNavHoverKey(null);
  };

  // Keep the highlight glued to the active item (rapid moves, dropdown open, font load, resize)
  useEffect(() => {
    if (!navHoverKey) return;
    const sync = () => {
      const row = navRowRef.current;
      const el = navItemRefs.current[navHoverKey];
      if (!row || !el) return;
      const rowRect = row.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      setNavHighlight((prev) => {
        const next = {
          left: rect.left - rowRect.left,
          top: rect.top - rowRect.top,
          width: rect.width,
          height: rect.height,
        };
        if (
          prev &&
          Math.abs(prev.left - next.left) < 0.5 &&
          Math.abs(prev.top - next.top) < 0.5 &&
          Math.abs(prev.width - next.width) < 0.5 &&
          Math.abs(prev.height - next.height) < 0.5
        ) {
          return prev;
        }
        return next;
      });
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [navHoverKey]);

  // Reset the hover highlight if the desktop nav unmounts (viewport shrink to mobile)
  useEffect(() => {
    if (!navHoverKey) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (!mq.matches) setNavHoverKey(null);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [navHoverKey]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isStaffUser = Boolean(
    currentUser &&
      (currentUser.role.includes('admin') ||
        currentUser.role === 'sales_manager' ||
        currentUser.role === 'accountant')
  );
  const isSiteStaff = Boolean(currentUser && currentUser.role === 'staff');

  const openCustomerSection = (section: string) => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    if (section === 'wishlist' && onOpenWishlist) {
      onOpenWishlist();
    } else if (section === 'compare' && onOpenCompare) {
      onOpenCompare();
    } else {
      onNavigate('customer-portal', { section });
    }
  };

  const totalCartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onSearch(searchQuery.trim());
      onNavigate('catalog', { search: searchQuery.trim() });
    }
  };

  // 15 requested core categories for the dropdown
  const dropdownCategoryIds = [
    { id: 'food-truck', label: 'FOOD TRUCK', icon: Truck },
    { id: 'train-themes-resto', label: 'TRAIN THEMES RESTO', icon: Compass },
    { id: 'cooking-range', label: 'COOKING RANGE', icon: Flame },
    { id: 'refrigerator-range', label: 'REFRIGERATOR RANGE', icon: Snowflake },
    { id: 'display-range', label: 'DISPLAY RANGE', icon: Eye },
    { id: 'table-trolly-range', label: 'TABLE & TROLLY RANGE', icon: Layers },
    { id: 'washing-range', label: 'WASHING RANGE', icon: Droplets },
    { id: 'dining-range', label: 'DINING RANGE', icon: Utensils },
    { id: 'bakery-range', label: 'BAKERY RANGE', icon: Cake },
    { id: 'storage-range', label: 'STORAGE RANGE', icon: Archive },
    { id: 'bar-range', label: 'BAR RANGE', icon: Wine },
    { id: 'food-serving-range', label: 'FOOD SERVING RANGE', icon: Coffee },
    { id: 'site-work', label: 'SITE WORK', icon: Wrench },
    { id: 'fastfood-chat-counter', label: 'FASTFOOD & CHAT COUNTER', icon: Flame },
    { id: 'miscellaneous', label: 'MISCELLANEOUS', icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs">
      {/* Main Header (compact height; the info strip now lives in the footer) */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
        {/* Brand Logo + Official Company Name */}
        <button
          onClick={() => onNavigate('home')}
          className="kk-brand-lockup flex items-center gap-2 sm:gap-3.5 focus:outline-hidden text-left cursor-pointer min-w-0 flex-1 lg:flex-initial lg:shrink-0"
          aria-label="KitchKraft Industries Pvt. Ltd. Home"
        >
          <span className="kk-logo-3d-stage shrink-0">
            <span className="kk-logo-3d-rotor">
              <Logo size="header" className="kk-header-logo" />
            </span>
          </span>
          <div className="flex flex-col justify-center min-w-0">
            <span className="kk-brand-cinematic-stage min-w-0" aria-hidden="true">
              <span className="kk-brand-cinematic-text kk-brand-cinematic-v1 font-black text-[14px] sm:text-[19px] lg:text-[21px] xl:text-[23px] leading-[1.08] tracking-[0.13em] whitespace-nowrap">
                KITCHKRAFT
              </span>
              <span className="kk-brand-cinematic-text kk-brand-cinematic-v2 font-extrabold text-[9.5px] sm:text-[12px] lg:text-[13px] xl:text-[14.5px] leading-[1.12] tracking-[0.055em] whitespace-normal sm:whitespace-nowrap">
                KITCHKRAFT INDUSTRIES PVT. LTD.
              </span>
            </span>
            <span className="hidden sm:block text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500 mt-0.5">
              {globalSettings?.tagline?.trim() || 'Commercial Kitchen & Industrial Machinery'}
            </span>
          </div>
        </button>

        {/* Compact Global Search Bar (~25% slimmer & cleaner) */}
        <form onSubmit={handleSearchSubmit} className="hidden lg:flex flex-1 max-w-[260px] xl:max-w-[310px] mx-1">
          <div className="relative w-full flex items-stretch rounded-lg shadow-2xs">
            <input
              type="text"
              placeholder="Search equipment, machines..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search equipment and machinery"
              className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] bg-slate-50/90 dark:bg-slate-800/95 border border-slate-300 dark:border-slate-600 border-r-0 rounded-l-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-600/80 focus:bg-white dark:focus:bg-slate-800 transition-all placeholder:text-slate-400 dark:placeholder:text-slate-400"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <button
              type="submit"
              className="kk-3d-btn px-3 py-1.5 text-[11px] font-bold bg-[#1e293b] hover:bg-[#1e3a8a] text-white rounded-r-lg flex items-center justify-center gap-1 shrink-0 cursor-pointer"
            >
              <Search className="w-3 h-3" />
              <span>Search</span>
            </button>
          </div>
        </form>

        {/* Live Hotline with Cinematic Ringing Phone Icon & Animated Mobile Number */}
        <div className="hidden xl:flex items-center gap-2.5 pl-1 text-xs shrink-0">
          <a
            href={toTelHref(settings.phone)}
            aria-label={`Call KitchKraft Industries at ${settings.phone}`}
            title={`Call ${settings.phone}`}
            className="kk-call-badge w-8 h-8 shrink-0 cursor-pointer"
          >
            <span className="kk-call-wave kk-call-wave-1" aria-hidden="true" />
            <span className="kk-call-wave kk-call-wave-2" aria-hidden="true" />
            <span className="kk-call-phone-glyph relative z-10">
              <Phone className="w-4 h-4 text-white" />
            </span>
          </a>
          <div className="leading-tight">
            <div className="text-[9.5px] text-[#07834B] font-extrabold uppercase tracking-wider">
              Hotline &amp; Inquiries
            </div>
            <div className="flex items-center gap-1.5">
              <a
                href={toTelHref(settings.phone)}
                className="kk-call-number-wrap font-mono text-[12px] font-extrabold tracking-tight hover:opacity-90 transition-opacity"
                aria-label={`Call ${settings.phone}`}
              >
                <span className="kk-call-number-anim">{settings.phone}</span>
              </a>
              {settings.altPhone && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">|</span>
                  <a
                    href={toTelHref(settings.altPhone)}
                    className="font-bold text-[#0B2D5C]/80 dark:text-slate-200 hover:text-[#07834B] dark:hover:text-emerald-300 font-mono text-[11px] transition-colors tabular-nums"
                  >
                    {settings.altPhone}
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        {/* User Account / Customer Profile & Shopping Cart */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {/* User Account / Login */}
          {currentUser ? (
            isStaffUser ? (
              <div ref={profileMenuRef} className="relative">
                <HeaderUserControls
                  user={currentUser}
                  variant="light"
                  onProfileClick={() => setProfileMenuOpen((prev) => !prev)}
                  onLogout={onLogout}
                  hasDropdown
                  dropdownOpen={profileMenuOpen}
                >
                  {profileMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Admin Account Menu"
                      className="kk-dropdown-glass absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200/90 py-2 z-50 bg-white shadow-xl"
                    >
                      <div className="px-3.5 py-2 border-b border-slate-100">
                        <div className="text-xs font-bold text-[#0B2D5C] truncate">
                          {currentUser.loginDisplayName || getRoleDisplayTitle(currentUser.role)}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{currentUser.email}</div>
                      </div>
                      <div className="py-1 px-1.5 space-y-0.5 text-xs">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onNavigate('admin');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#0B2D5C] font-semibold cursor-pointer"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#0B2D5C]" />
                          <span>Admin Dashboard</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onNavigate('my-profile');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#0B2D5C] font-semibold cursor-pointer"
                        >
                          <User className="w-4 h-4 text-[#07834B]" />
                          <span>My Profile &amp; Photo</span>
                        </button>
                      </div>
                    </div>
                  )}
                </HeaderUserControls>
              </div>
            ) : isSiteStaff ? (
              <div ref={profileMenuRef} className="relative">
                <HeaderUserControls
                  user={currentUser}
                  variant="light"
                  onProfileClick={() => setProfileMenuOpen((prev) => !prev)}
                  onLogout={onLogout}
                  hasDropdown
                  dropdownOpen={profileMenuOpen}
                >
                  {profileMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Staff Account Menu"
                      className="kk-dropdown-glass absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200/90 py-2 z-50 bg-white shadow-xl"
                    >
                      <div className="px-3.5 py-2 border-b border-slate-100">
                        <div className="text-xs font-bold text-[#0B2D5C] truncate">{currentUser.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {currentUser.employeeCode || currentUser.email}
                        </div>
                      </div>
                      <div className="py-1 px-1.5 space-y-0.5 text-xs">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onNavigate('staff-portal');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#07834B] font-semibold cursor-pointer"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#07834B]" />
                          <span>Staff Portal</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onNavigate('my-profile');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#0B2D5C] font-semibold cursor-pointer"
                        >
                          <User className="w-4 h-4 text-[#0B2D5C]" />
                          <span>My Profile &amp; Photo</span>
                        </button>
                      </div>
                    </div>
                  )}
                </HeaderUserControls>
              </div>
            ) : (
              <div ref={profileMenuRef} className="relative">
                <HeaderUserControls
                  user={currentUser}
                  variant="light"
                  onProfileClick={() => setProfileMenuOpen((prev) => !prev)}
                  onLogout={onLogout}
                  hasDropdown
                  dropdownOpen={profileMenuOpen}
                >
                  {profileMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Customer Profile"
                      className="kk-dropdown-glass absolute right-0 top-full mt-2 w-64 rounded-2xl border border-slate-200/90 py-2 z-50 bg-white shadow-xl"
                    >
                      <div className="px-4 py-2.5 border-b border-slate-100">
                        <div className="text-xs font-bold text-slate-900 truncate">{currentUser.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{currentUser.email}</div>
                        {currentUser.companyName && (
                          <div className="text-[10px] font-semibold text-blue-700 truncate mt-0.5">
                            {currentUser.companyName}
                          </div>
                        )}
                      </div>

                      <div className="py-1.5 px-2 space-y-0.5 text-xs">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onNavigate('my-profile');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[#0B2D5C] hover:bg-slate-50 font-bold transition-colors cursor-pointer"
                        >
                          <User className="w-4 h-4 text-[#07834B]" />
                          <span>My Profile &amp; Photo</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('dashboard')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#1e3a8a] font-medium transition-colors cursor-pointer"
                        >
                          <LayoutDashboard className="w-4 h-4 text-slate-400" />
                          <span>My Dashboard</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('orders')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#1e3a8a] font-medium transition-colors cursor-pointer"
                        >
                          <Package className="w-4 h-4 text-slate-400" />
                          <span>My Orders</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          data-testid="profile-menu-my-cart"
                          onClick={() => openCustomerSection('cart')}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-slate-800 hover:bg-red-50 hover:text-[#D7262E] font-bold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <ShoppingCart className="w-4 h-4 text-[#D7262E]" />
                            <span>My Cart</span>
                          </span>
                          <span
                            className={`text-[10px] font-bold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center ${
                              totalCartCount > 0 ? 'bg-[#D7262E] text-white' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {totalCartCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('wishlist')}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-slate-700 hover:bg-rose-50 hover:text-rose-700 font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Heart
                              className={`w-4 h-4 ${
                                wishlistCount > 0 ? 'fill-rose-500 text-rose-600' : 'text-rose-500'
                              }`}
                            />
                            <span>My Wishlist</span>
                          </span>
                          {wishlistCount > 0 && (
                            <span className="bg-rose-600 text-white text-[10px] font-bold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
                              {wishlistCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('compare')}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-slate-700 hover:bg-blue-50 hover:text-blue-800 font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <GitCompare className="w-4 h-4 text-blue-600" />
                            <span>Compare Products</span>
                          </span>
                          {compareCount > 0 && (
                            <span className="bg-blue-600 text-white text-[10px] font-bold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
                              {compareCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('quotations')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#1e3a8a] font-medium transition-colors cursor-pointer"
                        >
                          <FileText className="w-4 h-4 text-slate-400" />
                          <span>My Quotations</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('invoices')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#1e3a8a] font-medium transition-colors cursor-pointer"
                        >
                          <Receipt className="w-4 h-4 text-slate-400" />
                          <span>My Invoices</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('addresses')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#1e3a8a] font-medium transition-colors cursor-pointer"
                        >
                          <MapPin className="w-4 h-4 text-slate-400" />
                          <span>My Addresses</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('account')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-[#1e3a8a] font-medium transition-colors cursor-pointer"
                        >
                          <User className="w-4 h-4 text-slate-400" />
                          <span>My Account Details</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openCustomerSection('designs')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-700 hover:bg-sky-50 hover:text-sky-700 font-semibold transition-colors cursor-pointer"
                        >
                          <Compass className="w-4 h-4 text-sky-600" />
                          <span>My Saved Designs</span>
                        </button>
                      </div>

                      <div className="pt-1.5 mt-1 border-t border-slate-100 px-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onLogout();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Logout</span>
                        </button>
                      </div>
                    </div>
                  )}
                </HeaderUserControls>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              title="Sign in or register a customer account"
              className="kk-3d-btn inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-bold text-white bg-[#07834B] hover:bg-[#05683B] border border-[#055B34] shadow-sm hover:shadow-md rounded-lg transition-colors duration-200 cursor-pointer"
              aria-label="Sign in or register a customer account"
            >
              <User className="w-4 h-4 text-white" />
              <span className="hidden sm:inline">Sign In / Register</span>
            </button>
          )}

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden kk-3d-icon-btn p-1.5 sm:p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <Menu className="w-5 h-5 sm:w-6 sm:h-6" />}
          </button>
        </div>
      </div>

      {/* Compact Mobile Direct Calling Bar (Visible only on Mobile < md, Zero Overlap with Logo/Sign In) */}
      <div className="md:hidden bg-slate-50/95 border-t border-slate-200/90 px-3 py-1">
        <div className="flex items-center justify-center gap-2 text-xs">
          <a
            href={toTelHref(settings.phone)}
            aria-label={`Call KitchKraft Industries at ${settings.phone}`}
            className="kk-call-badge w-6 h-6 shrink-0 cursor-pointer"
          >
            <span className="kk-call-wave kk-call-wave-1" aria-hidden="true" />
            <span className="kk-call-wave kk-call-wave-2" aria-hidden="true" />
            <span className="kk-call-phone-glyph relative z-10">
              <Phone className="w-3 h-3 text-white" />
            </span>
          </a>
          <a
            href={toTelHref(settings.phone)}
            className="kk-call-number-wrap font-mono text-[12px] font-extrabold tracking-tight"
            aria-label={`Call ${settings.phone}`}
          >
            <span className="kk-call-number-anim">{settings.phone}</span>
          </a>
          {settings.altPhone && (
            <>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <a
                href={toTelHref(settings.altPhone)}
                className="font-mono text-[11px] font-bold text-[#0B2D5C]/80 dark:text-slate-200 hover:text-[#07834B] dark:hover:text-emerald-300 tabular-nums"
              >
                {settings.altPhone}
              </a>
            </>
          )}
        </div>
      </div>

      {/* Brushed Metallic Horizontal Navigation Bar (Silver, Dark Gunmetal & Champagne-Gold Accents) */}
      <nav
        aria-label="Primary Navigation"
        className="kk-metallic-nav-bar kk-nav-cinematic text-[10.5px] xl:text-[11.5px] 2xl:text-[12px] font-bold hidden lg:block overflow-x-visible relative"
        onMouseLeave={handleNavAreaLeave}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-0.5 flex items-center justify-between gap-1 relative z-10">
          <div
            ref={navRowRef}
            className="relative flex items-center gap-0 xl:gap-0.5 flex-nowrap w-full justify-between"
          >
            {/* Shared transparent-yellow highlight box — glides between items */}
            <span
              aria-hidden="true"
              data-testid="nav-yellow-highlight"
              className={`kk-nav-yellow-highlight pointer-events-none absolute left-0 top-0 z-0 ${
                navHoverKey && navHighlight ? 'kk-nav-yellow-highlight-active' : ''
              }`}
              style={
                navHighlight
                  ? {
                      width: `${navHighlight.width}px`,
                      height: `${navHighlight.height}px`,
                      transform: `translate3d(${navHighlight.left}px, ${navHighlight.top}px, 0) scale(${
                        navHoverKey ? '1.06' : '1'
                      })`,
                    }
                  : undefined
              }
            />

            {/* 1. Home */}
            {isNavVisible('home') && (
              <button
                ref={(el) => {
                  navItemRefs.current['home'] = el;
                }}
                data-nav-key="home"
                onMouseEnter={() => handleNavHoverStart('home')}
                onFocus={() => handleNavHoverStart('home')}
                onBlur={() => handleNavHoverEnd('home')}
                onClick={() => onNavigate('home')}
                className={`kk-metallic-nav-item relative z-10 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer ${
                  activeView === 'home' ? 'kk-metallic-nav-active' : ''
                }`}
              >
                {getNavLabel('home', 'Home')}
              </button>
            )}

            {/* 2. About Us */}
            {isNavVisible('about') && (
              <button
                ref={(el) => {
                  navItemRefs.current['about'] = el;
                }}
                data-nav-key="about"
                onMouseEnter={() => handleNavHoverStart('about')}
                onFocus={() => handleNavHoverStart('about')}
                onBlur={() => handleNavHoverEnd('about')}
                onClick={() => onNavigate('about')}
                className={`kk-metallic-nav-item relative z-10 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer ${
                  activeView === 'about' ? 'kk-metallic-nav-active' : ''
                }`}
              >
                {getNavLabel('about', 'About Us')}
              </button>
            )}

            {/* 3. Products Dropdown (15 Core Categories) */}
            {isNavVisible('products') && (
              <div
                className="relative"
                onMouseEnter={() => {
                  setCategoryDropdownOpen(true);
                  handleNavHoverStart('products');
                }}
                onMouseLeave={() => {
                  setCategoryDropdownOpen(false);
                  handleNavHoverEnd('products');
                }}
              >
                <button
                  ref={(el) => {
                    navItemRefs.current['products'] = el;
                  }}
                  data-nav-key="products"
                  onMouseEnter={() => handleNavHoverStart('products')}
                  onFocus={() => handleNavHoverStart('products')}
                  onBlur={() => handleNavHoverEnd('products')}
                  onClick={() => {
                    onNavigate('catalog');
                    setCategoryDropdownOpen(!categoryDropdownOpen);
                  }}
                  className={`kk-metallic-nav-item relative z-10 flex items-center gap-0.5 xl:gap-1 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer ${
                    activeView === 'catalog' || categoryDropdownOpen ? 'kk-metallic-nav-active' : ''
                  }`}
                >
                  <span>{getNavLabel('products', 'Kitchen Equipment')}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      categoryDropdownOpen
                        ? 'rotate-180 text-white'
                        : activeView === 'catalog'
                        ? 'text-white'
                        : 'text-white/85'
                    }`}
                  />
                </button>

                {/* Matching Navy Blue & Emerald Green Mega Dropdown Panel for 15 Categories */}
                {categoryDropdownOpen && (
                  <div className="kk-dropdown-metallic absolute left-0 top-full mt-1 w-[640px] rounded-2xl py-4 px-5 z-50 grid grid-cols-2 gap-x-6 gap-y-1">
                    <div className="col-span-2 pb-2 mb-1 border-b border-white/15 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-white/85 uppercase tracking-wider font-heading">
                        Commercial Kitchen Equipment Lines
                      </span>
                      <button
                        onClick={() => {
                          onNavigate('catalog', { category: 'all' });
                          setCategoryDropdownOpen(false);
                        }}
                        className="text-xs font-bold text-[#34d399] hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>View All Equipment</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {dropdownCategoryIds.map((item) => {
                      const IconComp = item.icon;
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            onNavigate('catalog', { category: item.id });
                            setCategoryDropdownOpen(false);
                          }}
                          className="kk-dropdown-metallic-item group flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-xs text-white font-bold cursor-pointer"
                        >
                          <div className="w-6 h-6 rounded-md bg-white/10 border border-white/15 text-[#34d399] group-hover:bg-[#07834B] group-hover:border-[#34d399]/60 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                            <IconComp className="w-3.5 h-3.5" />
                          </div>
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 4. Ice Cream Machine */}
            {isNavVisible('ice-cream-machine') && (
              <button
                ref={(el) => {
                  navItemRefs.current['ice-cream-machine'] = el;
                }}
                data-nav-key="ice-cream-machine"
                onMouseEnter={() => handleNavHoverStart('ice-cream-machine')}
                onFocus={() => handleNavHoverStart('ice-cream-machine')}
                onBlur={() => handleNavHoverEnd('ice-cream-machine')}
                onClick={() => onNavigate('ice-cream-machine')}
                className={`kk-metallic-nav-item relative z-10 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer flex items-center gap-1 ${
                  activeView === 'ice-cream-machine' ? 'kk-metallic-nav-active' : ''
                }`}
              >
                <IceCream
                  className={`w-3 h-3 xl:w-3.5 xl:h-3.5 shrink-0 ${
                    activeView === 'ice-cream-machine' ? 'text-white' : 'text-[#34d399]'
                  }`}
                />
                <span>{getNavLabel('ice-cream-machine', 'Ice Cream Machine')}</span>
              </button>
            )}

            {/* 5. Industrial Machinery */}
            {isNavVisible('industrial-machinery') && (
              <button
                ref={(el) => {
                  navItemRefs.current['industrial-machinery'] = el;
                }}
                data-nav-key="industrial-machinery"
                onMouseEnter={() => handleNavHoverStart('industrial-machinery')}
                onFocus={() => handleNavHoverStart('industrial-machinery')}
                onBlur={() => handleNavHoverEnd('industrial-machinery')}
                onClick={() => onNavigate('industrial-machinery')}
                className={`kk-metallic-nav-item relative z-10 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer flex items-center gap-1 ${
                  activeView === 'industrial-machinery' ? 'kk-metallic-nav-active' : ''
                }`}
              >
                <Cpu
                  className={`w-3 h-3 xl:w-3.5 xl:h-3.5 shrink-0 ${
                    activeView === 'industrial-machinery' ? 'text-white' : 'text-[#34d399]'
                  }`}
                />
                <span>{getNavLabel('industrial-machinery', 'Industrial Machinery')}</span>
              </button>
            )}

            {/* 6. 3D Showroom */}
            {isNavVisible('3d-showroom') && (
              <button
                ref={(el) => {
                  navItemRefs.current['3d-showroom'] = el;
                }}
                data-nav-key="3d-showroom"
                onMouseEnter={() => handleNavHoverStart('3d-showroom')}
                onFocus={() => handleNavHoverStart('3d-showroom')}
                onBlur={() => handleNavHoverEnd('3d-showroom')}
                onClick={() => onNavigate('3d-showcase')}
                className={`kk-metallic-nav-item relative z-10 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer flex items-center gap-1 ${
                  activeView === '3d-showcase' || activeView === '3d-planner'
                    ? 'kk-metallic-nav-active'
                    : ''
                }`}
              >
                <Box
                  className={`w-3 h-3 xl:w-3.5 xl:h-3.5 shrink-0 ${
                    activeView === '3d-showcase' || activeView === '3d-planner'
                      ? 'text-white'
                      : 'text-[#34d399]'
                  }`}
                />
                <span>{getNavLabel('3d-showroom', '3D Showroom')}</span>
              </button>
            )}

            {/* 7. Contact Us */}
            {isNavVisible('contact') && (
              <button
                ref={(el) => {
                  navItemRefs.current['contact'] = el;
                }}
                data-nav-key="contact"
                onMouseEnter={() => handleNavHoverStart('contact')}
                onFocus={() => handleNavHoverStart('contact')}
                onBlur={() => handleNavHoverEnd('contact')}
                onClick={() => onNavigate('contact')}
                className={`kk-metallic-nav-item relative z-10 px-2 xl:px-2.5 py-1.5 whitespace-nowrap font-bold cursor-pointer ${
                  activeView === 'contact' ? 'kk-metallic-nav-active' : ''
                }`}
              >
                {getNavLabel('contact', 'Contact Us')}
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile Drawer (Matching Dark Navy Blue & Emerald Green Corporate Theme) */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t-2 border-[#07834B] bg-[#0B2D5C] text-white px-4 py-3 space-y-3 shadow-xl max-h-[85vh] overflow-y-auto">
          {/* Mobile Search */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              placeholder="Search equipment, ranges, chillers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs text-slate-900 border border-white/20 rounded-md bg-white placeholder:text-slate-400"
            />
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          </form>

          <div className="flex flex-col space-y-1 text-xs">
            {/* 1. Home */}
            <button
              onClick={() => {
                onNavigate('home');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 flex items-center justify-between transition-colors ${
                activeView === 'home' ? 'bg-[#07834B] text-white' : 'text-white hover:bg-[#07834B]/40'
              }`}
            >
              <span>Home</span>
            </button>

            {/* 2. About Us */}
            <button
              onClick={() => {
                onNavigate('about');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 transition-colors ${
                activeView === 'about' ? 'bg-[#07834B] text-white' : 'text-white hover:bg-[#07834B]/40'
              }`}
            >
              About Us
            </button>

            {/* 3. Products Expandable Accordion */}
            <div className="border-b border-white/10 py-1">
              <button
                onClick={() => setMobileProductsOpen(!mobileProductsOpen)}
                className={`w-full text-left py-1.5 px-2.5 rounded-lg font-bold flex items-center justify-between transition-colors ${
                  activeView === 'catalog' || mobileProductsOpen
                    ? 'bg-[#07834B] text-white'
                    : 'text-white hover:bg-[#07834B]/40'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#34d399]" />
                  <span>Kitchen Equipment Range (15 Categories)</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-white/80 transition-transform ${
                    mobileProductsOpen ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>

              {mobileProductsOpen && (
                <div className="pl-3 pr-1 py-1.5 space-y-1 bg-[#072043] border border-[#07834B]/40 rounded-lg my-1.5">
                  {dropdownCategoryIds.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        onNavigate('catalog', { category: item.id });
                        setMobileMenuOpen(false);
                      }}
                      className="w-full text-left py-1.5 px-2 rounded text-xs text-white hover:bg-[#07834B]/50 font-bold flex items-center justify-between border-b border-white/10 last:border-0 transition-colors"
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="w-3 h-3 text-[#34d399]" />
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      onNavigate('catalog', { category: 'all' });
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left py-2 px-2 text-xs font-bold text-[#34d399] hover:text-white"
                  >
                    View All Equipment →
                  </button>
                </div>
              )}
            </div>

            {/* 4. Ice Cream Machine */}
            <button
              onClick={() => {
                onNavigate('ice-cream-machine');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 flex items-center gap-2 transition-colors ${
                activeView === 'ice-cream-machine'
                  ? 'bg-[#07834B] text-white'
                  : 'text-white hover:bg-[#07834B]/40'
              }`}
            >
              <IceCream className="w-4 h-4 text-[#34d399]" />
              <span>Ice Cream Machine</span>
            </button>

            {/* 5. Industrial Machinery */}
            <button
              onClick={() => {
                onNavigate('industrial-machinery');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 flex items-center gap-2 transition-colors ${
                activeView === 'industrial-machinery'
                  ? 'bg-[#07834B] text-white'
                  : 'text-white hover:bg-[#07834B]/40'
              }`}
            >
              <Cpu className="w-4 h-4 text-[#34d399]" />
              <span>Industrial Machinery</span>
            </button>

            {/* 7. 3D Showroom */}
            <button
              onClick={() => {
                onNavigate('3d-showcase');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 flex items-center gap-2 transition-colors ${
                activeView === '3d-showcase' || activeView === '3d-planner'
                  ? 'bg-[#07834B] text-white'
                  : 'text-white hover:bg-[#07834B]/40'
              }`}
            >
              <Box className="w-4 h-4 text-[#34d399]" />
              <span>3D Showroom</span>
            </button>

            {/* 8. Contact Us */}
            <button
              onClick={() => {
                onNavigate('contact');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 transition-colors ${
                activeView === 'contact' ? 'bg-[#07834B] text-white' : 'text-white hover:bg-[#07834B]/40'
              }`}
            >
              Contact Us
            </button>

            {/* Completed Projects */}
            <button
              onClick={() => {
                onNavigate('projects');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 px-2.5 rounded-lg font-bold border-b border-white/10 transition-colors ${
                activeView === 'projects' ? 'bg-[#07834B] text-white' : 'text-white/90 hover:bg-[#07834B]/40'
              }`}
            >
              Completed Projects
            </button>

            {/* Customer Profile (Wishlist & Compare appear ONLY inside Customer Profile after login) */}
            {currentUser && !isStaffUser ? (
              <div className="py-2 border-b border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => openCustomerSection('dashboard')}
                  className="w-full text-left py-1.5 px-2 font-bold text-white flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[#34d399]" />
                    <span>Customer Profile ({currentUser.name})</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-white/70" />
                </button>
                <div className="grid grid-cols-3 gap-2 pl-1">
                  <button
                    type="button"
                    onClick={() => openCustomerSection('cart')}
                    className="flex items-center justify-center gap-1 py-2 px-2 bg-white/10 text-white border border-white/20 rounded-lg font-bold text-xs"
                  >
                    <ShoppingCart className="w-3.5 h-3.5 text-[#34d399]" />
                    <span>Cart ({totalCartCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCustomerSection('wishlist')}
                    className="flex items-center justify-center gap-1 py-2 px-2 bg-white/10 text-white border border-white/20 rounded-lg font-bold text-xs"
                  >
                    <Heart className={`w-3.5 h-3.5 text-rose-400 ${wishlistCount > 0 ? 'fill-rose-400' : ''}`} />
                    <span>Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCustomerSection('compare')}
                    className="flex items-center justify-center gap-1 py-2 px-2 bg-white/10 text-white border border-white/20 rounded-lg font-bold text-xs"
                  >
                    <GitCompare className="w-3.5 h-3.5 text-[#34d399]" />
                    <span>Compare{compareCount > 0 ? ` (${compareCount})` : ''}</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (currentUser && isStaffUser) {
                    onNavigate('admin');
                  } else {
                    onOpenAuth();
                  }
                  setMobileMenuOpen(false);
                }}
                className="mt-1 text-left py-2.5 px-3 font-bold text-white bg-[#07834B] hover:bg-[#05683B] border border-[#055B34] rounded-lg shadow-sm flex items-center gap-2 transition-colors"
              >
                <User className="w-4 h-4 text-white" />
                <span>
                  {currentUser
                    ? `Admin Dashboard (${getRoleDisplayTitle(currentUser.role)})`
                    : 'Sign In / Register'}
                </span>
              </button>
            )}
          </div>

          {/* Hotline & Official Email info */}
          <div className="pt-2 border-t border-white/15 text-white/85 text-[11px] space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Phone className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
              <a href={toTelHref(settings.phone)} className="font-mono font-bold text-white hover:text-[#34d399]">
                {settings.phone}
              </a>
              {settings.altPhone && (
                <>
                  <span className="text-white/40">/</span>
                  <a href={toTelHref(settings.altPhone)} className="font-mono font-bold text-white hover:text-[#34d399]">
                    {settings.altPhone}
                  </a>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
              <a href={toMailtoHref(settings.email)} className="font-semibold text-white hover:text-[#34d399] hover:underline">
                {settings.email}
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
