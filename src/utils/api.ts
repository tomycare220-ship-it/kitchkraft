import {
  Product,
  Category,
  Order,
  OrderStatus,
  OrderStatusHistoryEntry,
  OrderEmailNotification,
  Quotation,
  Invoice,
  PublicInvoiceVerification,
  CRMLead,
  Supplier,
  PurchaseOrder,
  WebsiteSettings,
  WhatsAppChatSettings,
  DigitalHeaderSettings,
  DashboardDesignSettings,
  InquiryEmailSettings,
  InquiryEmailDeliveryLog,
  EmailConnectionStatus,
  IceCreamPageLayoutConfig,
  IceCreamPageManagerState,
  IceCreamSectionKey,
  ChefWelcomeConfig,
  ChefWelcomeManagerState,
  AuditLog,
  UserSession,
  AboutUsData,
  ClientReview,
  IceCreamProcessStage,
  IceCreamComparisonData,
  IceCreamPlantInquiry,
  CustomerAddress,
  CompareSettings,
  WishlistCompareAnalytics,
  KitchenPlannerDesign,
  PlannerCadAdminSettings,
  PlannerCustomShape,
  PlannerMaterialsConfig,
  PlannerQuotationRequest,
  HydratedCustomerCart,
  AdminCartAnalytics,
  CartCheckoutSettings,
  CartCoupon,
  EmployeeRole,
  EmployeePermission,
  PublicEmployeeAccount,
  LoginHistoryEntry,
  WebsiteCmsSectionContent,
  WebsiteCmsState,
  ExpenseRecord,
  PaymentLedgerEntry,
  CreditDebitNote,
  StockMovementRecord,
  EWayBillConfigStatus,
  EWayBillValidationRules,
  EWayBillPayload,
  EWayBillRecord,
  BankAccountProfile,
  DeliveryChallan,
  DocumentKind,
  DocumentNumberingConfig,
  DocumentSignatureAsset,
  DocumentStudioConfig,
  DocumentTemplateConfig,
  DocumentTermsTemplate,
  ProductHistoryEntry,
  ProductHistoryEventType,
  ProductReferenceSummary,
  WebsitePageKey,
  WebsitePageContent,
  WebsitePageRecord,
  WebsiteGlobalSettings,
  WebsiteChangeHistoryEntry,
  PublishedWebsiteBundle,
  AdminWebsiteBundle,
  ClientTestimonial,
  TestimonialsDisplaySettings,
  TestimonialStatus,
  TrustedBrand,
  TrustedBrandsDisplaySettings,
  ProductReview,
  StaffMember,
  StaffStatus,
  StaffWorkLocation,
  StaffCustomFieldDefinition,
  DepartmentMasterItem,
  DesignationMasterItem,
  DailyAttendanceRecord,
  AttendanceStatus,
  MonthlyAttendanceSummaryRow,
  LeaveRequestRecord,
  LeaveType,
  HolidayRecord,
  ProjectSiteAssignment,
  SalaryAdvanceRecord,
  MonthlySalaryRecord,
  PayrollPaymentMode,
  StaffLoginHistoryRecord,
  AdministrationSettings,
  MediaAssetRecord,
  MediaSizeGuideItem,
  MediaAuditSummary,
  MediaCategoryKey,
  MediaDeviceTarget,
  MediaFitMode,
  MediaPageBucket,
  MediaVideoConfig,
  WelcomePopupAnnouncement,
  WelcomePopupAnnouncementStatus,
  WelcomePopupAdminBundle,
  WelcomePopupPublicBundle,
  WelcomePopupSettings,
  CentralPaymentAdminBundle,
  CentralPaymentMethodKey,
  CentralPaymentMode,
  CentralPaymentPublicConfig,
  CentralPaymentTransaction,
  CompanyBankAccount,
  CompanyPaymentQr,
  DocumentPaymentDisplaySettings,
  PaymentDashboardMetrics,
  PaymentMethodControl,
  PaymentRefundRecord,
  RazorpayGatewayPublicAdminConfig,
  RazorpayWebhookEventLog,
  CinematicVideoAuditEntry,
  CinematicVideoItem,
  CinematicVideoMediaMeta,
  CinematicVideoPageConfig,
  CinematicVideoPageKey,
  CinematicVideoPublicPagePayload,
  UnifiedUserProfile,
  UserActivityLogEntry,
} from '../types';
import type { Catalog3DIntegrationReport } from './plannerMath';
import type { AiAssistantResponsePayload } from './aiShoppingEngine';

const AUTH_TOKEN_KEY = 'kk_auth_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export const api = {
  // Settings
  async getSettings(): Promise<WebsiteSettings> {
    const res = await fetch('/api/settings');
    return res.json();
  },

  async updateSettings(settings: Partial<WebsiteSettings>, adminName = 'Admin'): Promise<WebsiteSettings> {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...settings, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update company settings');
    return data.settings;
  },

  // Floating WhatsApp Live Chat Settings (Public Read, Super Admin Write/Reset)
  async getWhatsAppSettings(): Promise<WhatsAppChatSettings> {
    const res = await fetch('/api/whatsapp-settings');
    if (!res.ok) throw new Error('Failed to load WhatsApp Live Chat settings');
    return res.json();
  },

  async updateWhatsAppSettings(
    updates: Partial<WhatsAppChatSettings>
  ): Promise<{ settings: WebsiteSettings; whatsappChat: WhatsAppChatSettings }> {
    const res = await fetch('/api/whatsapp-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save WhatsApp Live Chat settings');
    return { settings: data.settings, whatsappChat: data.whatsappChat };
  },

  async resetWhatsAppSettings(): Promise<{
    settings: WebsiteSettings;
    whatsappChat: WhatsAppChatSettings;
  }> {
    const res = await fetch('/api/whatsapp-settings/reset', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reset WhatsApp Live Chat settings');
    return { settings: data.settings, whatsappChat: data.whatsappChat };
  },

  // Digital Header, Live Clock, Date & Global Theme Settings (Public Read, Super Admin Write/Reset)
  async getDigitalHeaderSettings(): Promise<DigitalHeaderSettings> {
    const res = await fetch('/api/digital-header-settings');
    if (!res.ok) throw new Error('Failed to load Digital Header settings');
    return res.json();
  },

  async updateDigitalHeaderSettings(
    updates: Partial<DigitalHeaderSettings>
  ): Promise<{ settings: WebsiteSettings; digitalHeader: DigitalHeaderSettings }> {
    const res = await fetch('/api/digital-header-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Digital Header & Theme settings');
    return { settings: data.settings, digitalHeader: data.digitalHeader };
  },

  async resetDigitalHeaderSettings(): Promise<{
    settings: WebsiteSettings;
    digitalHeader: DigitalHeaderSettings;
  }> {
    const res = await fetch('/api/digital-header-settings/reset', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore default Digital Header settings');
    return { settings: data.settings, digitalHeader: data.digitalHeader };
  },

  // Admin Dashboard Green Function Box Design Settings (Read, Super Admin Write/Reset)
  async getDashboardDesignSettings(): Promise<DashboardDesignSettings> {
    const res = await fetch('/api/dashboard-design-settings');
    if (!res.ok) throw new Error('Failed to load Dashboard Design settings');
    return res.json();
  },

  async updateDashboardDesignSettings(
    updates: Partial<DashboardDesignSettings>
  ): Promise<{ settings: WebsiteSettings; dashboardDesign: DashboardDesignSettings }> {
    const res = await fetch('/api/dashboard-design-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Dashboard Design settings');
    return { settings: data.settings, dashboardDesign: data.dashboardDesign };
  },

  async resetDashboardDesignSettings(): Promise<{
    settings: WebsiteSettings;
    dashboardDesign: DashboardDesignSettings;
  }> {
    const res = await fetch('/api/dashboard-design-settings/reset', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore default Dashboard Design settings');
    return { settings: data.settings, dashboardDesign: data.dashboardDesign };
  },

  // About Us CMS
  async getAboutData(): Promise<AboutUsData> {
    const res = await fetch('/api/about');
    if (!res.ok) throw new Error('Failed to fetch About Us data');
    return res.json();
  },

  async updateAboutData(aboutData: Partial<AboutUsData>, adminName = 'Admin'): Promise<AboutUsData> {
    const res = await fetch('/api/about', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...aboutData, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update About Us');
    return data.aboutUs;
  },

  // Page-Wise Website Management System (All 7 Pages + Global Settings + Change History)
  async getPublishedWebsiteBundle(): Promise<PublishedWebsiteBundle> {
    const res = await fetch('/api/website/published');
    if (!res.ok) throw new Error('Failed to load published website content');
    return res.json();
  },

  async getAdminWebsiteBundle(): Promise<AdminWebsiteBundle> {
    const res = await fetch('/api/admin/website/bundle', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load Website Management data');
    return data;
  },

  async saveWebsitePageDraft(
    pageKey: WebsitePageKey,
    content: Partial<WebsitePageContent>
  ): Promise<{ page: WebsitePageRecord; history: WebsiteChangeHistoryEntry[] }> {
    const res = await fetch(`/api/admin/website/pages/${encodeURIComponent(pageKey)}/draft`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(content),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save page draft');
    return { page: data.page, history: data.history || [] };
  },

  async publishWebsitePage(
    pageKey: WebsitePageKey,
    latestDraft?: Partial<WebsitePageContent>
  ): Promise<{
    page: WebsitePageRecord;
    settings: WebsiteSettings;
    websiteCms: WebsiteCmsSectionContent;
    publishedBundle: PublishedWebsiteBundle;
    history: WebsiteChangeHistoryEntry[];
  }> {
    const res = await fetch(`/api/admin/website/pages/${encodeURIComponent(pageKey)}/publish`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(latestDraft || {}),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to publish page');
    return data;
  },

  async setWebsitePageStatus(
    pageKey: WebsitePageKey,
    isPublished: boolean
  ): Promise<{ page: WebsitePageRecord; publishedBundle: PublishedWebsiteBundle }> {
    const res = await fetch(`/api/admin/website/pages/${encodeURIComponent(pageKey)}/status`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ isPublished }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update page status');
    return data;
  },

  async restoreWebsitePageRevision(
    pageKey: WebsitePageKey,
    revisionId: string,
    publishImmediately = false
  ): Promise<{
    page: WebsitePageRecord;
    publishedBundle: PublishedWebsiteBundle;
    history: WebsiteChangeHistoryEntry[];
  }> {
    const res = await fetch(`/api/admin/website/pages/${encodeURIComponent(pageKey)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ revisionId, publishImmediately }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore page revision');
    return data;
  },

  async saveWebsiteGlobalSettings(
    updates: Partial<WebsiteGlobalSettings>
  ): Promise<{
    globalSettings: WebsiteGlobalSettings;
    settings: WebsiteSettings;
    publishedBundle: PublishedWebsiteBundle;
    history: WebsiteChangeHistoryEntry[];
  }> {
    const res = await fetch('/api/admin/website/global-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Website Global Settings');
    return data;
  },

  async getWebsiteChangeHistory(): Promise<WebsiteChangeHistoryEntry[]> {
    const res = await fetch('/api/admin/website/history', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load website change history');
    return data;
  },

  // Footer Management (Super Admin)
  async getAdminFooterSettings(): Promise<{
    footerSettings: import('../types').FooterSettings;
    globalSettings: WebsiteGlobalSettings;
    history: WebsiteChangeHistoryEntry[];
  }> {
    const res = await fetch('/api/admin/website/footer', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load footer management data');
    return data;
  },

  async saveFooterSettings(
    footerSettings: Partial<import('../types').FooterSettings>,
    publish = true
  ): Promise<{
    footerSettings: import('../types').FooterSettings;
    globalSettings: WebsiteGlobalSettings;
    publishedBundle: PublishedWebsiteBundle;
    history: WebsiteChangeHistoryEntry[];
  }> {
    const res = await fetch('/api/admin/website/footer', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ footerSettings, publish }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save footer settings');
    return data;
  },

  async getPublicFooterSettings(): Promise<{
    footerSettings: import('../types').FooterSettings | null;
    globalSettings: WebsiteGlobalSettings;
  }> {
    const res = await fetch('/api/website/footer');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load footer settings');
    return data;
  },

  async uploadWebsiteMedia(payload: {
    fileName: string;
    dataBase64: string;
    kind: 'image' | 'video';
  }): Promise<{ url: string; fileName: string; sizeBytes: number; mimeType: string }> {
    const res = await fetch('/api/uploads/website-media', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload website media');
    return data;
  },

  async addClientReview(review: Partial<ClientReview>, actorName = 'Client / Admin'): Promise<ClientReview> {
    const res = await fetch('/api/about/reviews', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...review, actorName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to add review');
    return data.review;
  },

  async updateClientReview(id: string, updates: Partial<ClientReview>, actorName = 'Admin'): Promise<ClientReview> {
    const res = await fetch(`/api/about/reviews/${id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...updates, actorName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update review');
    return data.review;
  },

  async deleteClientReview(id: string, actorName = 'Admin'): Promise<boolean> {
    const res = await fetch(`/api/about/reviews/${id}?actorName=${encodeURIComponent(actorName)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete review');
    return data.success;
  },

  // Categories & Products
  async getCategories(): Promise<Category[]> {
    const res = await fetch('/api/categories');
    return res.json();
  },

  async saveCategory(category: Partial<Category>): Promise<Category> {
    const isEdit = Boolean(category.id);
    const res = await fetch(
      isEdit ? `/api/categories/${encodeURIComponent(category.id!)}` : '/api/categories',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(category),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save category');
    return data.category;
  },

  async deleteCategory(id: string): Promise<boolean> {
    const res = await fetch(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete category');
    return Boolean(data.success);
  },

  async getProducts(params?: { category?: string; subcategory?: string; search?: string; quotationOnly?: boolean; includeUnpublished?: boolean }): Promise<Product[]> {
    const query = new URLSearchParams();
    if (params?.category) query.append('category', params.category);
    if (params?.subcategory) query.append('subcategory', params.subcategory);
    if (params?.search) query.append('search', params.search);
    if (params?.quotationOnly) query.append('quotationOnly', 'true');
    if (params?.includeUnpublished) query.append('includeUnpublished', 'true');

    const res = await fetch(`/api/products?${query.toString()}`, { headers: authHeaders() });
    return res.json();
  },

  async getAdminProducts(): Promise<Product[]> {
    const res = await fetch('/api/admin/products', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load product catalog');
    return data;
  },

  async getProductById(id: string): Promise<Product> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Product not found');
    return res.json();
  },

  async getProductReferences(id: string): Promise<ProductReferenceSummary> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}/references`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to check product references');
    return data;
  },

  async saveProduct(product: Partial<Product>, adminName = 'Admin'): Promise<Product> {
    const isEdit = Boolean(product.id);
    const url = isEdit ? `/api/products/${encodeURIComponent(product.id!)}` : '/api/products';
    const method = isEdit ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...product, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save product');
    return data.product;
  },

  async addProduct(product: Partial<Product>, adminName = 'Admin'): Promise<Product> {
    return this.saveProduct(product, adminName);
  },

  async updateProduct(id: string, product: Partial<Product>, adminName = 'Admin'): Promise<Product> {
    return this.saveProduct({ ...product, id }, adminName);
  },

  async duplicateProduct(id: string, adminName = 'Admin'): Promise<Product> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to duplicate product');
    return data.product;
  },

  async archiveProduct(id: string, reason?: string): Promise<{ success: boolean; product: Product; references: ProductReferenceSummary }> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive product');
    return data;
  },

  async restoreProduct(id: string): Promise<Product> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore product');
    return data.product;
  },

  async deleteProduct(
    id: string,
    adminNameOrOptions: string | { permanent?: boolean; reason?: string } = 'Admin'
  ): Promise<boolean> {
    const opts = typeof adminNameOrOptions === 'string' ? {} : adminNameOrOptions;
    const query = new URLSearchParams();
    if (typeof adminNameOrOptions === 'string') {
      query.append('adminName', adminNameOrOptions);
    }
    if (opts.permanent) query.append('permanent', 'true');
    if (opts.reason) query.append('reason', opts.reason);
    const res = await fetch(`/api/products/${encodeURIComponent(id)}?${query.toString()}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete product');
    return Boolean(data.success);
  },

  async getProductHistory(params?: {
    productId?: string;
    eventType?: ProductHistoryEventType | 'all';
    limit?: number;
  }): Promise<ProductHistoryEntry[]> {
    const query = new URLSearchParams();
    if (params?.productId) query.append('productId', params.productId);
    if (params?.eventType && params.eventType !== 'all') query.append('eventType', params.eventType);
    if (params?.limit) query.append('limit', String(params.limit));
    const res = await fetch(`/api/product-history?${query.toString()}`, { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async uploadProductMedia(payload: {
    fileName: string;
    dataBase64: string;
    kind: 'image' | 'document' | 'model3d' | 'video';
  }): Promise<{
    success: boolean;
    url: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    kind: 'image' | 'document' | 'model3d';
  }> {
    const res = await fetch('/api/uploads/product-media', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload product file');
    return data;
  },

  async reorderProducts(
    updates: Array<{ id: string; sortOrder: number }>,
    adminName = 'Admin'
  ): Promise<Product[]> {
    const res = await fetch('/api/products/reorder', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ updates, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reorder products');
    return data.products;
  },

  async submitProductInquiry(payload: {
    name: string;
    companyName?: string;
    email: string;
    phone: string;
    city?: string;
    equipmentInterest?: string;
    productId?: string;
    productName?: string;
    quantity?: string;
    source?: 'Website Inquiry' | 'Custom Fabrication Enquiry' | '3D Showroom Enquiry' | 'Industrial Machinery Enquiry' | 'Product Enquiry';
    requirements: string;
    /** Honeypot field — must stay empty for genuine customers. */
    website?: string;
  }): Promise<{
    success: boolean;
    leadId: string;
    message: string;
    customerMessage?: string;
    emailNotification?: {
      status: 'sent' | 'failed' | 'disabled';
      logId?: string;
      errorCode?: string;
      recipientEmail?: string;
      retryable?: boolean;
      customerConfirmation?: { status: 'sent' | 'failed' | 'skipped'; errorCode?: string };
    };
  }> {
    const res = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error: any = new Error(data.error || 'Failed to submit product enquiry');
      error.status = res.status;
      error.duplicate = Boolean(data.duplicate);
      throw error;
    }
    return data;
  },

  // Orders
  async getOrders(customerEmail?: string): Promise<Order[]> {
    const url = customerEmail ? `/api/orders?customerEmail=${encodeURIComponent(customerEmail)}` : '/api/orders';
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async getOrderById(id: string): Promise<Order> {
    const res = await fetch(`/api/orders/${id}`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Order not found');
    return res.json();
  },

  async createOrder(orderData: any): Promise<Order> {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(orderData),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create order');
    return data.order;
  },

  async submitPaymentProof(orderId: string, proof: any): Promise<Order> {
    const res = await fetch(`/api/orders/${orderId}/payment-proof`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(proof),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit payment proof');
    return data.order;
  },

  // Verification & Admin Payments
  async getVerificationQueue(): Promise<Order[]> {
    const res = await fetch('/api/payments/verification-queue', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async verifyPayment(payload: {
    orderId: string;
    action: 'approve' | 'reject';
    adminNotes: string;
    adminName: string;
    adminId: string;
  }): Promise<Order> {
    const res = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Payment verification failed');
    return data.order;
  },

  async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    options?: {
      courier?: string;
      trackingNumber?: string;
      estimatedDeliveryDate?: string;
      note?: string;
      sendEmailNotification?: boolean;
    },
    adminName = 'Admin'
  ): Promise<{
    order: Order;
    statusEntry?: OrderStatusHistoryEntry;
    emailNotification?: OrderEmailNotification;
  }> {
    const res = await fetch(`/api/orders/${orderId}/status`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, ...options, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update order status');
    return {
      order: data.order,
      statusEntry: data.statusEntry,
      emailNotification: data.emailNotification,
    };
  },

  async resendOrderNotification(
    orderId: string,
    note?: string
  ): Promise<{ order: Order; emailNotification: OrderEmailNotification }> {
    const res = await fetch(`/api/orders/${orderId}/resend-notification`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ note }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to resend order email notification');
    return {
      order: data.order,
      emailNotification: data.emailNotification,
    };
  },

  // Quotations
  async getQuotations(): Promise<Quotation[]> {
    const res = await fetch('/api/quotations', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async getQuotationById(id: string): Promise<Quotation> {
    const res = await fetch(`/api/quotations/${id}`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Quotation not found');
    return res.json();
  },

  async saveQuotation(quotation: Partial<Quotation> & { revisionReason?: string }, actorName = 'Sales'): Promise<Quotation> {
    const isEdit = Boolean(quotation.id);
    const res = await fetch(isEdit ? `/api/quotations/${quotation.id}` : '/api/quotations', {
      method: isEdit ? 'PUT' : 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...quotation, actorName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save quotation');
    return data.quotation;
  },

  async duplicateQuotation(quotationId: string): Promise<Quotation> {
    const res = await fetch(`/api/quotations/${encodeURIComponent(quotationId)}/duplicate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to duplicate quotation');
    return data.quotation;
  },

  async updateQuotationStatus(
    quotationId: string,
    status: Quotation['status'],
    approvalStatus?: Quotation['approvalStatus']
  ): Promise<Quotation> {
    const res = await fetch(`/api/quotations/${encodeURIComponent(quotationId)}/status`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, approvalStatus }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update quotation status');
    return data.quotation;
  },

  async convertQuotationToOrder(quotationId: string, adminName = 'Sales'): Promise<{ order: Order; quotation: Quotation }> {
    const res = await fetch(`/api/quotations/${quotationId}/convert-to-order`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Conversion failed');
    return data;
  },

  async convertQuotationToInvoice(quotationId: string): Promise<{ invoice: Invoice; quotation: Quotation }> {
    const res = await fetch(`/api/quotations/${encodeURIComponent(quotationId)}/convert-to-invoice`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to convert quotation to invoice');
    return data;
  },

  // Invoices
  async getInvoices(): Promise<Invoice[]> {
    const res = await fetch('/api/invoices', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async getInvoiceById(id: string): Promise<Invoice> {
    const res = await fetch(`/api/invoices/${id}`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Invoice not found');
    return res.json();
  },

  async verifyInvoiceByToken(token: string): Promise<PublicInvoiceVerification> {
    const res = await fetch(`/api/invoices/verify/${encodeURIComponent(token)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Invoice verification record not found');
    return data;
  },

  async saveInvoice(
    payload: Partial<Invoice> & {
      customPrefix?: string;
      finalize?: boolean;
      allowRevision?: boolean;
      revisionReason?: string;
      overallDiscountAmount?: number;
      deductStockOnFinalize?: boolean;
    }
  ): Promise<Invoice> {
    const isEdit = Boolean(payload.id);
    const res = await fetch(isEdit ? `/api/invoices/${encodeURIComponent(payload.id!)}` : '/api/invoices', {
      method: isEdit ? 'PUT' : 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save invoice');
    return data.invoice;
  },

  async duplicateInvoice(invoiceId: string): Promise<Invoice> {
    const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/duplicate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to duplicate invoice');
    return data.invoice;
  },

  async cancelInvoice(invoiceId: string, reason: string): Promise<Invoice> {
    const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/cancel`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to cancel invoice');
    return data.invoice;
  },

  async getInvoicePayments(invoiceId: string): Promise<{
    invoice: Invoice;
    payments: PaymentLedgerEntry[];
    confirmedReceivedTotal: number;
    outstandingLedgerBalance: number;
  }> {
    const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/payments`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load invoice payment history');
    return data;
  },

  async recordInvoicePayment(
    invoiceId: string,
    payment: {
      amount: number;
      paymentMode: PaymentLedgerEntry['paymentMode'];
      utrOrRef: string;
      date?: string;
      notes?: string;
    }
  ): Promise<{ invoice: Invoice; paymentEntry: PaymentLedgerEntry; payments?: PaymentLedgerEntry[] }> {
    const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/record-payment`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payment),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record payment');
    return data;
  },

  // CRM Leads
  async getCRMLeads(): Promise<CRMLead[]> {
    const res = await fetch('/api/crm/leads', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async saveCRMLead(lead: Partial<CRMLead>, actorName = 'Sales'): Promise<CRMLead> {
    const isEdit = Boolean(lead.id);
    const url = isEdit ? `/api/crm/leads/${lead.id}` : '/api/crm/leads';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...lead, actorName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save lead');
    return data.lead;
  },

  // ERP Suppliers, Purchases, Expenses, Payments, Notes, Inventory & Financial Summary
  async getSuppliers(): Promise<Supplier[]> {
    const res = await fetch('/api/erp/suppliers', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async saveSupplier(supplier: Partial<Supplier>): Promise<Supplier> {
    const isEdit = Boolean(supplier.id);
    const res = await fetch(isEdit ? `/api/erp/suppliers/${encodeURIComponent(supplier.id!)}` : '/api/erp/suppliers', {
      method: isEdit ? 'PUT' : 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(supplier),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save supplier');
    return data.supplier;
  },

  async getPurchaseOrders(): Promise<PurchaseOrder[]> {
    const res = await fetch('/api/erp/purchase-orders', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async createPurchaseOrder(
    po: Partial<PurchaseOrder> & { applyStockUpdate?: boolean },
    actorName = 'Procurement'
  ): Promise<PurchaseOrder> {
    const isEdit = Boolean(po.id);
    const res = await fetch(isEdit ? `/api/erp/purchase-orders/${encodeURIComponent(po.id!)}` : '/api/erp/purchase-orders', {
      method: isEdit ? 'PUT' : 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...po, actorName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save purchase entry');
    return data.purchaseOrder;
  },

  async getExpenses(): Promise<ExpenseRecord[]> {
    const res = await fetch('/api/erp/expenses', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async addExpense(expense: Partial<ExpenseRecord>): Promise<ExpenseRecord> {
    const res = await fetch('/api/erp/expenses', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(expense),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record expense');
    return data.expense;
  },

  async getPaymentEntries(): Promise<PaymentLedgerEntry[]> {
    const res = await fetch('/api/erp/payments', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async recordPaymentEntry(entry: Omit<PaymentLedgerEntry, 'id' | 'createdAt' | 'recordedBy'>): Promise<PaymentLedgerEntry> {
    const res = await fetch('/api/erp/payments', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(entry),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record payment');
    return data.payment;
  },

  async getCreditDebitNotes(): Promise<CreditDebitNote[]> {
    const res = await fetch('/api/erp/credit-debit-notes', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async createCreditDebitNote(note: Partial<CreditDebitNote>): Promise<CreditDebitNote> {
    const res = await fetch('/api/erp/credit-debit-notes', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(note),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create credit/debit note');
    return data.note;
  },

  async getStockMovements(): Promise<StockMovementRecord[]> {
    const res = await fetch('/api/erp/stock-movements', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async recordStockAdjustment(payload: {
    productId: string;
    movementType: StockMovementRecord['movementType'];
    quantity: number;
    reason: string;
    referenceNumber?: string;
    warehouseLocation?: string;
  }): Promise<{ product: Product; movement: StockMovementRecord }> {
    const res = await fetch('/api/erp/stock-adjust', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to adjust stock');
    return data;
  },

  async getFinancialSummary() {
    const res = await fetch('/api/erp/financial-summary', { headers: authHeaders() });
    if (!res.ok) return null;
    return res.json();
  },

  // Metrics & Audit
  async getMetrics() {
    const res = await fetch('/api/erp/metrics', { headers: authHeaders() });
    if (!res.ok) return null;
    return res.json();
  },

  async getAuditLogs(): Promise<AuditLog[]> {
    const res = await fetch('/api/audit-logs', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  // Website CMS (Draft / Preview / Publish)
  async getPublishedWebsiteCms(): Promise<WebsiteCmsSectionContent> {
    const res = await fetch('/api/cms');
    if (!res.ok) throw new Error('Failed to load website content');
    return res.json();
  },

  async getAdminWebsiteCms(): Promise<WebsiteCmsState> {
    const res = await fetch('/api/admin/cms', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load CMS draft');
    return data;
  },

  async saveWebsiteCmsDraft(updates: Partial<WebsiteCmsSectionContent>): Promise<WebsiteCmsState> {
    const res = await fetch('/api/admin/cms/draft', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save CMS draft');
    return data.cms;
  },

  async publishWebsiteCms(): Promise<WebsiteCmsState> {
    const res = await fetch('/api/admin/cms/publish', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to publish CMS changes');
    return data.cms;
  },

  // Super Admin: Staff, Roles, Login History & Database Backup
  async getEmployees(): Promise<PublicEmployeeAccount[]> {
    const res = await fetch('/api/admin/employees', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load employees');
    return data;
  },

  async createEmployee(payload: {
    name: string;
    username: string;
    email: string;
    mobile: string;
    role: EmployeeRole;
    designation?: string;
    department?: string;
    password: string;
    customPermissions?: EmployeePermission[];
    restrictedModules?: string[];
  }): Promise<PublicEmployeeAccount> {
    const res = await fetch('/api/admin/employees', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create employee');
    return data.employee;
  },

  async updateEmployee(
    id: string,
    updates: Partial<{
      name: string;
      mobile: string;
      role: EmployeeRole;
      designation: string;
      department: string;
      isActive: boolean;
      customPermissions: EmployeePermission[];
      revokedPermissions: EmployeePermission[];
      restrictedModules: string[];
    }>
  ): Promise<PublicEmployeeAccount> {
    const res = await fetch(`/api/admin/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update employee');
    return data.employee;
  },

  async resetEmployeePassword(id: string, newPassword: string): Promise<boolean> {
    const res = await fetch(`/api/admin/employees/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ newPassword }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reset password');
    return Boolean(data.success);
  },

  async getLoginHistory(): Promise<LoginHistoryEntry[]> {
    const res = await fetch('/api/admin/login-history', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async downloadDatabaseBackup(): Promise<any> {
    const res = await fetch('/api/admin/backup', { headers: authHeaders() });
    if (!res.ok) throw new Error('Backup download failed or unauthorized');
    return res.json();
  },

  // E-Way Bill Management
  async getEWayBillConfigStatus(): Promise<EWayBillConfigStatus> {
    const res = await fetch('/api/eway-bills/config-status', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load E-Way Bill configuration');
    return data;
  },

  async updateEWayBillRules(updates: Partial<EWayBillValidationRules>): Promise<EWayBillValidationRules> {
    const res = await fetch('/api/eway-bills/rules', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update E-Way Bill validation rules');
    return data.rules;
  },

  async getEWayBills(): Promise<EWayBillRecord[]> {
    const res = await fetch('/api/eway-bills', { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async generateEWayBill(
    payload: EWayBillPayload,
    saveAsPendingIfUnconfigured = true
  ): Promise<{
    configured: boolean;
    generated: boolean;
    message: string;
    validationWarnings: string[];
    record?: EWayBillRecord;
  }> {
    const res = await fetch('/api/eway-bills/generate', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ payload, saveAsPendingIfUnconfigured }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'E-Way Bill validation failed');
    return data;
  },

  async updateEWayBillPartB(
    ewayBillId: string,
    payload: { vehicleNumber: string; transportMode: EWayBillPayload['transportMode']; reason: string }
  ): Promise<EWayBillRecord> {
    const res = await fetch(`/api/eway-bills/${encodeURIComponent(ewayBillId)}/part-b`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Part-B update failed');
    return data.record;
  },

  async cancelEWayBill(ewayBillId: string, reason: string): Promise<EWayBillRecord> {
    const res = await fetch(`/api/eway-bills/${encodeURIComponent(ewayBillId)}/cancel`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'E-Way Bill cancellation failed');
    return data.record;
  },

  // Auth
  async login(identifier: string, password?: string): Promise<{ user: UserSession; token: string }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, email: identifier, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    if (data.token) setAuthToken(data.token);
    return data;
  },

  async register(payload: {
    fullName: string;
    email: string;
    phone?: string;
    password?: string;
    companyName?: string;
    gstin?: string;
  }): Promise<{ user: UserSession; token: string }> {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    if (data.token) setAuthToken(data.token);
    return data;
  },

  async loginWithGoogle(idToken: string): Promise<{ user: UserSession; token: string }> {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Google sign-in failed');
    if (data.token) setAuthToken(data.token);
    return data;
  },

  async requestCustomerPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/auth/customer-password-reset/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not send a password reset code');
    return data;
  },

  async completeCustomerPasswordReset(payload: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/auth/customer-password-reset/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Password reset failed');
    return data;
  },

  async adminLogin(
    identifier: string,
    password: string,
    selectedRole: EmployeeRole
  ): Promise<{ user: UserSession; token: string }> {
    const res = await fetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, email: identifier, password, selectedRole }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Employee login failed');
    if (data.token) setAuthToken(data.token);
    return data;
  },

  async adminForgotPassword(identifier: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/auth/admin-forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not initiate password reset');
    return data;
  },

  async adminResetPassword(
    identifier: string,
    code: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/auth/admin-reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, code, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Password reset failed');
    return data;
  },

  async logout(): Promise<{ success: boolean; loggedOut: boolean; error?: string }> {
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return {
          success: false,
          loggedOut: true,
          error: data?.error || 'Local session cleared, but server sign-out returned an error.',
        };
      }
      const data = await res.json().catch(() => ({}));
      return {
        success: data?.success !== false,
        loggedOut: data?.loggedOut !== false,
      };
    } catch (err: any) {
      return {
        success: false,
        loggedOut: true,
        error: err?.message || 'Local session cleared. Network error while contacting server.',
      };
    } finally {
      setAuthToken(null);
    }
  },

  async getCurrentSession(): Promise<UserSession | null> {
    const token = getAuthToken();
    if (!token) return null;
    const res = await fetch('/api/auth/me', {
      headers: authHeaders(),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.user || null;
  },

  // Customer Profile & Addresses
  async getCustomerProfile(): Promise<{
    id: string;
    name: string;
    email: string;
    phone: string;
    altPhone?: string;
    dateOfBirth?: string;
    companyName: string;
    businessType?: string;
    gstin: string;
    panNumber?: string;
    businessAddress?: string;
    billingAddress?: string;
    shippingAddress?: string;
    state?: string;
    district?: string;
    city?: string;
    pinCode?: string;
    customerCategory?: string;
    profilePhotoUrl?: string;
    accountStatus?: string;
    addresses: CustomerAddress[];
    createdAt?: string;
  }> {
    const res = await fetch('/api/customer/profile', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load profile');
    return data;
  },

  async updateCustomerProfile(updates: {
    name?: string;
    phone?: string;
    companyName?: string;
    gstin?: string;
    newPassword?: string;
  }): Promise<UserSession> {
    const res = await fetch('/api/customer/profile', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update profile');
    return data.user;
  },

  async saveCustomerAddress(address: Omit<CustomerAddress, 'id'> & { id?: string }): Promise<CustomerAddress[]> {
    const res = await fetch('/api/customer/addresses', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(address),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save address');
    return data.addresses;
  },

  async deleteCustomerAddress(addressId: string): Promise<CustomerAddress[]> {
    const res = await fetch(`/api/customer/addresses/${encodeURIComponent(addressId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete address');
    return data.addresses;
  },

  // Customer Wishlist
  async getWishlist(): Promise<{
    items: Array<{ id: string; productId: string; addedAt: string; product: Product }>;
    productIds: string[];
    count: number;
  }> {
    const res = await fetch('/api/customer/wishlist', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load wishlist');
    return data;
  },

  async addToWishlist(productId: string): Promise<{
    success: boolean;
    alreadyExists?: boolean;
    items: Array<{ id: string; productId: string; addedAt: string; product: Product }>;
    productIds: string[];
    count: number;
  }> {
    const res = await fetch('/api/customer/wishlist', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ productId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to add to wishlist');
    return data;
  },

  async removeFromWishlist(productId: string): Promise<{
    success: boolean;
    items: Array<{ id: string; productId: string; addedAt: string; product: Product }>;
    productIds: string[];
    count: number;
  }> {
    const res = await fetch(`/api/customer/wishlist/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to remove from wishlist');
    return data;
  },

  async mergeWishlist(productIds: string[]) {
    const res = await fetch('/api/customer/wishlist/merge', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ productIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to merge wishlist');
    return data;
  },

  // Customer Product Comparison
  async getCompareSettings(): Promise<CompareSettings> {
    const res = await fetch('/api/compare/settings');
    if (!res.ok) throw new Error('Failed to load comparison settings');
    return res.json();
  },

  async getCompareList(): Promise<{
    products: Product[];
    productIds: string[];
    maxCompareItems: number;
    count: number;
  }> {
    const res = await fetch('/api/customer/compare', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load compare list');
    return data;
  },

  async addToCompare(productId: string): Promise<{
    success: boolean;
    reason?: 'already_added' | 'limit_reached' | 'invalid_product';
    error?: string;
    products: Product[];
    productIds: string[];
    maxCompareItems: number;
    count: number;
  }> {
    const res = await fetch('/api/customer/compare', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ productId }),
    });
    const data = await res.json();
    if (!res.ok && res.status !== 409) {
      throw new Error(data.error || 'Failed to add to comparison');
    }
    return data;
  },

  async removeFromCompare(productId: string): Promise<{
    success: boolean;
    products: Product[];
    productIds: string[];
    maxCompareItems: number;
    count: number;
  }> {
    const res = await fetch(`/api/customer/compare/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to remove from comparison');
    return data;
  },

  async clearCompareList(): Promise<{
    success: boolean;
    products: Product[];
    productIds: string[];
    maxCompareItems: number;
    count: number;
  }> {
    const res = await fetch('/api/customer/compare', {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to clear comparison list');
    return data;
  },

  async mergeCompareList(productIds: string[]) {
    const res = await fetch('/api/customer/compare/merge', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ productIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to merge comparison list');
    return data;
  },

  // Admin Wishlist & Compare Management
  async getAdminWishlistCompareAnalytics(audit = false): Promise<WishlistCompareAnalytics> {
    const res = await fetch(`/api/admin/wishlist-compare/analytics${audit ? '?audit=true' : ''}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unauthorized or failed to load analytics');
    return data;
  },

  async updateAdminCompareSettings(updates: Partial<CompareSettings>): Promise<CompareSettings> {
    const res = await fetch('/api/admin/compare/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update comparison settings');
    return data.settings;
  },

  async submitInquiry(inquiry: any) {
    const res = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inquiry),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit inquiry');
    return data;
  },

  // Ice Cream Plant Solutions & CMS
  async getIceCreamProcessFlow(): Promise<IceCreamProcessStage[]> {
    const res = await fetch('/api/ice-cream-plant/process-flow');
    if (!res.ok) throw new Error('Failed to fetch ice cream process flow');
    return res.json();
  },

  async updateIceCreamProcessFlow(
    stages: IceCreamProcessStage[],
    adminName = 'Admin'
  ): Promise<IceCreamProcessStage[]> {
    const res = await fetch('/api/ice-cream-plant/process-flow', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stages, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update process flow');
    return data.stages;
  },

  async getIceCreamComparison(): Promise<IceCreamComparisonData> {
    const res = await fetch('/api/ice-cream-plant/comparison');
    if (!res.ok) throw new Error('Failed to fetch ice cream comparison table');
    return res.json();
  },

  async updateIceCreamComparison(
    comparison: IceCreamComparisonData,
    adminName = 'Admin'
  ): Promise<IceCreamComparisonData> {
    const res = await fetch('/api/ice-cream-plant/comparison', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ comparison, adminName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update comparison table');
    return data.comparison;
  },

  async submitIceCreamInquiry(inquiry: IceCreamPlantInquiry): Promise<{
    success: boolean;
    referenceNumber: string;
    quotationId: string;
    leadId: string;
    message: string;
  }> {
    const res = await fetch('/api/ice-cream-plant/inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inquiry),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit plant inquiry');
    return data;
  },

  // --- 3D Setup Planner & 3D Showroom APIs ---
  async getPlannerMaterials(): Promise<PlannerMaterialsConfig> {
    const res = await fetch('/api/planner/materials');
    if (!res.ok) throw new Error('Failed to load planner materials');
    return res.json();
  },

  async getCustomerPlannerDesigns(): Promise<KitchenPlannerDesign[]> {
    const res = await fetch('/api/planner/designs', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load saved designs');
    return data.designs || [];
  },

  async savePlannerDesign(
    payload: Partial<KitchenPlannerDesign> & { saveAsNewVersion?: boolean }
  ): Promise<KitchenPlannerDesign> {
    const res = await fetch('/api/planner/designs', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save design');
    return data.design;
  },

  async deletePlannerDesign(designId: string): Promise<boolean> {
    const res = await fetch(`/api/planner/designs/${encodeURIComponent(designId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete design');
    return Boolean(data.success);
  },

  async duplicatePlannerDesign(designId: string): Promise<KitchenPlannerDesign> {
    const res = await fetch(`/api/planner/designs/${encodeURIComponent(designId)}/duplicate`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to duplicate design');
    return data.design;
  },

  async sharePlannerDesign(designId: string): Promise<{
    shareToken: string;
    sharePath: string;
    design: KitchenPlannerDesign;
  }> {
    const res = await fetch(`/api/planner/designs/${encodeURIComponent(designId)}/share`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate share link');
    return data;
  },

  async restorePlannerDesignVersion(designId: string, version: number): Promise<KitchenPlannerDesign> {
    const res = await fetch(`/api/planner/designs/${encodeURIComponent(designId)}/restore-version`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ version }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore project version');
    return data.design;
  },

  async getPlannerCadSettings(): Promise<PlannerCadAdminSettings> {
    const res = await fetch('/api/planner/cad-settings');
    if (!res.ok) throw new Error('Failed to load CAD planner settings');
    return res.json();
  },

  async updateAdminPlannerCadSettings(
    updates: Partial<PlannerCadAdminSettings>
  ): Promise<PlannerCadAdminSettings> {
    const res = await fetch('/api/admin/planner/cad-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update CAD planner settings');
    return data.settings;
  },

  async convertCustomShapeToProduct(shape: PlannerCustomShape): Promise<{ success: boolean; product: Product }> {
    const res = await fetch('/api/admin/planner/convert-shape-to-product', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ shape }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to convert custom shape to product');
    return data;
  },

  async getSharedPlannerDesign(shareToken: string): Promise<KitchenPlannerDesign> {
    const res = await fetch(`/api/planner/shared/${encodeURIComponent(shareToken)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Shared design link not found');
    return data.design;
  },

  async getCatalog3DIntegrationAudit(): Promise<Catalog3DIntegrationReport> {
    const res = await fetch('/api/admin/3d-catalog-audit', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load 3D catalog integration audit');
    return data.report;
  },

  async submitPlannerQuotation(
    payload: Omit<PlannerQuotationRequest, 'id' | 'enquiryNumber' | 'status' | 'createdAt' | 'updatedAt' | 'crmLeadId'>
  ): Promise<{
    success: boolean;
    enquiryNumber: string;
    enquiry: PlannerQuotationRequest;
    leadId: string;
    message: string;
  }> {
    const res = await fetch('/api/planner/quotation', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit planner quotation request');
    return data;
  },

  // Admin 3D Showroom & Planner Management
  async updateProduct3DConfig(
    productId: string,
    updates: {
      name?: string;
      categoryId?: string;
      categoryName?: string;
      showroomEnabled?: boolean;
      showroomOrder?: number;
      model3dUrl?: string;
      model3dName?: string;
      model3dArchetype?: Product['model3dArchetype'] | '';
      proceduralModelId?: 'range' | 'pulverizer' | 'softy' | '';
      plannerEnabled?: boolean;
      plannerCategory?: string;
      plannerDimensions?: Product['plannerDimensions'];
      images?: string[];
      dimensions?: string;
      materialGrade?: string;
      finish?: string;
      specifications?: Record<string, string>;
      visibility?: Product['visibility'];
      description?: string;
      price?: number;
      isQuotationOnly?: boolean;
    }
  ): Promise<Product> {
    const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/3d`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update product 3D settings');
    return data.product;
  },

  async getAdminPlannerDesigns(): Promise<KitchenPlannerDesign[]> {
    const res = await fetch('/api/admin/planner/designs', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load customer designs');
    return data.designs || [];
  },

  async getAdminPlannerEnquiries(): Promise<PlannerQuotationRequest[]> {
    const res = await fetch('/api/admin/planner/enquiries', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load planner quotation requests');
    return data.enquiries || [];
  },

  async updateAdminPlannerEnquiry(
    id: string,
    updates: Partial<Pick<PlannerQuotationRequest, 'status' | 'adminNotes'>>
  ): Promise<PlannerQuotationRequest> {
    const res = await fetch(`/api/admin/planner/enquiries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update planner enquiry');
    return data.enquiry;
  },

  async convertPlannerEnquiryToQuotation(
    id: string
  ): Promise<{ quotation: Quotation; enquiry: PlannerQuotationRequest }> {
    const res = await fetch(`/api/admin/planner/enquiries/${encodeURIComponent(id)}/create-quotation`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate draft quotation');
    return data;
  },

  async updateAdminPlannerMaterials(
    updates: Partial<PlannerMaterialsConfig>
  ): Promise<PlannerMaterialsConfig> {
    const res = await fetch('/api/admin/planner/materials', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update planner materials');
    return data.materials;
  },

  // --- Customer-Wise Persistent Shopping Cart ---
  async getCustomerCart(): Promise<HydratedCustomerCart> {
    const res = await fetch('/api/customer/cart', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load customer cart');
    return data;
  },

  async addToCart(
    productId: string,
    quantity = 1
  ): Promise<{ success: boolean; cart: HydratedCustomerCart; reason?: string; error?: string }> {
    const res = await fetch('/api/customer/cart/items', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ productId, quantity }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to add product to cart');
    }
    return data;
  },

  async updateCartItemQuantity(
    productId: string,
    quantity: number
  ): Promise<{ success: boolean; cart: HydratedCustomerCart; reason?: string; error?: string }> {
    const res = await fetch(`/api/customer/cart/items/${encodeURIComponent(productId)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ quantity }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update quantity');
    }
    return data;
  },

  async removeFromCart(productId: string): Promise<{ success: boolean; cart: HydratedCustomerCart }> {
    const res = await fetch(`/api/customer/cart/items/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to remove item from cart');
    return data;
  },

  async applyCartCoupon(code: string): Promise<{ success: boolean; cart: HydratedCustomerCart }> {
    const res = await fetch('/api/customer/cart/coupon', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Coupon code could not be applied');
    return data;
  },

  async removeCartCoupon(): Promise<{ success: boolean; cart: HydratedCustomerCart }> {
    const res = await fetch('/api/customer/cart/coupon', {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to remove coupon');
    return data;
  },

  async cleanupCart(): Promise<{ success: boolean; cart: HydratedCustomerCart }> {
    const res = await fetch('/api/customer/cart/cleanup', {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to clean up unavailable items');
    return data;
  },

  async clearCart(): Promise<{ success: boolean; cart: HydratedCustomerCart }> {
    const res = await fetch('/api/customer/cart', {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to clear cart');
    return data;
  },

  // --- Admin Customer Cart Management ---
  async getAdminCartAnalytics(audit = false): Promise<AdminCartAnalytics> {
    const res = await fetch(`/api/admin/carts/analytics${audit ? '?audit=true' : ''}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load customer cart analytics');
    return data;
  },

  async updateAdminCartSettings(
    updates: Partial<CartCheckoutSettings> & {
      freeShippingThreshold?: number;
      standardShippingFee?: number;
    }
  ): Promise<{
    settings: CartCheckoutSettings;
    shippingSettings: { freeShippingThreshold: number; standardShippingFee: number };
  }> {
    const res = await fetch('/api/admin/carts/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update cart settings');
    return data;
  },

  async saveAdminCoupon(coupon: Partial<CartCoupon>): Promise<{ coupon: CartCoupon; coupons: CartCoupon[] }> {
    const res = await fetch('/api/admin/carts/coupons', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(coupon),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save coupon');
    return data;
  },

  async deleteAdminCoupon(code: string): Promise<{ coupons: CartCoupon[] }> {
    const res = await fetch(`/api/admin/carts/coupons/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete coupon');
    return data;
  },

  // --- Document Studio (Templates, Signatures, Terms, Banks, Numbering) ---
  async getDocumentStudioConfig(): Promise<DocumentStudioConfig> {
    const res = await fetch('/api/document-studio/config', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load Document Studio configuration');
    return data;
  },

  async saveDocumentTemplate(
    tpl: Partial<DocumentTemplateConfig> & { documentType: DocumentKind }
  ): Promise<{ template: DocumentTemplateConfig; config: DocumentStudioConfig }> {
    const isEdit = Boolean(tpl.id);
    const res = await fetch(
      isEdit ? `/api/document-studio/templates/${encodeURIComponent(tpl.id!)}` : '/api/document-studio/templates',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(tpl),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save document template');
    return data;
  },

  async duplicateDocumentTemplate(
    templateId: string
  ): Promise<{ template: DocumentTemplateConfig; config: DocumentStudioConfig }> {
    const res = await fetch(`/api/document-studio/templates/${encodeURIComponent(templateId)}/duplicate`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to duplicate template');
    return data;
  },

  async setDefaultDocumentTemplate(
    templateId: string
  ): Promise<{ template: DocumentTemplateConfig; config: DocumentStudioConfig }> {
    const res = await fetch(`/api/document-studio/templates/${encodeURIComponent(templateId)}/set-default`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to set default template');
    return data;
  },

  async restoreDefaultDocumentTemplate(
    documentType: DocumentKind
  ): Promise<{ template: DocumentTemplateConfig; config: DocumentStudioConfig }> {
    const res = await fetch('/api/document-studio/templates/restore-default', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ documentType }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore default template');
    return data;
  },

  async deleteDocumentTemplate(templateId: string): Promise<{ success: boolean; config: DocumentStudioConfig }> {
    const res = await fetch(`/api/document-studio/templates/${encodeURIComponent(templateId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete template');
    return data;
  },

  async saveDocumentSignature(
    sig: Partial<DocumentSignatureAsset>
  ): Promise<{ signature: DocumentSignatureAsset; config: DocumentStudioConfig }> {
    const isEdit = Boolean(sig.id);
    const res = await fetch(
      isEdit ? `/api/document-studio/signatures/${encodeURIComponent(sig.id!)}` : '/api/document-studio/signatures',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(sig),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save signature');
    return data;
  },

  async deleteDocumentSignature(signatureId: string): Promise<{ success: boolean; config: DocumentStudioConfig }> {
    const res = await fetch(`/api/document-studio/signatures/${encodeURIComponent(signatureId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete signature');
    return data;
  },

  async saveTermsTemplate(
    terms: Partial<DocumentTermsTemplate>
  ): Promise<{ terms: DocumentTermsTemplate; config: DocumentStudioConfig }> {
    const isEdit = Boolean(terms.id);
    const res = await fetch(
      isEdit ? `/api/document-studio/terms/${encodeURIComponent(terms.id!)}` : '/api/document-studio/terms',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(terms),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Terms & Conditions template');
    return data;
  },

  async deleteTermsTemplate(termsId: string): Promise<{ success: boolean; config: DocumentStudioConfig }> {
    const res = await fetch(`/api/document-studio/terms/${encodeURIComponent(termsId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete Terms template');
    return data;
  },

  async saveBankAccount(
    bank: Partial<BankAccountProfile>
  ): Promise<{ bank: BankAccountProfile; config: DocumentStudioConfig }> {
    const isEdit = Boolean(bank.id);
    const res = await fetch(
      isEdit ? `/api/document-studio/banks/${encodeURIComponent(bank.id!)}` : '/api/document-studio/banks',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(bank),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save bank profile');
    return data;
  },

  async deleteBankAccount(bankId: string): Promise<{ success: boolean; config: DocumentStudioConfig }> {
    const res = await fetch(`/api/document-studio/banks/${encodeURIComponent(bankId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete bank profile');
    return data;
  },

  async updateDocumentNumbering(
    updates: Partial<DocumentNumberingConfig>
  ): Promise<{ numbering: DocumentNumberingConfig; config: DocumentStudioConfig }> {
    const res = await fetch('/api/document-studio/numbering', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update numbering series');
    return data;
  },

  // --- Delivery Challans ---
  async getDeliveryChallans(invoiceId?: string): Promise<DeliveryChallan[]> {
    const url = invoiceId ? `/api/challans?invoiceId=${encodeURIComponent(invoiceId)}` : '/api/challans';
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async saveDeliveryChallan(payload: Partial<DeliveryChallan> & { finalize?: boolean }): Promise<DeliveryChallan> {
    const isEdit = Boolean(payload.id);
    const res = await fetch(isEdit ? `/api/challans/${encodeURIComponent(payload.id!)}` : '/api/challans', {
      method: isEdit ? 'PUT' : 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Delivery Challan');
    return data.challan;
  },

  async updateDeliveryChallanStatus(
    challanId: string,
    updates: {
      status?: DeliveryChallan['status'];
      vehicleNumber?: string;
      transporterName?: string;
      transporterId?: string;
      receiverName?: string;
      receiverMobile?: string;
      receiverSignature?: string;
      deliveryPlace?: string;
      receivedAt?: string;
      note?: string;
    }
  ): Promise<DeliveryChallan> {
    const res = await fetch(`/api/challans/${encodeURIComponent(challanId)}/status`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update Delivery Challan status');
    return data.challan;
  },

  // --- Client Testimonials Management ---
  async getPublicTestimonials(): Promise<{
    testimonials: ClientTestimonial[];
    allPublishedCount: number;
    settings: TestimonialsDisplaySettings;
  }> {
    const res = await fetch('/api/testimonials');
    if (!res.ok) throw new Error('Failed to load client testimonials');
    return res.json();
  },

  async getAdminTestimonials(): Promise<{
    testimonials: ClientTestimonial[];
    settings: TestimonialsDisplaySettings;
    auditLogs: AuditLog[];
  }> {
    const res = await fetch('/api/admin/testimonials', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unauthorized or failed to load testimonials');
    return data;
  },

  async createTestimonial(payload: Partial<ClientTestimonial>): Promise<ClientTestimonial> {
    const res = await fetch('/api/admin/testimonials', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save testimonial');
    return data.testimonial;
  },

  async updateTestimonial(id: string, payload: Partial<ClientTestimonial>): Promise<ClientTestimonial> {
    const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update testimonial');
    return data.testimonial;
  },

  async setTestimonialStatus(
    id: string,
    updates: { status?: TestimonialStatus; showOnHomepage?: boolean }
  ): Promise<ClientTestimonial> {
    const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update testimonial status');
    return data.testimonial;
  },

  async archiveTestimonial(id: string): Promise<ClientTestimonial> {
    const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive testimonial');
    return data.testimonial;
  },

  async restoreTestimonial(id: string): Promise<ClientTestimonial> {
    const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore testimonial');
    return data.testimonial;
  },

  async deleteTestimonial(id: string): Promise<{ deletedId: string; clientName: string; companyName: string }> {
    const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete testimonial');
    return data;
  },

  async reorderTestimonials(orderedIds: string[]): Promise<ClientTestimonial[]> {
    const res = await fetch('/api/admin/testimonials-reorder', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ orderedIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reorder testimonials');
    return data.testimonials;
  },

  async updateTestimonialsSettings(
    updates: Partial<TestimonialsDisplaySettings>
  ): Promise<TestimonialsDisplaySettings> {
    const res = await fetch('/api/admin/testimonials-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save testimonial display settings');
    return data.settings;
  },

  // --- Trusted Brands Management ---
  async getPublicTrustedBrands(): Promise<{
    brands: TrustedBrand[];
    settings: TrustedBrandsDisplaySettings;
  }> {
    const res = await fetch('/api/trusted-brands');
    if (!res.ok) throw new Error('Failed to load trusted brands');
    return res.json();
  },

  async getAdminTrustedBrands(): Promise<{
    brands: TrustedBrand[];
    settings: TrustedBrandsDisplaySettings;
  }> {
    const res = await fetch('/api/admin/trusted-brands', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load brands');
    return data;
  },

  async createTrustedBrand(payload: Partial<TrustedBrand>): Promise<TrustedBrand> {
    const res = await fetch('/api/admin/trusted-brands', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create brand');
    return data.brand;
  },

  async updateTrustedBrand(id: string, payload: Partial<TrustedBrand>): Promise<TrustedBrand> {
    const res = await fetch(`/api/admin/trusted-brands/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update brand');
    return data.brand;
  },

  async deleteTrustedBrand(id: string): Promise<{ deletedId: string; name: string }> {
    const res = await fetch(`/api/admin/trusted-brands/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete brand');
    return data;
  },

  async reorderTrustedBrands(orderedIds: string[]): Promise<TrustedBrand[]> {
    const res = await fetch('/api/admin/trusted-brands-reorder', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ orderedIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reorder brands');
    return data.brands;
  },

  async updateTrustedBrandsSettings(
    updates: Partial<TrustedBrandsDisplaySettings>
  ): Promise<TrustedBrandsDisplaySettings> {
    const res = await fetch('/api/admin/trusted-brands-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update brand settings');
    return data.settings;
  },

  async uploadBrandLogo(payload: { fileName: string; dataBase64: string }): Promise<{ url: string; fileName: string }> {
    const res = await fetch('/api/uploads/brand-logo', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload brand logo');
    return data;
  },

  // --- Customer Product Reviews ---
  async getProductReviews(productId: string): Promise<{
    reviews: ProductReview[];
    averageRating: number;
    reviewCount: number;
  }> {
    const res = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`);
    return res.json();
  },

  async getReviewEligibility(productId: string): Promise<{
    eligible: boolean;
    orderId?: string;
    orderNumber?: string;
    orderItemId?: string;
    deliveryConfirmedAt?: string;
  }> {
    const res = await fetch(`/api/customer/products/${encodeURIComponent(productId)}/review-eligibility`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to verify review eligibility');
    return data;
  },

  async getReviewSummaries(productIds: string[]): Promise<Record<string, { averageRating: number; reviewCount: number }>> {
    const res = await fetch('/api/products/review-summaries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productIds }),
    });
    return res.json();
  },

  async submitProductReview(
    productId: string,
    payload: { rating: number; title?: string; reviewText: string; images?: Array<{ url: string; fileName?: string; sizeBytes?: number }> }
  ): Promise<ProductReview> {
    const res = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit review');
    return data.review;
  },

  async updateMyProductReview(
    reviewId: string,
    payload: { rating: number; title?: string; reviewText: string; images?: Array<{ url: string; fileName?: string }> }
  ): Promise<ProductReview> {
    const res = await fetch(`/api/products/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update review');
    return data.review;
  },

  async getMyProductReviews(): Promise<ProductReview[]> {
    const res = await fetch('/api/customer/my-reviews', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load your reviews');
    return data.reviews || [];
  },

  async uploadReviewImage(payload: { fileName: string; dataBase64: string }): Promise<{ url: string; fileName: string }> {
    const res = await fetch('/api/uploads/review-image', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload image');
    return data;
  },

  async getAdminProductReviews(filters?: { status?: string; verified?: string; rating?: number; search?: string }): Promise<{
    reviews: ProductReview[];
    summary: { total: number; pending: number; published: number; rejected: number; hidden: number; reported: number; productWise: Array<{ productId: string; productName: string; count: number }> };
    permissions: { canModerate: boolean; canRespond: boolean };
  }> {
    const qs = new URLSearchParams();
    if (filters?.status) qs.append('status', filters.status);
    if (filters?.verified) qs.append('verified', filters.verified);
    if (filters?.rating) qs.append('rating', String(filters.rating));
    if (filters?.search) qs.append('search', filters.search);
    const res = await fetch(`/api/admin/product-reviews?${qs.toString()}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load reviews');
    return data;
  },

  async moderateProductReview(
    reviewId: string,
    action: 'publish' | 'reject' | 'hide' | 'unhide' | 'report' | 'delete' | 'restore' | 'respond' | 'edit',
    payload: { reason?: string; responseText?: string; rating?: number; title?: string; reviewText?: string } = {}
  ): Promise<ProductReview> {
    const res = await fetch(`/api/admin/product-reviews/${encodeURIComponent(reviewId)}/${action}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update review');
    return data.review;
  },

  async deleteProductReviewResponse(reviewId: string): Promise<ProductReview> {
    const res = await fetch(`/api/admin/product-reviews/${encodeURIComponent(reviewId)}/response`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete admin response');
    return data.review;
  },

  // ==========================================
  // ADMINISTRATION: STAFF REGISTER, ATTENDANCE, PAYROLL, LEAVES, SITES & STAFF LOGIN
  // ==========================================

  async staffSiteLogin(
    identifier: string,
    password: string,
    workLocation: StaffWorkLocation
  ): Promise<{ user: UserSession; token: string }> {
    const res = await fetch('/api/staff-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, workLocation }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Staff login failed');
    setAuthToken(data.token);
    return { user: data.user, token: data.token };
  },

  async getStaffSelfDashboard(): Promise<{
    profile: Partial<StaffMember>;
    selfPermissions: string[];
    canSelfCheckIn: boolean;
    dailyAttendance: DailyAttendanceRecord[];
    monthlyAttendance: MonthlyAttendanceSummaryRow | null;
    otOdSummary?: import('../types').StaffOtOdSelfSummary | null;
    salaries: MonthlySalaryRecord[];
    leaveRequests: LeaveRequestRecord[];
    assignedSites: ProjectSiteAssignment[];
    holidays: HolidayRecord[];
    assignedWorkNotes: string;
    companySettings: {
      companyName: string;
      address?: string;
      phone?: string;
      email?: string;
      gstin?: string;
    };
  }> {
    const res = await fetch('/api/staff/me/dashboard', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load staff dashboard');
    return data;
  },

  async getStaffSelfOtOdSummary(month?: string): Promise<import('../types').StaffOtOdSelfSummary> {
    const qs = month ? `?month=${encodeURIComponent(month)}` : '';
    const res = await fetch(`/api/staff/me/ot-od-summary${qs}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load OT/OD summary');
    return data.summary;
  },

  async submitStaffOtOdRequest(payload: {
    date: string;
    requestType: 'ot' | 'od';
    checkInTime?: string;
    checkOutTime?: string;
    reason: string;
    otConsentConfirmed?: boolean;
  }): Promise<DailyAttendanceRecord> {
    const res = await fetch('/api/staff/me/ot-od-request', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit OT/OD request');
    return data.record;
  },

  async getStaffSelfMonthlyAttendance(year: number, month: number): Promise<MonthlyAttendanceSummaryRow | null> {
    const res = await fetch(`/api/staff/me/monthly-attendance?year=${year}&month=${month}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load monthly attendance');
    return data.summary || null;
  },

  async markStaffSelfAttendance(payload: {
    action: 'check_in' | 'check_out';
    workLocation?: StaffWorkLocation;
    remarks?: string;
  }): Promise<DailyAttendanceRecord> {
    const res = await fetch('/api/staff/me/attendance', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to mark attendance');
    return data.record;
  },

  async submitStaffLeaveRequest(payload: {
    leaveType: LeaveType;
    fromDate: string;
    toDate: string;
    reason: string;
  }): Promise<LeaveRequestRecord> {
    const res = await fetch('/api/staff/me/leave-requests', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit leave request');
    return data.leaveRequest;
  },

  async uploadStaffMedia(payload: {
    fileName: string;
    dataBase64: string;
    kind: 'photo' | 'document';
  }): Promise<{ url: string; fileName: string; sizeBytes: number; mimeType: string }> {
    const res = await fetch('/api/uploads/staff-media', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data;
  },

  async getAdminStaffList(filters?: {
    search?: string;
    status?: string;
    department?: string;
    workLocation?: string;
    staffCategory?: string;
  }): Promise<StaffMember[]> {
    const qs = new URLSearchParams();
    if (filters?.search) qs.set('search', filters.search);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.department) qs.set('department', filters.department);
    if (filters?.workLocation) qs.set('workLocation', filters.workLocation);
    if (filters?.staffCategory) qs.set('staffCategory', filters.staffCategory);
    const res = await fetch(`/api/admin/administration/staff?${qs.toString()}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load staff register');
    return data.staff || [];
  },

  async createAdminStaff(payload: Partial<StaffMember> & { password?: string }): Promise<StaffMember> {
    const res = await fetch('/api/admin/administration/staff', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save staff member');
    return data.staff;
  },

  async updateAdminStaff(
    id: string,
    payload: Partial<StaffMember> & { password?: string }
  ): Promise<{ staff: StaffMember; accessAutoRevoked: boolean }> {
    const res = await fetch(`/api/admin/administration/staff/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update staff member');
    return { staff: data.staff, accessAutoRevoked: Boolean(data.accessAutoRevoked) };
  },

  async setAdminStaffStatus(id: string, status: StaffStatus, remarks?: string): Promise<StaffMember> {
    const res = await fetch(`/api/admin/administration/staff/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, remarks }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update staff status');
    return data.staff;
  },

  // Soft-delete (move to Recycle Bin).
  async deleteAdminStaff(id: string): Promise<{ deletedId: string; softDeleted: boolean }> {
    const res = await fetch(`/api/admin/administration/staff/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to move staff to recycle bin');
    return { deletedId: data.deletedId, softDeleted: Boolean(data.softDeleted) };
  },

  async getAdminStaffTrash(): Promise<StaffMember[]> {
    const res = await fetch('/api/admin/administration/staff-trash', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load staff recycle bin');
    return data.staff || [];
  },

  async restoreAdminStaff(id: string): Promise<StaffMember> {
    const res = await fetch(`/api/admin/administration/staff-trash/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore staff record');
    return data.staff;
  },

  async permanentlyDeleteAdminStaff(id: string): Promise<{ deletedId: string }> {
    const res = await fetch(`/api/admin/administration/staff-trash/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to permanently delete staff record');
    return { deletedId: data.deletedId };
  },

  // Department & Designation master data
  async getAdminStaffDepartments(): Promise<DepartmentMasterItem[]> {
    const res = await fetch('/api/admin/administration/staff-departments', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load departments');
    return data.departments || [];
  },

  async saveAdminStaffDepartment(
    payload: Partial<DepartmentMasterItem> & { id?: string }
  ): Promise<DepartmentMasterItem> {
    const res = await fetch('/api/admin/administration/staff-departments', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save department');
    return data.department;
  },

  async deactivateAdminStaffDepartment(id: string): Promise<DepartmentMasterItem> {
    const res = await fetch(`/api/admin/administration/staff-departments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to deactivate department');
    return data.department;
  },

  async getAdminStaffDesignations(): Promise<DesignationMasterItem[]> {
    const res = await fetch('/api/admin/administration/staff-designations', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load designations');
    return data.designations || [];
  },

  async saveAdminStaffDesignation(
    payload: Partial<DesignationMasterItem> & { id?: string }
  ): Promise<DesignationMasterItem> {
    const res = await fetch('/api/admin/administration/staff-designations', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save designation');
    return data.designation;
  },

  async deactivateAdminStaffDesignation(id: string): Promise<DesignationMasterItem> {
    const res = await fetch(`/api/admin/administration/staff-designations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to deactivate designation');
    return data.designation;
  },

  // Custom staff fields
  async getAdminStaffCustomFields(): Promise<StaffCustomFieldDefinition[]> {
    const res = await fetch('/api/admin/administration/staff-custom-fields', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load custom fields');
    return data.fields || [];
  },

  async saveAdminStaffCustomField(
    payload: Partial<StaffCustomFieldDefinition> & { id?: string }
  ): Promise<StaffCustomFieldDefinition> {
    const res = await fetch('/api/admin/administration/staff-custom-fields', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save custom field');
    return data.field;
  },

  async reorderAdminStaffCustomFields(orderedIds: string[]): Promise<StaffCustomFieldDefinition[]> {
    const res = await fetch('/api/admin/administration/staff-custom-fields/reorder', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ orderedIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reorder custom fields');
    return data.fields || [];
  },

  async deleteAdminStaffCustomField(
    id: string,
    hardDelete = false
  ): Promise<{ id: string; deactivated: boolean; deleted: boolean }> {
    const res = await fetch(
      `/api/admin/administration/staff-custom-fields/${encodeURIComponent(id)}${hardDelete ? '?hard=1' : ''}`,
      { method: 'DELETE', headers: authHeaders() }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to remove custom field');
    return { id: data.id, deactivated: Boolean(data.deactivated), deleted: Boolean(data.deleted) };
  },

  async getDailyAttendance(filters?: {
    date?: string;
    month?: string;
    staffId?: string;
    department?: string;
  }): Promise<DailyAttendanceRecord[]> {
    const qs = new URLSearchParams();
    if (filters?.date) qs.set('date', filters.date);
    if (filters?.month) qs.set('month', filters.month);
    if (filters?.staffId) qs.set('staffId', filters.staffId);
    if (filters?.department) qs.set('department', filters.department);
    const res = await fetch(`/api/admin/administration/attendance/daily?${qs.toString()}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load daily attendance');
    return data.records || [];
  },

  async saveDailyAttendanceBatch(
    entries: Array<{
      staffId: string;
      date: string;
      status: AttendanceStatus;
      checkInTime?: string;
      checkOutTime?: string;
      workLocation?: StaffWorkLocation;
      remarks?: string;
      editReason?: string;
      otConsentConfirmed?: boolean;
    }>
  ): Promise<DailyAttendanceRecord[]> {
    const res = await fetch('/api/admin/administration/attendance/daily', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ entries }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save attendance');
    return data.records || [];
  },

  async editAttendanceTime(
    attendanceId: string,
    payload: {
      editedInTime?: string;
      editedOutTime?: string;
      editReason: string;
      status?: AttendanceStatus;
      remarks?: string;
      otConsentConfirmed?: boolean;
    }
  ): Promise<DailyAttendanceRecord> {
    const res = await fetch(`/api/admin/administration/attendance/${encodeURIComponent(attendanceId)}/edit-time`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to edit attendance time');
    return data.record;
  },

  async reviewAttendanceOtOd(
    attendanceId: string,
    payload: {
      target: 'ot' | 'od';
      decision: 'Approved' | 'Rejected';
      approvedOtHours?: number;
      odCredit?: number;
      remarks?: string;
      otConsentConfirmed?: boolean;
    }
  ): Promise<DailyAttendanceRecord> {
    const res = await fetch(`/api/admin/administration/attendance/${encodeURIComponent(attendanceId)}/review-ot-od`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to review OT/OD entry');
    return data.record;
  },

  async getAdminOtOdDashboard(
    kind: 'ot' | 'od',
    filters?: {
      month?: string;
      fromDate?: string;
      toDate?: string;
      staffId?: string;
      department?: string;
      attendanceStatus?: string;
      approvalStatus?: string;
      paymentStatus?: string;
    }
  ): Promise<any> {
    const qs = new URLSearchParams();
    if (filters?.month) qs.set('month', filters.month);
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    if (filters?.staffId) qs.set('staffId', filters.staffId);
    if (filters?.department) qs.set('department', filters.department);
    if (filters?.attendanceStatus) qs.set('attendanceStatus', filters.attendanceStatus);
    if (filters?.approvalStatus) qs.set('approvalStatus', filters.approvalStatus);
    if (filters?.paymentStatus) qs.set('paymentStatus', filters.paymentStatus);
    const endpoint = kind === 'ot' ? '/api/admin/administration/ot-dashboard' : '/api/admin/administration/od-dashboard';
    const res = await fetch(`${endpoint}?${qs.toString()}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Failed to load ${kind.toUpperCase()} dashboard`);
    return data;
  },

  async updateShiftSettings(updates: Partial<AdministrationSettings>): Promise<AdministrationSettings> {
    const res = await fetch('/api/admin/administration/shift-settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save shift settings');
    return data.settings;
  },

  async getMonthlyAttendance(
    year: number,
    month: number,
    filters?: { department?: string; workLocation?: string; status?: string }
  ): Promise<MonthlyAttendanceSummaryRow[]> {
    const qs = new URLSearchParams({ year: String(year), month: String(month) });
    if (filters?.department) qs.set('department', filters.department);
    if (filters?.workLocation) qs.set('workLocation', filters.workLocation);
    if (filters?.status) qs.set('status', filters.status);
    const res = await fetch(`/api/admin/administration/attendance/monthly?${qs.toString()}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load monthly attendance register');
    return data.rows || [];
  },

  async getAdminHolidays(year?: number): Promise<HolidayRecord[]> {
    const res = await fetch(`/api/admin/administration/holidays${year ? `?year=${year}` : ''}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load holidays');
    return data.holidays || [];
  },

  async saveAdminHoliday(payload: {
    id?: string;
    date: string;
    name: string;
    type?: HolidayRecord['type'];
    isPaid?: boolean;
    remarks?: string;
  }): Promise<HolidayRecord> {
    const res = await fetch('/api/admin/administration/holidays', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save holiday');
    return data.holiday;
  },

  async deleteAdminHoliday(id: string): Promise<void> {
    const res = await fetch(`/api/admin/administration/holidays/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete holiday');
  },

  async getAdminLeaves(filters?: { staffId?: string; status?: string }): Promise<LeaveRequestRecord[]> {
    const qs = new URLSearchParams();
    if (filters?.staffId) qs.set('staffId', filters.staffId);
    if (filters?.status) qs.set('status', filters.status);
    const res = await fetch(`/api/admin/administration/leaves?${qs.toString()}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load leave requests');
    return data.leaves || [];
  },

  async createAdminLeave(payload: {
    staffId: string;
    leaveType: LeaveType;
    fromDate: string;
    toDate: string;
    reason: string;
    autoApprove?: boolean;
  }): Promise<LeaveRequestRecord> {
    const res = await fetch('/api/admin/administration/leaves', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record leave');
    return data.leaveRequest;
  },

  async decideAdminLeave(
    id: string,
    decision: 'Approved' | 'Rejected',
    remarks?: string
  ): Promise<LeaveRequestRecord> {
    const res = await fetch(`/api/admin/administration/leaves/${encodeURIComponent(id)}/decision`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ decision, remarks }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update leave decision');
    return data.leaveRequest;
  },

  async getAdminProjectSites(): Promise<ProjectSiteAssignment[]> {
    const res = await fetch('/api/admin/administration/project-sites', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load project sites');
    return data.projectSites || [];
  },

  async saveAdminProjectSite(payload: Partial<ProjectSiteAssignment>): Promise<ProjectSiteAssignment> {
    const res = await fetch('/api/admin/administration/project-sites', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save project site');
    return data.projectSite;
  },

  async deleteAdminProjectSite(id: string): Promise<void> {
    const res = await fetch(`/api/admin/administration/project-sites/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete project site');
  },

  async getStaffLoginHistory(filters?: { staffId?: string; status?: string }): Promise<StaffLoginHistoryRecord[]> {
    const qs = new URLSearchParams();
    if (filters?.staffId) qs.set('staffId', filters.staffId);
    if (filters?.status) qs.set('status', filters.status);
    const res = await fetch(`/api/admin/administration/login-history?${qs.toString()}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load staff login history');
    return data.history || [];
  },

  async getSalaryAdvances(filters?: { staffId?: string; status?: string }): Promise<SalaryAdvanceRecord[]> {
    const qs = new URLSearchParams();
    if (filters?.staffId) qs.set('staffId', filters.staffId);
    if (filters?.status) qs.set('status', filters.status);
    const res = await fetch(`/api/admin/administration/advances?${qs.toString()}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load salary advances');
    return data.advances || [];
  },

  async createSalaryAdvance(payload: {
    staffId: string;
    date: string;
    amount: number;
    paymentMode: PayrollPaymentMode;
    reference?: string;
    reason: string;
  }): Promise<SalaryAdvanceRecord> {
    const res = await fetch('/api/admin/administration/advances', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record salary advance');
    return data.advance;
  },

  async getMonthlySalaries(filters?: {
    salaryMonth?: string;
    staffId?: string;
    paymentStatus?: string;
  }): Promise<MonthlySalaryRecord[]> {
    const qs = new URLSearchParams();
    if (filters?.salaryMonth) qs.set('salaryMonth', filters.salaryMonth);
    if (filters?.staffId) qs.set('staffId', filters.staffId);
    if (filters?.paymentStatus) qs.set('paymentStatus', filters.paymentStatus);
    const res = await fetch(`/api/admin/administration/salaries?${qs.toString()}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load monthly salaries');
    return data.salaries || [];
  },

  async generateMonthlySalaries(salaryMonth: string): Promise<{
    salaries: MonthlySalaryRecord[];
    generatedCount: number;
    skippedLockedCount: number;
  }> {
    const res = await fetch('/api/admin/administration/salaries/generate', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ salaryMonth }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate monthly salaries');
    return data;
  },

  async updateMonthlySalary(
    id: string,
    payload: {
      allowances?: number;
      incentives?: number;
      overtimeHours?: number;
      overtimeAmount?: number;
      bonus?: number;
      otherEarnings?: number;
      advanceSalaryDeduction?: number;
      otherDeductions?: number;
      remarks?: string;
      correctionReason?: string;
    }
  ): Promise<MonthlySalaryRecord> {
    const res = await fetch(`/api/admin/administration/salaries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update salary record');
    return data.salary;
  },

  async updatePayrollStatus(
    id: string,
    payrollStatus: 'Reviewed' | 'Approved' | 'Locked'
  ): Promise<MonthlySalaryRecord> {
    const res = await fetch(`/api/admin/administration/salaries/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ payrollStatus }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update payroll status');
    return data.salary;
  },

  async recordSalaryPayment(
    salaryId: string,
    payload: {
      paymentDate: string;
      amount: number;
      paymentMode: PayrollPaymentMode;
      transactionReference: string;
      remarks?: string;
    }
  ): Promise<MonthlySalaryRecord> {
    const res = await fetch(`/api/admin/administration/salaries/${encodeURIComponent(salaryId)}/payments`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record salary payment');
    return data.salary;
  },

  async getAdministrationSettings(): Promise<AdministrationSettings> {
    const res = await fetch('/api/admin/administration/settings', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load administration settings');
    return data.settings;
  },

  async updateAdministrationSettings(
    updates: Partial<AdministrationSettings>
  ): Promise<AdministrationSettings> {
    const res = await fetch('/api/admin/administration/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save administration settings');
    return data.settings;
  },

  async getAdministrationAuditLogs(staffId?: string): Promise<AuditLog[]> {
    const res = await fetch(
      `/api/admin/administration/audit-logs${staffId ? `?staffId=${encodeURIComponent(staffId)}` : ''}`,
      { headers: authHeaders() }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load staff audit logs');
    return data.logs || [];
  },

  // --- Website Media Library & Super Admin Media Management ---
  async getPublicMediaConfig(): Promise<{
    byUrl: Record<string, { fitMode: MediaFitMode; objectPosition?: string; optimizedUrl?: string; thumbnailUrl?: string; altText?: string; videoConfig?: MediaVideoConfig }>;
    heroVideos: Array<{ id: string; name: string; url: string; mobileVideoUrl?: string; posterUrl?: string; pageBucket: MediaPageBucket; videoConfig: MediaVideoConfig }>;
  }> {
    const res = await fetch('/api/media/public-config');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load media config');
    return data;
  },

  async getMediaLibraryAudit(): Promise<{
    assets: MediaAssetRecord[];
    summary: MediaAuditSummary;
    sizeGuide: MediaSizeGuideItem[];
  }> {
    const res = await fetch('/api/admin/media/audit', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load website media audit');
    return data;
  },

  async rescanMediaLibraryAudit(): Promise<{
    assets: MediaAssetRecord[];
    summary: MediaAuditSummary;
    sizeGuide: MediaSizeGuideItem[];
  }> {
    const res = await fetch('/api/admin/media/rescan', {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to rescan website media');
    return data;
  },

  async getMediaSizeGuide(): Promise<MediaSizeGuideItem[]> {
    const res = await fetch('/api/admin/media/size-guide', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load media size guide');
    return data.sizeGuide || [];
  },

  async updateMediaSizeGuide(items: MediaSizeGuideItem[]): Promise<MediaSizeGuideItem[]> {
    const res = await fetch('/api/admin/media/size-guide', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ items }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save media size guide');
    return data.sizeGuide || [];
  },

  async resetMediaSizeGuide(): Promise<MediaSizeGuideItem[]> {
    const res = await fetch('/api/admin/media/size-guide/reset', {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reset media size guide');
    return data.sizeGuide || [];
  },

  async uploadMediaLibraryFile(payload: {
    fileName: string;
    dataBase64: string;
    kind: 'image' | 'video';
    optimizedFileName?: string;
    optimizedBase64?: string;
    thumbnailFileName?: string;
    thumbnailBase64?: string;
  }): Promise<{
    url: string;
    originalUrl: string;
    optimizedUrl?: string;
    thumbnailUrl?: string;
    sizeBytes: number;
    originalSizeBytes: number;
    mimeType: string;
    fileType: string;
    actualWidth: number | null;
    actualHeight: number | null;
    isOptimized: boolean;
  }> {
    const res = await fetch('/api/admin/media/upload', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload media file');
    return data;
  },

  async createMediaAsset(payload: {
    name: string;
    url: string;
    originalUrl?: string;
    optimizedUrl?: string;
    thumbnailUrl?: string;
    assetType?: 'image' | 'video';
    categoryKey: MediaCategoryKey;
    pageBucket?: MediaPageBucket;
    deviceTarget?: MediaDeviceTarget;
    fitMode?: MediaFitMode;
    objectPosition?: string;
    altText?: string;
    actualWidth?: number | null;
    actualHeight?: number | null;
    fileSizeBytes?: number | null;
    fileType?: string;
    mimeType?: string;
    isOptimized?: boolean;
    overrideDimensionWarning?: boolean;
    videoConfig?: MediaVideoConfig;
    saveAsDraft?: boolean;
  }): Promise<MediaAssetRecord> {
    const res = await fetch('/api/admin/media/assets', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create media asset');
    return data.asset;
  },

  async updateMediaAsset(
    id: string,
    updates: Record<string, any>
  ): Promise<{ asset: MediaAssetRecord; propagatedCount: number }> {
    const res = await fetch(`/api/admin/media/assets/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update media asset');
    return data;
  },

  async recordMeasuredMediaDimensions(
    id: string,
    payload: { actualWidth?: number | null; actualHeight?: number | null; durationSeconds?: number | null }
  ): Promise<MediaAssetRecord> {
    const res = await fetch(`/api/admin/media/assets/${encodeURIComponent(id)}/dimensions`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to record dimensions');
    return data.asset;
  },

  async publishMediaAssetDraft(id: string): Promise<{ asset: MediaAssetRecord; propagatedCount: number }> {
    const res = await fetch(`/api/admin/media/assets/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to publish media draft');
    return data;
  },

  async restoreMediaAssetVersion(
    id: string,
    versionId: string
  ): Promise<{ asset: MediaAssetRecord; propagatedCount: number }> {
    const res = await fetch(`/api/admin/media/assets/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ versionId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore previous version');
    return data;
  },

  async getMediaDeletionSafety(id: string): Promise<{
    canHardDelete: boolean;
    dependencyCount: number;
    dependencies: Array<{ label: string; pageLabel: string; entityType: string }>;
    warningMessage: string | null;
  }> {
    const res = await fetch(`/api/admin/media/assets/${encodeURIComponent(id)}/deletion-safety`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to inspect media references');
    return data.safety;
  },

  async archiveOrDeleteMediaAsset(
    id: string,
    mode: 'archive' | 'delete'
  ): Promise<{ mode: 'archive' | 'delete'; asset?: MediaAssetRecord; deletedId?: string }> {
    const res = await fetch(`/api/admin/media/assets/${encodeURIComponent(id)}?mode=${mode}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to remove media asset');
      err.dependencies = data.dependencies || [];
      throw err;
    }
    return data;
  },

  // --- Premium 3D Cinematic Welcome Popup, Offers & Announcements ---
  async getPublicWelcomePopup(): Promise<WelcomePopupPublicBundle> {
    const res = await fetch('/api/welcome-popup/public');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load welcome popup');
    return { settings: data.settings, slides: data.slides || [] };
  },

  async getAdminWelcomePopup(): Promise<WelcomePopupAdminBundle> {
    const res = await fetch('/api/admin/welcome-popup', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load welcome popup dashboard');
    return { settings: data.settings, announcements: data.announcements || [] };
  },

  async updateWelcomePopupSettings(
    updates: Partial<WelcomePopupSettings>
  ): Promise<WelcomePopupSettings> {
    const res = await fetch('/api/admin/welcome-popup/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save popup settings');
    return data.settings;
  },

  async uploadWelcomePopupPoster(payload: {
    fileName: string;
    dataBase64: string;
  }): Promise<{
    url: string;
    actualWidth: number | null;
    actualHeight: number | null;
    aspectRatio: string;
    fileSizeBytes: number | null;
    fileType: string;
    mimeType: string;
  }> {
    const res = await fetch('/api/admin/welcome-popup/upload', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload popup poster image');
    return data;
  },

  async createWelcomePopupAnnouncement(
    payload: Partial<WelcomePopupAnnouncement> & { saveAsDraft?: boolean; changeNote?: string }
  ): Promise<WelcomePopupAnnouncement> {
    const res = await fetch('/api/admin/welcome-popup/announcements', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create announcement');
    return data.announcement;
  },

  async updateWelcomePopupAnnouncement(
    id: string,
    updates: Partial<WelcomePopupAnnouncement> & { saveAsDraft?: boolean; changeNote?: string }
  ): Promise<WelcomePopupAnnouncement> {
    const res = await fetch(`/api/admin/welcome-popup/announcements/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update announcement');
    return data.announcement;
  },

  async reorderWelcomePopupAnnouncements(orderedIds: string[]): Promise<WelcomePopupAnnouncement[]> {
    const res = await fetch('/api/admin/welcome-popup/announcements/reorder', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ orderedIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reorder slides');
    return data.announcements || [];
  },

  async setWelcomePopupAnnouncementStatus(
    id: string,
    status: WelcomePopupAnnouncementStatus
  ): Promise<WelcomePopupAnnouncement> {
    const res = await fetch(
      `/api/admin/welcome-popup/announcements/${encodeURIComponent(id)}/status`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status }),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to change announcement status');
    return data.announcement;
  },

  async duplicateWelcomePopupAnnouncement(id: string): Promise<WelcomePopupAnnouncement> {
    const res = await fetch(
      `/api/admin/welcome-popup/announcements/${encodeURIComponent(id)}/duplicate`,
      {
        method: 'POST',
        headers: authHeaders(),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to duplicate announcement');
    return data.announcement;
  },

  async restoreWelcomePopupAnnouncementVersion(
    id: string,
    versionNumber: number
  ): Promise<WelcomePopupAnnouncement> {
    const res = await fetch(
      `/api/admin/welcome-popup/announcements/${encodeURIComponent(id)}/restore-version`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ versionNumber }),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore previous version');
    return data.announcement;
  },

  async deleteWelcomePopupAnnouncement(id: string): Promise<{ deletedId: string }> {
    const res = await fetch(`/api/admin/welcome-popup/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete announcement');
    return data;
  },

  // =========================================================================
  // CENTRAL PAYMENT MANAGEMENT SYSTEM APIs
  // =========================================================================

  async getPublicPaymentConfig(): Promise<CentralPaymentPublicConfig> {
    const res = await fetch('/api/payments/public-config');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load payment options');
    return data;
  },

  async getCustomerPaymentHistory(): Promise<{
    transactions: CentralPaymentTransaction[];
    refunds: PaymentRefundRecord[];
  }> {
    const res = await fetch('/api/payments/customer/history', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load payment history');
    return data;
  },

  async submitOrderManualPayment(
    orderId: string,
    payload: {
      paymentMethodKey: CentralPaymentMethodKey;
      utrReference: string;
      requestedAmount?: number;
      screenshotUrl?: string;
      paymentDate?: string;
      remarks?: string;
    }
  ): Promise<CentralPaymentTransaction> {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/manual-submit`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit payment');
    return data.transaction;
  },

  async createOrderRazorpayOrder(
    orderId: string,
    requestedAmount?: number
  ): Promise<{
    transaction: CentralPaymentTransaction;
    razorpayOrderId: string;
    keyId: string;
    amountPaise: number;
    currency: 'INR';
    mode: CentralPaymentMode;
    displayName: string;
  }> {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/razorpay-order`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(requestedAmount !== undefined ? { requestedAmount } : {}),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to initialize Razorpay checkout');
    return data;
  },

  async verifyOrderRazorpayPayment(
    orderId: string,
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  ): Promise<CentralPaymentTransaction> {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/razorpay-verify`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Razorpay signature verification failed');
    return data.transaction;
  },

  async createOrderRazorpayDynamicQr(orderId: string): Promise<{
    transaction: CentralPaymentTransaction;
    qrCodeId: string;
    imageUrl: string;
    closeByIso: string;
    amount: number;
    mode: CentralPaymentMode;
  }> {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/razorpay-qr`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not generate Razorpay Dynamic QR');
    return data;
  },

  async createDocumentRazorpayDynamicQr(
    docType: 'invoice' | 'quotation',
    docId: string,
    requestedAmount?: number
  ): Promise<{
    transaction: CentralPaymentTransaction;
    qrCodeId: string;
    imageUrl: string;
    closeByIso: string;
    amount: number;
    mode: CentralPaymentMode;
  }> {
    const res = await fetch(
      `/api/payments/documents/${encodeURIComponent(docType)}/${encodeURIComponent(docId)}/razorpay-qr`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(
          requestedAmount !== undefined && Number.isFinite(requestedAmount)
            ? { requestedAmount }
            : {}
        ),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not generate Razorpay Dynamic QR');
    return data;
  },

  async checkRazorpayDynamicQrStatus(qrCodeId: string): Promise<{
    paid: boolean;
    status: string;
    transaction: CentralPaymentTransaction;
  }> {
    const res = await fetch(`/api/payments/razorpay-qr/${encodeURIComponent(qrCodeId)}/status`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not check QR payment status');
    return data;
  },

  async submitDocumentManualPayment(
    type: 'invoice' | 'quotation',
    docId: string,
    payload: {
      paymentMethodKey: CentralPaymentMethodKey;
      utrReference: string;
      requestedAmount?: number;
      screenshotUrl?: string;
      paymentDate?: string;
      remarks?: string;
    }
  ): Promise<CentralPaymentTransaction> {
    const res = await fetch(
      `/api/payments/documents/${type}/${encodeURIComponent(docId)}/manual-submit`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit document payment');
    return data.transaction;
  },

  async createDocumentRazorpayOrder(
    type: 'invoice' | 'quotation',
    docId: string,
    requestedAmount?: number
  ): Promise<{
    transaction: CentralPaymentTransaction;
    razorpayOrderId: string;
    keyId: string;
    amountPaise: number;
    currency: 'INR';
    mode: CentralPaymentMode;
    displayName: string;
  }> {
    const res = await fetch(
      `/api/payments/documents/${type}/${encodeURIComponent(docId)}/razorpay-order`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ requestedAmount }),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to start Razorpay payment');
    return data;
  },

  async verifyDocumentRazorpayPayment(
    type: 'invoice' | 'quotation',
    docId: string,
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  ): Promise<CentralPaymentTransaction> {
    const res = await fetch(
      `/api/payments/documents/${type}/${encodeURIComponent(docId)}/razorpay-verify`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to verify Razorpay payment');
    return data.transaction;
  },

  // Admin Payment Management APIs
  async getAdminPaymentSettings(): Promise<CentralPaymentAdminBundle> {
    const res = await fetch('/api/admin/payments/settings', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load admin payment settings');
    return data;
  },

  async saveCompanyBankAccount(
    payload: Partial<CompanyBankAccount> & { confirmAccountNumber?: string }
  ): Promise<CompanyBankAccount> {
    const res = await fetch('/api/admin/payments/bank-accounts', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save bank account');
    return data.account;
  },

  async updateCompanyBankAccountState(
    id: string,
    updates: { isActive?: boolean; isDefault?: boolean }
  ): Promise<CompanyBankAccount[]> {
    const res = await fetch(`/api/admin/payments/bank-accounts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update bank account');
    return data.bankAccounts;
  },

  async deleteCompanyBankAccount(id: string): Promise<CompanyBankAccount[]> {
    const res = await fetch(`/api/admin/payments/bank-accounts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete bank account');
    return data.bankAccounts;
  },

  async uploadCompanyPaymentQrImage(
    fileName: string,
    dataBase64: string
  ): Promise<{ url: string; fileName: string; mimeType: string; sizeBytes: number }> {
    const res = await fetch('/api/uploads/payment-qr', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fileName, dataBase64 }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload QR image');
    return data;
  },

  async saveCompanyPaymentQr(payload: Partial<CompanyPaymentQr>): Promise<CompanyPaymentQr> {
    const res = await fetch('/api/admin/payments/qr-codes', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Company Payment QR');
    return data.qr;
  },

  async updateCompanyPaymentQrState(
    id: string,
    updates: { isActive?: boolean; isDefault?: boolean }
  ): Promise<CompanyPaymentQr[]> {
    const res = await fetch(`/api/admin/payments/qr-codes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update Payment QR');
    return data.paymentQrs;
  },

  async deleteCompanyPaymentQr(id: string): Promise<CompanyPaymentQr[]> {
    const res = await fetch(`/api/admin/payments/qr-codes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete Payment QR');
    return data.paymentQrs;
  },

  async updatePaymentMethodsConfig(
    methods: Array<{ key: CentralPaymentMethodKey; enabled: boolean; displayOrder: number }>
  ): Promise<PaymentMethodControl[]> {
    const res = await fetch('/api/admin/payments/methods', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ methods }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save payment method controls');
    return data.methods;
  },

  async updateDocumentPaymentDisplay(
    updates: Partial<DocumentPaymentDisplaySettings>
  ): Promise<DocumentPaymentDisplaySettings> {
    const res = await fetch('/api/admin/payments/document-display', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save PDF payment settings');
    return data.documentDisplay;
  },

  async updateRazorpayGatewaySettings(payload: {
    mode?: CentralPaymentMode;
    enabled?: boolean;
    keyId?: string;
    keySecret?: string;
    webhookSecret?: string;
    clearSecrets?: boolean;
    accountReference?: string;
    supportedMethods?: Array<'upi' | 'card' | 'netbanking' | 'wallet' | 'emi'>;
    displayName?: string;
    successUrl?: string;
    failureUrl?: string;
  }): Promise<RazorpayGatewayPublicAdminConfig> {
    const res = await fetch('/api/admin/payments/razorpay', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Razorpay gateway settings');
    return data.razorpay;
  },

  async testRazorpayConnection(payload: {
    keyId?: string;
    keySecret?: string;
    mode?: CentralPaymentMode;
  }): Promise<{ ok: boolean; message: string; config: RazorpayGatewayPublicAdminConfig }> {
    const res = await fetch('/api/admin/payments/razorpay/test-connection', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Connection test failed');
    return data;
  },

  async getAdminPaymentDashboard(): Promise<PaymentDashboardMetrics> {
    const res = await fetch('/api/admin/payments/dashboard', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load payment dashboard');
    return data;
  },

  async getAdminPaymentTransactions(filters?: Record<string, string>): Promise<CentralPaymentTransaction[]> {
    const params = new URLSearchParams();
    Object.entries(filters || {}).forEach(([k, v]) => {
      if (v && v !== 'ALL') params.set(k, v);
    });
    const qs = params.toString();
    const res = await fetch(`/api/admin/payments/transactions${qs ? `?${qs}` : ''}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load payment transactions');
    return data.transactions || [];
  },

  async verifyCentralPayment(id: string, remarks?: string): Promise<CentralPaymentTransaction> {
    const res = await fetch(`/api/admin/payments/transactions/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ remarks }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to verify payment');
    return data.transaction;
  },

  async rejectCentralPayment(id: string, reason: string): Promise<CentralPaymentTransaction> {
    const res = await fetch(`/api/admin/payments/transactions/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reject payment');
    return data.transaction;
  },

  async addCentralPaymentRemark(id: string, remark: string): Promise<CentralPaymentTransaction> {
    const res = await fetch(`/api/admin/payments/transactions/${encodeURIComponent(id)}/remark`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ remark }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save remark');
    return data.transaction;
  },

  async generateDocumentPaymentLink(
    type: 'order' | 'invoice' | 'quotation',
    docId: string,
    requestedAmount?: number
  ): Promise<{ paymentLinkUrl: string; amount: number; provider: 'Razorpay' | 'KitchKraft Portal' }> {
    const res = await fetch(
      `/api/admin/payments/documents/${type}/${encodeURIComponent(docId)}/payment-link`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ requestedAmount }),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate payment link');
    return data;
  },

  async getAdminPaymentRefunds(): Promise<PaymentRefundRecord[]> {
    const res = await fetch('/api/admin/payments/refunds', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load refunds');
    return data.refunds || [];
  },

  async createPaymentRefundRequest(payload: {
    transactionId: string;
    refundAmount: number;
    reason: string;
  }): Promise<PaymentRefundRecord> {
    const res = await fetch('/api/admin/payments/refunds', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit refund request');
    return data.refund;
  },

  async processPaymentRefund(
    refundId: string,
    payload: {
      action: 'approve_and_execute' | 'reject';
      bankRefundReference?: string;
      remarks?: string;
    }
  ): Promise<PaymentRefundRecord> {
    const res = await fetch(`/api/admin/payments/refunds/${encodeURIComponent(refundId)}/process`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to process refund');
    return data.refund;
  },

  // ============================================================================
  // CUSTOMER COMPLAINTS, RESOLUTIONS, REFUND TASKS & SETTINGS
  // ============================================================================

  async getComplaintConfig(): Promise<{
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
  }> {
    const res = await fetch('/api/complaints/config', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load complaint configuration');
    return data;
  },

  async getOrderComplaintSnapshot(orderId: string): Promise<import('../types').OrderComplaintSnapshot> {
    const res = await fetch(`/api/complaints/order/${encodeURIComponent(orderId)}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load complaint eligibility');
    return data;
  },

  async submitComplaint(payload: {
    orderId: string;
    orderItemId?: string;
    category: string;
    message: string;
    images: Array<{ name: string; dataUrl: string }>;
    idempotencyKey?: string;
  }): Promise<{
    complaint: any;
    snapshot: import('../types').OrderComplaintSnapshot;
    serverTime: string;
  }> {
    const res = await fetch('/api/complaints', {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        ...(payload.idempotencyKey ? { 'X-Idempotency-Key': payload.idempotencyKey } : {}),
      }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to submit complaint');
      err.code = data.code;
      err.window = data.window;
      throw err;
    }
    return data;
  },

  async getMyComplaints(): Promise<{
    complaints: any[];
    orderSnapshots: Record<string, import('../types').OrderComplaintSnapshot>;
    serverTime: string;
  }> {
    const res = await fetch('/api/complaints/my', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load your complaints');
    return data;
  },

  async getMyComplaint(id: string): Promise<{ complaint: any; serverTime: string }> {
    const res = await fetch(`/api/complaints/my/${encodeURIComponent(id)}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load complaint');
    return data;
  },

  async getAdminComplaints(params?: {
    status?: string;
    bucket?: string;
    search?: string;
    from?: string;
    to?: string;
    includeArchived?: boolean;
  }): Promise<{ complaints: any[]; settings: import('../types').ComplaintSettings; serverTime: string }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.bucket) qs.set('bucket', params.bucket);
    if (params?.search) qs.set('search', params.search);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.includeArchived) qs.set('includeArchived', '1');
    const res = await fetch(`/api/admin/complaints${qs.toString() ? `?${qs}` : ''}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load complaints');
    return data;
  },

  async getAdminComplaint(id: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load complaint');
    return data;
  },

  async getComplaintSettings(): Promise<{
    settings: import('../types').ComplaintSettings;
    history: import('../types').ComplaintSettingsChangeEntry[];
  }> {
    const res = await fetch('/api/admin/complaints/settings', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load complaint settings');
    return data;
  },

  async updateComplaintSettings(updates: Partial<import('../types').ComplaintSettings>): Promise<{
    settings: import('../types').ComplaintSettings;
    history: import('../types').ComplaintSettingsChangeEntry[];
  }> {
    const res = await fetch('/api/admin/complaints/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update complaint settings');
    return data;
  },

  async getComplaintStaffOptions(): Promise<{ employees: import('../types').PublicEmployeeAccount[] }> {
    const res = await fetch('/api/admin/complaints/staff-options', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load staff options');
    return data;
  },

  async addComplaintInternalNote(id: string, note: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/internal-notes`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ note }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save internal note');
    return data.complaint;
  },

  async updateComplaintStatus(id: string, payload: {
    status?: string;
    expectedVersion?: number;
    note?: string;
    assignedToId?: string;
    assignedTeam?: string;
    requiresCustomerInfo?: string;
  }): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to update complaint');
      err.code = data.code;
      throw err;
    }
    return data.complaint;
  },

  async recommendComplaintResolution(id: string, payload: {
    resolutionType: 'exchange' | 'service' | 'refund';
    note?: string;
    expectedVersion?: number;
  }): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/recommend`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to recommend resolution');
    return data.complaint;
  },

  async forwardComplaintToAdmin(id: string, note: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/forward`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ note }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to forward complaint');
    return data.complaint;
  },

  async returnComplaintForVerification(id: string, note: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/return-for-verification`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ note }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to return complaint');
    return data.complaint;
  },

  async rejectComplaint(id: string, reason: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reject complaint');
    return data.complaint;
  },

  async approveComplaintResolution(id: string, payload: any): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to approve resolution');
      err.code = data.code;
      throw err;
    }
    return data.complaint;
  },

  async publishComplaintCustomerResponse(id: string, message: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/customer-response`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to publish response');
    return data.complaint;
  },

  async updateComplaintExchange(id: string, payload: any): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/exchange`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update exchange');
    return data.complaint;
  },

  async updateComplaintService(id: string, payload: any): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/service`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update service');
    return data.complaint;
  },

  async closeComplaint(id: string, payload: { note?: string; resolutionType?: string }): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/close`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to close complaint');
    return data.complaint;
  },

  async archiveComplaint(id: string, reason: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive complaint');
    return data.complaint;
  },

  async retryComplaintNotification(notificationId: string): Promise<any> {
    const res = await fetch(`/api/admin/complaints/notifications/${encodeURIComponent(notificationId)}/retry`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to retry notification');
    return data.notification;
  },

  async getDeletionLogs(): Promise<import('../types').RecordDeletionLogEntry[]> {
    const res = await fetch('/api/admin/complaints/deletion-logs', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load deletion logs');
    return data.logs || [];
  },

  async getRefundTasks(params?: { status?: string; search?: string }): Promise<{
    tasks: import('../types').RefundRequestRecord[];
    complaints: Record<string, any>;
    settings: import('../types').ComplaintSettings;
    canExecute: boolean;
    canApprove: boolean;
    serverTime: string;
  }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const res = await fetch(`/api/admin/refunds/tasks${qs.toString() ? `?${qs}` : ''}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load refund tasks');
    return data;
  },

  async executeRefundTask(id: string, payload: {
    action: 'execute' | 'mark_failed' | 'cancel';
    bankRefundReference?: string;
    remarks?: string;
    idempotencyKey?: string;
  }): Promise<{ refundRequest: import('../types').RefundRequestRecord }> {
    const res = await fetch(`/api/admin/refunds/tasks/${encodeURIComponent(id)}/execute`, {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        ...(payload.idempotencyKey ? { 'X-Idempotency-Key': payload.idempotencyKey } : {}),
      }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Refund execution failed');
    return data;
  },

  async getAdminWebhookLogs(): Promise<RazorpayWebhookEventLog[]> {
    const res = await fetch('/api/admin/payments/webhooks', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load webhook logs');
    return data.logs || [];
  },

  // ============================================================================
  // DYNAMIC CINEMATIC BACKGROUND VIDEO MANAGEMENT
  // ============================================================================

  async getPublicCinematicVideo(
    pageKey: CinematicVideoPageKey
  ): Promise<CinematicVideoPublicPagePayload> {
    const res = await fetch(`/api/cinematic-videos/public/${encodeURIComponent(pageKey)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load background video');
    return data;
  },

  async getAdminCinematicVideos(): Promise<{
    pages: CinematicVideoPageConfig[];
    auditLogs: CinematicVideoAuditEntry[];
  }> {
    const res = await fetch('/api/admin/cinematic-videos', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load cinematic video manager');
    return {
      pages: data.pages || [],
      auditLogs: data.auditLogs || [],
    };
  },

  uploadCinematicVideoFile(
    file: File,
    options: { optimize?: boolean; target?: 'desktop' | 'mobile' } = {},
    onProgress?: (percent: number) => void
  ): Promise<CinematicVideoMediaMeta> {
    return new Promise((resolve, reject) => {
      const qs = new URLSearchParams({
        fileName: file.name || 'cinematic-video.mp4',
        optimize: options.optimize ? 'true' : 'false',
        target: options.target || 'desktop',
      });
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/admin/cinematic-videos/upload-video?${qs.toString()}`);
      const token = getAuthToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.setRequestHeader(
        'Content-Type',
        file.type === 'video/webm' ? 'video/webm' : 'video/mp4'
      );

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && data.video) {
            if (onProgress) onProgress(100);
            resolve(data.video as CinematicVideoMediaMeta);
          } else {
            reject(new Error(data.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading video file.'));
      xhr.send(file);
    });
  },

  async uploadCinematicPoster(payload: {
    fileName: string;
    dataBase64: string;
  }): Promise<{ url: string; fileName: string; fileSizeBytes: number; mimeType: string }> {
    const res = await fetch('/api/admin/cinematic-videos/upload-poster', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload poster image');
    return data.poster;
  },

  async saveCinematicVideoPage(
    pageKey: CinematicVideoPageKey,
    payload: {
      enabled: boolean;
      rotationEnabled: boolean;
      rotationIntervalSec: number;
      activeVideoId: string | null;
      videos: CinematicVideoItem[];
      mode: 'draft' | 'publish';
      changeNote?: string;
    }
  ): Promise<CinematicVideoPageConfig> {
    const res = await fetch(`/api/admin/cinematic-videos/pages/${encodeURIComponent(pageKey)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save cinematic background video settings');
    return data.page;
  },

  async toggleCinematicVideoPage(
    pageKey: CinematicVideoPageKey,
    enabled: boolean
  ): Promise<CinematicVideoPageConfig> {
    const res = await fetch(
      `/api/admin/cinematic-videos/pages/${encodeURIComponent(pageKey)}/toggle`,
      {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled }),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to toggle background video');
    return data.page;
  },

  async restoreCinematicVideoVersion(
    pageKey: CinematicVideoPageKey,
    historyId: string
  ): Promise<CinematicVideoPageConfig> {
    const res = await fetch(
      `/api/admin/cinematic-videos/pages/${encodeURIComponent(pageKey)}/restore/${encodeURIComponent(historyId)}`,
      {
        method: 'POST',
        headers: authHeaders(),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore previous version');
    return data.page;
  },

  async deleteCinematicVideo(
    pageKey: CinematicVideoPageKey,
    videoId: string,
    confirmed = false
  ): Promise<{ page: CinematicVideoPageConfig; deletedId: string }> {
    const res = await fetch(
      `/api/admin/cinematic-videos/pages/${encodeURIComponent(pageKey)}/videos/${encodeURIComponent(videoId)}?confirmed=${confirmed ? 'true' : 'false'}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to delete video');
      err.requiresConfirmation = Boolean(data.requiresConfirmation);
      throw err;
    }
    return { page: data.page, deletedId: data.deletedId };
  },

  // --- Global Cinematic Heading Animation Settings ---

  async getHeadingAnimationSettings(): Promise<import('../types').HeadingAnimationSettings> {
    const res = await fetch('/api/website/heading-animation');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load heading animation settings');
    return data;
  },

  async saveHeadingAnimationSettings(
    updates: Partial<import('../types').HeadingAnimationSettings>
  ): Promise<{
    headingAnimation: import('../types').HeadingAnimationSettings;
    globalSettings: import('../types').WebsiteGlobalSettings;
    publishedBundle: import('../types').PublishedWebsiteBundle;
    history: import('../types').WebsiteChangeHistoryEntry[];
  }> {
    const res = await fetch('/api/admin/website/heading-animation', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save heading animation settings');
    return data;
  },

  // --- Industrial Machinery Categories & Server-Side Search ---

  async getIndustrialMachineryCategories(): Promise<
    import('../types').IndustrialMachineryCategoryRecord[]
  > {
    const res = await fetch('/api/industrial-machinery/categories');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load machinery categories');
    return Array.isArray(data) ? data : [];
  },

  async searchIndustrialMachinery(
    params: import('../types').IndustrialMachinerySearchParams
  ): Promise<import('../types').IndustrialMachinerySearchResponse> {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.q && params.q.trim()) qs.set('q', params.q.trim());
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    if (params.priceRanges?.length) qs.set('priceRanges', params.priceRanges.join(','));
    if (params.powerTypes?.length) qs.set('powerTypes', params.powerTypes.join(','));
    if (params.materials?.length) qs.set('materials', params.materials.join(','));
    if (params.capacities?.length) qs.set('capacities', params.capacities.join(','));
    if (params.availabilities?.length) qs.set('availabilities', params.availabilities.join(','));
    if (params.featuredOnly) qs.set('featuredOnly', 'true');

    const res = await fetch(`/api/industrial-machinery/search?${qs.toString()}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to search industrial machinery');
    return data;
  },

  async getAdminIndustrialMachineryCategories(): Promise<
    import('../types').IndustrialMachineryCategoryRecord[]
  > {
    const res = await fetch('/api/admin/industrial-machinery/categories', {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load admin machinery categories');
    return Array.isArray(data) ? data : [];
  },

  async createAdminIndustrialMachineryCategory(payload: {
    name: string;
    description?: string;
    active?: boolean;
    displayOrder?: number;
  }): Promise<{
    category: import('../types').IndustrialMachineryCategoryRecord;
    categories: import('../types').IndustrialMachineryCategoryRecord[];
    reassignedProductsCount: number;
  }> {
    const res = await fetch('/api/admin/industrial-machinery/categories', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create machinery category');
    return data;
  },

  async updateAdminIndustrialMachineryCategory(
    id: string,
    payload: {
      name: string;
      description?: string;
      active?: boolean;
      displayOrder?: number;
    }
  ): Promise<{
    category: import('../types').IndustrialMachineryCategoryRecord;
    categories: import('../types').IndustrialMachineryCategoryRecord[];
    reassignedProductsCount: number;
  }> {
    const res = await fetch(`/api/admin/industrial-machinery/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update machinery category');
    return data;
  },

  async reorderAdminIndustrialMachineryCategories(
    orderedIds: string[]
  ): Promise<import('../types').IndustrialMachineryCategoryRecord[]> {
    const res = await fetch('/api/admin/industrial-machinery/categories/reorder', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ orderedIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reorder machinery categories');
    return data.categories || [];
  },

  async deleteAdminIndustrialMachineryCategory(
    id: string
  ): Promise<{ deletedId: string; categories: import('../types').IndustrialMachineryCategoryRecord[] }> {
    const res = await fetch(`/api/admin/industrial-machinery/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete machinery category');
    return data;
  },

  // =========================================================================
  // COMPLETE ADMIN RECORD MANAGEMENT API METHODS
  // =========================================================================

  async getRecordHistory(params: {
    entityType?: import('./recordManagement').RecordEntityType;
    entityId?: string;
    limit?: number;
  }): Promise<import('./recordManagement').RecordHistoryEntry[]> {
    const query = new URLSearchParams();
    if (params.entityType) query.set('entityType', params.entityType);
    if (params.entityId) query.set('entityId', params.entityId);
    if (params.limit) query.set('limit', String(params.limit));
    const res = await fetch(`/api/admin/record-history?${query.toString()}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load record history');
    return Array.isArray(data) ? data : [];
  },

  async getRecordLinkSummary(
    entityType: import('./recordManagement').RecordEntityType,
    entityId: string
  ): Promise<import('./recordManagement').RecordLinkSummary> {
    const res = await fetch(
      `/api/admin/records/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/links`,
      { headers: authHeaders() }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to inspect record links');
    return data;
  },

  async deleteDraftInvoice(id: string): Promise<{ deletedId: string; invoiceNumber: string }> {
    const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete draft invoice');
    return data;
  },

  async archiveQuotation(id: string, reason?: string): Promise<Quotation> {
    const res = await fetch(`/api/quotations/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive quotation');
    return data.quotation;
  },

  async restoreQuotation(id: string): Promise<Quotation> {
    const res = await fetch(`/api/quotations/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore quotation');
    return data.quotation;
  },

  async deleteQuotation(id: string, reason?: string): Promise<{ deletedId: string; quotationNumber: string }> {
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    const res = await fetch(`/api/quotations/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete quotation');
    return data;
  },

  async cancelDeliveryChallan(id: string, reason: string): Promise<DeliveryChallan> {
    const res = await fetch(`/api/challans/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to cancel delivery challan');
    return data.challan;
  },

  async archiveDeliveryChallan(id: string, reason?: string): Promise<DeliveryChallan> {
    const res = await fetch(`/api/challans/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive delivery challan');
    return data.challan;
  },

  async restoreDeliveryChallan(id: string): Promise<DeliveryChallan> {
    const res = await fetch(`/api/challans/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore delivery challan');
    return data.challan;
  },

  async archiveCRMLead(id: string, reason?: string): Promise<CRMLead> {
    const res = await fetch(`/api/crm/leads/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive lead');
    return data.lead;
  },

  async restoreCRMLead(id: string): Promise<CRMLead> {
    const res = await fetch(`/api/crm/leads/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore lead');
    return data.lead;
  },

  async deleteCRMLead(id: string, reason?: string): Promise<{ deletedId: string; title: string }> {
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    const res = await fetch(`/api/crm/leads/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete lead');
    return data;
  },

  async archiveSupplier(id: string, reason?: string): Promise<Supplier> {
    const res = await fetch(`/api/erp/suppliers/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive supplier');
    return data.supplier;
  },

  async restoreSupplier(id: string): Promise<Supplier> {
    const res = await fetch(`/api/erp/suppliers/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore supplier');
    return data.supplier;
  },

  async deleteSupplier(id: string, reason?: string): Promise<{ deletedId: string; name: string }> {
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    const res = await fetch(`/api/erp/suppliers/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete supplier');
    return data;
  },

  async cancelPurchaseOrder(id: string, reason: string): Promise<PurchaseOrder> {
    const res = await fetch(`/api/erp/purchase-orders/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to cancel purchase order');
    return data.purchaseOrder;
  },

  async archivePurchaseOrder(id: string, reason?: string): Promise<PurchaseOrder> {
    const res = await fetch(`/api/erp/purchase-orders/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive purchase order');
    return data.purchaseOrder;
  },

  async restorePurchaseOrder(id: string): Promise<PurchaseOrder> {
    const res = await fetch(`/api/erp/purchase-orders/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore purchase order');
    return data.purchaseOrder;
  },

  async updateExpense(id: string, payload: Partial<ExpenseRecord>): Promise<ExpenseRecord> {
    const res = await fetch(`/api/erp/expenses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update expense');
    return data.expense;
  },

  async voidExpense(id: string, reason: string): Promise<ExpenseRecord> {
    const res = await fetch(`/api/erp/expenses/${encodeURIComponent(id)}/void`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to void expense');
    return data.expense;
  },

  async restoreExpense(id: string): Promise<ExpenseRecord> {
    const res = await fetch(`/api/erp/expenses/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore expense');
    return data.expense;
  },

  async updatePaymentEntry(
    id: string,
    payload: Partial<Pick<PaymentLedgerEntry, 'date' | 'paymentMode' | 'utrOrRef' | 'notes' | 'partyName'>>
  ): Promise<PaymentLedgerEntry> {
    const res = await fetch(`/api/erp/payments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update payment entry');
    return data.payment;
  },

  async reversePaymentEntry(
    id: string,
    reason: string
  ): Promise<{ original: PaymentLedgerEntry; reversalEntry: PaymentLedgerEntry }> {
    const res = await fetch(`/api/erp/payments/${encodeURIComponent(id)}/reverse`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reverse payment entry');
    return data;
  },

  async updateCreditDebitNote(id: string, payload: Partial<CreditDebitNote>): Promise<CreditDebitNote> {
    const res = await fetch(`/api/erp/credit-debit-notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update Credit/Debit Note');
    return data.note;
  },

  async cancelCreditDebitNote(id: string, reason: string): Promise<CreditDebitNote> {
    const res = await fetch(`/api/erp/credit-debit-notes/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to cancel Credit/Debit Note');
    return data.note;
  },

  async reverseStockMovement(
    id: string,
    reason: string
  ): Promise<{ product: Product; original: StockMovementRecord; reversal: StockMovementRecord }> {
    const res = await fetch(`/api/erp/stock-movements/${encodeURIComponent(id)}/reverse`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reverse stock movement');
    return data;
  },

  async getAdminCustomers(): Promise<
    Array<
      Omit<import('../types').CustomerAccount, 'passwordHash'> & {
        ordersCount: number;
        invoicesCount: number;
        quotationsCount: number;
        totalOrderValue: number;
        effectiveStatus: import('../types').CustomerAccountStatus;
        lastActivityAt?: string;
      }
    >
  > {
    const res = await fetch('/api/admin/customers', { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load customers');
    return Array.isArray(data) ? data : [];
  },

  async updateAdminCustomer(
    id: string,
    payload: Partial<import('../types').CustomerAccount> & { reason?: string }
  ): Promise<Omit<import('../types').CustomerAccount, 'passwordHash'>> {
    const res = await fetch(`/api/admin/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update customer');
    return data.customer;
  },

  async setAdminCustomerStatus(
    id: string,
    status: import('../types').CustomerAccountStatus,
    reason?: string
  ): Promise<Omit<import('../types').CustomerAccount, 'passwordHash'>> {
    const res = await fetch(`/api/admin/customers/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update customer status');
    return data.customer;
  },

  async archiveAdminCustomer(
    id: string,
    reason?: string
  ): Promise<Omit<import('../types').CustomerAccount, 'passwordHash'>> {
    const res = await fetch(`/api/admin/customers/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive customer');
    return data.customer;
  },

  async restoreAdminCustomer(id: string): Promise<Omit<import('../types').CustomerAccount, 'passwordHash'>> {
    const res = await fetch(`/api/admin/customers/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to restore customer');
    return data.customer;
  },

  async updateAdminOrderDetails(
    id: string,
    payload: {
      fullName?: string;
      companyName?: string;
      phone?: string;
      street?: string;
      city?: string;
      state?: string;
      pincode?: string;
      gstin?: string;
      trackingCourier?: string;
      trackingNumber?: string;
      estimatedDeliveryDate?: string;
      notes?: string;
    }
  ): Promise<Order> {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}/details`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update order details');
    return data.order;
  },

  async cancelAdminOrder(id: string, reason: string): Promise<Order> {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to cancel order');
    return data.order;
  },

  async deleteAdminOrder(
    id: string,
    reason?: string
  ): Promise<{
    deletedId: string;
    orderNumber: string;
    removedInvoices?: number;
    removedPaymentTransactions?: number;
    removedChallans?: number;
    removedPaymentEntries?: number;
  }> {
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete order');
    return data;
  },

  /** Customer: remove an order from their own Order History (soft hide; record preserved). */
  async hideCustomerOrder(orderId: string): Promise<{ success: boolean; orderId: string; orderNumber: string }> {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/customer`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Could not remove the order.');
      err.status = res.status;
      err.blocked = Boolean(data.blocked);
      throw err;
    }
    return data;
  },

  /**
   * Customer: delete one of their OWN orders (soft delete — the record stays with
   * staff for finance/audit, only the customer's order list hides it).
   */
  async deleteCustomerOrder(
    orderId: string
  ): Promise<{ success: boolean; orderId: string; orderNumber: string; deletedAt: string }> {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/customer`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Could not delete the order.');
      err.status = res.status;
      err.blocked = Boolean(data.blocked);
      throw err;
    }
    return data;
  },

  async bulkDeleteAdminOrders(
    orderIds: string[],
    reason?: string
  ): Promise<{
    success: boolean;
    deletedCount: number;
    deleted: string[];
    failed: Array<{ id: string; error: string }>;
  }> {
    const res = await fetch('/api/orders/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ orderIds, reason: reason || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Bulk delete failed');
    return data;
  },

  // --- Unified User Profile & Photo Management API (All Authenticated Roles) ---
  async getMyProfile(): Promise<{ profile: UnifiedUserProfile; activity: UserActivityLogEntry[] }> {
    const res = await fetch('/api/profile/me', {
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to load your profile.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  async updateMyProfile(payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    department?: string;
    designation?: string;
    companyName?: string;
    gstin?: string;
  }): Promise<{ profile: UnifiedUserProfile; activity: UserActivityLogEntry[] }> {
    const res = await fetch('/api/profile/me', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to update profile.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  async uploadMyProfilePhoto(payload: {
    fileName: string;
    dataBase64: string;
    mimeType: string;
  }): Promise<{ profile: UnifiedUserProfile; photoUrl: string; activity: UserActivityLogEntry[] }> {
    const res = await fetch('/api/profile/me/photo', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to upload profile photo.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, photoUrl: data.photoUrl, activity: data.activity || [] };
  },

  async removeMyProfilePhoto(): Promise<{
    profile: UnifiedUserProfile;
    activity: UserActivityLogEntry[];
  }> {
    const res = await fetch('/api/profile/me/photo', {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to remove profile photo.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  // --- Admin User Profiles Management API ---
  async getAdminUserProfiles(): Promise<{
    profiles: UnifiedUserProfile[];
    permissions: { canManage: boolean; canStatus: boolean };
  }> {
    const res = await fetch('/api/admin/user-profiles', {
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to load user profiles.');
      err.status = res.status;
      throw err;
    }
    return {
      profiles: data.profiles || [],
      permissions: data.permissions || { canManage: false, canStatus: false },
    };
  },

  async getAdminUserProfileDetail(
    userId: string
  ): Promise<{ profile: UnifiedUserProfile; activity: UserActivityLogEntry[] }> {
    const res = await fetch(`/api/admin/user-profiles/${encodeURIComponent(userId)}`, {
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to load user profile details.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  async updateAdminUserProfile(
    userId: string,
    payload: Record<string, string>
  ): Promise<{ profile: UnifiedUserProfile; activity: UserActivityLogEntry[] }> {
    const res = await fetch(`/api/admin/user-profiles/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to update user profile.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  async uploadAdminUserProfilePhoto(
    userId: string,
    payload: { fileName: string; dataBase64: string; mimeType: string }
  ): Promise<{ profile: UnifiedUserProfile; photoUrl: string; activity: UserActivityLogEntry[] }> {
    const res = await fetch(`/api/admin/user-profiles/${encodeURIComponent(userId)}/photo`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to upload user profile photo.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, photoUrl: data.photoUrl, activity: data.activity || [] };
  },

  async removeAdminUserProfilePhoto(
    userId: string
  ): Promise<{ profile: UnifiedUserProfile; activity: UserActivityLogEntry[] }> {
    const res = await fetch(`/api/admin/user-profiles/${encodeURIComponent(userId)}/photo`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to remove user profile photo.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  async setAdminUserAccountStatus(
    userId: string,
    isActive: boolean
  ): Promise<{ profile: UnifiedUserProfile; activity: UserActivityLogEntry[] }> {
    const res = await fetch(`/api/admin/user-profiles/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ isActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to update account status.');
      err.status = res.status;
      throw err;
    }
    return { profile: data.profile, activity: data.activity || [] };
  },

  async resetAdminUserPassword(
    userId: string,
    newPassword: string
  ): Promise<{ message: string; activity: UserActivityLogEntry[] }> {
    const res = await fetch(
      `/api/admin/user-profiles/${encodeURIComponent(userId)}/reset-password`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ newPassword }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to reset user password.');
      err.status = res.status;
      throw err;
    }
    return { message: data.message || 'Password reset successfully.', activity: data.activity || [] };
  },

  // Super Admin: Contact Us Inquiry Automatic Email Notification Settings
  async getInquiryEmailSettings(): Promise<{
    settings: InquiryEmailSettings;
    connectionStatus: EmailConnectionStatus;
    logs: InquiryEmailDeliveryLog[];
  }> {
    const res = await fetch('/api/admin/contact-inquiry-email/settings', {
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Unable to load inquiry email notification settings.');
      err.status = res.status;
      throw err;
    }
    return {
      settings: data.settings,
      connectionStatus: data.connectionStatus,
      logs: Array.isArray(data.logs) ? data.logs : [],
    };
  },

  async updateInquiryEmailSettings(payload: {
    recipientEmail?: string;
    enabled?: boolean;
  }): Promise<{
    settings: InquiryEmailSettings;
    connectionStatus: EmailConnectionStatus;
    message: string;
  }> {
    const res = await fetch('/api/admin/contact-inquiry-email/settings', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to save inquiry email settings.');
      err.status = res.status;
      throw err;
    }
    return {
      settings: data.settings,
      connectionStatus: data.connectionStatus,
      message: data.message || 'Inquiry email settings saved.',
    };
  },

  async sendTestInquiryEmail(recipientEmail?: string): Promise<{
    success: boolean;
    message?: string;
    error?: string;
    messageId?: string;
    log?: InquiryEmailDeliveryLog;
    connectionStatus?: EmailConnectionStatus;
  }> {
    const res = await fetch('/api/admin/contact-inquiry-email/test', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(recipientEmail ? { recipientEmail } : {}),
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(res.ok && data.success),
      message: data.message,
      error: data.error || (!res.ok ? 'Test email could not be delivered by the email provider.' : undefined),
      messageId: data.messageId,
      log: data.log,
      connectionStatus: data.connectionStatus,
    };
  },

  async retryInquiryEmailLog(
    logId: string,
    recipientEmail?: string
  ): Promise<{
    success: boolean;
    message?: string;
    error?: string;
    log?: InquiryEmailDeliveryLog;
    connectionStatus?: EmailConnectionStatus;
  }> {
    const res = await fetch(
      `/api/admin/contact-inquiry-email/logs/${encodeURIComponent(logId)}/retry`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(recipientEmail ? { recipientEmail } : {}),
      }
    );
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(res.ok && data.success),
      message: data.message,
      error: data.error || (!res.ok ? 'Retry failed — email provider did not accept message.' : undefined),
      log: data.log,
      connectionStatus: data.connectionStatus,
    };
  },

  // Ice Cream Machinery Page Manager (Layout + 3 Independent Cinematic Videos)
  async getPublishedIceCreamPageConfig(): Promise<{
    config: IceCreamPageLayoutConfig;
    publishedAt?: string;
  }> {
    const res = await fetch('/api/ice-cream-page/config');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load Ice Cream Machinery page configuration.');
    }
    return {
      config: data.config,
      publishedAt: data.publishedAt,
    };
  },

  async getAdminIceCreamPageConfig(): Promise<IceCreamPageManagerState> {
    const res = await fetch('/api/admin/ice-cream-page/config', {
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to load Ice Cream Machinery Page Manager.');
      err.status = res.status;
      throw err;
    }
    return data.state;
  },

  async saveAdminIceCreamPageConfig(
    config: IceCreamPageLayoutConfig,
    mode: 'draft' | 'publish'
  ): Promise<IceCreamPageManagerState> {
    const res = await fetch('/api/admin/ice-cream-page/config', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ config, mode }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to save Ice Cream Machinery Page configuration.');
      err.status = res.status;
      throw err;
    }
    return data.state;
  },

  async uploadIceCreamSectionVideo(
    file: File,
    options?: {
      optimize?: boolean;
      onProgress?: (percent: number) => void;
    }
  ): Promise<{
    url: string;
    fileName: string;
    format: 'MP4' | 'WEBM';
    fileSizeBytes: number | null;
    durationSec: number | null;
    width: number | null;
    height: number | null;
    aspectRatio: string;
    optimized: boolean;
  }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const qs = new URLSearchParams({
        fileName: file.name || 'section-video.mp4',
        optimize: options?.optimize ? 'true' : 'false',
      });
      xhr.open('POST', `/api/admin/ice-cream-page/upload-video?${qs.toString()}`);

      const token = getAuthToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.setRequestHeader(
        'Content-Type',
        file.type === 'video/webm' ? 'video/webm' : 'video/mp4'
      );

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && options?.onProgress) {
          const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
          options.onProgress(pct);
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && parsed.video) {
            options?.onProgress?.(100);
            resolve(parsed.video);
          } else {
            reject(new Error(parsed.error || `Video upload failed (HTTP ${xhr.status}).`));
          }
        } catch {
          reject(new Error(`Video upload failed (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading video file.'));
      };

      xhr.send(file);
    });
  },

  async uploadIceCreamSectionPoster(
    fileName: string,
    dataBase64: string
  ): Promise<{ url: string; fileName: string; fileSizeBytes: number; mimeType: string }> {
    const res = await fetch('/api/admin/ice-cream-page/upload-poster', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fileName, dataBase64 }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to upload poster image.');
    }
    return data.poster;
  },

  async removeIceCreamSectionVideo(
    slotKey: IceCreamSectionKey,
    mode: 'draft' | 'publish' = 'draft'
  ): Promise<IceCreamPageManagerState> {
    const res = await fetch(
      `/api/admin/ice-cream-page/videos/${encodeURIComponent(slotKey)}?mode=${encodeURIComponent(mode)}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to remove video from section.');
    }
    return data.state;
  },

  // 3D Cinematic Chef Welcome Experience Manager
  async getPublishedChefWelcomeConfig(): Promise<{
    config: ChefWelcomeConfig;
    publishedAt?: string;
  }> {
    const res = await fetch('/api/chef-welcome/config');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load 3D Chef Welcome configuration.');
    }
    return {
      config: data.config,
      publishedAt: data.publishedAt,
    };
  },

  async getAdminChefWelcomeConfig(): Promise<ChefWelcomeManagerState> {
    const res = await fetch('/api/admin/chef-welcome/config', {
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to load Cinematic Welcome Experience Manager.');
      err.status = res.status;
      throw err;
    }
    return data.state;
  },

  async saveAdminChefWelcomeConfig(
    config: ChefWelcomeConfig,
    mode: 'draft' | 'publish',
    note?: string
  ): Promise<ChefWelcomeManagerState> {
    const res = await fetch('/api/admin/chef-welcome/config', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ config, mode, note }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || 'Failed to save 3D Chef Welcome configuration.');
      err.status = res.status;
      throw err;
    }
    return data.state;
  },

  async restoreAdminChefWelcomeVersion(
    versionId: string,
    mode: 'draft' | 'publish' = 'draft'
  ): Promise<ChefWelcomeManagerState> {
    const res = await fetch(`/api/admin/chef-welcome/restore/${encodeURIComponent(versionId)}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ mode }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to restore selected welcome version.');
    }
    return data.state;
  },

  async uploadChefWelcomeAsset(
    file: File,
    kind: 'model' | 'audio' | 'image',
    onProgress?: (percent: number) => void
  ): Promise<{
    url: string;
    fileName: string;
    storedName: string;
    sizeBytes: number;
    mimeType: string;
    kind: 'model' | 'audio' | 'image';
  }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const qs = new URLSearchParams({
        kind,
        fileName: file.name || `asset-${kind}`,
      });
      xhr.open('POST', `/api/admin/chef-welcome/upload-asset?${qs.toString()}`);

      const token = getAuthToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && parsed.asset) {
            onProgress?.(100);
            resolve(parsed.asset);
          } else {
            reject(new Error(parsed.error || `Asset upload failed (HTTP ${xhr.status}).`));
          }
        } catch {
          reject(new Error(`Asset upload failed (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading asset.'));
      };

      xhr.send(file);
    });
  },

  // KitchKraft AI Shopping Assistant Chat (Server-Side Gemini API, live catalog grounded)
  // Client deadline is slightly longer than the server deadline (server: 22 s default)
  // so the client never aborts a reply the server is about to return. On a network
  // error or 5xx/timeout, one automatic retry is attempted before surfacing the error.
  async askKitchKraftAssistant(payload: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    pageContext?: string;
    language?: 'en' | 'hi' | 'hinglish';
    image?: { mimeType: string; dataBase64: string } | null;
  }): Promise<AiAssistantResponsePayload> {
    const CLIENT_TIMEOUT_MS = 30_000;

    const attemptOnce = async (): Promise<AiAssistantResponsePayload> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
      try {
        const res = await fetch('/api/ai/assistant-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.reply) {
          const err: any = new Error(data.error || `AI Assistant request failed (HTTP ${res.status}).`);
          err.status = res.status;
          err.code = data.code || '';
          throw err;
        }
        return {
          reply: String(data.reply),
          language: data.language === 'hi' || data.language === 'hinglish' ? data.language : 'en',
          products: Array.isArray(data.products) ? data.products : [],
          comparison: data.comparison || null,
          enquiryDraft: data.enquiryDraft || null,
          catalogConnected: Boolean(data.catalogConnected),
          model: String(data.model || ''),
          fallback: Boolean(data.fallback),
        };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          const timeoutErr: any = new Error(
            'AI Assistant took too long to respond. Please try again — or reach our team on WhatsApp at +91 9431892187.'
          );
          timeoutErr.code = 'timeout';
          throw timeoutErr;
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      return await attemptOnce();
    } catch (firstErr: any) {
      // Retry once only for transient failures (timeout, 5xx, network). Quota/auth/4xx are not retried.
      const status = Number(firstErr?.status || 0);
      const code = String(firstErr?.code || '');
      const retryable =
        code === 'timeout' ||
        status === 0 ||
        status === 502 ||
        status === 503 ||
        status === 504;
      if (!retryable) throw firstErr;
      await new Promise((r) => setTimeout(r, 600));
      return attemptOnce();
    }
  },

  async getAiAssistantHealth(): Promise<{
    configured: boolean;
    model: string;
    provider: string;
    catalogConnected: boolean;
  }> {
    const res = await fetch('/api/ai/health');
    if (!res.ok) throw new Error('AI health check failed');
    return res.json();
  },
};






