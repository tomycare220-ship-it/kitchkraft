import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Package,
  Truck,
  Heart,
  GitCompare,
  ShoppingCart,
  FileText,
  Receipt,
  MapPin,
  User,
  LogOut,
  Printer,
  ChevronDown,
  Upload,
  Eye,
  X,
  Lock,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Save,
  Compass,
  CreditCard,
  Download,
  QrCode,
  Clock,
  RotateCcw,
  MessageSquare,
} from 'lucide-react';
import { MyReviewsSection } from '../components/shop/MyReviewsSection';
import {
  Order,
  Quotation,
  Invoice,
  UserSession,
  WebsiteSettings,
  Product,
  CartItem,
  HydratedCustomerCart,
  CustomerAddress,
  KitchenPlannerDesign,
  CentralPaymentTransaction,
  PaymentRefundRecord,
  OrderComplaintSnapshot,
} from '../types';
import { api } from '../utils/api';
import {
  ComplaintFormModal,
  ComplaintOrderButton,
  MyComplaintsSection,
  DeliveredOrderDetailsModal,
  useServerClock,
} from '../components/customer/ComplaintSystem';
import { formatLength } from '../utils/plannerMath';
import { GSTInvoiceModal } from '../components/admin/GSTInvoiceModal';
import { QuotationPrintModal } from '../components/admin/QuotationPrintModal';
import { WishlistSection } from '../components/customer/WishlistSection';
import { CompareProductsSection } from '../components/customer/CompareProductsSection';
import { MyCartSection } from '../components/customer/MyCartSection';
import { DocumentPaymentModal } from '../components/customer/DocumentPaymentModal';
import { Logo } from '../components/brand/Logo';
import { useOrderRealtime } from '../hooks/useOrderRealtime';
import { getOrderStatusBadgeClass, upsertOrderInList } from '../utils/orderStatus';
import { resolveInvoiceDepositFields } from '../utils/invoiceDeposit';
import { deriveDeliveryFacts, deriveOrderPaymentFacts } from '../utils/paymentSync';
import { computeQuotationPayableSummary } from '../utils/centralPayment';
import { isValidUTR } from '../utils/payment-rules';
import { downloadPaymentReceiptPdf } from '../utils/paymentReceiptPdf';
import { UserAvatar } from '../components/profile/UserAvatar';
import { MyProfilePanel } from '../components/profile/MyProfilePanel';

export type CustomerSection =
  | 'dashboard'
  | 'orders'
  | 'payments'
  | 'complaints'
  | 'wishlist'
  | 'compare'
  | 'designs'
  | 'cart'
  | 'quotations'
  | 'invoices'
  | 'addresses'
  | 'reviews'
  | 'account';

interface CustomerPortalViewProps {
  currentUser: UserSession | null;
  settings: WebsiteSettings;
  cartItems: CartItem[];
  hydratedCart: HydratedCustomerCart | null;
  cartLoading?: boolean;
  initialSection?: CustomerSection;
  sectionRequestKey?: number;
  wishlistIds: string[];
  compareIds: string[];
  maxCompareItems: number;
  wishlistVersion?: number;
  compareVersion?: number;
  onNavigateHome: () => void;
  onNavigateCatalog: () => void;
  onProceedToCheckout: () => void;
  onUpdateCartQuantity: (productId: string, quantity: number) => Promise<void> | void;
  onRemoveCartItem: (productId: string) => Promise<void> | void;
  onApplyCartCoupon: (code: string) => Promise<void>;
  onRemoveCartCoupon: () => Promise<void>;
  onCleanupCart: () => Promise<void>;
  onClearCart: () => Promise<void>;
  onAddToCart: (product: Product) => void;
  onViewProductDetails: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  onRemoveWishlistId: (productId: string) => void;
  onToggleCompare: (product: Product) => void;
  onRemoveCompareId: (productId: string) => void;
  onClearCompare: () => void;
  onViewOrderPayment: (order: Order) => void;
  onUserUpdated: (user: UserSession) => void;
  onLoginRequest: () => void;
  onLogout: () => void;
  onProfileSynced?: (profile: import('../types').UnifiedUserProfile) => void;
  onOpenDesignInPlanner?: (design: KitchenPlannerDesign) => void;
  onNavigatePlanner?: () => void;
}

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  currentUser,
  settings,
  cartItems,
  hydratedCart,
  cartLoading = false,
  initialSection = 'dashboard',
  sectionRequestKey,
  wishlistIds,
  compareIds,
  maxCompareItems,
  wishlistVersion = 0,
  compareVersion = 0,
  onNavigateHome,
  onNavigateCatalog,
  onProceedToCheckout,
  onUpdateCartQuantity,
  onRemoveCartItem,
  onApplyCartCoupon,
  onRemoveCartCoupon,
  onCleanupCart,
  onClearCart,
  onAddToCart,
  onViewProductDetails,
  onRequestQuote,
  onToggleWishlist,
  onRemoveWishlistId,
  onToggleCompare,
  onRemoveCompareId,
  onClearCompare,
  onViewOrderPayment,
  onUserUpdated,
  onLoginRequest,
  onLogout,
  onProfileSynced,
  onOpenDesignInPlanner,
  onNavigatePlanner,
}) => {
  const [activeSection, setActiveSection] = useState<CustomerSection>(initialSection);
  const mobileNavRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const activeBtn = mobileNavRef.current?.querySelector<HTMLButtonElement>('[data-active-section="true"]');
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    }
  }, [activeSection]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  // Complaint eligibility snapshots (server-derived delivery timestamps & windows)
  const [complaintSnapshots, setComplaintSnapshots] = useState<Record<string, OrderComplaintSnapshot>>({});
  const [complaintConfig, setComplaintConfig] = useState<{
    complaintWindowMinutes: number;
    categories: Array<{ key: string; label: string }>;
    allowedImageFormats: string[];
    maxImagesPerComplaint: number;
    maxImageSizeMb: number;
    exchangeEnabled: boolean;
    serviceEnabled: boolean;
    refundEnabled: boolean;
    grievanceOfficerName: string;
    grievanceOfficerEmail: string;
    grievanceOfficerPhone: string;
    serverTime: string;
  } | null>(null);
  const [complaintFormTarget, setComplaintFormTarget] = useState<{ order: Order; snapshot: OrderComplaintSnapshot } | null>(null);
  const [deliveredDetailsOrder, setDeliveredDetailsOrder] = useState<Order | null>(null);
  const [myComplaintsFocusId, setMyComplaintsFocusId] = useState<string | null>(null);
  const [wishlistItems, setWishlistItems] = useState<
    Array<{ id: string; productId: string; addedAt: string; product: Product }>
  >([]);
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [savedDesigns, setSavedDesigns] = useState<KitchenPlannerDesign[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [openActionOrderId, setOpenActionOrderId] = useState<string | null>(null);

  // Customer order deletion (soft delete with confirmation popup)
  const [orderDeleteTarget, setOrderDeleteTarget] = useState<Order | null>(null);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);
  const [orderDeleteError, setOrderDeleteError] = useState<string | null>(null);

  // Invoice & Quotation preview modals
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [isQuotationModalOpen, setIsQuotationModalOpen] = useState(false);

  // Customer-scoped Central Payment History & Document Payment Modal
  const [paymentTransactions, setPaymentTransactions] = useState<CentralPaymentTransaction[]>([]);
  const [paymentRefunds, setPaymentRefunds] = useState<PaymentRefundRecord[]>([]);
  const [paymentFilter, setPaymentFilter] = useState<
    'all' | 'order' | 'invoice' | 'quotation' | 'pending' | 'refund'
  >('all');
  const [docPaymentTarget, setDocPaymentTarget] = useState<
    { kind: 'invoice'; invoice: Invoice } | { kind: 'quotation'; quotation: Quotation } | null
  >(null);

  // Payment proof modal
  const [proofModalOrder, setProofModalOrder] = useState<Order | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [proofScreenshot, setProofScreenshot] = useState<string | null>(null);
  const [isSubmittingProof, setIsSubmittingProof] = useState(false);

  // Inline banner (no window.alert)
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // Account edit form
  const [accountForm, setAccountForm] = useState({
    name: currentUser?.name || '',
    phone: currentUser?.phone || '',
    companyName: currentUser?.companyName || '',
    gstin: currentUser?.gstin || '',
    newPassword: '',
  });
  const [savingAccount, setSavingAccount] = useState(false);

  // New Address form
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressForm, setAddressForm] = useState({
    label: 'Kitchen / Site Address',
    fullName: currentUser?.name || '',
    companyName: currentUser?.companyName || '',
    gstin: currentUser?.gstin || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    street: '',
    city: '',
    state: 'Gujarat',
    pinCode: '',
    isDefault: false,
  });
  const [savingAddress, setSavingAddress] = useState(false);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection, sectionRequestKey]);

  const showBanner = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setStatusBanner({ text, type });
    setTimeout(() => setStatusBanner(null), 5000);
  };

  const loadAccountData = async () => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ordersData, invData, qtData, wlData, cmpData, profileData, designsData, payHistory, myComplaintsRes, cmpConfig] = await Promise.all([
        api.getOrders(currentUser.email),
        api.getInvoices(),
        api.getQuotations(),
        api.getWishlist().catch(() => ({ items: [], productIds: [], count: 0 })),
        api.getCompareList().catch(() => ({ products: [], productIds: [], maxCompareItems, count: 0 })),
        api.getCustomerProfile().catch(() => null),
        api.getCustomerPlannerDesigns().catch(() => []),
        api.getCustomerPaymentHistory().catch(() => ({ transactions: [], refunds: [] })),
        api.getMyComplaints().catch(() => null),
        api.getComplaintConfig().catch(() => null),
      ]);

      setOrders(ordersData);
      setInvoices(invData.filter((i) => i.email.toLowerCase() === currentUser.email.toLowerCase()));
      setQuotations(qtData.filter((q) => q.email.toLowerCase() === currentUser.email.toLowerCase()));
      if (myComplaintsRes?.orderSnapshots) {
        setComplaintSnapshots(myComplaintsRes.orderSnapshots);
      }
      if (cmpConfig) setComplaintConfig(cmpConfig);
      setWishlistItems(wlData.items || []);
      setCompareProducts(cmpData.products || []);
      setSavedDesigns(Array.isArray(designsData) ? designsData : []);
      setPaymentTransactions(Array.isArray(payHistory?.transactions) ? payHistory.transactions : []);
      setPaymentRefunds(Array.isArray(payHistory?.refunds) ? payHistory.refunds : []);

      if (profileData) {
        setAddresses(profileData.addresses || []);
        setAccountForm({
          name: profileData.name || currentUser.name,
          phone: profileData.phone || '',
          companyName: profileData.companyName || '',
          gstin: profileData.gstin || '',
          newPassword: '',
        });
        setAddressForm((prev) => ({
          ...prev,
          fullName: profileData.name || currentUser.name,
          companyName: profileData.companyName || '',
          gstin: profileData.gstin || '',
          phone: profileData.phone || '',
          email: profileData.email || currentUser.email,
        }));
      }
    } catch (err) {
      console.error('Failed to load customer dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccountData();
  }, [currentUser?.id]);

  // Real-time WebSocket subscription for live customer order/payment/invoice updates
  useOrderRealtime({
    enabled: Boolean(currentUser?.id),
    onEvent: (event) => {
      if (event.type === 'complaint:updated' || event.type === 'complaint:notification' || event.type === 'refund:updated') {
        void refreshComplaintData();
      }
      if (event.type === 'delivery:updated' && event.order) {
        // Order was just marked Delivered — refresh complaint eligibility so the
        // "Register Complaint" button + countdown appear without a manual reload.
        void refreshComplaintData();
      }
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
      if (event.type === 'order:status_changed') {
        showBanner(
          `Order #${event.order?.orderNumber} status updated to ${event.order?.orderStatus}.`,
          'info'
        );
      }
      if (event.type === 'payment:verified' || event.type === 'payment:rejected') {
        // Refresh the ledger so payment history + receipts reflect the confirmation.
        api
          .getCustomerPaymentHistory()
          .then((h) => {
            setPaymentTransactions(Array.isArray(h?.transactions) ? h.transactions : []);
            setPaymentRefunds(Array.isArray(h?.refunds) ? h.refunds : []);
          })
          .catch(() => {});
        if (currentUser?.email) {
          api.getInvoices().then((list) => setInvoices(list.filter((i) => (i.email || '').toLowerCase() === currentUser.email.toLowerCase()))).catch(() => {});
        }
        showBanner(
          event.type === 'payment:verified'
            ? 'Your payment has been verified and a receipt is now available.'
            : 'Your payment submission was rejected. Please review the remark.',
          event.type === 'payment:verified' ? 'success' : 'error'
        );
      }
      if (event.type === 'invoice:updated') {
        if (currentUser?.email) {
          api.getInvoices().then((list) => setInvoices(list.filter((i) => (i.email || '').toLowerCase() === currentUser.email.toLowerCase()))).catch(() => {});
        }
      }
    },
    onReconnect: () => {
      if (currentUser?.email) {
        api.getOrders(currentUser.email).then(setOrders).catch(() => {});
        api.getInvoices().then((list) => setInvoices(list.filter((i) => (i.email || '').toLowerCase() === currentUser.email.toLowerCase()))).catch(() => {});
        api.getCustomerPaymentHistory().then((h) => {
          setPaymentTransactions(Array.isArray(h?.transactions) ? h.transactions : []);
          setPaymentRefunds(Array.isArray(h?.refunds) ? h.refunds : []);
        }).catch(() => {});
      }
    },
  });

  // Refresh wishlist/compare lists whenever mutated from product cards or modal
  useEffect(() => {
    if (!currentUser) return;
    api.getWishlist().then((d) => setWishlistItems(d.items || [])).catch(() => {});
  }, [wishlistVersion, currentUser?.id]);

  useEffect(() => {
    if (!currentUser) return;
    api.getCompareList().then((d) => setCompareProducts(d.products || [])).catch(() => {});
  }, [compareVersion, currentUser?.id]);

  // Strict Auth Guard: Wishlist, Compare, and Customer Profile require customer login
  if (!currentUser) {
    return (
      <div className="bg-slate-50 min-h-[75vh] flex items-center justify-center px-4 py-16">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg max-w-md w-full p-8 text-center space-y-4">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Customer Login Required</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Sign in with your registered email address or mobile number to access your private Customer Profile, My Wishlist, Compare Products table, Orders, Quotations, and GST Invoices.
          </p>
          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onLoginRequest}
              className="w-full py-3 px-4 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Sign In or Register Customer Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNavigateCatalog}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Continue Browsing Equipment Catalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalCartCount = hydratedCart?.summary.totalUnits ?? cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const navItems: Array<{
    id: CustomerSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'My Orders', icon: Package, badge: orders.length },
    {
      id: 'complaints',
      label: 'My Complaints',
      icon: Clock,
      badge: Object.values(complaintSnapshots).reduce((sum, s) => sum + (s.complaints?.length || 0), 0),
    },
    { id: 'payments', label: 'My Payments & Receipts', icon: CreditCard, badge: paymentTransactions.length },
    { id: 'cart', label: 'My Cart', icon: ShoppingCart, badge: totalCartCount },
    { id: 'wishlist', label: 'My Wishlist', icon: Heart, badge: wishlistIds.length },
    { id: 'compare', label: 'Compare Products', icon: GitCompare, badge: compareIds.length },
    { id: 'quotations', label: 'My Quotations', icon: FileText, badge: quotations.length },
    { id: 'invoices', label: 'My Invoices', icon: Receipt, badge: invoices.length },
    { id: 'addresses', label: 'My Addresses', icon: MapPin, badge: addresses.length },
    { id: 'reviews', label: 'My Reviews', icon: MessageSquare },
    { id: 'account', label: 'My Account Details', icon: User },
    { id: 'designs', label: 'My Saved Designs', icon: Compass, badge: savedDesigns.length },
  ];

  const handleOpenInvoice = (invoiceNumber?: string) => {
    if (!invoiceNumber) return;
    const inv = invoices.find((i) => i.invoiceNumber === invoiceNumber);
    if (inv) {
      setSelectedInvoice(inv);
      setIsInvoiceModalOpen(true);
    } else {
      showBanner(`Invoice #${invoiceNumber} is currently being finalized by our accounts team.`, 'info');
    }
  };

  // Returns the server-side block reason for deleting an order (or null when allowed).
  // This mirrors the server rule so the customer gets an immediate explanation;
  // the server re-validates every request and is the authority.
  const getOrderDeleteBlockMessage = (ord: Order): string | null => {
    const status = String(ord.orderStatus || '');
    if (
      ['Dispatched', 'Delivered', 'Completed'].includes(status) ||
      ord.deliveryStatus === 'Dispatched' ||
      ord.deliveryStatus === 'In Transit' ||
      ord.deliveryStatus === 'Delivered' ||
      ord.deliveryStatus === 'Delivery Confirmed' ||
      !!ord.deliveredAt ||
      !!ord.dispatchedAt ||
      !!ord.trackingNumber ||
      !!ord.challanId
    ) {
      return `Order ${ord.orderNumber} has already been shipped or completed and cannot be deleted. Please contact our support team for any changes.`;
    }
    if (
      ['Confirmed', 'Processing'].includes(status) ||
      !!ord.invoiceId ||
      !!ord.invoiceNumber ||
      ord.paymentStatus === 'Approved'
    ) {
      return `Order ${ord.orderNumber} is already confirmed / invoiced and cannot be deleted. Please contact our support team to cancel it instead.`;
    }
    if (
      status === 'Payment Submitted' ||
      status === 'Payment Under Review' ||
      ord.paymentStatus === 'Submitted' ||
      ord.paymentStatus === 'Under Review'
    ) {
      return `Order ${ord.orderNumber} has a payment under verification and cannot be deleted right now. You can delete it once verification is completed or rejected, or contact support.`;
    }
    const activeComplaint = (complaintSnapshots[ord.id]?.complaints || []).some(
      (c: any) => !['resolved', 'rejected', 'closed'].includes(String(c.status || '').toLowerCase())
    );
    if (activeComplaint) {
      return 'This order has an active complaint. Evidence must be preserved until the complaint is resolved or closed.';
    }
    return null;
  };

  const requestDeleteOrder = (ord: Order) => {
    setOpenActionOrderId(null);
    const blocked = getOrderDeleteBlockMessage(ord);
    if (blocked) {
      showBanner(blocked, 'error');
      return;
    }
    setOrderDeleteError(null);
    setOrderDeleteTarget(ord);
  };

  const confirmDeleteOrder = async () => {
    if (!orderDeleteTarget) return;
    setIsDeletingOrder(true);
    setOrderDeleteError(null);
    try {
      await api.deleteCustomerOrder(orderDeleteTarget.id);
      setOrders((prev) => prev.filter((o) => o.id !== orderDeleteTarget.id && o.orderNumber !== orderDeleteTarget.orderNumber));
      showBanner(`Order ${orderDeleteTarget.orderNumber} has been deleted from your order history.`, 'success');
      setOrderDeleteTarget(null);
    } catch (err: any) {
      const message = err?.message || 'Could not delete the order. Please try again.';
      setOrderDeleteError(message);
      // If the server blocked it (order no longer deletable), refresh the list so the
      // customer sees the current status instead of a stale row.
      if (err?.status === 409) {
        void loadAccountData();
      }
    } finally {
      setIsDeletingOrder(false);
    }
  };

  const handleSubmitProofDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofModalOrder) return;
    if (!isValidUTR(utrInput)) {
      showBanner('Enter a valid bank or UPI transaction reference using 8 to 30 letters or numbers.', 'error');
      return;
    }

    setIsSubmittingProof(true);
    try {
      await api.submitPaymentProof(proofModalOrder.id, {
        utrNumber: utrInput.trim(),
        paymentMethod: 'UPI',
        claimedAmount: proofModalOrder.netPayable,
        screenshotUrl: proofScreenshot || undefined,
        customerName: proofModalOrder.customer.fullName,
        customerEmail: proofModalOrder.customer.email,
        customerPhone: proofModalOrder.customer.phone,
      });

      showBanner(`Payment proof with UTR ${utrInput.trim()} submitted for verification.`, 'success');
      setProofModalOrder(null);
      setUtrInput('');
      setProofScreenshot(null);
      await loadAccountData();
    } catch (err: any) {
      showBanner(err.message || 'Error submitting payment proof', 'error');
    } finally {
      setIsSubmittingProof(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setProofScreenshot(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAccountDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const updatedUser = await api.updateCustomerProfile({
        name: accountForm.name,
        phone: accountForm.phone,
        companyName: accountForm.companyName,
        gstin: accountForm.gstin,
        ...(accountForm.newPassword.trim() ? { newPassword: accountForm.newPassword.trim() } : {}),
      });
      onUserUpdated(updatedUser);
      setAccountForm((prev) => ({ ...prev, newPassword: '' }));
      showBanner('Account details saved and synced to your customer profile.', 'success');
    } catch (err: any) {
      showBanner(err.message || 'Failed to update account details', 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      const updatedAddresses = await api.saveCustomerAddress(addressForm);
      setAddresses(updatedAddresses);
      setShowAddressForm(false);
      setAddressForm((prev) => ({
        ...prev,
        street: '',
        city: '',
        pinCode: '',
        isDefault: false,
      }));
      showBanner('Address saved to your profile.', 'success');
    } catch (err: any) {
      showBanner(err.message || 'Failed to save address', 'error');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    try {
      const updatedAddresses = await api.deleteCustomerAddress(addressId);
      setAddresses(updatedAddresses);
      showBanner('Address removed from your profile.', 'info');
    } catch (err: any) {
      showBanner(err.message || 'Failed to delete address', 'error');
    }
  };

  const activeNavLabel = navItems.find((n) => n.id === activeSection)?.label || 'My Dashboard';

  // Server-synced clock — complaint windows are computed from server delivery timestamps,
  // never from the customer's browser clock.
  const serverClock = useServerClock(complaintConfig?.serverTime);

  const loadOrderComplaintSnapshot = async (orderId: string): Promise<OrderComplaintSnapshot | null> => {
    try {
      const snap = await api.getOrderComplaintSnapshot(orderId);
      setComplaintSnapshots((prev) => ({ ...prev, [orderId]: snap }));
      return snap;
    } catch (err: any) {
      showBanner(err?.message || 'Could not load complaint eligibility.', 'error');
      return null;
    }
  };

  const refreshComplaintData = async () => {
    try {
      const res = await api.getMyComplaints();
      if (res?.orderSnapshots) setComplaintSnapshots(res.orderSnapshots);
    } catch {
      // non-blocking
    }
  };

  return (
    <div className="bg-[#f8f9fa] min-h-[85vh] py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Breadcrumb / Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium flex-wrap">
            <button type="button" onClick={onNavigateHome} className="hover:text-blue-700 cursor-pointer">
              Home
            </button>
            <span>/</span>
            <span className="text-slate-800 font-bold">Customer Profile</span>
            <span>/</span>
            <span className="text-[#1e3a8a] font-bold">{activeNavLabel}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              Signed in as <strong className="text-slate-900">{currentUser.name}</strong>
            </span>
            <button
              type="button"
              onClick={onNavigateCatalog}
              className="text-xs font-bold px-3 py-1.5 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              Equipment Store
            </button>
          </div>
        </div>

        {/* Inline Status Banner */}
        {statusBanner && (
          <div
            className={`mb-5 p-3.5 rounded-xl text-xs flex items-center justify-between border ${
              statusBanner.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : statusBanner.type === 'info'
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <span className="font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {statusBanner.text}
            </span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="font-bold opacity-70 hover:opacity-100 ml-3"
            >
              ✕
            </button>
          </div>
        )}

        {/* Mobile Responsive Horizontal Navigation */}
        <div ref={mobileNavRef} className="lg:hidden mb-5 -mx-4 px-4 overflow-x-auto pb-2">
          <div className="flex items-center gap-2 min-w-max">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active-section={isActive ? 'true' : 'false'}
                  onClick={() => setActiveSection(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1e3a8a] text-white border-[#1e3a8a] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-rose-200 bg-rose-50 text-rose-700 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Desktop 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-1 sticky top-24">
            <div className="pb-3 mb-2 border-b border-slate-100 flex justify-center">
              <Logo size="sm" />
            </div>
            <div className="px-3 py-3 mb-2 border-b border-slate-100 flex items-center gap-3">
              <UserAvatar
                photoUrl={currentUser.profilePhotoUrl}
                name={currentUser.name}
                roleLabel={currentUser.companyName || 'Customer'}
                size="lg"
                variant="navy"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{currentUser.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{currentUser.email}</div>
                {currentUser.companyName && (
                  <div className="text-[10px] text-blue-700 font-semibold truncate">
                    {currentUser.companyName}
                  </div>
                )}
              </div>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#1e3a8a] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full font-bold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-3 mt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>

          {/* Main Content Area */}
          <main className="lg:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 min-w-0">
            {/* 1. MY DASHBOARD */}
            {activeSection === 'dashboard' && (
              <div className="space-y-6">
                <div className="pb-4 border-b border-slate-100">
                  <h1 className="text-lg font-black text-slate-900">
                    Welcome back, {currentUser.name}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manage your saved machinery wishlist, side-by-side product comparisons, commercial orders, quotations, and GST invoices.
                  </p>
                </div>

                {/* Quick Metric Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <button
                    type="button"
                    onClick={() => setActiveSection('wishlist')}
                    className="p-4 rounded-xl border border-slate-200 hover:border-rose-300 bg-rose-50/40 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Heart className="w-5 h-5 text-rose-600 fill-rose-100" />
                      <span className="text-[10px] font-bold text-rose-700 uppercase">Wishlist</span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{wishlistIds.length}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Saved products</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('compare')}
                    className="p-4 rounded-xl border border-slate-200 hover:border-blue-300 bg-blue-50/40 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <GitCompare className="w-5 h-5 text-[#1e3a8a]" />
                      <span className="text-[10px] font-bold text-blue-800 uppercase">Compare</span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">
                      {compareIds.length}
                      <span className="text-xs font-semibold text-slate-400"> / {maxCompareItems}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Side-by-side items</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('orders')}
                    className="p-4 rounded-xl border border-slate-200 hover:border-emerald-300 bg-emerald-50/40 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Package className="w-5 h-5 text-emerald-700" />
                      <span className="text-[10px] font-bold text-emerald-700 uppercase">Orders</span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{orders.length}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Placed orders</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('cart')}
                    className="p-4 rounded-xl border border-slate-200 hover:border-indigo-300 bg-indigo-50/40 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <ShoppingCart className="w-5 h-5 text-indigo-700" />
                      <span className="text-[10px] font-bold text-indigo-700 uppercase">Cart</span>
                    </div>
                    <div className="text-2xl font-black text-slate-900">{totalCartCount}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Items ready to buy</div>
                  </button>
                </div>

                {/* Quick Shortcut Panels */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        Recent Wishlist Shortlist
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveSection('wishlist')}
                        className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        Open Wishlist →
                      </button>
                    </div>
                    {wishlistItems.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No products saved yet. Tap the Heart icon on any equipment card to bookmark it.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {wishlistItems.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200 text-xs"
                          >
                            <span className="font-semibold text-slate-800 truncate">{item.product.name}</span>
                            <span className="font-mono font-bold text-slate-900 shrink-0">
                              {item.product.price > 0 ? `₹${item.product.price.toLocaleString('en-IN')}` : 'Quote'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        Active Product Comparison
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveSection('compare')}
                        className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        Compare Now →
                      </button>
                    </div>
                    {compareProducts.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Select up to {maxCompareItems} products using the Compare icon to inspect specs side-by-side.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {compareProducts.slice(0, 3).map((prod) => (
                          <div
                            key={prod.id}
                            className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200 text-xs"
                          >
                            <span className="font-semibold text-slate-800 truncate">{prod.name}</span>
                            <span className="text-[10px] font-bold text-blue-700 shrink-0">{prod.categoryName}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 2. MY ORDERS */}
            {activeSection === 'orders' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                  <h2 className="text-lg font-black text-slate-900">My Orders</h2>
                  <span className="text-xs text-slate-500">
                    {orders.length} commercial {orders.length === 1 ? 'order' : 'orders'}
                  </span>
                </div>

                {loading ? (
                  <p className="text-xs text-slate-500 py-8 text-center">Loading your order history...</p>
                ) : orders.length === 0 ? (
                  <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-3">
                    <Package className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">No Orders Placed Yet</p>
                    <button
                      type="button"
                      onClick={onNavigateCatalog}
                      className="px-4 py-2 bg-[#1e3a8a] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Browse Commercial Equipment
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="text-slate-400 font-bold uppercase text-[10px] border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-3">Product</th>
                          <th className="py-3 px-3">Date</th>
                          <th className="py-3 px-3">Delivery Status</th>
                          <th className="py-3 px-3 text-center">Pay Status</th>
                          <th className="py-3 px-3 text-right">Total</th>
                          <th className="py-3 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {orders.map((ord) => {
                          const primaryItem = ord.items[0];
                          const paymentFacts = deriveOrderPaymentFacts(ord, paymentTransactions);
                          const deliveryFacts = deriveDeliveryFacts(ord, paymentTransactions);
                          const isApproved = paymentFacts.customerStatus === 'Fully Paid';
                          const isPartial = paymentFacts.customerStatus === 'Partially Paid';
                          const isPending = paymentFacts.customerStatus === 'Verification Pending';

                          return (
                            <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-4 px-3">
                                <div className="flex items-center gap-3">
                                  <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                                    <img
                                      src="https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=300&q=80"
                                      alt=""
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0 max-w-xs">
                                    <h4 className="font-bold text-slate-900 line-clamp-1 leading-snug">
                                      {primaryItem?.name || 'Commercial Kitchen Equipment'}
                                    </h4>
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      Order: <strong className="font-mono text-slate-700">{ord.orderNumber}</strong>
                                    </p>
                                    {deliveryFacts.isDelivered && primaryItem?.productId && (
                                      <button
                                        type="button"
                                        onClick={onNavigateCatalog}
                                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#07834B] text-white text-[10px] font-bold hover:bg-emerald-800 cursor-pointer"
                                      >
                                        <MessageSquare className="w-3 h-3" />
                                        View Product &amp; Write Review
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-4 px-3 text-slate-600 font-medium whitespace-nowrap">
                                {new Date(ord.createdAt).toLocaleDateString('en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </td>
                              <td className="py-4 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-md ${getOrderStatusBadgeClass(
                                    ord.orderStatus
                                  )}`}
                                >
                                  {ord.orderStatus === 'Pending Payment' ? 'Pending' : ord.orderStatus}
                                </span>
                                {deliveryFacts.isDelivered && (
                                  <div className="text-[10px] text-emerald-700 font-semibold mt-1">
                                    Delivered{ord.deliveredAt ? ` on ${new Date(ord.deliveredAt).toLocaleDateString('en-GB')}` : ''}
                                    {ord.deliveredAt ? ` at ${new Date(ord.deliveredAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}
                                  </div>
                                )}
                                {(ord.orderStatus === 'Delivered' || ord.deliveryStatus === 'Delivered') && (
                                  <div className="mt-1.5">
                                    <ComplaintOrderButton
                                      order={ord}
                                      snapshot={complaintSnapshots[ord.id]}
                                      serverClock={serverClock}
                                      onOpenForm={(o, snap) => setComplaintFormTarget({ order: o, snapshot: snap })}
                                      onLoadSnapshot={loadOrderComplaintSnapshot}
                                      onViewComplaint={(ticketId) => {
                                        setMyComplaintsFocusId(ticketId);
                                        setActiveSection('complaints');
                                      }}
                                    />
                                  </div>
                                )}
                                {ord.trackingNumber && (
                                  <div className="text-[10px] text-slate-500 font-mono mt-1">
                                    {ord.trackingCourier ? `${ord.trackingCourier} • ` : ''}
                                    {ord.trackingNumber}
                                  </div>
                                )}
                              </td>
                              <td className="py-4 px-3 text-center whitespace-nowrap">
                                {isApproved ? (
                                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold border border-emerald-500 text-emerald-700 bg-emerald-50">
                                    Paid
                                  </span>
                                ) : isPartial ? (
                                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold border border-sky-400 text-sky-700 bg-sky-50">
                                    Partially Paid
                                  </span>
                                ) : isPending ? (
                                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#382613] text-[#f59e0b] border border-[#784f18]">
                                    Pending verification
                                  </span>
                                ) : (
                                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold border border-slate-300 text-slate-600 bg-slate-50">
                                    Unpaid
                                  </span>
                                )}
                              </td>
                              <td className="py-4 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                ₹{ord.netPayable.toLocaleString('en-IN')}
                              </td>
                              <td className="py-4 px-3 text-right whitespace-nowrap relative">
                                <div className="inline-block text-left">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenActionOrderId(openActionOrderId === ord.id ? null : ord.id)
                                    }
                                    className="px-3 py-1.5 bg-[#1e293b] hover:bg-slate-950 text-white font-semibold text-xs rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <span>Action</span>
                                    <ChevronDown className="w-3 h-3" />
                                  </button>

                                  {openActionOrderId === ord.id && (
                                    <div className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded-lg shadow-xl py-1.5 z-20 text-left text-xs">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onViewOrderPayment(ord);
                                          setOpenActionOrderId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 hover:text-blue-700 flex items-center gap-2"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>Order &amp; Payment</span>
                                      </button>
                                      {(ord.orderStatus === 'Delivered' || ord.deliveryStatus === 'Delivered') && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDeliveredDetailsOrder(ord);
                                            setOpenActionOrderId(null);
                                          }}
                                          className="w-full px-3 py-1.5 text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 font-semibold"
                                        >
                                          <Truck className="w-3.5 h-3.5" />
                                          <span>Delivery Record</span>
                                        </button>
                                      )}
                                      {ord.invoiceNumber && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleOpenInvoice(ord.invoiceNumber);
                                            setOpenActionOrderId(null);
                                          }}
                                          className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 hover:text-blue-700 flex items-center gap-2"
                                        >
                                          <Printer className="w-3.5 h-3.5" />
                                          <span>Get Invoice</span>
                                        </button>
                                      )}
                                      {!isApproved && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setProofModalOrder(ord);
                                            setOpenActionOrderId(null);
                                          }}
                                          className="w-full px-3 py-1.5 text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 font-semibold"
                                        >
                                          <Upload className="w-3.5 h-3.5" />
                                          <span>Upload UTR / Proof</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          showBanner(
                                            `Order #${ord.orderNumber} logistics tracking: ${ord.trackingCourier || 'V-Trans Freight'} (${ord.trackingNumber || 'Dispatch Scheduled'})`,
                                            'info'
                                          );
                                          setOpenActionOrderId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                      >
                                        <Package className="w-3.5 h-3.5" />
                                        <span>Track Shipment</span>
                                      </button>
                                      <div className="my-1 border-t border-slate-100" />
                                      <button
                                        type="button"
                                        onClick={() => requestDeleteOrder(ord)}
                                        data-testid={`delete-order-${ord.orderNumber}`}
                                        className="w-full px-3 py-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 flex items-center gap-2 font-semibold transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Delete Order</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Customer order deletion confirmation popup */}
                {orderDeleteTarget && (
                  <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delete-order-dialog-title"
                    data-testid="delete-order-confirm-dialog"
                  >
                    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl animate-[fadeIn_.15s_ease-out]">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                          <Trash2 className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 id="delete-order-dialog-title" className="text-sm font-bold text-slate-900">
                            Delete Order?
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            Are you sure you want to delete this order?
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Order{' '}
                            <strong className="font-mono text-slate-700">{orderDeleteTarget.orderNumber}</strong>{' '}
                            of ₹{orderDeleteTarget.netPayable.toLocaleString('en-IN')} will be removed from your order
                            history. This action cannot be undone.
                          </p>
                        </div>
                      </div>

                      {orderDeleteError && (
                        <div
                          className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                          role="alert"
                        >
                          {orderDeleteError}
                        </div>
                      )}

                      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          disabled={isDeletingOrder}
                          onClick={() => {
                            setOrderDeleteTarget(null);
                            setOrderDeleteError(null);
                          }}
                          className="w-full sm:w-auto rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isDeletingOrder}
                          onClick={confirmDeleteOrder}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                        >
                          {isDeletingOrder ? (
                            <>
                              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                              Deleting...
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-3.5 w-3.5" />
                              Yes, Delete Order
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. MY WISHLIST */}
            {activeSection === 'wishlist' && (
              <WishlistSection
                items={wishlistItems}
                compareIds={compareIds}
                loading={loading}
                onAddToCart={onAddToCart}
                onRequestQuote={onRequestQuote}
                onViewProductDetails={onViewProductDetails}
                onRemoveFromWishlist={(productId) => {
                  onRemoveWishlistId(productId);
                  setWishlistItems((prev) => prev.filter((item) => item.productId !== productId));
                }}
                onToggleCompare={onToggleCompare}
                onBrowseCatalog={onNavigateCatalog}
              />
            )}

            {/* 4. COMPARE PRODUCTS */}
            {activeSection === 'compare' && (
              <CompareProductsSection
                products={compareProducts}
                maxCompareItems={maxCompareItems}
                wishlistIds={wishlistIds}
                loading={loading}
                onRemoveFromCompare={(productId) => {
                  onRemoveCompareId(productId);
                  setCompareProducts((prev) => prev.filter((p) => p.id !== productId));
                }}
                onClearCompare={() => {
                  onClearCompare();
                  setCompareProducts([]);
                }}
                onAddToCart={onAddToCart}
                onRequestQuote={onRequestQuote}
                onViewProductDetails={onViewProductDetails}
                onToggleWishlist={onToggleWishlist}
                onBrowseCatalog={onNavigateCatalog}
              />
            )}

            {/* 5. MY CART */}
            {activeSection === 'cart' && (
              <MyCartSection
                hydratedCart={hydratedCart}
                loading={cartLoading}
                onUpdateQty={onUpdateCartQuantity}
                onRemoveItem={onRemoveCartItem}
                onApplyCoupon={onApplyCartCoupon}
                onRemoveCoupon={onRemoveCartCoupon}
                onCleanupUnavailable={onCleanupCart}
                onClearCart={onClearCart}
                onContinueShopping={onNavigateCatalog}
                onProceedToCheckout={onProceedToCheckout}
                onViewProduct={onViewProductDetails}
              />
            )}

            {/* 5B. MY PAYMENTS & RECEIPTS */}
            {activeSection === 'payments' && (() => {
              const verifiedTotal = paymentTransactions
                .filter((t) => (t.paymentStatus === 'Paid' || t.paymentStatus === 'Partially Paid') && t.mode !== 'test')
                .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
              const pendingTotal = paymentTransactions
                .filter((t) => t.paymentStatus === 'Verification Pending' || t.paymentStatus === 'Payment Submitted')
                .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
              const refundedTotal = paymentRefunds
                .filter((r) => r.refundStatus === 'Refunded')
                .reduce((sum, r) => sum + (Number(r.refundAmount) || 0), 0);

              const filteredTxns = paymentTransactions.filter((t) => {
                if (paymentFilter === 'order') return t.entityType === 'order';
                if (paymentFilter === 'invoice') return t.entityType === 'invoice';
                if (paymentFilter === 'quotation') return t.entityType === 'quotation';
                if (paymentFilter === 'pending')
                  return t.paymentStatus === 'Verification Pending' || t.paymentStatus === 'Payment Submitted';
                if (paymentFilter === 'refund')
                  return t.paymentStatus === 'Refunded' || t.refundStatus === 'Partially Refunded' || t.refundStatus === 'Refunded';
                return true;
              });

              const statusBadge = (status: CentralPaymentTransaction['paymentStatus']) => {
                switch (status) {
                  case 'Paid':
                    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
                  case 'Partially Paid':
                    return 'bg-sky-50 text-sky-800 border-sky-200';
                  case 'Verification Pending':
                  case 'Payment Submitted':
                    return 'bg-amber-50 text-amber-800 border-amber-200';
                  case 'Cancelled':
                  case 'Failed':
                    return 'bg-rose-50 text-rose-800 border-rose-200';
                  case 'Refunded':
                    return 'bg-purple-50 text-purple-800 border-purple-200';
                  default:
                    return 'bg-slate-100 text-slate-700 border-slate-200';
                }
              };

              return (
                <div className="space-y-5">
                  <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-black text-slate-900">My Payments &amp; Receipts</h2>
                      <p className="text-xs text-slate-500">
                        Live ledger of your verified orders, invoice balance settlements, quotation advances, pending verifications, and refunds.
                      </p>
                    </div>
                  </div>

                  {/* Summary KPI Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                        Verified Paid
                      </div>
                      <div className="text-xl font-black font-mono text-emerald-900 mt-1">
                        ₹{verifiedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Verification
                      </div>
                      <div className="text-xl font-black font-mono text-amber-900 mt-1">
                        ₹{pendingTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/50">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-purple-800 flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5" />
                        Refunds Processed
                      </div>
                      <div className="text-xl font-black font-mono text-purple-900 mt-1">
                        ₹{refundedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>

                  {/* Filter Tabs */}
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['all', 'All Payments'],
                        ['order', 'Order Payments'],
                        ['invoice', 'Invoice Payments'],
                        ['quotation', 'Quotation Advances'],
                        ['pending', 'Pending Verification'],
                        ['refund', 'Refunds'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPaymentFilter(key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          paymentFilter === key
                            ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {filteredTxns.length === 0 ? (
                    <div className="py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
                      No payment records found in this category.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredTxns.map((txn) => {
                        const canDownloadReceipt =
                          txn.paymentStatus === 'Paid' ||
                          txn.paymentStatus === 'Partially Paid' ||
                          txn.paymentStatus === 'Refunded' ||
                          txn.refundStatus === 'Partially Refunded';
                        const paymentForLabel =
                          txn.entityType === 'order'
                            ? 'Order'
                            : txn.entityType === 'invoice'
                            ? 'Invoice'
                            : 'Quotation Advance';
                        const docRefNumber =
                          txn.orderNumber || txn.invoiceNumber || txn.quotationNumber || txn.transactionId;
                        return (
                          <div
                            key={txn.id}
                            className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-slate-900">{txn.transactionId}</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                  {paymentForLabel}: {docRefNumber}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusBadge(
                                    txn.paymentStatus
                                  )}`}
                                >
                                  {txn.paymentStatus}
                                </span>
                                {txn.mode === 'test' && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                                    TEST MODE
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500 flex flex-wrap gap-x-4 gap-y-0.5">
                                <span>Method: <strong className="text-slate-700">{txn.paymentMethodLabel}</strong></span>
                                {(txn.utrReference || txn.razorpayPaymentId) && (
                                  <span>
                                    Ref / UTR:{' '}
                                    <strong className="font-mono text-slate-800">
                                      {txn.utrReference || txn.razorpayPaymentId}
                                    </strong>
                                  </span>
                                )}
                                <span>
                                  Date:{' '}
                                  {new Date(txn.paymentDate || txn.createdAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </span>
                              </div>
                              {txn.rejectionReason && (
                                <div className="text-rose-700 text-[11px] font-medium">
                                  Remark: {txn.rejectionReason}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right">
                                <div className="font-mono font-black text-sm text-[#0B2D5C]">
                                  ₹{txn.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </div>
                                {txn.entityType === 'quotation' && (
                                  <div className="text-[10px] text-slate-500">Advance Receipt</div>
                                )}
                              </div>
                              {canDownloadReceipt && (
                                <button
                                  type="button"
                                  onClick={() => downloadPaymentReceiptPdf(txn, settings)}
                                  className="px-3 py-1.5 bg-[#07834B] hover:bg-emerald-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Receipt PDF</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {paymentRefunds.length > 0 && (paymentFilter === 'all' || paymentFilter === 'refund') && (
                    <div className="pt-3 border-t border-slate-200 space-y-2">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Refund Records ({paymentRefunds.length})
                      </h3>
                      {paymentRefunds.map((rf) => (
                        <div
                          key={rf.id}
                          className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-bold text-slate-900">
                              {rf.refundReference} · Ref: {rf.entityNumber}
                            </div>
                            <div className="text-slate-600 text-[11px]">
                              {rf.gateway} · Reason: {rf.reason}
                              {rf.bankRefundReference ? ` · Ref: ${rf.bankRefundReference}` : ''}
                              {rf.razorpayRefundId ? ` · Gateway: ${rf.razorpayRefundId}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-purple-900">
                              ₹{rf.refundAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-purple-200 text-purple-800">
                              {rf.refundStatus}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 6. MY QUOTATIONS */}
            {activeSection === 'quotations' && (
              <div className="space-y-4">
                <h2 className="text-lg font-black text-slate-900 pb-3 border-b border-slate-100">
                  My Quotations
                </h2>
                {quotations.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No commercial quotations issued for this account yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {quotations.map((qt) => {
                      const advanceSummary = computeQuotationPayableSummary(qt);
                      const canPayAdvance =
                        qt.status !== 'Expired' &&
                        qt.status !== 'Rejected' &&
                        qt.status !== 'Converted' &&
                        (qt.paymentConfig?.enabled !== false) &&
                        advanceSummary.remainingAdvanceDue > 0;
                      return (
                        <div
                          key={qt.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-900">{qt.quotationNumber}</span>
                              <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                                {qt.status}
                              </span>
                              {qt.advancePaymentStatus && qt.advancePaymentStatus !== 'Unpaid' && (
                                <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold px-2 py-0.5 rounded">
                                  Advance: {qt.advancePaymentStatus}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">
                              {qt.items.length} Machinery Specifications · Valid until {qt.validUntil}
                            </div>
                            <div className="text-[11px] text-slate-600 font-mono">
                              Advance Target: ₹{advanceSummary.configuredPayableAmount.toLocaleString('en-IN')} · Paid: ₹
                              {advanceSummary.verifiedAdvancePaid.toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-sm text-[#1e3a8a] mr-1">
                              ₹{qt.grandTotal.toLocaleString('en-IN')}
                            </span>
                            {canPayAdvance && (
                              <button
                                type="button"
                                onClick={() => setDocPaymentTarget({ kind: 'quotation', quotation: qt })}
                                className="px-3 py-1.5 bg-[#07834B] text-white rounded-lg font-semibold hover:bg-emerald-800 flex items-center gap-1.5 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>Pay Advance</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedQuotation(qt);
                                setIsQuotationModalOpen(true);
                              }}
                              className="px-3 py-1.5 bg-[#1e3a8a] text-white rounded-lg font-semibold hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>View / Print</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 7. MY COMPLAINTS (Customer Complaint Tracking & History) */}
            {activeSection === 'complaints' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg font-black text-slate-900">My Complaints &amp; Complaint History</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Track complaint tickets, uploaded images, company responses, resolutions and refund status.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshComplaintData()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>
                <MyComplaintsSection currentUserEmail={currentUser.email} onShowBanner={showBanner} />
              </div>
            )}

            {/* 8. MY INVOICES */}
            {activeSection === 'invoices' && (
              <div className="space-y-4">
                <h2 className="text-lg font-black text-slate-900 pb-3 border-b border-slate-100">
                  My Invoices &amp; GST Tax Bills
                </h2>
                {invoices.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No GST invoices issued for this account yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {invoices.map((inv) => {
                      const dep = resolveInvoiceDepositFields(inv);
                      const canPayBalance =
                        !inv.isDraft &&
                        inv.status !== 'Draft' &&
                        inv.status !== 'Cancelled' &&
                        dep.remainingBalance > 0;
                      return (
                        <div
                          key={inv.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-blue-400 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-900">{inv.invoiceNumber}</span>
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded">
                                {inv.centralPaymentStatus || dep.paymentStatus}
                              </span>
                            </div>
                            <div className="text-slate-500">
                              Date: {inv.invoiceDate} • Place: {inv.placeOfSupply}
                            </div>
                            <div className="text-[11px] font-mono text-slate-600">
                              Paid: ₹{dep.depositAmount.toLocaleString('en-IN')} ·{' '}
                              <strong className={dep.remainingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                                Balance Due: ₹{dep.remainingBalance.toLocaleString('en-IN')}
                              </strong>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-sm text-[#1e3a8a] mr-1">
                              ₹{inv.grandTotal.toLocaleString('en-IN')}
                            </span>
                            {canPayBalance && (
                              <button
                                type="button"
                                onClick={() => setDocPaymentTarget({ kind: 'invoice', invoice: inv })}
                                className="px-3 py-1.5 bg-[#07834B] text-white rounded-lg font-semibold hover:bg-emerald-800 flex items-center gap-1.5 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>Pay Balance</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setIsInvoiceModalOpen(true);
                              }}
                              className="px-3 py-1.5 bg-[#1e3a8a] text-white rounded-lg font-semibold hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print / Download</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 8. MY ADDRESSES */}
            {activeSection === 'addresses' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg font-black text-slate-900">My Addresses</h2>
                    <p className="text-xs text-slate-500">
                      Manage saved factory, kitchen site, and billing addresses for faster GST checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddressForm(!showAddressForm)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddressForm ? 'Cancel' : 'Add Address'}</span>
                  </button>
                </div>

                {showAddressForm && (
                  <form
                    onSubmit={handleAddAddress}
                    className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Address Label *</label>
                        <input
                          type="text"
                          required
                          value={addressForm.label}
                          onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                          placeholder="e.g. Central Kitchen, Branch 2"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Contact Name *</label>
                        <input
                          type="text"
                          required
                          value={addressForm.fullName}
                          onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Phone *</label>
                        <input
                          type="tel"
                          required
                          value={addressForm.phone}
                          onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Company / Hotel Name</label>
                        <input
                          type="text"
                          value={addressForm.companyName}
                          onChange={(e) => setAddressForm({ ...addressForm, companyName: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">Street / Plot Address *</label>
                        <input
                          type="text"
                          required
                          value={addressForm.street}
                          onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                          placeholder="Plot No, Industrial Estate / Road, Landmark"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">City *</label>
                        <input
                          type="text"
                          required
                          value={addressForm.city}
                          onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">State *</label>
                          <input
                            type="text"
                            required
                            value={addressForm.state}
                            onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">PIN Code *</label>
                          <input
                            type="text"
                            required
                            value={addressForm.pinCode}
                            onChange={(e) => setAddressForm({ ...addressForm, pinCode: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={addressForm.isDefault}
                          onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
                          className="rounded text-blue-700"
                        />
                        <span className="font-semibold text-slate-700">Set as default delivery address</span>
                      </label>
                      <button
                        type="submit"
                        disabled={savingAddress}
                        className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                      >
                        {savingAddress ? 'Saving...' : 'Save Address'}
                      </button>
                    </div>
                  </form>
                )}

                {addresses.length === 0 ? (
                  <div className="py-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
                    No saved addresses yet. Add your delivery or billing site address above.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs relative"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-black text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-blue-700" />
                            {addr.label}
                          </span>
                          <div className="flex items-center gap-2">
                            {addr.isDefault && (
                              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                Default
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteAddress(addr.id)}
                              className="text-slate-400 hover:text-rose-600 p-1"
                              title="Delete Address"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="font-semibold text-slate-800">{addr.fullName}</div>
                        {addr.companyName && <div className="text-slate-600">{addr.companyName}</div>}
                        <div className="text-slate-600">
                          {addr.street}, {addr.city}, {addr.state} - {addr.pinCode}
                        </div>
                        <div className="text-slate-500">Phone: {addr.phone}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MY SAVED DESIGNS (3D SETUP PLANNER) */}
            {activeSection === 'designs' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                      <Compass className="w-5 h-5 text-emerald-600" />
                      <span>My Saved Kitchen Designs</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Reopen, modify, or request quotations on any layout created in KitchKraft 3D Setup Planner.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigatePlanner?.()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Kitchen Layout</span>
                  </button>
                </div>

                {savedDesigns.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-3">
                    <Compass className="w-10 h-10 text-emerald-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-800">No saved kitchen designs yet</p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Enter your kitchen room dimensions, arrange KitchKraft equipment in synchronized 2D &amp; 3D views, and save versions right to your account.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigatePlanner?.()}
                      className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Launch 3D Setup Planner
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {savedDesigns.map((design) => (
                      <div
                        key={design.id}
                        className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col"
                      >
                        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-2 border-b border-slate-200">
                          <div className="h-28 bg-white rounded-lg border border-slate-200 overflow-hidden flex items-center justify-center">
                            {design.layout2dImage ? (
                              <img src={design.layout2dImage} alt="2D Layout" className="w-full h-full object-contain" />
                            ) : (
                              <span className="text-[10px] text-slate-400">2D Blueprint</span>
                            )}
                          </div>
                          <div className="h-28 bg-slate-200 rounded-lg border border-slate-200 overflow-hidden flex items-center justify-center">
                            {design.preview3dImage ? (
                              <img src={design.preview3dImage} alt="3D Preview" className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[10px] text-slate-500">3D View</span>
                            )}
                          </div>
                        </div>
                        <div className="p-4 space-y-2 flex-1 flex flex-col justify-between text-xs">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                {design.name}
                              </h3>
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                v{design.version}
                              </span>
                            </div>
                            <p className="text-slate-600 font-semibold mt-0.5">{design.kitchenType}</p>
                            <p className="text-[11px] text-slate-500 font-mono mt-1">
                              Room: {formatLength(design.room.lengthM, design.unit)} ×{' '}
                              {formatLength(design.room.widthM, design.unit)} · {design.items.length} units
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              Updated {new Date(design.updatedAt).toLocaleString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => onOpenDesignInPlanner?.(design)}
                              className="flex-1 py-2 px-3 rounded-lg bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold cursor-pointer"
                            >
                              Open &amp; Edit in Planner
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.deletePlannerDesign(design.id);
                                  setSavedDesigns((prev) => prev.filter((d) => d.id !== design.id));
                                  showBanner(`Deleted design "${design.name}".`, 'info');
                                } catch (err: any) {
                                  showBanner(err?.message || 'Failed to delete design', 'error');
                                }
                              }}
                              className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete saved design"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 9. MY ACCOUNT DETAILS */}
            {activeSection === 'reviews' && <MyReviewsSection />}

            {activeSection === 'account' && (
              <div className="space-y-6">
                <MyProfilePanel
                  compactHeader
                  onProfileSynced={(updated) => {
                    onProfileSynced?.(updated);
                    setAccountForm((prev) => ({
                      ...prev,
                      name: updated.fullName,
                      phone: updated.phone ?? updated.mobile ?? '',
                      companyName: updated.companyName || '',
                      gstin: updated.gstin || '',
                    }));
                  }}
                />

                <div className="max-w-2xl bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-sm font-black text-slate-900">Change Account Password</h2>
                    <p className="text-xs text-slate-500">
                      Update your sign-in password or quickly save company billing details.
                    </p>
                  </div>

                  <form onSubmit={handleSaveAccountDetails} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={accountForm.name}
                        onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Registered Email</label>
                      <input
                        type="email"
                        disabled
                        value={currentUser.email}
                        className="w-full px-3 py-2 border border-slate-200 bg-slate-100 text-slate-500 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Mobile / WhatsApp Number</label>
                      <input
                        type="tel"
                        value={accountForm.phone}
                        onChange={(e) => setAccountForm({ ...accountForm, phone: e.target.value })}
                        placeholder="+91 98790 54321"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Company / Hospitality Name</label>
                      <input
                        type="text"
                        value={accountForm.companyName}
                        onChange={(e) => setAccountForm({ ...accountForm, companyName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">GSTIN (For B2B ITC)</label>
                      <input
                        type="text"
                        value={accountForm.gstin}
                        onChange={(e) =>
                          setAccountForm({ ...accountForm, gstin: e.target.value.toUpperCase() })
                        }
                        className="w-full px-3 py-2 font-mono uppercase border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Update Password <span className="font-normal text-slate-400">(Leave blank to keep current)</span>
                      </label>
                      <input
                        type="password"
                        minLength={4}
                        value={accountForm.newPassword}
                        onChange={(e) => setAccountForm({ ...accountForm, newPassword: e.target.value })}
                        placeholder="Enter new password"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingAccount ? 'Saving Changes...' : 'Save Account Details'}</span>
                  </button>
                </form>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Direct Payment Proof Upload Modal */}
      {proofModalOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Submit Payment Proof for {proofModalOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Amount: ₹{proofModalOrder.netPayable.toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModalOrder(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitProofDirect} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bank Reference / UTR (8-30 letters or numbers) *
                </label>
                <input
                  type="text"
                  required
                  minLength={8}
                  maxLength={30}
                  pattern="[A-Za-z0-9]{8,30}"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value.toUpperCase())}
                  placeholder="e.g. AXIS987654321012"
                  className="w-full px-3 py-2 font-mono uppercase border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Payment Receipt Screenshot (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="w-full text-xs text-slate-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmittingProof}
                  className="w-full py-2.5 bg-[#1e3a8a] text-white font-bold rounded-lg hover:bg-blue-800 transition-colors text-xs"
                >
                  {isSubmittingProof ? 'Submitting...' : 'Submit for Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* My Complaints modal + Delivered Order details modal */}
      {complaintFormTarget &&
        complaintConfig &&
        (() => {
          const formSnapshot = complaintSnapshots[complaintFormTarget.order.id] || complaintFormTarget.snapshot;
          return (
            <ComplaintFormModal
              order={complaintFormTarget.order}
              snapshot={formSnapshot}
              config={complaintConfig}
              serverClock={serverClock}
              onClose={() => setComplaintFormTarget(null)}
              onSubmitted={() => {
                const orderNumber = complaintFormTarget.order.orderNumber;
                setComplaintFormTarget(null);
                showBanner(`Complaint registered against order ${orderNumber}. Track it in My Complaints.`, 'success');
                void refreshComplaintData();
              }}
            />
          );
        })()}

      {deliveredDetailsOrder && (
        <DeliveredOrderDetailsModal
          order={deliveredDetailsOrder}
          onClose={() => setDeliveredDetailsOrder(null)}
        />
      )}

      {/* Official GST Invoice Preview Modal */}
      <GSTInvoiceModal
        invoice={selectedInvoice}
        settings={settings}
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
      />

      {/* Official Commercial Quotation Print Modal */}
      <QuotationPrintModal
        quotation={selectedQuotation}
        settings={settings}
        isOpen={isQuotationModalOpen}
        onClose={() => setIsQuotationModalOpen(false)}
      />

      {/* Invoice Balance / Quotation Advance Payment Modal */}
      {docPaymentTarget && (() => {
        if (docPaymentTarget.kind === 'invoice') {
          const inv = docPaymentTarget.invoice;
          const dep = resolveInvoiceDepositFields(inv);
          return (
            <DocumentPaymentModal
              isOpen={true}
              entityType="invoice"
              entityId={inv.id}
              entityNumber={inv.invoiceNumber}
              totalAmount={inv.grandTotal}
              paidAmount={dep.depositAmount}
              remainingBalance={dep.remainingBalance}
              customerName={inv.customerName || currentUser.name}
              customerEmail={inv.email || currentUser.email}
              customerPhone={inv.phone || currentUser.phone || ''}
              onClose={() => setDocPaymentTarget(null)}
              onSubmitted={async () => {
                showBanner('Invoice payment recorded and sent for verification.', 'success');
                await loadAccountData();
              }}
            />
          );
        }
        const qt = docPaymentTarget.quotation;
        const adv = computeQuotationPayableSummary(qt);
        return (
          <DocumentPaymentModal
            isOpen={true}
            entityType="quotation"
            entityId={qt.id}
            entityNumber={qt.quotationNumber}
            totalAmount={adv.configuredPayableAmount}
            paidAmount={adv.verifiedAdvancePaid}
            remainingBalance={adv.remainingAdvanceDue}
            customerName={qt.customerName || currentUser.name}
            customerEmail={qt.email || currentUser.email}
            customerPhone={qt.phone || currentUser.phone || ''}
            onClose={() => setDocPaymentTarget(null)}
            onSubmitted={async () => {
              showBanner('Quotation advance payment recorded and sent for verification.', 'success');
              await loadAccountData();
            }}
          />
        );
      })()}
    </div>
  );
};
