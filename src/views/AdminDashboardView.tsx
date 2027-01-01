import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  LayoutDashboard,
  Boxes,
  Users,
  FileSpreadsheet,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Truck,
  CreditCard,
  BarChart3,
  Globe,
  Bell,
  ShieldCheck,
  ShieldAlert,
  Award,
  Settings,
  History,
  Search,
  Plus,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Edit,
  Printer,
  TrendingUp,
  RefreshCw,
  LogOut,
  Sliders,
  Save,
  Cpu,
  IceCream,
  Heart,
  Upload,
  RotateCcw,
  MapPin,
  Phone,
  Wrench,
  Box,
  ExternalLink,
  Copy,
  Ban,
  BookOpen,
  PackageCheck,
  Menu,
  X,
  Briefcase,
  Calculator,
  ArrowRight,
  IndianRupee,
  FileCheck2,
  Palette,
  ClipboardCheck,
  Archive,
  FolderTree,
  Image as ImageIcon,
  Layers,
  MessageCircle,
  MessageSquare,
  CalendarRange,
  Wallet,
  CalendarDays,
  FileBarChart2,
  Sparkles,
  Timer,
  CalendarCheck2,
  Landmark,
  Film,
  Trash2,
  Moon,
  Sun,
  ChevronDown,
  ChevronRight,
  UserCheck,
  User,
} from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { useTheme } from '../contexts/ThemeContext';
import './AdminDashboardView.css';
import {
  Product,
  Category,
  Order,
  Quotation,
  Invoice,
  CRMLead,
  Supplier,
  PurchaseOrder,
  WebsiteSettings,
  WebsiteCmsSectionContent,
  AuditLog,
  UserSession,
  EWayBillRecord,
  EWayBillConfigStatus,
  PaymentLedgerEntry,
  DeliveryChallan,
  DocumentStudioConfig,
  StockMovementRecord,
  PublishedWebsiteBundle,
  UnifiedUserProfile,
  ChefWelcomeConfig,
} from '../types';
import { api } from '../utils/api';
import {
  canEmployeeAccessModule,
  getRoleDisplayTitle,
  hasEmployeePermission,
} from '../utils/erpRbac';
import { formatINRCurrency, resolveInvoiceDepositFields } from '../utils/invoiceDeposit';
import { GSTInvoiceModal } from '../components/admin/GSTInvoiceModal';
import { QuotationPrintModal } from '../components/admin/QuotationPrintModal';
import { AboutUsManagement } from '../components/admin/AboutUsManagement';
import { IndustrialMachineryAdmin } from '../components/admin/IndustrialMachineryAdmin';
import { IceCreamMachineryAdmin } from '../components/admin/IceCreamMachineryAdmin';
import { WishlistCompareAdmin } from '../components/admin/WishlistCompareAdmin';
import { CustomerCartAdmin } from '../components/admin/CustomerCartAdmin';
import { Showroom3DAdmin } from '../components/admin/Showroom3DAdmin';
import { CinematicVideoManagementSuite } from '../components/admin/cinematic/CinematicVideoManagementSuite';
import { InvoiceBuilderModal } from '../components/admin/InvoiceBuilderModal';
import { QuotationBuilderModal } from '../components/admin/QuotationBuilderModal';
import { DeliveryChallanModal } from '../components/admin/DeliveryChallanModal';
import { DocumentStudioAdmin } from '../components/admin/DocumentStudioAdmin';
import { EWayBillAdmin } from '../components/admin/EWayBillAdmin';
import { WebsiteCmsAdmin } from '../components/admin/WebsiteCmsAdmin';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { StaffRolesAdmin } from '../components/admin/StaffRolesAdmin';
import { SalesManagerSuite } from '../components/admin/SalesManagerSuite';
import { AccountingErpSuite } from '../components/admin/AccountingErpSuite';
import { OrderManagementPanel } from '../components/admin/OrderManagementPanel';
import { ProductManagementSuite, ProductSuiteSection } from '../components/admin/ProductManagementSuite';
import {
  WebsiteManagementSuite,
  WebsiteSuiteSection,
  GlobalDesignSubTab,
} from '../components/admin/WebsiteManagementSuite';
import { AdminModuleBreadcrumb } from '../components/admin/DashboardFunctionBoxes';
import { WhatsAppSettingsAdmin } from '../components/admin/WhatsAppSettingsAdmin';
import { ClientTestimonialsAdmin } from '../components/admin/ClientTestimonialsAdmin';
import { TrustedBrandsAdmin } from '../components/admin/TrustedBrandsAdmin';
import { ProductReviewsAdmin } from '../components/admin/ProductReviewsAdmin';
import {
  AdministrationSuite,
  AdministrationSectionKey,
} from '../components/admin/administration/AdministrationSuite';
import { UserAvatar } from '../components/profile/UserAvatar';
import { MyProfilePanel } from '../components/profile/MyProfilePanel';
import { MediaLibrarySuite } from '../components/admin/media/MediaLibrarySuite';
import { WelcomePopupAdminSuite } from '../components/admin/welcome/WelcomePopupAdminSuite';
import { CinematicChefWelcomeAdminPanel } from '../components/admin/welcome/CinematicChefWelcomeAdminPanel';
import {
  PaymentManagementSuite,
  PaymentSectionKey,
} from '../components/admin/payments/PaymentManagementSuite';
import { ComplaintsSuite } from '../components/admin/ComplaintsSuite';
import { CustomerMasterAdmin } from '../components/admin/CustomerMasterAdmin';
import {
  RecordFilterBar,
  RecordPaginationBar,
} from '../components/admin/records/RecordFilterBar';
import { RecordHistoryDrawer } from '../components/admin/records/RecordHistoryDrawer';
import {
  RecordActionConfirmModal,
  type ConfirmRecordActionType,
} from '../components/admin/records/RecordActionConfirmModal';
import {
  filterSortPaginateRecords,
  type RecordEntityType,
} from '../utils/recordManagement';
import { isProductPubliclyVisible } from '../utils/productCatalog';
import { useOrderRealtime } from '../hooks/useOrderRealtime';
import { upsertOrderInList } from '../utils/orderStatus';
import {
  computeInvoiceDeliverySummary,
  getDefaultBankAccounts,
  getDefaultDocumentNumbering,
  getDefaultDocumentTemplates,
  getDefaultTermsTemplates,
} from '../utils/documentEngine';
import {
  OFFICIAL_COMPANY_PROFILE,
  OFFICIAL_LOGO_URL,
  resolveLogoUrl,
} from '../utils/companyProfile';

interface AdminDashboardViewProps {
  currentUser: UserSession;
  settings: WebsiteSettings;
  categories: Category[];
  onLogout: () => void;
  onNavigateWebsite: (view?: string) => void;
  onSettingsUpdated: (newSettings: WebsiteSettings) => void;
  onCmsPublished?: (cms: WebsiteCmsSectionContent) => void;
  onWebsiteBundlePublished?: (bundle: PublishedWebsiteBundle) => void;
  onCompareLimitUpdated?: (maxCompareItems: number) => void;
  onProductsUpdated?: (products: Product[]) => void;
  onCategoriesUpdated?: (categories: Category[]) => void;
  onTestimonialsUpdated?: () => void;
  onWelcomePopupUpdated?: () => void;
  onChefWelcomePublished?: (config: ChefWelcomeConfig) => void;
  onOpenInvoiceVerification?: (token: string) => void;
  onProfileSynced?: (profile: UnifiedUserProfile) => void;
}

type AdminModule =
  | 'dashboard'
  | 'my-profile'
  | 'crm'
  | 'quotations'
  | 'orders'
  | 'invoices'
  | 'challans'
  | 'document-studio'
  | 'payments'
  | 'pay-dashboard'
  | 'pay-bank-settings'
  | 'pay-razorpay-settings'
  | 'pay-transactions'
  | 'pay-refunds'
  | 'pay-refund-tasks'
  | 'complaints'
  | 'complaint-settings'
  | 'erp'
  | 'purchases'
  | 'inventory'
  | 'reports'
  | 'eway-bill'
  | 'products'
  | 'products-catalog'
  | 'products-categories'
  | 'products-media'
  | 'products-3d-models'
  | 'products-history'
  | 'products-archived'
  | 'machinery'
  | 'ice-cream-machinery'
  | 'showroom-3d'
  | 'customers'
  | 'customer-carts'
  | 'wishlist-compare'
  | 'website'
  | 'about'
  | 'web-home'
  | 'web-about'
  | 'web-products'
  | 'web-ice-cream'
  | 'web-industrial'
  | 'web-showroom'
  | 'web-contact'
  | 'web-global'
  | 'web-footer'
  | 'web-media-library'
  | 'web-cinematic-videos'
  | 'web-chef-welcome'
  | 'web-welcome-popup'
  | 'web-history'
  | 'whatsapp-chat'
  | 'testimonials'
  | 'trusted-brands'
  | 'product-reviews'
  | 'adm-staff-register'
  | 'adm-daily-attendance'
  | 'adm-monthly-attendance'
  | 'adm-shift-settings'
  | 'adm-ot-dashboard'
  | 'adm-od-dashboard'
  | 'adm-salary-register'
  | 'adm-site-login'
  | 'adm-leave-holiday'
  | 'adm-staff-reports'
  | 'adm-user-profiles'
  | 'adm-settings'
  | 'staff'
  | 'settings'
  | 'audit';

interface SidebarItem {
  id: AdminModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  badge?: number;
  count?: number;
}

const EWAYBILL_PORTAL_URL = 'https://ewaybillgst.gov.in/';

const SIDEBAR_GROUP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Overview: LayoutDashboard,
  'Sales & Customers': Briefcase,
  'Billing & Accounting': Receipt,
  'Product & Inventory Management': Boxes,
  'Website Management': Globe,
  'PAYMENT MANAGEMENT': IndianRupee,
  ADMINISTRATION: Users,
  'System Governance': ShieldCheck,
};

function formatSidebarGroupLabel(groupName: string): string {
  if (groupName === 'PAYMENT MANAGEMENT') return 'Payment Management';
  if (groupName === 'ADMINISTRATION') return 'Administration';
  return groupName;
}

function formatDashboardValue(value: unknown, currency = false): string {
  const numberValue =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numberValue)) return '—';
  const formatted = numberValue.toLocaleString('en-IN');
  return currency ? `₹${formatted}` : formatted;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  settings,
  categories,
  onLogout,
  onNavigateWebsite,
  onSettingsUpdated,
  onCmsPublished,
  onWebsiteBundlePublished,
  onCompareLimitUpdated,
  onProductsUpdated,
  onCategoriesUpdated,
  onTestimonialsUpdated,
  onWelcomePopupUpdated,
  onChefWelcomePublished,
  onOpenInvoiceVerification,
  onProfileSynced,
}) => {
  const activeModuleStorageKey = `kk_admin_active_module_${currentUser.id}`;
  const [activeModule, setActiveModule] = useState<AdminModule>(() => {
    try {
      const saved = sessionStorage.getItem(activeModuleStorageKey) as AdminModule | null;
      if (saved && canEmployeeAccessModule(currentUser, saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'dashboard';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedSidebarGroups, setExpandedSidebarGroups] = useState<Record<string, boolean>>({});
  const mainContentRef = useRef<HTMLElement | null>(null);
  const { isDark, canUserToggle, toggleTheme } = useTheme();

  useEffect(() => {
    try {
      sessionStorage.setItem(activeModuleStorageKey, activeModule);
    } catch {
      // ignore storage errors
    }
  }, [activeModule, activeModuleStorageKey]);

  // Core data states (loaded strictly according to role permissions)
  const [products, setProducts] = useState<Product[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementRecord[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [crmLeads, setCRMLeads] = useState<CRMLead[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [financialSummary, setFinancialSummary] = useState<any>(null);
  const [ewayBillRecords, setEwayBillRecords] = useState<EWayBillRecord[]>([]);
  const [ewayBillConfig, setEwayBillConfig] = useState<EWayBillConfigStatus | null>(null);
  const [challans, setChallans] = useState<DeliveryChallan[]>([]);
  const [studioConfig, setStudioConfig] = useState<DocumentStudioConfig | null>(null);
  const [loading, setLoading] = useState(true);
  // Incremented whenever a payment/invoice realtime event arrives so embedded
  // payment panels re-fetch their ledgers without a manual page reload.
  const paymentSyncTickRef = useRef(0);
  const [, forcePaymentSyncRender] = useState(0);
  const bumpPaymentSyncTick = () => {
    paymentSyncTickRef.current += 1;
    forcePaymentSyncRender((n) => n + 1);
  };

  // Global search & notifications
  const [globalSearch, setGlobalSearch] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<string>('ALL');
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState<string>('');
  const [invoiceDateFrom, setInvoiceDateFrom] = useState<string>('');
  const [invoiceDateTo, setInvoiceDateTo] = useState<string>('');
  const [invoiceSortBy, setInvoiceSortBy] = useState<string>('date');
  const [invoiceSortDir, setInvoiceSortDir] = useState<'asc' | 'desc'>('desc');
  const [invoicePage, setInvoicePage] = useState<number>(1);

  const [quotationStatusFilter, setQuotationStatusFilter] = useState<string>('ALL');
  const [quotationSearchQuery, setQuotationSearchQuery] = useState<string>('');
  const [quotationArchivedMode, setQuotationArchivedMode] = useState<'active' | 'archived' | 'all'>('active');
  const [quotationDateFrom, setQuotationDateFrom] = useState<string>('');
  const [quotationDateTo, setQuotationDateTo] = useState<string>('');
  const [quotationSortBy, setQuotationSortBy] = useState<string>('date');
  const [quotationSortDir, setQuotationSortDir] = useState<'asc' | 'desc'>('desc');
  const [quotationPage, setQuotationPage] = useState<number>(1);

  const [challanStatusFilter, setChallanStatusFilter] = useState<string>('ALL');
  const [challanSearchQuery, setChallanSearchQuery] = useState<string>('');
  const [challanArchivedMode, setChallanArchivedMode] = useState<'active' | 'archived' | 'all'>('active');
  const [challanDateFrom, setChallanDateFrom] = useState<string>('');
  const [challanDateTo, setChallanDateTo] = useState<string>('');
  const [challanSortBy, setChallanSortBy] = useState<string>('date');
  const [challanSortDir, setChallanSortDir] = useState<'asc' | 'desc'>('desc');
  const [challanPage, setChallanPage] = useState<number>(1);

  const [recordHistoryTarget, setRecordHistoryTarget] = useState<{
    entityType: RecordEntityType;
    entityId: string;
    recordLabel: string;
  } | null>(null);
  const [recordConfirmTarget, setRecordConfirmTarget] = useState<{
    entityType: RecordEntityType;
    entityId: string;
    recordLabel: string;
    preferredMode?: 'auto' | ConfirmRecordActionType;
  } | null>(null);

  // Inline banner feedback (no window.alert)
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Modals & workflows
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceBuilderOpen, setInvoiceBuilderOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [isQuotationModalOpen, setIsQuotationModalOpen] = useState(false);
  const [quotationBuilderOpen, setQuotationBuilderOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [prefillLeadForQuote, setPrefillLeadForQuote] = useState<CRMLead | null>(null);

  const [challanModalState, setChallanModalState] = useState<{
    isOpen: boolean;
    sourceInvoice?: Invoice | null;
    initialChallan?: DeliveryChallan | null;
    initialMode?: 'form' | 'preview';
  }>({ isOpen: false });

  const [preselectedEwbInvoiceId, setPreselectedEwbInvoiceId] = useState<string | null>(null);

  // Payment Verification Modal
  const [verifyModalOrder, setVerifyModalOrder] = useState<Order | null>(null);
  const [adminVerifyNotes, setAdminVerifyNotes] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Dispatch Modal (replaces window.prompt)
  const [dispatchModalOrder, setDispatchModalOrder] = useState<Order | null>(null);
  const [dispatchCourier, setDispatchCourier] = useState('V-Trans Logistics');
  const [dispatchTracking, setDispatchTracking] = useState('');
  const [isDispatching, setIsDispatching] = useState(false);

  // Convert Quotation Confirm Modal (replaces window.confirm)
  const [convertModalQuote, setConvertModalQuote] = useState<{
    quote: Quotation;
    target: 'order' | 'invoice';
  } | null>(null);
  const [isConverting, setIsConverting] = useState(false);

  // Invoice Cancel Reason Modal
  const [cancelInvoiceTarget, setCancelInvoiceTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancellingInvoice, setIsCancellingInvoice] = useState(false);

  // Record Invoice Payment Modal
  const [recordPayInvoice, setRecordPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [payMode, setPayMode] = useState<PaymentLedgerEntry['paymentMode']>('NEFT');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [isRecordingPay, setIsRecordingPay] = useState(false);
  const [invoicePaymentHistory, setInvoicePaymentHistory] = useState<PaymentLedgerEntry[]>([]);
  const [loadingInvoicePayments, setLoadingInvoicePayments] = useState(false);

  // Settings form state
  const [settingsErrorMsg, setSettingsErrorMsg] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [editableSettings, setEditableSettings] = useState<WebsiteSettings>({ ...settings });

  useEffect(() => {
    setEditableSettings({ ...settings });
  }, [settings]);

  const isSuperAdmin = currentUser.role === 'super_admin' || currentUser.role === 'admin';
  const isSalesManager = currentUser.role === 'sales_manager';
  const isAccountant = currentUser.role === 'accountant';

  const can = useCallback(
    (perm: Parameters<typeof hasEmployeePermission>[1]) =>
      hasEmployeePermission(currentUser, perm),
    [currentUser]
  );

  const canAccess = useCallback(
    (mod: AdminModule) => canEmployeeAccessModule(currentUser, mod),
    [currentUser]
  );

  const showBanner = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'success') => {
      setActionBanner({ type, text });
    },
    []
  );

  useEffect(() => {
    if (!actionBanner) return;
    const t = setTimeout(() => setActionBanner(null), 5000);
    return () => clearTimeout(t);
  }, [actionBanner]);

  const isSettingsDirty = useMemo(
    () => activeModule === 'settings' && JSON.stringify(editableSettings) !== JSON.stringify(settings),
    [activeModule, editableSettings, settings]
  );

  const persistSettings = useCallback(async (): Promise<boolean> => {
    setSettingsErrorMsg('');
    setIsSavingSettings(true);
    try {
      const updated = await api.updateSettings(editableSettings, currentUser.name);
      onSettingsUpdated(updated);
      showBanner('Saved Successfully — Company profile, logo, addresses, contact details & banking settings saved.');
      return true;
    } catch (err: any) {
      setSettingsErrorMsg(err.message || 'Failed to save company settings.');
      return false;
    } finally {
      setIsSavingSettings(false);
    }
  }, [editableSettings, currentUser.name, onSettingsUpdated, showBanner]);

  const settingsUnsaved = useUnsavedChanges(isSettingsDirty, persistSettings);

  // Guard activeModule if role/permissions change or Settings has unsaved edits
  const navigateModule = useCallback(
    (mod: AdminModule) => {
      if (!canAccess(mod)) {
        showBanner('Access restricted: Your role does not have permission for that module.', 'error');
        return;
      }
      if (mod === activeModule) {
        setMobileMenuOpen(false);
        return;
      }
      settingsUnsaved.requestLeave(() => {
        setActiveModule(mod);
        setMobileMenuOpen(false);
        if (mainContentRef.current) mainContentRef.current.scrollTop = 0;
        window.scrollTo({ top: 0 });
      });
    },
    [activeModule, canAccess, settingsUnsaved, showBanner]
  );

  const onProductsUpdatedRef = useRef(onProductsUpdated);
  useEffect(() => {
    onProductsUpdatedRef.current = onProductsUpdated;
  }, [onProductsUpdated]);

  const onCategoriesUpdatedRef = useRef(onCategoriesUpdated);
  useEffect(() => {
    onCategoriesUpdatedRef.current = onCategoriesUpdated;
  }, [onCategoriesUpdated]);

  // Permission-aware data loader (zero 403 console noise, stable deps)
  const refreshAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        prods,
        latestCats,
        movements,
        ords,
        qts,
        invs,
        leads,
        sups,
        pos,
        logs,
        mets,
        finSum,
        ewbRecs,
        ewbCfg,
        dcList,
        docStudioCfg,
      ] = await Promise.all([
        can('products.view') || can('products.manage')
          ? api
              .getAdminProducts()
              .catch(() => api.getProducts({ includeUnpublished: true }).catch(() => []))
          : Promise.resolve([]),
        api.getCategories().catch(() => null),
        can('inventory.manage') || can('products.view')
          ? api.getStockMovements().catch(() => [])
          : Promise.resolve([]),
        can('orders.view') || can('orders.manage') || can('payments.verify')
          ? api.getOrders().catch(() => [])
          : Promise.resolve([]),
        can('quotations.manage') || can('quotations.approve')
          ? api.getQuotations().catch(() => [])
          : Promise.resolve([]),
        can('invoices.manage') || can('reports.financial') || can('ewaybill.manage')
          ? api.getInvoices().catch(() => [])
          : Promise.resolve([]),
        can('crm.manage') ? api.getCRMLeads().catch(() => []) : Promise.resolve([]),
        can('suppliers.manage') ? api.getSuppliers().catch(() => []) : Promise.resolve([]),
        can('purchases.manage') ? api.getPurchaseOrders().catch(() => []) : Promise.resolve([]),
        can('audit.view') ? api.getAuditLogs().catch(() => []) : Promise.resolve([]),
        api.getMetrics().catch(() => null),
        can('reports.financial') ? api.getFinancialSummary().catch(() => null) : Promise.resolve(null),
        can('ewaybill.manage') ? api.getEWayBills().catch(() => []) : Promise.resolve([]),
        can('ewaybill.manage') ? api.getEWayBillConfigStatus().catch(() => null) : Promise.resolve(null),
        can('invoices.manage') || can('reports.financial') || can('orders.manage')
          ? api.getDeliveryChallans().catch(() => [])
          : Promise.resolve([]),
        api.getDocumentStudioConfig().catch(() => null),
      ]);

      setProducts(prods);
      if (prods.length > 0) {
        onProductsUpdatedRef.current?.(prods.filter((p) => isProductPubliclyVisible(p)));
      }
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        onCategoriesUpdatedRef.current?.(latestCats);
      }
      setStockMovements(movements);
      setOrders(ords);
      setQuotations(qts);
      setInvoices(invs);
      setCRMLeads(leads);
      setSuppliers(sups);
      setPurchaseOrders(pos);
      setAuditLogs(logs);
      setMetrics(mets);
      setFinancialSummary(finSum);
      setEwayBillRecords(ewbRecs);
      setEwayBillConfig(ewbCfg);
      setChallans(dcList);
      if (docStudioCfg) setStudioConfig(docStudioCfg);
    } catch (err) {
      console.error('Error refreshing admin workspace:', err);
    } finally {
      setLoading(false);
    }
  }, [can]);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  // Real-time WebSocket subscription for live order status, staff, product, stock & catalogue updates
  useOrderRealtime({
    enabled:
      can('orders.view') ||
      can('orders.manage') ||
      can('payments.verify') ||
      can('products.view') ||
      can('products.manage') ||
      can('inventory.manage') ||
      can('admin_staff.view') ||
      can('complaints.view') ||
      can('refunds.execute'),
    onEvent: (event) => {
      if (event.order) {
        setOrders((prev) => upsertOrderInList(prev, event.order!));
      }
      if (event.invoice) {
        const inv = event.invoice;
        setInvoices((prev) => {
          const idx = prev.findIndex((i) => i.id === inv.id);
          if (idx === -1) return [inv, ...prev];
          const next = [...prev];
          next[idx] = inv;
          return next;
        });
      }
      // Staff / administration changes: refresh the staff-dependent views.
      if (event.type === 'staff:updated' || event.type === 'administration:updated') {
        // AdministrationSuite listens to a global window event to re-fetch its own data.
        try {
          window.dispatchEvent(new CustomEvent('kk-admin-administration-refresh', { detail: event }));
        } catch {
          // ignore
        }
      }
      // Product / stock / catalogue changes: refresh products, stock movements and metrics.
      if (
        event.type === 'product:updated' ||
        event.type === 'stock:updated' ||
        event.type === 'catalogue:updated'
      ) {
        if (can('products.view') || can('products.manage')) {
          api
            .getAdminProducts()
            .then((fresh) => {
              setProducts(fresh);
              onProductsUpdatedRef.current?.(fresh.filter((p) => isProductPubliclyVisible(p)));
            })
            .catch(() => {});
        }
        if (can('inventory.manage') || can('products.view')) {
          api.getStockMovements().then(setStockMovements).catch(() => {});
        }
        api.getMetrics().then((m) => m && setMetrics(m)).catch(() => {});
      }
      // A verified/rejected payment affects invoices, receipts, ledger metrics and
      // the payment dashboard - refresh those caches so nothing stays stale.
      if (
        event.type === 'payment:verified' ||
        event.type === 'payment:rejected' ||
        event.type === 'payment:submitted' ||
        event.type === 'invoice:updated' ||
        event.type === 'complaint:updated' ||
        event.type === 'complaint:notification' ||
        event.type === 'refund:updated'
      ) {
        if (can('invoices.manage')) {
          api.getInvoices().then(setInvoices).catch(() => {});
        }
        api.getFinancialSummary?.().then?.((s: any) => { if (s) setFinancialSummary(s); }).catch(() => {});
        bumpPaymentSyncTick();
        if (event.type === 'complaint:updated' || event.type === 'refund:updated') {
          if (can('orders.view') || can('orders.manage')) {
            api.getOrders().then(setOrders).catch(() => {});
          }
        }
      }
    },
    onReconnect: () => {
      if (can('orders.view') || can('orders.manage') || can('payments.verify')) {
        api.getOrders().then(setOrders).catch(() => {});
        if (can('invoices.manage')) api.getInvoices().then(setInvoices).catch(() => {});
        bumpPaymentSyncTick();
      }
      if (can('products.view') || can('products.manage')) {
        api.getAdminProducts().then(setProducts).catch(() => {});
      }
    },
  });

  // Derived counters
  const pendingVerificationOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.paymentStatus === 'Submitted' || o.paymentProof?.status === 'Pending'
      ),
    [orders]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => !p.archived && p.stockQuantity <= p.lowStockThreshold),
    [products]
  );

  const pendingFollowups = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return crmLeads.filter(
      (l) => l.stage !== 'Won' && l.stage !== 'Lost' && (!l.followUpDate || l.followUpDate <= todayIso)
    );
  }, [crmLeads]);

  const notifications = useMemo(() => {
    const items: Array<{ id: string; title: string; subtitle: string; target: AdminModule; tone: 'amber' | 'red' | 'blue' }> = [];
    if (can('payments.verify') && pendingVerificationOrders.length > 0) {
      items.push({
        id: 'notif-payments',
        title: `${pendingVerificationOrders.length} Payment Proof(s) Pending Bank Verification`,
        subtitle: 'Inspect customer UTR references before releasing orders.',
        target: 'payments',
        tone: 'amber',
      });
    }
    if ((can('inventory.manage') || can('products.manage')) && lowStockProducts.length > 0) {
      items.push({
        id: 'notif-stock',
        title: `${lowStockProducts.length} Equipment Model(s) Below Safe Stock`,
        subtitle: 'Review reorder levels in Inventory & Products.',
        target: can('inventory.manage') ? 'inventory' : 'products',
        tone: 'red',
      });
    }
    if (can('crm.manage') && pendingFollowups.length > 0) {
      items.push({
        id: 'notif-followups',
        title: `${pendingFollowups.length} Sales Lead Follow-up(s) Due`,
        subtitle: 'Log calls/WhatsApp updates or send quotations.',
        target: 'crm',
        tone: 'blue',
      });
    }
    return items;
  }, [can, pendingVerificationOrders.length, lowStockProducts.length, pendingFollowups.length]);

  // Global search results
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{ id: string; label: string; meta: string; badge: string; action: () => void }> = [];

    if (can('invoices.manage')) {
      invoices
        .filter(
          (i) =>
            i.invoiceNumber.toLowerCase().includes(q) ||
            i.customerName.toLowerCase().includes(q) ||
            (i.companyName || '').toLowerCase().includes(q)
        )
        .slice(0, 3)
        .forEach((inv) =>
          results.push({
            id: `inv-${inv.id}`,
            label: `${inv.invoiceNumber} — ${inv.customerName}`,
            meta: `₹${inv.grandTotal.toLocaleString('en-IN')} • ${inv.status}`,
            badge: 'Invoice',
            action: () => {
              setSelectedInvoice(inv);
              setIsInvoiceModalOpen(true);
              setGlobalSearch('');
            },
          })
        );
    }

    if (can('quotations.manage')) {
      quotations
        .filter(
          (qt) =>
            qt.quotationNumber.toLowerCase().includes(q) ||
            qt.customerName.toLowerCase().includes(q) ||
            (qt.companyName || '').toLowerCase().includes(q)
        )
        .slice(0, 3)
        .forEach((qt) =>
          results.push({
            id: `qt-${qt.id}`,
            label: `${qt.quotationNumber} — ${qt.customerName}`,
            meta: `₹${qt.grandTotal.toLocaleString('en-IN')} • ${qt.status}`,
            badge: 'Quotation',
            action: () => {
              setSelectedQuotation(qt);
              setIsQuotationModalOpen(true);
              setGlobalSearch('');
            },
          })
        );
    }

    if (can('orders.view')) {
      orders
        .filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(q) ||
            o.customer.fullName.toLowerCase().includes(q)
        )
        .slice(0, 3)
        .forEach((ord) =>
          results.push({
            id: `ord-${ord.id}`,
            label: `${ord.orderNumber} — ${ord.customer.fullName}`,
            meta: `₹${ord.netPayable.toLocaleString('en-IN')} • ${ord.orderStatus}`,
            badge: 'Order',
            action: () => {
              navigateModule('orders');
              setGlobalSearch('');
            },
          })
        );
    }

    if (can('crm.manage')) {
      crmLeads
        .filter(
          (l) =>
            l.contactPerson.toLowerCase().includes(q) ||
            (l.companyName || '').toLowerCase().includes(q) ||
            l.title.toLowerCase().includes(q)
        )
        .slice(0, 3)
        .forEach((lead) =>
          results.push({
            id: `lead-${lead.id}`,
            label: `${lead.contactPerson} (${lead.companyName || lead.city})`,
            meta: `${lead.stage} • ${lead.phone}`,
            badge: 'Lead',
            action: () => {
              navigateModule('crm');
              setGlobalSearch('');
            },
          })
        );
    }

    products
      .filter(
        (p) =>
          !p.archived &&
          (p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.hsnCode || '').toLowerCase().includes(q))
      )
      .slice(0, 3)
      .forEach((prod) =>
        results.push({
          id: `prod-${prod.id}`,
          label: prod.name,
          meta: `SKU ${prod.sku} • ₹${prod.price.toLocaleString('en-IN')}`,
          badge: 'Product',
          action: () => {
            navigateModule('products-catalog');
            setGlobalSearch('');
          },
        })
      );

    return results.slice(0, 8);
  }, [globalSearch, can, invoices, quotations, orders, crmLeads, products, navigateModule]);

  // Role-filtered Sidebar items grouped cleanly
  const sidebarItems = useMemo<SidebarItem[]>(() => {
    const all: SidebarItem[] = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },

      // Sales & CRM
      { id: 'crm', label: 'Enquiries', icon: Users, group: 'Sales & Customers', count: crmLeads.length },
      { id: 'quotations', label: 'Quotations', icon: FileSpreadsheet, group: 'Sales & Customers', count: quotations.length },
      { id: 'orders', label: 'Orders', icon: ShoppingBag, group: 'Sales & Customers', count: orders.length },
      { id: 'customers', label: 'Customers', icon: Heart, group: 'Sales & Customers' },
      { id: 'customer-carts', label: 'Customer Carts', icon: ShoppingCart, group: 'Sales & Customers' },

      // Billing, Accounting & E-Way Bill
      { id: 'invoices', label: 'GST Tax Invoices', icon: Receipt, group: 'Billing & Accounting', count: invoices.length },
      { id: 'challans', label: 'Delivery Challans', icon: ClipboardCheck, group: 'Billing & Accounting', count: challans.length },
      { id: 'document-studio', label: 'Document Studio', icon: Palette, group: 'Billing & Accounting' },
      {
        id: 'payments',
        label: 'Payment Verification',
        icon: CreditCard,
        group: 'Billing & Accounting',
        badge: pendingVerificationOrders.length,
      },
      { id: 'erp', label: 'Accounting ERP Suite', icon: BookOpen, group: 'Billing & Accounting' },
      { id: 'purchases', label: 'Purchases & Suppliers', icon: Truck, group: 'Billing & Accounting', count: purchaseOrders.length },
      { id: 'reports', label: 'Analytics', icon: BarChart3, group: 'Billing & Accounting' },
      { id: 'eway-bill', label: 'E-Way Bill Management', icon: FileCheck2, group: 'Billing & Accounting', count: ewayBillRecords.length },

      // PRODUCT & INVENTORY MANAGEMENT (8 Unified Sections + Specialized Machinery)
      {
        id: 'products-catalog',
        label: 'Products',
        icon: Boxes,
        group: 'Product & Inventory Management',
        count: products.filter((p) => !p.archived).length,
      },
      {
        id: 'showroom-3d',
        label: '3D Showroom Product Management',
        icon: Box,
        group: 'Product & Inventory Management',
        count: products.filter((p) => !p.archived && p.showroomEnabled !== false).length,
      },
      {
        id: 'inventory',
        label: 'Inventory / Stock Management',
        icon: Layers,
        group: 'Product & Inventory Management',
        badge: lowStockProducts.length,
      },
      {
        id: 'products-categories',
        label: 'Categories',
        icon: FolderTree,
        group: 'Product & Inventory Management',
        count: categories.length,
      },
      {
        id: 'products-media',
        label: 'Product Images & Documents',
        icon: ImageIcon,
        group: 'Product & Inventory Management',
      },
      {
        id: 'products-3d-models',
        label: '3D Model Management',
        icon: PackageCheck,
        group: 'Product & Inventory Management',
      },
      {
        id: 'products-history',
        label: 'Product History',
        icon: History,
        group: 'Product & Inventory Management',
      },
      {
        id: 'products-archived',
        label: 'Deleted / Archived Products',
        icon: Archive,
        group: 'Product & Inventory Management',
        count: products.filter((p) => p.archived).length,
      },
      {
        id: 'machinery',
        label: 'Industrial Machinery',
        icon: Cpu,
        group: 'Product & Inventory Management',
        count: products.filter((p) => !p.archived && p.categoryId === 'industrial-machinery').length,
      },
      {
        id: 'ice-cream-machinery',
        label: 'Ice Cream Machinery',
        icon: IceCream,
        group: 'Product & Inventory Management',
        count: products.filter((p) => !p.archived && p.categoryId === 'ice-cream-machine').length,
      },

      // WEBSITE MANAGEMENT (Super Admin — All 7 Pages + Global Settings + Change History)
      { id: 'web-home', label: 'Website Content', icon: Globe, group: 'Website Management' },
      { id: 'web-about', label: 'About Us Page', icon: Award, group: 'Website Management' },
      { id: 'web-products', label: 'Products Page', icon: Boxes, group: 'Website Management' },
      { id: 'web-ice-cream', label: 'Ice Cream Machinery Page Manager', icon: IceCream, group: 'Website Management' },
      { id: 'web-industrial', label: 'Industrial Machinery Page', icon: Cpu, group: 'Website Management' },
      { id: 'web-showroom', label: '3D Showroom Page', icon: Box, group: 'Website Management' },
      { id: 'web-contact', label: 'Contact Us Page', icon: Phone, group: 'Website Management' },
      { id: 'web-global', label: 'Global Design & Settings', icon: Palette, group: 'Website Management' },
      { id: 'web-footer', label: 'Footer Management', icon: Globe, group: 'Website Management' },
      { id: 'web-media-library', label: 'Media Library', icon: ImageIcon, group: 'Website Management' },
      { id: 'web-cinematic-videos', label: 'Cinematic Background Videos', icon: Film, group: 'Website Management' },
      { id: 'web-chef-welcome', label: 'Cinematic Welcome Experience Manager', icon: Sparkles, group: 'Website Management' },
      { id: 'web-welcome-popup', label: 'Welcome Popup & Announcements', icon: Sparkles, group: 'Website Management' },
      { id: 'testimonials', label: 'Client Testimonials', icon: Award, group: 'Website Management' },
      { id: 'trusted-brands', label: 'Brands', icon: ImageIcon, group: 'Website Management' },
      { id: 'product-reviews', label: 'Reviews', icon: MessageSquare, group: 'Website Management' },
      { id: 'whatsapp-chat', label: 'WhatsApp Chat Settings', icon: MessageCircle, group: 'Website Management' },
      { id: 'web-history', label: 'Website Change History', icon: History, group: 'Website Management' },

      // PAYMENT MANAGEMENT (Central Bank Details, Company QR, Razorpay, Transactions & Refunds)
      { id: 'pay-dashboard', label: 'Payment Dashboard', icon: IndianRupee, group: 'PAYMENT MANAGEMENT' },
      { id: 'pay-bank-settings', label: 'Company Bank & Payment Settings', icon: Landmark, group: 'PAYMENT MANAGEMENT' },
      { id: 'pay-razorpay-settings', label: 'Razorpay Gateway Settings', icon: ShieldCheck, group: 'PAYMENT MANAGEMENT' },
      {
        id: 'pay-transactions',
        label: 'Transactions & Reconciliation',
        icon: CreditCard,
        group: 'PAYMENT MANAGEMENT',
        badge: pendingVerificationOrders.length,
      },
      { id: 'pay-refunds', label: 'Refunds & Reversals', icon: RotateCcw, group: 'PAYMENT MANAGEMENT' },
      { id: 'pay-refund-tasks', label: 'Refund Payment (Approved)', icon: IndianRupee, group: 'PAYMENT MANAGEMENT' },

      // SALES & CUSTOMERS — Customer Complaints & Resolution Management
      {
        id: 'complaints',
        label: 'Customer Complaints & Resolution',
        icon: ShieldAlert,
        group: 'Sales & Customers',
      },
      {
        id: 'complaint-settings',
        label: 'Order, Complaint & Refund Settings',
        icon: Settings,
        group: 'System Governance',
      },

      // ADMINISTRATION (Staff Register, Attendance, Shift/OT/OD, Payroll, Site Login, Leaves, Reports & Settings)
      { id: 'adm-staff-register', label: 'Staff Register', icon: Users, group: 'ADMINISTRATION' },
      { id: 'adm-daily-attendance', label: 'Daily Attendance Register', icon: ClipboardCheck, group: 'ADMINISTRATION' },
      { id: 'adm-monthly-attendance', label: 'Monthly Attendance Register', icon: CalendarRange, group: 'ADMINISTRATION' },
      { id: 'adm-shift-settings', label: 'Shift & Working Hours Settings', icon: Clock, group: 'ADMINISTRATION' },
      { id: 'adm-ot-dashboard', label: 'Overtime (OT) Dashboard', icon: Timer, group: 'ADMINISTRATION' },
      { id: 'adm-od-dashboard', label: 'Over Day (OD) Dashboard', icon: CalendarCheck2, group: 'ADMINISTRATION' },
      { id: 'adm-salary-register', label: 'Monthly Salary Register', icon: Wallet, group: 'ADMINISTRATION' },
      { id: 'adm-site-login', label: 'Staff Site Login & Work Location', icon: MapPin, group: 'ADMINISTRATION' },
      { id: 'adm-leave-holiday', label: 'Leave & Holiday Management', icon: CalendarDays, group: 'ADMINISTRATION' },
      { id: 'adm-staff-reports', label: 'Staff Reports', icon: FileBarChart2, group: 'ADMINISTRATION' },
      { id: 'adm-user-profiles', label: 'User Profiles & Photos', icon: UserCheck, group: 'ADMINISTRATION' },
      { id: 'adm-settings', label: 'Administration Settings', icon: Settings, group: 'ADMINISTRATION' },

      // Staff & System Governance
      { id: 'staff', label: 'Staff & Role Access', icon: ShieldCheck, group: 'System Governance' },
      { id: 'settings', label: 'Company & Bank Settings', icon: Settings, group: 'System Governance' },
      { id: 'audit', label: 'System Audit Logs', icon: History, group: 'System Governance' },
    ];

    return all.filter((item) => canAccess(item.id));
  }, [
    canAccess,
    crmLeads.length,
    quotations.length,
    orders.length,
    invoices.length,
    challans.length,
    pendingVerificationOrders.length,
    purchaseOrders.length,
    lowStockProducts.length,
    ewayBillRecords.length,
    products,
    categories.length,
  ]);

  const groupedSidebar = useMemo(() => {
    const groups: Array<{ name: string; items: SidebarItem[] }> = [];
    for (const item of sidebarItems) {
      let existing = groups.find((g) => g.name === item.group);
      if (!existing) {
        existing = { name: item.group, items: [] };
        groups.push(existing);
      }
      existing.items.push(item);
    }
    return groups;
  }, [sidebarItems]);

  // Keep the parent group of the active submenu automatically expanded (including after refresh)
  useEffect(() => {
    const activeGroup = groupedSidebar.find((g) => g.items.some((item) => item.id === activeModule));
    if (activeGroup && activeGroup.name !== 'Overview') {
      setExpandedSidebarGroups((prev) =>
        prev[activeGroup.name] ? prev : { ...prev, [activeGroup.name]: true }
      );
    }
  }, [activeModule, groupedSidebar]);

  const toggleSidebarGroup = useCallback((groupName: string) => {
    setExpandedSidebarGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  }, []);

  const [websiteGlobalSubTab, setWebsiteGlobalSubTab] = useState<GlobalDesignSubTab | undefined>(undefined);

  // --- Handlers ---

  const handleVerifyPayment = async (orderId: string, action: 'approve' | 'reject') => {
    setIsVerifying(true);
    try {
      await api.verifyPayment({
        orderId,
        action,
        adminNotes:
          adminVerifyNotes ||
          (action === 'approve'
            ? 'Bank transaction verified against statement'
            : 'UTR not found in bank ledger'),
        adminName: currentUser.name,
        adminId: currentUser.id,
      });

      setVerifyModalOrder(null);
      setAdminVerifyNotes('');
      showBanner(
        `Payment ${action === 'approve' ? 'Approved & GST Tax Invoice Generated' : 'Rejected'}. Audit trail updated.`
      );
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Verification failed', 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleOpenDispatchModal = (order: Order) => {
    setDispatchModalOrder(order);
    setDispatchCourier('V-Trans Logistics');
    setDispatchTracking(`VTR-${Math.floor(10000000 + Math.random() * 90000000)}`);
  };

  const handleConfirmDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchModalOrder || !dispatchCourier.trim() || !dispatchTracking.trim()) return;
    setIsDispatching(true);
    try {
      await api.updateOrderStatus(
        dispatchModalOrder.id,
        'Dispatched',
        { courier: dispatchCourier.trim(), trackingNumber: dispatchTracking.trim() },
        currentUser.name
      );
      showBanner(`Order #${dispatchModalOrder.orderNumber} marked Dispatched via ${dispatchCourier.trim()}.`);
      setDispatchModalOrder(null);
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Failed to dispatch order', 'error');
    } finally {
      setIsDispatching(false);
    }
  };

  const handleConfirmQuoteConversion = async () => {
    if (!convertModalQuote) return;
    setIsConverting(true);
    try {
      if (convertModalQuote.target === 'order') {
        const res = await api.convertQuotationToOrder(convertModalQuote.quote.id, currentUser.name);
        showBanner(`Quotation converted to Sales Order #${res.order.orderNumber}.`);
        setConvertModalQuote(null);
        await refreshAllData();
        navigateModule('orders');
      } else {
        const res = await api.convertQuotationToInvoice(convertModalQuote.quote.id);
        showBanner(`Quotation converted to GST Invoice #${res.invoice.invoiceNumber}.`);
        setConvertModalQuote(null);
        await refreshAllData();
        setSelectedInvoice(res.invoice);
        setIsInvoiceModalOpen(true);
        navigateModule('invoices');
      }
    } catch (err: any) {
      showBanner(err.message || 'Conversion failed', 'error');
    } finally {
      setIsConverting(false);
    }
  };

  const handleDuplicateQuotation = async (quotationId: string) => {
    try {
      const dup = await api.duplicateQuotation(quotationId);
      showBanner(`Duplicated quotation as Draft #${dup.quotationNumber}.`);
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Could not duplicate quotation', 'error');
    }
  };

  const handleUpdateQuotationStatus = async (quotationId: string, status: Quotation['status']) => {
    try {
      await api.updateQuotationStatus(quotationId, status);
      showBanner(`Quotation status updated to ${status}.`);
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Status update failed', 'error');
    }
  };

  const handleDuplicateInvoice = async (invoiceId: string) => {
    try {
      const dup = await api.duplicateInvoice(invoiceId);
      showBanner(`Invoice duplicated as Draft #${dup.invoiceNumber}.`);
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Could not duplicate invoice', 'error');
    }
  };

  const handleConfirmCancelInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelInvoiceTarget || cancelReason.trim().length < 5) {
      showBanner('Please provide a clear audit reason (minimum 5 characters) for cancellation.', 'error');
      return;
    }
    setIsCancellingInvoice(true);
    try {
      await api.cancelInvoice(cancelInvoiceTarget.id, cancelReason.trim());
      showBanner(`Invoice #${cancelInvoiceTarget.invoiceNumber} cancelled with audit trail.`);
      setCancelInvoiceTarget(null);
      setCancelReason('');
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Could not cancel invoice', 'error');
    } finally {
      setIsCancellingInvoice(false);
    }
  };

  const openRecordPaymentModal = async (inv: Invoice) => {
    const ledgerOutstanding = Math.max(0, Number((Number(inv.grandTotal || 0) - Number(inv.paidAmount || 0)).toFixed(2)));
    setRecordPayInvoice(inv);
    setPayAmount(ledgerOutstanding > 0 ? String(ledgerOutstanding) : '');
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayMode('NEFT');
    setPayRef('');
    setPayNotes('');
    setInvoicePaymentHistory([]);
    setLoadingInvoicePayments(true);
    try {
      const res = await api.getInvoicePayments(inv.id);
      setInvoicePaymentHistory(res.payments || []);
      if (res.invoice) {
        setRecordPayInvoice(res.invoice);
      }
    } catch {
      setInvoicePaymentHistory([]);
    } finally {
      setLoadingInvoicePayments(false);
    }
  };

  const handleConfirmRecordInvoicePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordPayInvoice) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showBanner('Enter a valid received amount greater than zero.', 'error');
      return;
    }
    setIsRecordingPay(true);
    try {
      const result = await api.recordInvoicePayment(recordPayInvoice.id, {
        amount: amt,
        date: payDate || new Date().toISOString().split('T')[0],
        paymentMode: payMode,
        utrOrRef: payRef.trim() || `REC-${Date.now().toString().slice(-6)}`,
        notes: payNotes.trim(),
      });
      showBanner(`Recorded confirmed payment of ₹${formatINRCurrency(amt)} against ${recordPayInvoice.invoiceNumber}.`);
      setRecordPayInvoice(result.invoice);
      setInvoicePaymentHistory(result.payments || []);
      const remainingLedger = Math.max(
        0,
        Number((Number(result.invoice.grandTotal || 0) - Number(result.invoice.paidAmount || 0)).toFixed(2))
      );
      setPayAmount(remainingLedger > 0 ? String(remainingLedger) : '');
      setPayRef('');
      setPayNotes('');
      await refreshAllData();
    } catch (err: any) {
      showBanner(err.message || 'Failed to record invoice payment', 'error');
    } finally {
      setIsRecordingPay(false);
    }
  };

  const handleGenerateEWayBillForInvoice = (invoice: Invoice) => {
    setIsInvoiceModalOpen(false);
    setPreselectedEwbInvoiceId(invoice.id);
    navigateModule('eway-bill');
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSettingsErrorMsg('Logo image file must be 5MB or smaller.');
      return;
    }
    setSettingsErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setEditableSettings((prev) => ({ ...prev, logoUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistSettings();
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const dep = resolveInvoiceDepositFields(inv);
      if (invoiceStatusFilter === 'Finalized') {
        if (inv.isDraft || inv.status === 'Draft' || inv.status === 'Cancelled') return false;
      } else if (invoiceStatusFilter === 'Payment Pending') {
        if (inv.status === 'Cancelled' || dep.paymentStatus !== 'Payment Pending') return false;
      } else if (invoiceStatusFilter === 'Partially Paid') {
        if (dep.paymentStatus !== 'Partially Paid' && inv.status !== 'Partially Paid') return false;
      } else if (invoiceStatusFilter === 'Fully Paid') {
        if (dep.paymentStatus !== 'Fully Paid' && inv.status !== 'Paid') return false;
      } else if (invoiceStatusFilter !== 'ALL' && inv.status !== invoiceStatusFilter) {
        return false;
      }
      return true;
    });
  }, [invoices, invoiceStatusFilter]);

  const invoicesPageData = useMemo(
    () =>
      filterSortPaginateRecords(filteredInvoices, {
        search: invoiceSearchQuery,
        searchExtractor: (inv) => [
          inv.invoiceNumber || '',
          inv.customerName || '',
          inv.companyName || '',
          inv.phone || '',
          inv.invoiceDate || '',
          inv.vehicleNumber || '',
          inv.gstin || '',
        ],
        dateFrom: invoiceDateFrom,
        dateTo: invoiceDateTo,
        dateExtractor: (inv) => inv.invoiceDate,
        sortBy: invoiceSortBy,
        sortDir: invoiceSortDir,
        sortExtractors: {
          date: (inv) => inv.invoiceDate || '',
          amount: (inv) => Number(inv.grandTotal || 0),
          number: (inv) => inv.invoiceNumber || '',
        },
        page: invoicePage,
        pageSize: 12,
      }),
    [
      filteredInvoices,
      invoiceSearchQuery,
      invoiceDateFrom,
      invoiceDateTo,
      invoiceSortBy,
      invoiceSortDir,
      invoicePage,
    ]
  );

  const quotationsPageData = useMemo(
    () =>
      filterSortPaginateRecords(quotations, {
        search: quotationSearchQuery,
        searchExtractor: (qt) => [
          qt.quotationNumber || '',
          qt.customerName || '',
          qt.companyName || '',
          qt.phone || '',
          qt.email || '',
          qt.placeOfSupply || '',
        ],
        status: quotationStatusFilter,
        statusExtractor: (qt) => qt.status,
        archivedExtractor: (qt) => Boolean(qt.archived),
        archivedMode: quotationArchivedMode,
        dateFrom: quotationDateFrom,
        dateTo: quotationDateTo,
        dateExtractor: (qt) => qt.createdAt,
        sortBy: quotationSortBy,
        sortDir: quotationSortDir,
        sortExtractors: {
          date: (qt) => qt.createdAt || '',
          amount: (qt) => Number(qt.grandTotal || 0),
          number: (qt) => qt.quotationNumber || '',
        },
        page: quotationPage,
        pageSize: 12,
      }),
    [
      quotations,
      quotationSearchQuery,
      quotationStatusFilter,
      quotationArchivedMode,
      quotationDateFrom,
      quotationDateTo,
      quotationSortBy,
      quotationSortDir,
      quotationPage,
    ]
  );

  const challansPageData = useMemo(
    () =>
      filterSortPaginateRecords(challans, {
        search: challanSearchQuery,
        searchExtractor: (dc) => [
          dc.challanNumber || '',
          dc.customerName || '',
          dc.companyName || '',
          dc.referenceInvoiceNo || '',
          dc.vehicleNumber || '',
          dc.transporterName || '',
        ],
        status: challanStatusFilter,
        statusExtractor: (dc) => dc.status,
        archivedExtractor: (dc) => Boolean(dc.archived),
        archivedMode: challanArchivedMode,
        dateFrom: challanDateFrom,
        dateTo: challanDateTo,
        dateExtractor: (dc) => dc.challanDate || dc.date,
        sortBy: challanSortBy,
        sortDir: challanSortDir,
        sortExtractors: {
          date: (dc) => dc.challanDate || dc.date || '',
          qty: (dc) => Number(dc.totalQuantity || 0),
          number: (dc) => dc.challanNumber || '',
        },
        page: challanPage,
        pageSize: 12,
      }),
    [
      challans,
      challanSearchQuery,
      challanStatusFilter,
      challanArchivedMode,
      challanDateFrom,
      challanDateTo,
      challanSortBy,
      challanSortDir,
      challanPage,
    ]
  );

  const handleConfirmAdminRecordAction = async (
    action: ConfirmRecordActionType,
    reason: string
  ) => {
    if (!recordConfirmTarget) return;
    const { entityType, entityId, recordLabel } = recordConfirmTarget;

    if (entityType === 'invoice') {
      if (action === 'delete') {
        await api.deleteDraftInvoice(entityId);
        showBanner(`Draft Invoice ${recordLabel} permanently deleted.`, 'success');
      } else {
        await api.cancelInvoice(entityId, reason);
        showBanner(`Invoice ${recordLabel} cancelled with audit reason.`, 'success');
      }
      await refreshAllData();
      return;
    }

    if (entityType === 'quotation') {
      if (action === 'delete') {
        await api.deleteQuotation(entityId, reason);
        showBanner(`Quotation ${recordLabel} permanently deleted.`, 'success');
      } else {
        await api.archiveQuotation(entityId, reason);
        showBanner(`Quotation ${recordLabel} archived. Restore anytime from Archived view.`, 'success');
      }
      await refreshAllData();
      return;
    }

    if (entityType === 'challan') {
      if (action === 'cancel') {
        await api.cancelDeliveryChallan(entityId, reason);
        showBanner(`Delivery Challan ${recordLabel} cancelled with audit reason.`, 'success');
      } else {
        await api.archiveDeliveryChallan(entityId, reason);
        showBanner(`Delivery Challan ${recordLabel} archived.`, 'success');
      }
      await refreshAllData();
    }
  };

  const handleRestoreQuotation = async (qt: Quotation) => {
    try {
      await api.restoreQuotation(qt.id);
      showBanner(`Quotation ${qt.quotationNumber} restored to Active list.`, 'success');
      await refreshAllData();
    } catch (err: any) {
      showBanner(err?.message || 'Could not restore quotation.', 'error');
    }
  };

  const handleRestoreChallan = async (dc: DeliveryChallan) => {
    try {
      await api.restoreDeliveryChallan(dc.id);
      showBanner(`Delivery Challan ${dc.challanNumber} restored to Active list.`, 'success');
      await refreshAllData();
    } catch (err: any) {
      showBanner(err?.message || 'Could not restore delivery challan.', 'error');
    }
  };

  const sessionExpiryText = useMemo(() => {
    if (!currentUser.sessionExpiresAt) return null;
    try {
      return new Date(currentUser.sessionExpiresAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  }, [currentUser.sessionExpiresAt]);

  const roleDisplayTitle = getRoleDisplayTitle(currentUser.role);
  const roleBadgeClass = isSuperAdmin
    ? 'bg-indigo-600 text-white'
    : isSalesManager
    ? 'bg-emerald-600 text-white'
    : 'bg-blue-600 text-white';

  const revenueAnalytics = useMemo(() => {
    const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const firstDay = new Date();
    firstDay.setHours(0, 0, 0, 0);
    firstDay.setDate(firstDay.getDate() - 6);

    const dates = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(firstDay);
      date.setDate(firstDay.getDate() + index);
      return date;
    });
    const revenueByDay = new Map<string, number>();

    orders.forEach((order) => {
      if (order.paymentStatus !== 'Approved') return;
      const orderDate = new Date(order.createdAt);
      const amount = Number(order.netPayable);
      if (!Number.isFinite(orderDate.getTime()) || !Number.isFinite(amount)) return;
      const key = dayKey(orderDate);
      if (dates.some((date) => dayKey(date) === key)) {
        revenueByDay.set(key, (revenueByDay.get(key) || 0) + amount);
      }
    });

    return dates.map((date) => ({
      label: date.toLocaleDateString('en-IN', { weekday: 'short' }),
      title: date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      amount: revenueByDay.get(dayKey(date)) || 0,
    }));
  }, [orders]);

  const orderStatusPerformance = useMemo(() => {
    const statusCounts = new Map<string, number>();
    orders.forEach((order) => {
      const status = String(order.orderStatus || 'Unknown');
      statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    });
    return [...statusCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [orders]);

  const recentEnquiries = useMemo(
    () =>
      [...crmLeads]
        .sort((a, b) => {
          const aCreatedAt = Date.parse(a.createdAt);
          const bCreatedAt = Date.parse(b.createdAt);
          return (Number.isFinite(bCreatedAt) ? bCreatedAt : 0) - (Number.isFinite(aCreatedAt) ? aCreatedAt : 0);
        })
        .slice(0, 5),
    [crmLeads]
  );

  const recentOrders = useMemo(
    () =>
      [...orders]
        .sort((a, b) => {
          const aCreatedAt = Date.parse(a.createdAt);
          const bCreatedAt = Date.parse(b.createdAt);
          return (Number.isFinite(bCreatedAt) ? bCreatedAt : 0) - (Number.isFinite(aCreatedAt) ? aCreatedAt : 0);
        })
        .slice(0, 5),
    [orders]
  );
  const maxDailyRevenue = Math.max(0, ...revenueAnalytics.map((day) => day.amount));

  const superAdminMetricCards = [
    {
      label: 'Total Revenue',
      value: formatDashboardValue(financialSummary?.totalSales ?? metrics?.totalRevenue, true),
      detail: `Receivables: ${formatDashboardValue(financialSummary?.totalReceivables, true)}`,
      icon: IndianRupee,
      accent: 'kk-kpi-accent-teal',
      target: 'reports' as AdminModule,
    },
    {
      label: 'Total Orders',
      value: formatDashboardValue(metrics?.totalOrders ?? (loading ? undefined : orders.length)),
      detail: 'All recorded commercial orders',
      icon: ShoppingBag,
      accent: 'kk-kpi-accent-cyan',
      target: 'orders' as AdminModule,
    },
    {
      label: 'Total Products',
      value: formatDashboardValue(metrics?.totalProducts ?? (loading ? undefined : products.length)),
      detail: `${formatDashboardValue(metrics?.lowStockCount ?? (loading ? undefined : lowStockProducts.length))} low-stock`,
      icon: Boxes,
      accent: 'kk-kpi-accent-purple',
      target: 'products-catalog' as AdminModule,
    },
    {
      label: 'Total Customers',
      value: formatDashboardValue(metrics?.totalCustomers),
      detail: 'Registered customer accounts',
      icon: Users,
      accent: 'kk-kpi-accent-orange',
      target: 'customers' as AdminModule,
    },
    {
      label: 'Pending Enquiries',
      value: formatDashboardValue(
        metrics?.openLeads ??
          (loading ? undefined : crmLeads.filter((lead) => lead.stage !== 'Won' && lead.stage !== 'Lost').length)
      ),
      detail: `${formatDashboardValue(loading ? undefined : crmLeads.length)} enquiries in CRM`,
      icon: MessageSquare,
      accent: 'kk-kpi-accent-cyan',
      target: 'crm' as AdminModule,
    },
    {
      label: 'Pending Payments',
      value: formatDashboardValue(
        metrics?.pendingVerification ?? (loading ? undefined : pendingVerificationOrders.length)
      ),
      detail: 'Payment proofs awaiting review',
      icon: Clock,
      accent: 'kk-kpi-accent-orange',
      target: 'payments' as AdminModule,
    },
  ];

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="p-4 border-b border-slate-200/80 flex items-center justify-between">
        <div className="flex items-center justify-center flex-1">
          {sidebarCollapsed && !isMobile ? (
            <Logo size="sm" variant="icon" />
          ) : (
            <Logo size="sm" variant="white" />
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Role Context Strip */}
      {(!sidebarCollapsed || isMobile) && (
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/70 flex items-center justify-between text-[11px]">
          <span className="font-bold text-slate-700 flex items-center gap-1.5">
            {isSuperAdmin ? (
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
            ) : isSalesManager ? (
              <Briefcase className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Calculator className="w-3.5 h-3.5 text-blue-600" />
            )}
            <span>{roleDisplayTitle} Portal</span>
          </span>
          <span className="font-mono text-[10px] text-slate-400 uppercase">RBAC</span>
        </div>
      )}

      {/* Navigation Groups – Compact Green 3D Fit-Content Headings + Expandable Submenus */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs font-semibold" data-testid="admin-sidebar-nav">
        {groupedSidebar.map((group) => {
          const GroupIcon = SIDEBAR_GROUP_ICONS[group.name] || LayoutDashboard;
          const isOverviewGroup = group.name === 'Overview' && group.items.length === 1;
          const groupContainsActive = group.items.some((item) => item.id === activeModule);
          const isExpanded = Boolean(expandedSidebarGroups[group.name] ?? groupContainsActive);
          const displayGroupLabel = formatSidebarGroupLabel(group.name);
          const groupSlug = group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

          if (sidebarCollapsed && !isMobile) {
            return (
              <div key={group.name} className="space-y-1">
                {group.items.map((mod) => {
                  const Icon = mod.icon;
                  const isActive = activeModule === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => navigateModule(mod.id)}
                      className={`kk-sidebar-collapsed-item w-full flex items-center justify-center p-2 rounded-lg transition-colors cursor-pointer ${
                        isActive ? 'kk-sidebar-collapsed-item-active' : ''
                      }`}
                      title={mod.label}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                    </button>
                  );
                })}
              </div>
            );
          }

          if (isOverviewGroup) {
            const overviewItem = group.items[0];
            const isOverviewActive = activeModule === overviewItem.id;
            return (
              <div key={group.name} className="pb-1">
                <button
                  type="button"
                  onClick={() => navigateModule(overviewItem.id)}
                  data-testid="sidebar-heading-dashboard"
                  className={`kk-sidebar-green-heading ${
                    isOverviewActive ? 'kk-sidebar-green-heading-active' : ''
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5 shrink-0 text-white" />
                  <span>{overviewItem.label}</span>
                </button>
              </div>
            );
          }

          return (
            <div key={group.name} className="space-y-1.5">
              <div>
                <button
                  type="button"
                  onClick={() => toggleSidebarGroup(group.name)}
                  aria-expanded={isExpanded}
                  data-testid={`sidebar-heading-${groupSlug}`}
                  className={`kk-sidebar-green-heading ${
                    groupContainsActive ? 'kk-sidebar-green-heading-active' : ''
                  }`}
                >
                  <GroupIcon className="w-3.5 h-3.5 shrink-0 text-white" />
                  <span className="text-left leading-tight">{displayGroupLabel}</span>
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-emerald-100 ml-0.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-emerald-100 ml-0.5" />
                  )}
                </button>
              </div>

              {isExpanded && (
                <div className="kk-sidebar-submenu-list" data-testid={`sidebar-submenu-${groupSlug}`}>
                  {group.items.map((mod) => {
                    const Icon = mod.icon;
                    const isActive = activeModule === mod.id;

                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => navigateModule(mod.id)}
                        data-testid={`sidebar-item-${mod.id}`}
                        className={`kk-sidebar-submenu-item ${
                          isActive ? 'kk-sidebar-submenu-item-active' : ''
                        }`}
                        title={mod.label}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-[#07834B] dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        />
                        <div className="flex-1 flex justify-between items-center text-left min-w-0 gap-1.5">
                          <span className="truncate">{mod.label}</span>
                          {mod.badge !== undefined && mod.badge > 0 ? (
                            <span className="bg-amber-500 text-white font-mono text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums shrink-0">
                              {mod.badge}
                            </span>
                          ) : mod.count !== undefined ? (
                            <span
                              className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                isActive ? 'text-[#045C37] dark:text-emerald-300 font-bold' : 'text-slate-400'
                              }`}
                            >
                              {mod.count}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Quick My Profile Entry in Sidebar */}
        {(!sidebarCollapsed || isMobile) && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => navigateModule('my-profile')}
              data-testid="sidebar-heading-my-profile"
              className={`kk-sidebar-green-heading ${
                activeModule === 'my-profile' ? 'kk-sidebar-green-heading-active' : ''
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0 text-white" />
              <span>My Profile</span>
            </button>
          </div>
        )}

        {/* Direct Official Government E-Way Bill Portal Link in Sidebar (Accountant & Super Admin) */}
        {can('ewaybill.manage') && (
          <div className="pt-2 border-t border-slate-200/80">
            {(!sidebarCollapsed || isMobile) && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Official GST Portal
              </div>
            )}
            <a
              href={EWAYBILL_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 transition-colors"
              title="Open Official Government E-Way Bill Portal (ewaybillgst.gov.in)"
            >
              <ExternalLink className="w-4 h-4 shrink-0 text-emerald-700" />
              {(!sidebarCollapsed || isMobile) && (
                <div className="flex-1 min-w-0 text-left">
                  <div className="font-bold text-[11px] truncate">E-Way Bill Portal – Login</div>
                  <div className="text-[10px] text-emerald-700 font-mono truncate">ewaybillgst.gov.in</div>
                </div>
              )}
            </a>
          </div>
        )}
      </nav>

      {/* Footer Sync */}
      <div className="p-3 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
        {(!sidebarCollapsed || isMobile) && (
          <span className="font-mono text-[10px]">KitchKraft ERP v3.0</span>
        )}
        <button
          type="button"
          onClick={refreshAllData}
          className="p-1.5 hover:text-blue-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          title="Refresh Workspace Data"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="kk-admin-shell h-screen overflow-hidden bg-slate-100 flex flex-col antialiased">
      {/* Top Bar */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="kk-admin-header bg-slate-900 text-white border-b border-slate-800 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 sticky top-0 z-30"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Toggle Sidebar"
          >
            <Sliders className="w-4 h-4" />
          </button>
          <span className="font-black text-xs sm:text-sm tracking-tight text-white flex items-center gap-2 truncate">
            <span className="truncate">KitchKraft ERP Suite</span>
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md uppercase font-bold shrink-0 ${roleBadgeClass}`}>
              {roleDisplayTitle}
            </span>
          </span>
        </div>

        {/* Global Quick Search */}
        <div className="hidden md:block relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search invoice, quote, order, lead or SKU..."
            className="w-full pl-8 pr-3 py-1.5 bg-slate-800/90 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50">
              {searchResults.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={r.action}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-100 last:border-0 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{r.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{r.meta}</div>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-slate-100 text-slate-700 rounded shrink-0">
                    {r.badge}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
          {/* Synced Global Light / Dark Theme Toggle */}
          {canUserToggle && (
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="admin-header-theme-toggle"
              data-theme-active={isDark ? 'dark' : 'light'}
              className="kk-theme-toggle-3d"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-pressed={isDark}
            >
              <span className="kk-theme-toggle-icon" aria-hidden="true">
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-emerald-300" />
                )}
              </span>
              <span className="hidden xl:inline">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          )}
          {/* Notifications Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              title="Workspace Alerts"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[9px] font-mono font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {notifications.length}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-800">Action Alerts</span>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 text-center">
                    All operational queues are up to date.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setShowNotifications(false);
                          navigateModule(n.target);
                        }}
                        className="w-full text-left p-3 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="font-bold text-xs text-slate-900">{n.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{n.subtitle}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigateWebsite()}
            className="px-2.5 sm:px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Public Website</span>
          </button>

          <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
            <button
              type="button"
              onClick={() => navigateModule('my-profile')}
              data-testid="admin-header-profile-btn"
              title="Open My Profile & Photo Settings"
              className={`flex items-center gap-2 px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                activeModule === 'my-profile'
                  ? 'bg-[#07834B]/30 ring-1 ring-emerald-400/60'
                  : 'hover:bg-slate-800'
              }`}
            >
              <UserAvatar
                photoUrl={currentUser.profilePhotoUrl}
                name={roleDisplayTitle}
                roleLabel={roleDisplayTitle}
                size="xs"
                variant="emerald"
              />
              <div className="text-right hidden sm:block">
                <div className="font-bold text-white text-[11px] leading-tight">{roleDisplayTitle}</div>
                <div className="text-[10px] text-emerald-300 font-medium leading-tight">
                  My Profile
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={onLogout}
              data-testid="admin-header-logout-btn"
              className="p-1.5 text-slate-300 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Inline Feedback Banner */}
      {actionBanner && (
        <div
          role="status"
          className={`px-4 py-2 text-xs font-semibold flex items-center justify-between border-b ${
            actionBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : actionBanner.type === 'info'
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionBanner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Desktop Sidebar */}
        <motion.aside
          layout
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={`kk-admin-sidebar hidden lg:flex flex-col shrink-0 h-full overflow-hidden bg-white border-r border-slate-200 transition-all duration-200 select-none ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          {renderSidebarNav(false)}
        </motion.aside>

        {/* Mobile Drawer Sidebar */}
        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.div
              className="lg:hidden fixed inset-0 z-50 flex"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -28 }}
              animate={{ x: 0 }}
              exit={{ x: -28 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="kk-admin-sidebar relative z-10 w-72 max-w-[85vw] bg-white h-full shadow-2xl border-r border-slate-200"
            >
              {renderSidebarNav(true)}
            </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Module Content */}
        <main ref={mainContentRef} className="kk-admin-main flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeModule}
              className="kk-admin-page-transition"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
          {/* Global Breadcrumb & Back-to-Dashboard Navigation on All Sub-Modules */}
          {activeModule !== 'dashboard' && (
            <AdminModuleBreadcrumb
              groups={groupedSidebar}
              activeModule={activeModule}
              designSettings={settings.dashboardDesign}
              onBackToDashboard={() => navigateModule('dashboard')}
              onNavigateModule={(modId) => {
                if (modId !== 'web-global') setWebsiteGlobalSubTab(undefined);
                navigateModule(modId as AdminModule);
              }}
            />
          )}

          {/* ==============================================================
              MY PROFILE MODULE (All Authenticated Admin Roles: Super Admin, Sales Manager, Accounts)
             ============================================================== */}
          {activeModule === 'my-profile' && (
            <div className="max-w-5xl">
              <MyProfilePanel
                onProfileSynced={onProfileSynced}
                onNotify={(msg, type) => showBanner(msg, type === 'error' ? 'error' : 'success')}
                onLogout={onLogout}
                onBackToDashboard={() => navigateModule('dashboard')}
                onSessionExpired={onLogout}
              />
            </div>
          )}

          {/* ==============================================================
              MODULE 1: ROLE-SPECIFIC EXECUTIVE DASHBOARDS
             ============================================================== */}
          {activeModule === 'dashboard' && isSuperAdmin && (
            <div className="space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-1.5">
                  <div className="kk-green-page-heading" data-testid="page-heading-super-admin-dashboard">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-white" />
                    <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                      Super Admin Command Center
                    </h1>
                  </div>
                  <p className="text-xs text-slate-500">
                    Complete governance across Website CMS, Commercial Sales, Accounting ERP, E-Way Bills & Staff Access.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingInvoice(null);
                      setInvoiceBuilderOpen(true);
                    }}
                    className="px-3.5 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create GST Invoice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateModule('website')}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-blue-700" />
                    <span>Website CMS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateModule('staff')}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Staff & Roles</span>
                  </button>
                </div>
              </div>

              {/* Live business metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
                {superAdminMetricCards.map((card, index) => {
                  const Icon = card.icon;
                  return (
                    <motion.button
                      key={card.label}
                      type="button"
                      onClick={() => navigateModule(card.target)}
                      className={`kk-dashboard-kpi ${card.accent} text-left`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, delay: index * 0.035 }}
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.99 }}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="kk-dashboard-kpi-label">{card.label}</span>
                        <span className="kk-dashboard-kpi-icon">
                          <Icon className="w-4 h-4" />
                        </span>
                      </div>
                      <div className="kk-dashboard-kpi-value">
                        {card.value === '—' && loading ? (
                          <span className="kk-dashboard-skeleton" aria-label="Loading metric" />
                        ) : (
                          card.value
                        )}
                      </div>
                      <div className="kk-dashboard-kpi-detail">{card.detail}</div>
                    </motion.button>
                  );
                })}
              </div>

              {/* Quick Workspace Launchers */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    title: 'Website Content CMS',
                    desc: 'Edit headlines, banners, hero imagery, SEO & publish live.',
                    mod: 'website' as AdminModule,
                    icon: Globe,
                  },
                  {
                    title: 'Staff & Role Access',
                    desc: 'Manage employees, permissions, login logs & DB backup.',
                    mod: 'staff' as AdminModule,
                    icon: ShieldCheck,
                  },
                  {
                    title: 'Accounting ERP & GST',
                    desc: 'Sales/Purchase registers, inventory ledger, expenses & GSTR.',
                    mod: 'erp' as AdminModule,
                    icon: BookOpen,
                  },
                  {
                    title: 'E-Way Bill Management',
                    desc: 'Official GST portal links, invoice review & Part-B records.',
                    mod: 'eway-bill' as AdminModule,
                    icon: FileCheck2,
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <motion.button
                      key={card.mod}
                      type="button"
                      onClick={() => navigateModule(card.mod)}
                      className="kk-dashboard-action text-left bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 transition-colors group cursor-pointer"
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.99 }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="p-2 rounded-lg bg-slate-100 text-[#1e3a8a] group-hover:bg-blue-50">
                          <Icon className="w-4 h-4" />
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700" />
                      </div>
                      <div className="font-bold text-xs text-slate-900">{card.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{card.desc}</p>
                    </motion.button>
                  );
                })}
              </div>

              <section className="grid grid-cols-1 xl:grid-cols-2 gap-4" aria-label="Business performance">
                <div className="kk-dashboard-panel">
                  <div className="kk-dashboard-panel-heading">
                    <div>
                      <h2 className="kk-dashboard-panel-title">Revenue Analytics</h2>
                      <p className="kk-dashboard-panel-subtitle">Approved order revenue · last 7 days</p>
                    </div>
                    <div className="kk-dashboard-panel-total">
                      {formatDashboardValue(
                        revenueAnalytics.reduce((total, day) => total + day.amount, 0),
                        true
                      )}
                    </div>
                  </div>
                  {revenueAnalytics.some((day) => day.amount > 0) ? (
                    <div className="kk-dashboard-chart" role="img" aria-label="Approved revenue by day over the last seven days">
                      {revenueAnalytics.map((day, index) => {
                        const barHeight = maxDailyRevenue > 0 ? (day.amount / maxDailyRevenue) * 100 : 0;
                        return (
                          <div key={day.title} className="kk-dashboard-chart-column">
                            <span className="kk-dashboard-chart-amount">
                              {day.amount > 0 ? formatDashboardValue(day.amount, true) : ''}
                            </span>
                            <div className="kk-dashboard-chart-track">
                              <motion.div
                                className="kk-dashboard-chart-bar"
                                title={`${day.title}: ${formatDashboardValue(day.amount, true)}`}
                                initial={{ scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{ duration: 0.35, delay: index * 0.04 }}
                                style={{ height: `${barHeight}%` }}
                              />
                            </div>
                            <span className="kk-dashboard-chart-label">{day.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="kk-dashboard-empty">
                      {loading && orders.length === 0 ? 'Loading sales data…' : 'No approved revenue recorded in the last 7 days.'}
                    </div>
                  )}
                </div>

                <div className="kk-dashboard-panel">
                  <div className="kk-dashboard-panel-heading">
                    <div>
                      <h2 className="kk-dashboard-panel-title">Sales Performance</h2>
                      <p className="kk-dashboard-panel-subtitle">Order fulfillment by current status</p>
                    </div>
                    <div className="kk-dashboard-panel-total">{formatDashboardValue(orders.length)} orders</div>
                  </div>
                  {orderStatusPerformance.length > 0 ? (
                    <div className="kk-dashboard-status-list">
                      {orderStatusPerformance.map(([status, count], index) => (
                        <div key={status} className="kk-dashboard-status-row">
                          <div className="kk-dashboard-status-label">
                            <span>{status}</span>
                            <span className="font-mono tabular-nums">{formatDashboardValue(count)}</span>
                          </div>
                          <div className="kk-dashboard-status-track">
                            <motion.div
                              className={`kk-dashboard-status-fill kk-dashboard-status-fill-${index}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${(count / orders.length) * 100}%` }}
                              transition={{ duration: 0.45, delay: index * 0.05 }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="kk-dashboard-empty">
                      {loading ? 'Loading order performance…' : 'Order performance will appear when orders are recorded.'}
                    </div>
                  )}
                </div>
              </section>

              {/* Pending Payment Verification Spotlight */}
              {pendingVerificationOrders.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-300 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                      <Clock className="w-4 h-4 text-amber-600" />
                      <span>Pending Payment Verifications Requiring Bank Reconciliation</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateModule('payments')}
                      className="text-xs font-bold text-amber-800 hover:underline cursor-pointer"
                    >
                      View All Queue
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pendingVerificationOrders.slice(0, 2).map((po) => (
                      <div
                        key={po.id}
                        className="bg-white p-4 rounded-xl border border-amber-200 flex justify-between items-center text-xs"
                      >
                        <div>
                          <div className="font-mono font-bold text-slate-900">{po.orderNumber}</div>
                          <div className="text-slate-600 font-semibold">{po.customer.fullName}</div>
                          <div className="text-slate-500 text-[11px]">
                            UTR: <strong className="font-mono text-slate-800">{po.paymentProof?.utrNumber}</strong>
                          </div>
                        </div>

                        <div className="text-right space-y-2">
                          <span className="font-black text-sm text-[#1e3a8a] font-mono tabular-nums block">
                            ₹{po.netPayable.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyModalOrder(po);
                              navigateModule('payments');
                            }}
                            className="px-3 py-1 bg-blue-600 text-white font-bold rounded-md text-[11px] hover:bg-blue-700 cursor-pointer"
                          >
                            Inspect & Verify
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Orders Table */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                  <h3 className="font-bold text-slate-900 text-sm">Recent Commercial Orders</h3>
                  <button
                    type="button"
                    onClick={() => navigateModule('orders')}
                    className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    View All Orders
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Order #</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Items</th>
                        <th className="py-3 px-4 text-right">Payable</th>
                        <th className="py-3 px-4 text-center">Payment</th>
                        <th className="py-3 px-4 text-center">Fulfillment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">{ord.orderNumber}</td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{ord.customer.fullName}</div>
                            <div className="text-[10px] text-slate-400">
                              {ord.customer.city}, {ord.customer.state}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{ord.items.length} units</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono tabular-nums">
                            ₹{ord.netPayable.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                ord.paymentStatus === 'Approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : ord.paymentStatus === 'Submitted'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {ord.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                              {ord.orderStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {recentOrders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                            {loading ? 'Loading orders…' : 'No order records are available.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="kk-dashboard-panel">
                <div className="kk-dashboard-panel-heading">
                  <div>
                    <h2 className="kk-dashboard-panel-title">Recent Enquiries</h2>
                    <p className="kk-dashboard-panel-subtitle">Latest customer and business enquiries in the CRM</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateModule('crm')}
                    className="kk-dashboard-link"
                  >
                    Open Enquiries
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {recentEnquiries.length > 0 ? (
                  <div className="kk-dashboard-enquiry-list">
                    {recentEnquiries.map((lead) => (
                      <div key={lead.id} className="kk-dashboard-enquiry">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 truncate">{lead.companyName || lead.contactPerson}</div>
                          <div className="text-xs text-slate-400 truncate">{lead.title}</div>
                        </div>
                        <span className="kk-dashboard-stage">{lead.stage}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="kk-dashboard-empty">
                    {loading ? 'Loading enquiries…' : 'No enquiry records are available.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SALES MANAGER DEDICATED DASHBOARD */}
          {activeModule === 'dashboard' && isSalesManager && (
            <div className="space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-1.5">
                  <div className="kk-green-page-heading" data-testid="page-heading-sales-dashboard">
                    <Briefcase className="w-4 h-4 shrink-0 text-white" />
                    <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                      Sales Manager Dashboard
                    </h1>
                  </div>
                  <p className="text-xs text-slate-500">
                    Lead conversion pipeline, client follow-ups, commercial quotations, and sales order tracking.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateModule('crm')}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Manage Leads & Follow-ups</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuotation(null);
                      setPrefillLeadForQuote(null);
                      setQuotationBuilderOpen(true);
                    }}
                    className="px-3.5 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Commercial Quotation</span>
                  </button>
                </div>
              </div>

              {/* Sales Manager KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">New Leads</span>
                  <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                    {crmLeads.filter((l) => l.stage === 'New').length}
                  </div>
                  <div className="text-[10px] text-slate-500">{crmLeads.length} total in CRM</div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Pending Follow-ups</span>
                  <div className="text-2xl font-black text-amber-600 font-mono tabular-nums">
                    {pendingFollowups.length}
                  </div>
                  <div className="text-[10px] text-slate-500">Action due today or overdue</div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Quotations Sent</span>
                  <div className="text-2xl font-black text-blue-700 font-mono tabular-nums">
                    {quotations.filter((q) => ['Sent', 'Viewed'].includes(q.status)).length}
                  </div>
                  <div className="text-[10px] text-slate-500">{quotations.length} total quotes</div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Accepted Quotations</span>
                  <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums">
                    {quotations.filter((q) => q.status === 'Accepted' || q.status === 'Converted').length}
                  </div>
                  <div className="text-[10px] text-emerald-700">Ready / converted to orders</div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Sales Orders</span>
                  <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                    {orders.length}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    ₹{orders.reduce((s, o) => s + Number(o.netPayable || 0), 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Recent Leads & Quotations Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="font-bold text-slate-900 text-sm">Priority Client Leads</h3>
                    <button
                      type="button"
                      onClick={() => navigateModule('crm')}
                      className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      Open CRM Pipeline →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {crmLeads.slice(0, 5).map((lead) => (
                      <div key={lead.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {lead.contactPerson} — {lead.companyName || lead.city}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{lead.title}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                            {lead.stage}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuotation(null);
                              setPrefillLeadForQuote(lead);
                              setQuotationBuilderOpen(true);
                            }}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded-md text-[10px] font-bold hover:bg-slate-700 cursor-pointer"
                          >
                            Quote
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="font-bold text-slate-900 text-sm">Recent Commercial Quotations</h3>
                    <button
                      type="button"
                      onClick={() => navigateModule('quotations')}
                      className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      All Quotations →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {quotations.slice(0, 5).map((qt) => (
                      <div key={qt.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-slate-900">{qt.quotationNumber}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {qt.customerName} ({qt.companyName || qt.placeOfSupply})
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-[#1e3a8a] tabular-nums">
                            ₹{qt.grandTotal.toLocaleString('en-IN')}
                          </div>
                          <span className="text-[10px] font-bold text-slate-600">{qt.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACCOUNTANT DEDICATED ERP DASHBOARD */}
          {activeModule === 'dashboard' && isAccountant && (
            <div className="space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-1.5">
                  <div className="kk-green-page-heading" data-testid="page-heading-accounts-dashboard">
                    <Calculator className="w-4 h-4 shrink-0 text-white" />
                    <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                      Accounts &amp; GST ERP Dashboard
                    </h1>
                  </div>
                  <p className="text-xs text-slate-500">
                    GST invoicing, sales/purchase registers, receivables/payables, stock ledger &amp; E-Way Bill management.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingInvoice(null);
                      setInvoiceBuilderOpen(true);
                    }}
                    className="px-3.5 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create GST Invoice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuotation(null);
                      setPrefillLeadForQuote(null);
                      setQuotationBuilderOpen(true);
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-blue-700" />
                    <span>Create Quotation</span>
                  </button>
                  <a
                    href={EWAYBILL_PORTAL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>E-Way Bill Portal – Login</span>
                  </a>
                </div>
              </div>

              {/* Accountant 8-Metric Financial Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Today&apos;s Sales</span>
                  <div className="text-xl font-black text-slate-900 font-mono tabular-nums">
                    ₹{(financialSummary?.todaySales || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Monthly: ₹{(financialSummary?.monthlySales || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Total Purchases</span>
                  <div className="text-xl font-black text-slate-900 font-mono tabular-nums">
                    ₹{(financialSummary?.totalPurchases || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Input GST Credit: ₹{(financialSummary?.inputGstCredit || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Total Receivables</span>
                  <div className="text-xl font-black text-emerald-700 font-mono tabular-nums">
                    ₹{(financialSummary?.totalReceivables || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {financialSummary?.pendingInvoicesCount || 0} pending invoices
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">Total Payables</span>
                  <div className="text-xl font-black text-rose-700 font-mono tabular-nums">
                    ₹{(financialSummary?.totalPayables || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Pending Quotes: {financialSummary?.pendingQuotationsCount || 0}
                  </div>
                </div>
              </div>

              {/* E-Way Bill Status Banner for Accountant */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-blue-50 text-[#1e3a8a]">
                    <FileCheck2 className="w-5 h-5" />
                  </div>
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-slate-900">
                      E-Way Bill Status ({ewayBillRecords.length} records logged)
                    </div>
                    <p className="text-slate-600">
                      {ewayBillConfig?.configured
                        ? `NIC / GSP API configured (${ewayBillConfig.environment || 'NIC/GSP'}).`
                        : 'API Integration Not Configured – Please use the Official E-Way Bill Portal.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateModule('eway-bill')}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer"
                  >
                    Open E-Way Bill Manager
                  </button>
                  <a
                    href={EWAYBILL_PORTAL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Official Portal</span>
                  </a>
                </div>
              </div>

              {/* Recent Invoices Table */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                  <h3 className="font-bold text-slate-900 text-sm">Recent GST Invoices &amp; Transactions</h3>
                  <button
                    type="button"
                    onClick={() => navigateModule('invoices')}
                    className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    Manage All Invoices →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Invoice #</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4 text-right">Grand Total</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoices.slice(0, 6).map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                          <td className="py-3 px-4 font-mono text-slate-500">{inv.invoiceDate}</td>
                          <td className="py-3 px-4 font-semibold text-slate-800">{inv.customerName}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                            ₹{inv.grandTotal.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                inv.status === 'Paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : inv.status === 'Cancelled'
                                  ? 'bg-rose-100 text-rose-800'
                                  : inv.status === 'Draft'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setIsInvoiceModalOpen(true);
                              }}
                              className="text-blue-700 font-bold hover:underline cursor-pointer"
                            >
                              Preview
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              CENTRAL PAYMENT MANAGEMENT SYSTEM SUITE
             ============================================================== */}
          {(activeModule === 'pay-dashboard' ||
            activeModule === 'pay-bank-settings' ||
            activeModule === 'pay-razorpay-settings' ||
            activeModule === 'pay-transactions' ||
            activeModule === 'pay-refunds' ||
            activeModule === 'pay-refund-tasks') &&
            canAccess(activeModule) && (
              <PaymentManagementSuite
                section={activeModule as PaymentSectionKey}
                onSelectSection={(sec) => navigateModule(sec)}
                currentUser={currentUser}
                settings={settings}
                syncTick={paymentSyncTickRef.current}
                onGlobalRefresh={async () => {
                  await refreshAllData();
                  const latestSettings = await api.getSettings().catch(() => null);
                  if (latestSettings) onSettingsUpdated(latestSettings);
                }}
                onBanner={showBanner}
              />
            )}

          {/* ==============================================================
              CUSTOMER COMPLAINTS & RESOLUTION MANAGEMENT (Admin / Sales / Accounts)
             ============================================================== */}
          {(activeModule === 'complaints' || activeModule === 'complaint-settings') &&
            canAccess(activeModule) && (
              <ComplaintsSuite
                currentUser={currentUser}
                onBanner={showBanner}
                syncTick={paymentSyncTickRef.current}
                initialSection={activeModule === 'complaint-settings' ? 'settings' : 'complaints'}
              />
            )}

          {/* ==============================================================
              MODULE 2: PAYMENT VERIFICATION QUEUE (Preserved + Inline Error)
             ============================================================== */}
          {activeModule === 'payments' && canAccess('payments') && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Payment Verification &amp; Bank Reconciliation
                  </h1>
                  <p className="text-xs text-slate-500">
                    Review customer-submitted UTRs and transaction receipts before clearing orders for manufacturing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateModule('pay-transactions')}
                  className="px-3.5 py-2 bg-[#0B2D5C] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Open Central Payment Ledger
                </button>
              </div>

              <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold">Strict Audit Protocol:</span>
                  <p>
                    Verify the UTR directly on ICICI Corporate Net Banking before approval. Approving automatically generates a sequential GST Tax Invoice and records an immutable audit log entry.
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50">
                  <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wide">
                    Payment Submissions ({orders.filter((o) => o.paymentProof).length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Order #</th>
                        <th className="py-3 px-4">Customer &amp; Enterprise</th>
                        <th className="py-3 px-4">Method &amp; UTR</th>
                        <th className="py-3 px-4 text-right">Order Value</th>
                        <th className="py-3 px-4 text-right">Claimed Paid</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders
                        .filter((o) => o.paymentProof)
                        .map((ord) => {
                          const proof = ord.paymentProof!;
                          const isApproved = ord.paymentStatus === 'Approved';

                          return (
                            <tr key={ord.id} className="hover:bg-slate-50/60">
                              <td className="py-3 px-4 font-mono font-bold text-slate-900">{ord.orderNumber}</td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-slate-900">{proof.customerName}</div>
                                <div className="text-[10px] text-slate-500">
                                  {ord.customer.companyName || proof.customerPhone}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span className="font-semibold text-slate-800">{proof.paymentMethod}</span>
                                <div className="font-mono text-[11px] text-blue-700 font-bold">{proof.utrNumber}</div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                                ₹{ord.netPayable.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                                ₹{proof.amount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span
                                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                    isApproved
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : proof.status === 'Rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {proof.status === 'Approved' ? 'Verified' : proof.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                {isApproved ? (
                                  <span className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1">
                                    <CheckCircle className="w-3.5 h-3.5" />
                                    <span>Verified</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setVerifyModalOrder(ord)}
                                    className="px-3 py-1 bg-[#1e3a8a] text-white font-bold rounded-lg text-xs hover:bg-blue-800 cursor-pointer"
                                  >
                                    Review Proof
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              MODULE 3: SALES ORDERS (Real-Time Status Pipeline & Email Alerts)
             ============================================================== */}
          {activeModule === 'orders' && canAccess('orders') && (
            <OrderManagementPanel
              orders={orders}
              invoices={invoices}
              canManageOrders={can('orders.manage')}
              canManageInvoices={can('invoices.manage')}
              isSuperAdmin={currentUser.role === 'super_admin' || currentUser.role === 'admin'}
              adminName={currentUser.name}
              onOrderUpdated={(updatedOrder) => {
                setOrders((prev) => upsertOrderInList(prev, updatedOrder));
              }}
              onOrderDeleted={(deletedOrderId, allTrashed) => {
                // Remove from the local list immediately so tab counters update at once,
                // then refresh server-authoritative orders (and invoices/payments so the
                // dependent-record cleanup is reflected across the whole dashboard).
                if (allTrashed && Array.isArray(deletedOrderId as any)) {
                  const ids = new Set(deletedOrderId as unknown as string[]);
                  setOrders((prev) => prev.filter((o) => !ids.has(o.id)));
                } else {
                  setOrders((prev) => prev.filter((o) => o.id !== deletedOrderId));
                }
                api.getOrders().then(setOrders).catch(() => {});
                if (can('invoices.manage')) api.getInvoices().then(setInvoices).catch(() => {});
                bumpPaymentSyncTick();
              }}
              onOpenInvoice={(inv) => {
                setSelectedInvoice(inv);
                setIsInvoiceModalOpen(true);
              }}
              onShowBanner={showBanner}
            />
          )}

          {/* ==============================================================
              MODULE 4: COMMERCIAL QUOTATIONS (Full Create/Edit/Status/Convert)
             ============================================================== */}
          {activeModule === 'quotations' && canAccess('quotations') && (
            <div className="space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Commercial Quotation Management
                  </h1>
                  <p className="text-xs text-slate-500">
                    Create multi-item GST quotations from the live catalog, manage revisions, and convert to Sales Orders or Invoices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingQuotation(null);
                    setPrefillLeadForQuote(null);
                    setQuotationBuilderOpen(true);
                  }}
                  className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Quotation</span>
                </button>
              </div>

              {/* Unified Filter Bar */}
              <RecordFilterBar
                search={quotationSearchQuery}
                onSearchChange={(val) => {
                  setQuotationSearchQuery(val);
                  setQuotationPage(1);
                }}
                searchPlaceholder="Search quote #, customer, company, phone, state..."
                status={quotationStatusFilter === 'ALL' ? 'all' : quotationStatusFilter}
                onStatusChange={(val) => {
                  setQuotationStatusFilter(val === 'all' ? 'ALL' : val);
                  setQuotationPage(1);
                }}
                statusOptions={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Sent', label: 'Sent' },
                  { value: 'Viewed', label: 'Viewed' },
                  { value: 'Accepted', label: 'Accepted' },
                  { value: 'Rejected', label: 'Rejected' },
                  { value: 'Expired', label: 'Expired' },
                  { value: 'Converted', label: 'Converted' },
                ]}
                archivedMode={quotationArchivedMode}
                onArchivedModeChange={(mode) => {
                  setQuotationArchivedMode(mode);
                  setQuotationPage(1);
                }}
                activeCount={quotationsPageData.activeCount}
                archivedCount={quotationsPageData.archivedCount}
                dateFrom={quotationDateFrom}
                onDateFromChange={(val) => {
                  setQuotationDateFrom(val);
                  setQuotationPage(1);
                }}
                dateTo={quotationDateTo}
                onDateToChange={(val) => {
                  setQuotationDateTo(val);
                  setQuotationPage(1);
                }}
                sortBy={quotationSortBy}
                sortDir={quotationSortDir}
                sortOptions={[
                  { value: 'date', label: 'Sort: Date' },
                  { value: 'amount', label: 'Sort: Total' },
                  { value: 'number', label: 'Sort: Quote #' },
                ]}
                onSortChange={(sb, sd) => {
                  setQuotationSortBy(sb);
                  setQuotationSortDir(sd);
                  setQuotationPage(1);
                }}
                onClearFilters={() => {
                  setQuotationSearchQuery('');
                  setQuotationStatusFilter('ALL');
                  setQuotationArchivedMode('active');
                  setQuotationDateFrom('');
                  setQuotationDateTo('');
                  setQuotationSortBy('date');
                  setQuotationSortDir('desc');
                  setQuotationPage(1);
                }}
              />

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Quote #</th>
                        <th className="py-3 px-4">Client &amp; Company</th>
                        <th className="py-3 px-4">Supply &amp; Validity</th>
                        <th className="py-3 px-4 text-right">Taxable</th>
                        <th className="py-3 px-4 text-right">Grand Total</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {quotationsPageData.items.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No quotations match your current search or filter.
                          </td>
                        </tr>
                      ) : (
                        quotationsPageData.items.map((qt) => (
                          <tr key={qt.id} className={qt.archived ? 'bg-amber-50/30 hover:bg-amber-50/50' : 'hover:bg-slate-50/60'}>
                            <td className="py-3 px-4">
                              <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{qt.quotationNumber}</span>
                                {qt.archived && (
                                  <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px]">
                                    Archived
                                  </span>
                                )}
                              </div>
                              {qt.version && qt.version > 1 && (
                                <span className="text-[10px] font-mono text-slate-400">Rev v{qt.version}</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">{qt.customerName}</div>
                              <div className="text-[10px] text-slate-500">{qt.companyName || qt.phone}</div>
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              <div>
                                {qt.placeOfSupply} {qt.isInterState ? '(IGST)' : '(CGST+SGST)'}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">Valid: {qt.validUntil}</div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              ₹{qt.taxableAmount.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black text-[#1e3a8a] tabular-nums">
                              ₹{qt.grandTotal.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <select
                                value={qt.status}
                                disabled={qt.status === 'Converted' || Boolean(qt.archived)}
                                onChange={(e) =>
                                  handleUpdateQuotationStatus(qt.id, e.target.value as Quotation['status'])
                                }
                                aria-label={`Status for ${qt.quotationNumber}`}
                                className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-800 disabled:opacity-60"
                              >
                                {['Draft', 'Sent', 'Viewed', 'Accepted', 'Rejected', 'Expired', 'Converted'].map(
                                  (st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  )
                                )}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQuotation(qt);
                                  setPrefillLeadForQuote(null);
                                  setQuotationBuilderOpen(true);
                                }}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Edit Quotation"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedQuotation(qt);
                                  setIsQuotationModalOpen(true);
                                }}
                                className="px-2 py-1 bg-[#1e3a8a] text-white rounded text-[11px] font-semibold hover:bg-blue-800 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Print</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateQuotation(qt.id)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Duplicate as Draft"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              {!qt.archived && qt.status !== 'Converted' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setConvertModalQuote({ quote: qt, target: 'order' })}
                                    className="px-2 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                                  >
                                    → Order
                                  </button>
                                  {can('invoices.manage') && (
                                    <button
                                      type="button"
                                      onClick={() => setConvertModalQuote({ quote: qt, target: 'invoice' })}
                                      className="px-2 py-1 bg-indigo-600 text-white rounded text-[11px] font-semibold hover:bg-indigo-700 cursor-pointer"
                                    >
                                      → Invoice
                                    </button>
                                  )}
                                </>
                              )}
                              {qt.archived ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreQuotation(qt)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Restore</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRecordConfirmTarget({
                                      entityType: 'quotation',
                                      entityId: qt.id,
                                      recordLabel: qt.quotationNumber,
                                      preferredMode: 'auto',
                                    })
                                  }
                                  className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Archive or Delete Quotation"
                                >
                                  <Archive className="w-3 h-3" />
                                  <span>Archive</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setRecordHistoryTarget({
                                    entityType: 'quotation',
                                    entityId: qt.id,
                                    recordLabel: qt.quotationNumber,
                                  })
                                }
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="View Revision & Audit History"
                              >
                                <History className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <RecordPaginationBar
                  page={quotationsPageData.page}
                  totalPages={quotationsPageData.totalPages}
                  totalCount={quotationsPageData.totalCount}
                  startIndex={quotationsPageData.startIndex}
                  endIndex={quotationsPageData.endIndex}
                  onPageChange={setQuotationPage}
                  itemLabel="quotations"
                />
              </div>
            </div>
          )}

          {/* ==============================================================
              MODULE 5: GST TAX INVOICES (Full Create/Edit/Pay/Cancel/E-Way Bill)
             ============================================================== */}
          {activeModule === 'invoices' && canAccess('invoices') && (
            <div className="space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    GST Tax Invoices &amp; Billing
                  </h1>
                  <p className="text-xs text-slate-500">
                    Create GST invoices with auto CGST/SGST vs IGST calculation, record payments, and initiate E-Way Bills.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canAccess('document-studio') && (
                    <button
                      type="button"
                      onClick={() => navigateModule('document-studio')}
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#5B2C83]" />
                      <span>Document Studio</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingInvoice(null);
                      setInvoiceBuilderOpen(true);
                    }}
                    className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create GST Invoice</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {['ALL', 'Draft', 'Finalized', 'Payment Pending', 'Partially Paid', 'Fully Paid', 'Cancelled'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setInvoiceStatusFilter(st);
                      setInvoicePage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      invoiceStatusFilter === st
                        ? 'bg-[#0F294D] text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <RecordFilterBar
                search={invoiceSearchQuery}
                onSearchChange={(val) => {
                  setInvoiceSearchQuery(val);
                  setInvoicePage(1);
                }}
                searchPlaceholder="Search Invoice #, Customer, Mobile, GSTIN, Vehicle..."
                dateFrom={invoiceDateFrom}
                onDateFromChange={(val) => {
                  setInvoiceDateFrom(val);
                  setInvoicePage(1);
                }}
                dateTo={invoiceDateTo}
                onDateToChange={(val) => {
                  setInvoiceDateTo(val);
                  setInvoicePage(1);
                }}
                sortBy={invoiceSortBy}
                sortDir={invoiceSortDir}
                sortOptions={[
                  { value: 'date', label: 'Sort: Date' },
                  { value: 'amount', label: 'Sort: Total' },
                  { value: 'number', label: 'Sort: Invoice #' },
                ]}
                onSortChange={(sb, sd) => {
                  setInvoiceSortBy(sb);
                  setInvoiceSortDir(sd);
                  setInvoicePage(1);
                }}
                onClearFilters={() => {
                  setInvoiceSearchQuery('');
                  setInvoiceStatusFilter('ALL');
                  setInvoiceDateFrom('');
                  setInvoiceDateTo('');
                  setInvoiceSortBy('date');
                  setInvoiceSortDir('desc');
                  setInvoicePage(1);
                }}
              />

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Invoice # &amp; History</th>
                        <th className="py-3 px-4">Date / Time / Vehicle</th>
                        <th className="py-3 px-4">Customer &amp; Mobile</th>
                        <th className="py-3 px-4 text-right">Total With Tax</th>
                        <th className="py-3 px-4 text-right">Deposit / Balance</th>
                        <th className="py-3 px-4 text-left">Payment Status &amp; Ledger</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoicesPageData.items.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No invoices match your current filter or search query.
                          </td>
                        </tr>
                      ) : invoicesPageData.items.map((inv) => {
                        const isDraftInv = Boolean(inv.isDraft) || inv.status === 'Draft';
                        const isFinalized = !isDraftInv && inv.status !== 'Cancelled';
                        const depositSummary = resolveInvoiceDepositFields(inv);
                        const confirmedReceived = Number(inv.paidAmount || 0);
                        const ledgerOutstanding = Math.max(0, Number((Number(inv.grandTotal || 0) - confirmedReceived).toFixed(2)));
                        const deliverySummary = isFinalized
                          ? computeInvoiceDeliverySummary(inv, challans)
                          : null;

                        return (
                          <tr key={inv.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4">
                              <div className="font-mono font-bold text-[#0F294D]">{inv.invoiceNumber}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                                {inv.version && inv.version > 1 && (
                                  <span className="font-mono font-semibold text-slate-600">v{inv.version}</span>
                                )}
                                {inv.createdBy && <span>By {inv.createdBy}</span>}
                                {inv.verificationToken && (
                                  <span className="text-emerald-700 font-mono">QR Active</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-mono text-slate-700">{inv.invoiceDate}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {inv.invoiceTime || '—'}
                                {inv.vehicleNumber ? ` • ${inv.vehicleNumber}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">{inv.customerName}</div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {inv.companyName ? `${inv.companyName} • ` : ''}
                                {inv.phone ? `${inv.phone} • ` : ''}
                                {inv.gstin || 'B2C / URP'}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="font-mono font-black text-slate-900 tabular-nums">
                                ₹{formatINRCurrency(inv.grandTotal)}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                                Excl: ₹{formatINRCurrency(inv.subtotal ?? inv.taxableTotal, false)} · GST: ₹{formatINRCurrency(inv.totalGst, false)}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="text-[11px] font-mono text-slate-700 tabular-nums">
                                Deposit: <strong className="text-slate-900">₹{formatINRCurrency(depositSummary.depositAmount)}</strong>
                              </div>
                              <div className="text-[11px] font-mono font-bold text-[#0F294D] tabular-nums">
                                Balance: ₹{formatINRCurrency(depositSummary.remainingBalance)}
                              </div>
                            </td>
                            <td className="py-3 px-4 space-y-0.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                                <span
                                  className={
                                    inv.status === 'Cancelled'
                                      ? 'text-rose-700'
                                      : inv.status === 'Draft'
                                      ? 'text-slate-600'
                                      : depositSummary.paymentStatus === 'Fully Paid'
                                      ? 'text-emerald-700'
                                      : depositSummary.paymentStatus === 'Partially Paid'
                                      ? 'text-amber-700'
                                      : 'text-slate-700'
                                  }
                                >
                                  {inv.status === 'Cancelled'
                                    ? 'Cancelled'
                                    : inv.status === 'Draft'
                                    ? `Draft · ${depositSummary.paymentStatus}`
                                    : depositSummary.paymentStatus}
                                </span>
                              </div>
                              {isFinalized && (
                                <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                                  Confirmed Ledger: ₹{formatINRCurrency(confirmedReceived, false)}
                                  {ledgerOutstanding > 0 ? ` · Due ₹${formatINRCurrency(ledgerOutstanding, false)}` : ' · Settled'}
                                </div>
                              )}
                              {deliverySummary && deliverySummary.linkedChallans.length > 0 && (
                                <div className="text-[10px] font-medium text-slate-500">
                                  {deliverySummary.deliveryProgressStatus} ({deliverySummary.totalDeliveredQty}/
                                  {deliverySummary.totalInvoicedQty})
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              {inv.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  aria-label={`Edit Invoice ${inv.invoiceNumber}`}
                                  onClick={() => {
                                    setEditingInvoice(inv);
                                    setInvoiceBuilderOpen(true);
                                  }}
                                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Edit Invoice"
                                >
                                  <Edit className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setIsInvoiceModalOpen(true);
                                }}
                                className="px-2.5 py-1 bg-[#1e3a8a] text-white rounded text-[11px] font-semibold hover:bg-blue-800 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>PDF</span>
                              </button>
                              {isFinalized && can('invoices.manage') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setChallanModalState({
                                      isOpen: true,
                                      sourceInvoice: inv,
                                      initialChallan: null,
                                      initialMode: 'form',
                                    })
                                  }
                                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Generate Delivery Challan (Full or Partial)"
                                >
                                  <ClipboardCheck className="w-3 h-3" />
                                  <span>Challan</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDuplicateInvoice(inv.id)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Duplicate as Draft"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              {isFinalized && (
                                <button
                                  type="button"
                                  onClick={() => openRecordPaymentModal(inv)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                    ledgerOutstanding > 0
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  }`}
                                  title="Record Confirmed Payment & View Payment Ledger History"
                                >
                                  <IndianRupee className="w-3 h-3" />
                                  <span>{ledgerOutstanding > 0 ? 'Pay' : 'Receipts'}</span>
                                </button>
                              )}
                              {isFinalized && can('ewaybill.manage') && (
                                <button
                                  type="button"
                                  onClick={() => handleGenerateEWayBillForInvoice(inv)}
                                  className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Prepare E-Way Bill from this Invoice"
                                >
                                  <Truck className="w-3 h-3" />
                                  <span>EWB</span>
                                </button>
                              )}
                              {isDraftInv && can('invoices.manage') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRecordConfirmTarget({
                                      entityType: 'invoice',
                                      entityId: inv.id,
                                      recordLabel: inv.invoiceNumber,
                                      preferredMode: 'delete',
                                    })
                                  }
                                  className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Delete Unissued Draft Invoice"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete Draft</span>
                                </button>
                              )}
                              {!isDraftInv && inv.status !== 'Cancelled' && can('invoices.cancel') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelInvoiceTarget(inv);
                                    setCancelReason('');
                                  }}
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Controlled Cancel (Audit Logged)"
                                >
                                  <Ban className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setRecordHistoryTarget({
                                    entityType: 'invoice',
                                    entityId: inv.id,
                                    recordLabel: inv.invoiceNumber,
                                  })
                                }
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="View Revision & Audit History"
                              >
                                <History className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <RecordPaginationBar
                  page={invoicesPageData.page}
                  totalPages={invoicesPageData.totalPages}
                  totalCount={invoicesPageData.totalCount}
                  startIndex={invoicesPageData.startIndex}
                  endIndex={invoicesPageData.endIndex}
                  onPageChange={setInvoicePage}
                  itemLabel="invoices"
                />
              </div>
            </div>
          )}

          {/* ==============================================================
              MODULE 5B: DELIVERY CHALLANS (Commercial Goods Dispatch)
             ============================================================== */}
          {activeModule === 'challans' && canAccess('challans') && (
            <div className="space-y-6">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Delivery Challans &amp; Goods Dispatch
                  </h1>
                  <p className="text-xs text-slate-500">
                    Issue Indian commercial Delivery Challans (linked to GST Invoices for full/partial dispatches or standalone) with receiver acknowledgements.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canAccess('document-studio') && (
                    <button
                      type="button"
                      onClick={() => navigateModule('document-studio')}
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#5B2C83]" />
                      <span>Challan Template</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setChallanModalState({
                        isOpen: true,
                        sourceInvoice: null,
                        initialChallan: null,
                        initialMode: 'form',
                      })
                    }
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Standalone Challan</span>
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Challans</div>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{challans.length}</div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Dispatched / Transit</div>
                  <div className="text-2xl font-black text-blue-700 mt-1 tabular-nums">
                    {challans.filter((c) => c.status === 'Dispatched').length}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Delivered / Ack</div>
                  <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">
                    {challans.filter((c) => c.status === 'Delivered' || c.status === 'Acknowledged').length}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Invoice-Linked</div>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {challans.filter((c) => Boolean(c.invoiceId || c.referenceInvoiceNo)).length}
                  </div>
                </div>
              </div>

              {/* Unified Filter Bar */}
              <RecordFilterBar
                search={challanSearchQuery}
                onSearchChange={(val) => {
                  setChallanSearchQuery(val);
                  setChallanPage(1);
                }}
                searchPlaceholder="Search challan #, invoice #, customer, vehicle, transporter..."
                status={challanStatusFilter === 'ALL' ? 'all' : challanStatusFilter}
                onStatusChange={(val) => {
                  setChallanStatusFilter(val === 'all' ? 'ALL' : val);
                  setChallanPage(1);
                }}
                statusOptions={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Issued', label: 'Issued' },
                  { value: 'Dispatched', label: 'Dispatched' },
                  { value: 'Delivered', label: 'Delivered' },
                  { value: 'Acknowledged', label: 'Acknowledged' },
                  { value: 'Cancelled', label: 'Cancelled' },
                ]}
                archivedMode={challanArchivedMode}
                onArchivedModeChange={(mode) => {
                  setChallanArchivedMode(mode);
                  setChallanPage(1);
                }}
                activeCount={challansPageData.activeCount}
                archivedCount={challansPageData.archivedCount}
                dateFrom={challanDateFrom}
                onDateFromChange={(val) => {
                  setChallanDateFrom(val);
                  setChallanPage(1);
                }}
                dateTo={challanDateTo}
                onDateToChange={(val) => {
                  setChallanDateTo(val);
                  setChallanPage(1);
                }}
                sortBy={challanSortBy}
                sortDir={challanSortDir}
                sortOptions={[
                  { value: 'date', label: 'Sort: Date' },
                  { value: 'number', label: 'Sort: Challan #' },
                  { value: 'qty', label: 'Sort: Qty' },
                ]}
                onSortChange={(sb, sd) => {
                  setChallanSortBy(sb);
                  setChallanSortDir(sd);
                  setChallanPage(1);
                }}
                onClearFilters={() => {
                  setChallanSearchQuery('');
                  setChallanStatusFilter('ALL');
                  setChallanArchivedMode('active');
                  setChallanDateFrom('');
                  setChallanDateTo('');
                  setChallanSortBy('date');
                  setChallanSortDir('desc');
                  setChallanPage(1);
                }}
              />

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Challan #</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Consignee / Customer</th>
                        <th className="py-3 px-4">Ref Invoice</th>
                        <th className="py-3 px-4">Vehicle &amp; Transporter</th>
                        <th className="py-3 px-4 text-right">Total Qty</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {challansPageData.items.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-500">
                            No Delivery Challans match your current filter. Create a standalone challan or click &quot;Challan&quot; on any finalized GST Invoice.
                          </td>
                        </tr>
                      ) : (
                        challansPageData.items.map((dc) => (
                          <tr key={dc.id} className={dc.archived ? 'bg-amber-50/30 hover:bg-amber-50/50' : 'hover:bg-slate-50/60'}>
                            <td className="py-3 px-4">
                              <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{dc.challanNumber}</span>
                                {dc.archived && (
                                  <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px]">
                                    Archived
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500">{dc.reasonForTransportation || 'Supply'}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600">{dc.challanDate || dc.date || '—'}</td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">{dc.customerName}</div>
                              <div className="text-[10px] text-slate-500">
                                {dc.companyName || dc.phone || dc.mobileNumber || '—'}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700">
                              {dc.referenceInvoiceNo ? (
                                <span>{dc.referenceInvoiceNo}</span>
                              ) : (
                                <span className="text-slate-400">Standalone</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-mono text-slate-800">{dc.vehicleNumber || '—'}</div>
                              <div className="text-[10px] text-slate-500">{dc.transporterName || dc.transportDetails || ''}</div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                              {dc.totalQuantity}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  dc.status === 'Delivered' || dc.status === 'Acknowledged'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : dc.status === 'Dispatched'
                                    ? 'bg-blue-100 text-blue-800'
                                    : dc.status === 'Cancelled'
                                    ? 'bg-rose-100 text-rose-800'
                                    : dc.status === 'Draft'
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {dc.status}
                              </span>
                              {dc.receiverName && (
                                <div className="text-[10px] text-emerald-700 mt-0.5">Ack: {dc.receiverName}</div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                              {(dc.status === 'Draft' || dc.status === 'Issued') && !dc.archived && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setChallanModalState({
                                      isOpen: true,
                                      sourceInvoice: dc.invoiceId
                                        ? invoices.find((i) => i.id === dc.invoiceId) || null
                                        : null,
                                      initialChallan: dc,
                                      initialMode: 'form',
                                    })
                                  }
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setChallanModalState({
                                    isOpen: true,
                                    sourceInvoice: dc.invoiceId
                                      ? invoices.find((i) => i.id === dc.invoiceId) || null
                                      : null,
                                    initialChallan: dc,
                                    initialMode: 'preview',
                                  })
                                }
                                className="px-2.5 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>View / Dispatch</span>
                              </button>
                              {dc.archived ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreChallan(dc)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Restore</span>
                                </button>
                              ) : (
                                <>
                                  {dc.status !== 'Cancelled' && dc.status !== 'Delivered' && dc.status !== 'Acknowledged' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRecordConfirmTarget({
                                          entityType: 'challan',
                                          entityId: dc.id,
                                          recordLabel: dc.challanNumber,
                                          preferredMode: 'cancel',
                                        })
                                      }
                                      className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      title="Controlled Cancel Challan"
                                    >
                                      <Ban className="w-3 h-3" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRecordConfirmTarget({
                                        entityType: 'challan',
                                        entityId: dc.id,
                                        recordLabel: dc.challanNumber,
                                        preferredMode: 'archive',
                                      })
                                    }
                                    className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="Archive Delivery Challan"
                                  >
                                    <Archive className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setRecordHistoryTarget({
                                    entityType: 'challan',
                                    entityId: dc.id,
                                    recordLabel: dc.challanNumber,
                                  })
                                }
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="View Audit History"
                              >
                                <History className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <RecordPaginationBar
                  page={challansPageData.page}
                  totalPages={challansPageData.totalPages}
                  totalCount={challansPageData.totalCount}
                  startIndex={challansPageData.startIndex}
                  endIndex={challansPageData.endIndex}
                  onPageChange={setChallanPage}
                  itemLabel="challans"
                />
              </div>
            </div>
          )}

          {/* ==============================================================
              MODULE 5C: DOCUMENT STUDIO & TEMPLATE ENGINE
             ============================================================== */}
          {activeModule === 'document-studio' && canAccess('document-studio') && (
            <DocumentStudioAdmin
              settings={settings}
              studioConfig={
                studioConfig || {
                  templates: getDefaultDocumentTemplates(),
                  signatures: [],
                  termsTemplates: getDefaultTermsTemplates(),
                  bankAccounts: getDefaultBankAccounts(settings),
                  numbering: getDefaultDocumentNumbering(),
                }
              }
              canManageSignatures={
                can('settings.manage') || can('invoices.manage') || can('quotations.manage')
              }
              onStudioConfigChange={(cfg) => setStudioConfig(cfg)}
            />
          )}

          {/* ==============================================================
              MODULE 6: ACCOUNTING ERP SUITE (Sales/Purchases/Reports)
             ============================================================== */}
          {(activeModule === 'erp' ||
            activeModule === 'purchases' ||
            activeModule === 'reports') &&
            canAccess(activeModule) && (
              <AccountingErpSuite
                key={activeModule}
                invoices={invoices}
                products={products.filter((p) => !p.archived)}
                suppliers={suppliers}
                purchaseOrders={purchaseOrders}
                initialSubTab={
                  activeModule === 'purchases'
                    ? 'purchases'
                    : activeModule === 'reports'
                    ? 'gst_reports'
                    : 'sales_register'
                }
                onRefreshParent={refreshAllData}
                onOpenInvoiceModal={() => {
                  setEditingInvoice(null);
                  setInvoiceBuilderOpen(true);
                }}
                onViewInvoice={(inv) => {
                  setSelectedInvoice(inv);
                  setIsInvoiceModalOpen(true);
                }}
                onEditInvoice={(inv) => {
                  setEditingInvoice(inv);
                  setInvoiceBuilderOpen(true);
                }}
              />
            )}

          {/* ==============================================================
              MODULE 7: E-WAY BILL MANAGEMENT
             ============================================================== */}
          {activeModule === 'eway-bill' && canAccess('eway-bill') && (
            <EWayBillAdmin
              invoices={invoices}
              settings={settings}
              canConfigureRules={can('ewaybill.config')}
              preselectedInvoiceId={preselectedEwbInvoiceId}
              onClearPreselected={() => setPreselectedEwbInvoiceId(null)}
            />
          )}

          {/* ==============================================================
              MODULE 8: SALES MANAGER CRM SUITE
             ============================================================== */}
          {activeModule === 'crm' && canAccess('crm') && (
            <SalesManagerSuite
              leads={crmLeads}
              quotations={quotations}
              orders={orders}
              actorName={currentUser.name}
              onRefresh={refreshAllData}
              onCreateQuotationForLead={(lead) => {
                setEditingQuotation(null);
                setPrefillLeadForQuote(lead);
                setQuotationBuilderOpen(true);
              }}
            />
          )}

          {/* ==============================================================
              MODULE 9: PRODUCT & INVENTORY MANAGEMENT SUITE (7 Sections + 3D Showroom)
             ============================================================== */}
          {(activeModule === 'products' ||
            activeModule === 'products-catalog' ||
            activeModule === 'inventory' ||
            activeModule === 'products-categories' ||
            activeModule === 'products-media' ||
            activeModule === 'products-3d-models' ||
            activeModule === 'products-history' ||
            activeModule === 'products-archived') &&
            canAccess(activeModule) && (
              <ProductManagementSuite
                section={
                  (activeModule === 'inventory'
                    ? 'inventory'
                    : activeModule === 'products-categories'
                    ? 'categories'
                    : activeModule === 'products-media'
                    ? 'media'
                    : activeModule === 'products-3d-models'
                    ? 'models3d'
                    : activeModule === 'products-history'
                    ? 'history'
                    : activeModule === 'products-archived'
                    ? 'archived'
                    : 'catalog') as ProductSuiteSection
                }
                products={products}
                categories={categories}
                stockMovements={stockMovements}
                currentUser={currentUser}
                onRefreshAll={refreshAllData}
                onCategoriesUpdated={onCategoriesUpdated}
                onOpenShowroom3D={
                  canAccess('showroom-3d') ? () => navigateModule('showroom-3d') : undefined
                }
                onPreviewWebsiteCatalog={() => onNavigateWebsite('catalog')}
                onNotify={(msg, type = 'success') => showBanner(msg, type)}
              />
            )}

          {/* ==============================================================
              MODULE 10: SUPER ADMIN WEBSITE MANAGEMENT (7 Pages + Global + History)
             ============================================================== */}
          {(activeModule === 'web-home' ||
            activeModule === 'web-about' ||
            activeModule === 'web-products' ||
            activeModule === 'web-ice-cream' ||
            activeModule === 'web-industrial' ||
            activeModule === 'web-showroom' ||
            activeModule === 'web-contact' ||
            activeModule === 'web-global' ||
            activeModule === 'web-footer' ||
            activeModule === 'web-history') &&
            canAccess(activeModule) && (
              <WebsiteManagementSuite
                section={
                  (activeModule === 'web-home'
                    ? 'home'
                    : activeModule === 'web-about'
                    ? 'about'
                    : activeModule === 'web-products'
                    ? 'products'
                    : activeModule === 'web-ice-cream'
                    ? 'ice-cream-machine'
                    : activeModule === 'web-industrial'
                    ? 'industrial-machinery'
                    : activeModule === 'web-showroom'
                    ? '3d-showroom'
                    : activeModule === 'web-contact'
                    ? 'contact'
                    : activeModule === 'web-global'
                    ? 'global'
                    : activeModule === 'web-footer'
                    ? 'footer'
                    : 'history') as WebsiteSuiteSection
                }
                initialGlobalSubTab={activeModule === 'web-global' ? websiteGlobalSubTab : undefined}
                currentUser={currentUser}
                products={products}
                categories={categories}
                stockMovements={stockMovements}
                settings={settings}
                onRefreshAll={refreshAllData}
                onSettingsUpdated={onSettingsUpdated}
                onCmsPublished={onCmsPublished}
                onWebsiteBundlePublished={onWebsiteBundlePublished}
                onCategoriesUpdated={onCategoriesUpdated}
                onNavigateWebsite={onNavigateWebsite}
                onNotify={(msg, type = 'success') => showBanner(msg, type)}
              />
            )}

          {/* ==============================================================
              MODULE 10A: SUPER ADMIN MEDIA LIBRARY & IMAGE/VIDEO MANAGER
             ============================================================== */}
          {activeModule === 'web-media-library' && canAccess('web-media-library') && (
            <MediaLibrarySuite
              currentUser={currentUser}
              onMediaPublished={async () => {
                await refreshAllData();
                const [bundle, freshSettings] = await Promise.all([
                  api.getPublishedWebsiteBundle().catch(() => null),
                  api.getSettings().catch(() => null),
                ]);
                if (bundle) onWebsiteBundlePublished?.(bundle);
                if (freshSettings) onSettingsUpdated(freshSettings);
              }}
              onNotify={(msg, type = 'success') => showBanner(msg, type)}
            />
          )}

          {/* ==============================================================
              MODULE 10A-2: DYNAMIC CINEMATIC BACKGROUND VIDEO MANAGER
             ============================================================== */}
          {activeModule === 'web-cinematic-videos' && canAccess('web-cinematic-videos') && (
            <CinematicVideoManagementSuite
              canManage={hasEmployeePermission(currentUser, 'cinematic_videos.manage')}
            />
          )}

          {/* ==============================================================
              MODULE 10A-3: 3D CINEMATIC CHEF WELCOME EXPERIENCE MANAGER
             ============================================================== */}
          {activeModule === 'web-chef-welcome' && canAccess('web-chef-welcome') && (
            <CinematicChefWelcomeAdminPanel
              currentUser={currentUser}
              settings={settings}
              onNotify={(msg, type = 'success') => showBanner(msg, type)}
              onPublishedChange={(cfg) => onChefWelcomePublished?.(cfg)}
            />
          )}

          {/* ==============================================================
              MODULE 10B: WELCOME POPUP, LATEST OFFERS & ANNOUNCEMENTS
             ============================================================== */}
          {activeModule === 'web-welcome-popup' && canAccess('web-welcome-popup') && (
            <WelcomePopupAdminSuite
              currentUser={currentUser}
              products={products}
              categories={categories}
              whatsappNumber={settings.whatsappChat?.phoneNumber || '919431892187'}
              onUpdated={() => {
                onWelcomePopupUpdated?.();
              }}
            />
          )}

          {activeModule === 'website' && canAccess('website') && (
            <WebsiteCmsAdmin
              onCmsPublished={(published) => {
                onCmsPublished?.(published);
                showBanner('Website Content CMS changes published live to storefront.');
              }}
              onOpenSettingsTab={() => navigateModule('settings')}
              onOpenAboutCmsTab={() => navigateModule('web-about')}
            />
          )}

          {/* ==============================================================
              MODULE 10B: SUPER ADMIN WHATSAPP LIVE CHAT SETTINGS
             ============================================================== */}
          {activeModule === 'whatsapp-chat' && canAccess('whatsapp-chat') && (
            <WhatsAppSettingsAdmin
              currentUser={currentUser}
              settings={settings}
              onSettingsUpdated={onSettingsUpdated}
              onNotify={(msg, type = 'success') => showBanner(msg, type)}
            />
          )}

          {/* ==============================================================
              MODULE 10C: SUPER ADMIN CLIENT TESTIMONIALS MANAGEMENT
             ============================================================== */}
          {activeModule === 'testimonials' && canAccess('testimonials') && (
            <ClientTestimonialsAdmin onTestimonialsChanged={onTestimonialsUpdated} />
          )}

          {/* Trusted Brands Manager (Website Management) */}
          {activeModule === 'trusted-brands' && canAccess('trusted-brands') && <TrustedBrandsAdmin />}

          {/* Customer Product Reviews (Website Management) */}
          {activeModule === 'product-reviews' && canAccess('product-reviews') && (
            <ProductReviewsAdmin onNotify={(msg, type) => showBanner(msg, type || 'success')} />
          )}

          {/* ==============================================================
              MODULE 11: STAFF, ROLES, LOGIN HISTORY & SAFE DB BACKUP (Super Admin)
             ============================================================== */}
          {activeModule === 'staff' && canAccess('staff') && <StaffRolesAdmin />}

          {/* ==============================================================
              MODULE 12: COMPANY PROFILE & BANKING SETTINGS (Preserved)
             ============================================================== */}
          {activeModule === 'settings' && canAccess('settings') && (
            <div className="max-w-4xl space-y-6">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Company Profile / Business Information &amp; Settings
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage the official company logo, Manufacturing Unit, Corporate Office, Branch Office, contact numbers, official email, and authorized banking details.
                </p>
              </div>

              {settingsErrorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{settingsErrorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 text-xs">
                {/* 1. Logo */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      1. Official Company Logo
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditableSettings((prev) => ({
                          ...prev,
                          logoUrl: OFFICIAL_LOGO_URL,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset to Official Logo</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-5 flex items-center justify-around gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="text-center space-y-1">
                        <div className="bg-white p-2.5 rounded-xl border border-slate-200 inline-flex items-center justify-center">
                          <img
                            src={resolveLogoUrl(editableSettings.logoUrl)}
                            alt="Light background logo preview"
                            className="h-14 w-auto object-contain"
                          />
                        </div>
                        <span className="block text-[10px] text-slate-500 font-medium">Header / Print</span>
                      </div>
                      <div className="text-center space-y-1">
                        <div className="bg-slate-900 p-2.5 rounded-xl inline-flex items-center justify-center">
                          <div className="bg-white rounded-lg p-1.5 inline-flex items-center justify-center">
                            <img
                              src={resolveLogoUrl(editableSettings.logoUrl)}
                              alt="Dark surface logo preview"
                              className="h-12 w-auto object-contain"
                            />
                          </div>
                        </div>
                        <span className="block text-[10px] text-slate-500 font-medium">Dark Footer</span>
                      </div>
                    </div>

                    <div className="md:col-span-7 space-y-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-[#1e3a8a] border border-blue-200 rounded-lg font-bold cursor-pointer transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload / Replace Company Logo</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            onChange={handleLogoFileUpload}
                            className="hidden"
                          />
                        </label>
                        <span className="text-[11px] text-slate-500">PNG recommended (max 5MB)</span>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Logo Asset URL</label>
                        <input
                          type="text"
                          value={editableSettings.logoUrl || ''}
                          onChange={(e) => setEditableSettings({ ...editableSettings, logoUrl: e.target.value })}
                          placeholder={OFFICIAL_LOGO_URL}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Identity & Tax */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                    2. Company Identity &amp; Tax Registration
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Company Legal Name *</label>
                      <input
                        type="text"
                        required
                        value={editableSettings.companyName}
                        onChange={(e) => setEditableSettings({ ...editableSettings, companyName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Brand Tagline</label>
                      <input
                        type="text"
                        value={editableSettings.tagline}
                        onChange={(e) => setEditableSettings({ ...editableSettings, tagline: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                      <input
                        type="text"
                        value={editableSettings.gstin}
                        onChange={(e) => setEditableSettings({ ...editableSettings, gstin: e.target.value.toUpperCase() })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">PAN Number</label>
                      <input
                        type="text"
                        value={editableSettings.panNumber}
                        onChange={(e) => setEditableSettings({ ...editableSettings, panNumber: e.target.value.toUpperCase() })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Addresses */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-700" />
                      <span>3. Official Company Addresses</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditableSettings((prev) => ({
                          ...prev,
                          manufacturingUnitAddress: OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress,
                          corporateOfficeAddress: OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress,
                          branchOfficeAddress: OFFICIAL_COMPANY_PROFILE.branchOfficeAddress,
                          phone: OFFICIAL_COMPANY_PROFILE.phone,
                          altPhone: OFFICIAL_COMPANY_PROFILE.altPhone,
                          email: OFFICIAL_COMPANY_PROFILE.email,
                        }))
                      }
                      className="text-[11px] font-semibold text-slate-600 hover:text-blue-700 cursor-pointer"
                    >
                      Restore Official Defaults
                    </button>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="admin-manufacturing-address" className="block font-semibold text-slate-700 mb-1">
                        Manufacturing Unit Address *
                      </label>
                      <textarea
                        id="admin-manufacturing-address"
                        required
                        rows={2}
                        value={editableSettings.manufacturingUnitAddress || ''}
                        onChange={(e) =>
                          setEditableSettings({ ...editableSettings, manufacturingUnitAddress: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-corporate-address" className="block font-semibold text-slate-700 mb-1">
                        Corporate Office Address *
                      </label>
                      <textarea
                        id="admin-corporate-address"
                        required
                        rows={2}
                        value={editableSettings.corporateOfficeAddress || ''}
                        onChange={(e) =>
                          setEditableSettings({ ...editableSettings, corporateOfficeAddress: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-branch-address" className="block font-semibold text-slate-700 mb-1">
                        Branch Office Address *
                      </label>
                      <textarea
                        id="admin-branch-address"
                        required
                        rows={2}
                        value={editableSettings.branchOfficeAddress || ''}
                        onChange={(e) =>
                          setEditableSettings({ ...editableSettings, branchOfficeAddress: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Contacts */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-700" />
                    <span>4. Official Contact Numbers &amp; Email ID</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="admin-primary-phone" className="block font-semibold text-slate-700 mb-1">
                        Primary Contact Number *
                      </label>
                      <input
                        id="admin-primary-phone"
                        type="tel"
                        required
                        value={editableSettings.phone}
                        onChange={(e) => setEditableSettings({ ...editableSettings, phone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-secondary-phone" className="block font-semibold text-slate-700 mb-1">
                        Secondary Contact Number
                      </label>
                      <input
                        id="admin-secondary-phone"
                        type="tel"
                        value={editableSettings.altPhone}
                        onChange={(e) => setEditableSettings({ ...editableSettings, altPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-official-email" className="block font-semibold text-slate-700 mb-1">
                        Official Email ID *
                      </label>
                      <input
                        id="admin-official-email"
                        type="email"
                        required
                        value={editableSettings.email}
                        onChange={(e) => setEditableSettings({ ...editableSettings, email: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium"
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Banking */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                    5. Authorized Banking &amp; UPI Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
                      <input
                        type="text"
                        value={editableSettings.bankName}
                        onChange={(e) => setEditableSettings({ ...editableSettings, bankName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Beneficiary Account Name</label>
                      <input
                        type="text"
                        value={editableSettings.accountHolder}
                        onChange={(e) => setEditableSettings({ ...editableSettings, accountHolder: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Current Account Number</label>
                      <input
                        type="text"
                        value={editableSettings.accountNumber}
                        onChange={(e) => setEditableSettings({ ...editableSettings, accountNumber: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">IFSC Code</label>
                      <input
                        type="text"
                        value={editableSettings.ifscCode}
                        onChange={(e) => setEditableSettings({ ...editableSettings, ifscCode: e.target.value.toUpperCase() })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Authorized UPI ID</label>
                      <input
                        type="text"
                        value={editableSettings.upiId}
                        onChange={(e) => setEditableSettings({ ...editableSettings, upiId: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-emerald-800 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bank Branch</label>
                      <input
                        type="text"
                        value={editableSettings.branch}
                        onChange={(e) => setEditableSettings({ ...editableSettings, branch: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    {isSettingsDirty ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                        Unsaved Changes — click Save before switching modules
                      </span>
                    ) : (
                      <span className="text-slate-400">All company profile settings are up to date.</span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="px-6 py-2.5 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-800 disabled:opacity-60 flex items-center gap-1.5 text-xs cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingSettings ? 'Saving Changes...' : 'Save Company Profile & Settings'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ==============================================================
              MODULE 13: SYSTEM AUDIT LOGS (Super Admin)
             ============================================================== */}
          {activeModule === 'audit' && canAccess('audit') && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  System Audit Logs &amp; Governance Trail
                </h1>
                <p className="text-xs text-slate-500">
                  Chronological record of logins, payment verifications, CMS publishes, invoices, cancellations, and ERP updates.
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="divide-y divide-slate-100 text-xs">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="p-4 hover:bg-slate-50 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-slate-400">
                            {new Date(log.timestamp).toLocaleString('en-IN')}
                          </span>
                          <span className="font-bold text-slate-800 font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded">
                            {log.action}
                          </span>
                        </div>
                        <p className="text-slate-700">{log.details}</p>
                      </div>
                      <div className="text-right text-[11px] shrink-0">
                        <span className="font-bold text-slate-900 block">{log.actorName}</span>
                        <span className="text-slate-400 font-mono">{log.actorRole}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              PRESERVED SPECIALIZED ADMIN MODULES
             ============================================================== */}
          {activeModule === 'machinery' && canAccess('machinery') && (
            <IndustrialMachineryAdmin
              products={products}
              currentUser={currentUser}
              settings={settings}
              onRefreshProducts={refreshAllData}
              onNavigateWebsite={onNavigateWebsite}
            />
          )}

          {activeModule === 'ice-cream-machinery' && canAccess('ice-cream-machinery') && (
            <IceCreamMachineryAdmin
              products={products}
              currentUser={currentUser}
              settings={settings}
              onRefreshProducts={refreshAllData}
              onNavigateWebsite={onNavigateWebsite}
            />
          )}

          {activeModule === 'about' && canAccess('about') && (
            <AboutUsManagement
              currentUser={currentUser}
              onNavigateWebsite={onNavigateWebsite}
            />
          )}

          {activeModule === 'customers' && canAccess('customers') && (
            <CustomerMasterAdmin
              canOpenWishlistAnalytics={canAccess('wishlist-compare')}
              onOpenWishlistAnalytics={() => navigateModule('wishlist-compare')}
              onNotify={(msg, type) => showBanner(msg, type || 'success')}
              canEdit={hasEmployeePermission(currentUser, 'customers.manage')}
              isSuperAdmin={currentUser.role === 'super_admin' || currentUser.role === 'admin'}
            />
          )}

          {activeModule === 'wishlist-compare' && canAccess('wishlist-compare') && (
            <WishlistCompareAdmin
              currentUser={currentUser}
              onSettingsUpdated={onCompareLimitUpdated}
            />
          )}

          {activeModule === 'customer-carts' && canAccess('customer-carts') && (
            <CustomerCartAdmin onShowToast={(msg) => showBanner(msg, 'success')} />
          )}

          {activeModule === 'showroom-3d' && canAccess('showroom-3d') && (
            <Showroom3DAdmin
              products={products}
              categories={categories}
              onRefresh={refreshAllData}
              onSuccess={(msg) => showBanner(msg, 'success')}
              onOpenQuotationsTab={() => navigateModule('quotations')}
              adminName={currentUser.name}
            />
          )}

          {activeModule.startsWith('adm-') && canAccess(activeModule) && (
            <AdministrationSuite
              section={activeModule as AdministrationSectionKey}
              onSelectSection={(sec) => navigateModule(sec)}
              currentUser={currentUser}
              companySettings={settings}
              onNotify={showBanner}
            />
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* ==============================================================
          INLINE MODALS (Zero window.alert / window.confirm / window.prompt)
         ============================================================== */}

      {/* Payment Verification Review Modal */}
      {verifyModalOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Verify Payment for {verifyModalOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {verifyModalOrder.customer.fullName} ({verifyModalOrder.customer.companyName})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyModalOrder(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Expected Order Payable:</span>
                <span className="font-bold font-mono text-slate-900">
                  ₹{verifyModalOrder.netPayable.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Claimed Amount:</span>
                <span className="font-bold font-mono text-emerald-700">
                  ₹{(verifyModalOrder.paymentProof?.amount || verifyModalOrder.netPayable).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">UTR / Reference:</span>
                <span className="font-mono font-bold text-blue-700">{verifyModalOrder.paymentProof?.utrNumber}</span>
              </div>
            </div>

            {verifyModalOrder.paymentProof?.screenshotUrl && (
              <div className="border border-slate-200 rounded-lg p-2 bg-slate-50">
                <img
                  src={verifyModalOrder.paymentProof.screenshotUrl}
                  alt="Payment Proof Receipt"
                  className="max-h-48 mx-auto rounded object-contain"
                />
              </div>
            )}

            <div className="space-y-1 text-xs">
              <label className="font-semibold text-slate-700 block">Bank Credit Verification Notes</label>
              <input
                type="text"
                value={adminVerifyNotes}
                onChange={(e) => setAdminVerifyNotes(e.target.value)}
                placeholder="e.g. Verified in ICICI Corporate statement"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex gap-3">
              <button
                type="button"
                onClick={() => handleVerifyPayment(verifyModalOrder.id, 'reject')}
                disabled={isVerifying}
                className="flex-1 py-2.5 px-3 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-xl border border-red-200 text-xs cursor-pointer"
              >
                Reject Payment
              </button>
              <button
                type="button"
                onClick={() => handleVerifyPayment(verifyModalOrder.id, 'approve')}
                disabled={isVerifying}
                className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Confirm Credit &amp; Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Dispatch Modal */}
      {dispatchModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDispatch}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">
                Dispatch Order {dispatchModalOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setDispatchModalOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Logistics / Courier Partner *</label>
                <input
                  type="text"
                  required
                  value={dispatchCourier}
                  onChange={(e) => setDispatchCourier(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tracking / LR Docket Number *</label>
                <input
                  type="text"
                  required
                  value={dispatchTracking}
                  onChange={(e) => setDispatchTracking(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDispatchModalOrder(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isDispatching}
                className="px-4 py-2 bg-[#1e3a8a] text-white font-bold rounded-lg cursor-pointer"
              >
                {isDispatching ? 'Updating...' : 'Confirm Dispatch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline Convert Quotation Confirmation Modal */}
      {convertModalQuote && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="text-sm font-black text-slate-900">
              Convert {convertModalQuote.quote.quotationNumber} to{' '}
              {convertModalQuote.target === 'order' ? 'Sales Order' : 'GST Tax Invoice'}?
            </h3>
            <p className="text-slate-600 leading-relaxed">
              This will generate a linked{' '}
              <strong>{convertModalQuote.target === 'order' ? 'Sales Order' : 'GST Tax Invoice'}</strong>{' '}
              for <strong>{convertModalQuote.quote.customerName}</strong> totaling{' '}
              <strong className="font-mono">
                ₹{convertModalQuote.quote.grandTotal.toLocaleString('en-IN')}
              </strong>{' '}
              and mark the quotation as Converted.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConvertModalQuote(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConverting}
                onClick={handleConfirmQuoteConversion}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
              >
                {isConverting ? 'Converting...' : 'Confirm Conversion'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Controlled Invoice Cancellation Modal (Audit Reason Required) */}
      {cancelInvoiceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancelInvoice}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-rose-800">
                Cancel Invoice {cancelInvoiceTarget.invoiceNumber}
              </h3>
              <button
                type="button"
                onClick={() => setCancelInvoiceTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              GST invoices are never permanently deleted. Cancelling preserves the audit record and excludes it from active sales totals.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mandatory Cancellation Reason *</label>
              <textarea
                required
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Duplicate entry or revised buyer GSTIN"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCancelInvoiceTarget(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
              >
                Keep Invoice
              </button>
              <button
                type="submit"
                disabled={isCancellingInvoice}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
              >
                {isCancellingInvoice ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Confirmed Payment Received & Payment Ledger History Modal */}
      {recordPayInvoice && (() => {
        const payDepositSummary = resolveInvoiceDepositFields(recordPayInvoice);
        const confirmedPaid = Number(recordPayInvoice.paidAmount || 0);
        const ledgerOutstanding = Math.max(
          0,
          Number((Number(recordPayInvoice.grandTotal || 0) - confirmedPaid).toFixed(2))
        );
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs my-8">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Confirmed Payment Ledger — {recordPayInvoice.invoiceNumber}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {recordPayInvoice.companyName || recordPayInvoice.customerName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRecordPayInvoice(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Close payment ledger modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Ledger Totals vs Document Deposit Clarity */}
              <div className="grid grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Total With Tax</div>
                  <div className="font-mono tabular-nums font-black text-slate-900 text-sm">
                    ₹{formatINRCurrency(recordPayInvoice.grandTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Confirmed Received</div>
                  <div className="font-mono tabular-nums font-black text-emerald-700 text-sm">
                    ₹{formatINRCurrency(confirmedPaid)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Ledger Outstanding</div>
                  <div className="font-mono tabular-nums font-black text-[#0F294D] text-sm">
                    ₹{formatINRCurrency(ledgerOutstanding)}
                  </div>
                </div>
              </div>

              <div className="px-3 py-2 bg-[#EEF3F9] border border-slate-200 rounded-lg text-[11px] text-[#0F294D]">
                Invoice Document Deposit: <strong className="font-mono">₹{formatINRCurrency(payDepositSummary.depositAmount)}</strong> ({payDepositSummary.paymentStatus}). Kept separate from confirmed payment entries to prevent double-counting.
              </div>

              {ledgerOutstanding > 0 ? (
                <form onSubmit={handleConfirmRecordInvoicePayment} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Amount Received (₹) *</label>
                      <input
                        type="number"
                        required
                        min={0.01}
                        max={ledgerOutstanding}
                        step="0.01"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Date *</label>
                      <input
                        type="date"
                        required
                        value={payDate}
                        onChange={(e) => setPayDate(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Mode *</label>
                      <select
                        value={payMode}
                        onChange={(e) => setPayMode(e.target.value as PaymentLedgerEntry['paymentMode'])}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="NEFT">NEFT</option>
                        <option value="RTGS">RTGS</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="UPI">UPI</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Transaction Reference (UTR / Cheque #)</label>
                      <input
                        type="text"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder="e.g. ICICI-UTR-983412"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Remarks</label>
                      <input
                        type="text"
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        placeholder="e.g. Confirmed advance receipt"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setRecordPayInvoice(null)}
                      className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isRecordingPay}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {isRecordingPay ? 'Recording...' : 'Record Confirmed Payment'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between px-3 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 font-semibold">
                  <span>Full invoice amount has been confirmed in the Payment Ledger.</span>
                  <button
                    type="button"
                    onClick={() => setRecordPayInvoice(null)}
                    className="px-3 py-1 bg-white border border-emerald-300 text-emerald-800 rounded-lg font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              )}

              {/* Confirmed Payment History */}
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="font-bold text-slate-800 flex items-center justify-between">
                  <span>Confirmed Payment History ({invoicePaymentHistory.length})</span>
                  {loadingInvoicePayments && <span className="text-slate-400 font-normal">Loading...</span>}
                </div>
                {invoicePaymentHistory.length === 0 ? (
                  <p className="text-slate-500 text-[11px] py-2">
                    No confirmed payment transactions recorded yet for this invoice.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {invoicePaymentHistory.map((entry) => (
                      <div key={entry.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {entry.date} · {entry.paymentMode}
                            {entry.utrOrRef ? ` · Ref: ${entry.utrOrRef}` : ''}
                          </div>
                          {entry.notes && <div className="text-[10.5px] text-slate-500">{entry.notes}</div>}
                        </div>
                        <div className="font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                          +₹{formatINRCurrency(entry.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create / Edit GST Invoice Builder Modal */}
      {invoiceBuilderOpen && (
        <InvoiceBuilderModal
          isOpen={invoiceBuilderOpen}
          onClose={() => {
            setInvoiceBuilderOpen(false);
            setEditingInvoice(null);
          }}
          products={products.filter((p) => !p.archived)}
          settings={settings}
          studioConfig={studioConfig}
          onStudioConfigChange={(cfg) => setStudioConfig(cfg)}
          initialInvoice={editingInvoice}
          onSaved={async (savedInv, openPreview, keepOpen) => {
            showBanner(`Saved Successfully — GST Invoice #${savedInv.invoiceNumber} (${savedInv.status}).`);
            if (keepOpen) {
              setEditingInvoice(savedInv);
              await refreshAllData();
              return;
            }
            setInvoiceBuilderOpen(false);
            setEditingInvoice(null);
            await refreshAllData();
            if (openPreview) {
              setSelectedInvoice(savedInv);
              setIsInvoiceModalOpen(true);
            }
          }}
        />
      )}

      {/* Create / Edit Commercial Quotation Builder Modal */}
      {quotationBuilderOpen && (
        <QuotationBuilderModal
          isOpen={quotationBuilderOpen}
          onClose={() => {
            setQuotationBuilderOpen(false);
            setEditingQuotation(null);
            setPrefillLeadForQuote(null);
          }}
          products={products.filter((p) => !p.archived)}
          settings={settings}
          studioConfig={studioConfig}
          onStudioConfigChange={(cfg) => setStudioConfig(cfg)}
          initialQuotation={editingQuotation}
          prefillLead={prefillLeadForQuote}
          actorName={currentUser.name}
          onSaved={async (savedQt, openPreview, keepOpen) => {
            showBanner(`Saved Successfully — Quotation #${savedQt.quotationNumber} (${savedQt.status}).`);
            if (keepOpen) {
              setEditingQuotation(savedQt);
              await refreshAllData();
              return;
            }
            setQuotationBuilderOpen(false);
            setEditingQuotation(null);
            setPrefillLeadForQuote(null);
            await refreshAllData();
            if (openPreview) {
              setSelectedQuotation(savedQt);
              setIsQuotationModalOpen(true);
            }
          }}
        />
      )}

      {/* Delivery Challan Builder & Dispatch / Receiver Modal */}
      {challanModalState.isOpen && (
        <DeliveryChallanModal
          isOpen={challanModalState.isOpen}
          onClose={() => setChallanModalState({ isOpen: false })}
          products={products}
          settings={settings}
          studioConfig={studioConfig}
          allChallans={challans}
          sourceInvoice={challanModalState.sourceInvoice || null}
          initialChallan={challanModalState.initialChallan || null}
          initialMode={challanModalState.initialMode || 'form'}
          onSaved={async (savedDc) => {
            showBanner(`Delivery Challan #${savedDc.challanNumber} saved (${savedDc.status}).`);
            setChallanModalState((prev) => ({
              ...prev,
              initialChallan: savedDc,
              initialMode: 'preview',
            }));
            await refreshAllData();
          }}
        />
      )}

      {/* Official GST Tax Invoice Print Modal */}
      <GSTInvoiceModal
        invoice={selectedInvoice}
        settings={settings}
        studioConfig={studioConfig}
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        onOpenVerification={onOpenInvoiceVerification}
        onGenerateEWayBill={can('ewaybill.manage') ? handleGenerateEWayBillForInvoice : undefined}
        onGenerateChallan={
          can('invoices.manage')
            ? (inv) => {
                setIsInvoiceModalOpen(false);
                setChallanModalState({
                  isOpen: true,
                  sourceInvoice: inv,
                  initialChallan: null,
                  initialMode: 'form',
                });
              }
            : undefined
        }
      />

      {/* Official Commercial Quotation Print Modal */}
      <QuotationPrintModal
        quotation={selectedQuotation}
        settings={settings}
        studioConfig={studioConfig}
        isOpen={isQuotationModalOpen}
        onClose={() => setIsQuotationModalOpen(false)}
        onDuplicate={
          can('quotations.manage')
            ? (qt) => {
                setIsQuotationModalOpen(false);
                handleDuplicateQuotation(qt.id);
              }
            : undefined
        }
        onConvertToOrder={
          can('quotations.manage')
            ? (qt) => {
                setIsQuotationModalOpen(false);
                setConvertModalQuote({ quote: qt, target: 'order' });
              }
            : undefined
        }
        onConvertToInvoice={
          can('invoices.manage')
            ? (qt) => {
                setIsQuotationModalOpen(false);
                setConvertModalQuote({ quote: qt, target: 'invoice' });
              }
            : undefined
        }
      />
      <UnsavedChangesDialog
        isOpen={settingsUnsaved.promptOpen}
        saving={settingsUnsaved.savingBeforeLeave}
        onSaveAndLeave={settingsUnsaved.confirmSaveAndLeave}
        onDiscard={settingsUnsaved.confirmDiscard}
        onContinueEditing={settingsUnsaved.cancelLeave}
      />

      <RecordActionConfirmModal
        isOpen={Boolean(recordConfirmTarget)}
        onClose={() => setRecordConfirmTarget(null)}
        entityType={recordConfirmTarget?.entityType || 'quotation'}
        entityId={recordConfirmTarget?.entityId || ''}
        recordLabel={recordConfirmTarget?.recordLabel || ''}
        preferredMode={recordConfirmTarget?.preferredMode || 'auto'}
        onConfirm={handleConfirmAdminRecordAction}
      />

      <RecordHistoryDrawer
        isOpen={Boolean(recordHistoryTarget)}
        onClose={() => setRecordHistoryTarget(null)}
        entityType={recordHistoryTarget?.entityType || 'invoice'}
        entityId={recordHistoryTarget?.entityId || ''}
        recordLabel={recordHistoryTarget?.recordLabel || ''}
      />
    </div>
    </MotionConfig>
  );
};
