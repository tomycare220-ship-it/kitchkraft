import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import QRCode from 'qrcode';
import {
  Category,
  Product,
  Order,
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
  AuditLog,
  PaymentProof,
  AboutUsData,
  ClientReview,
  IceCreamProcessStage,
  IceCreamComparisonData,
  IceCreamPlantInquiry,
  CustomerAccount,
  CustomerAccountStatus,
  CustomerAddress,
  AuthSessionRecord,
  WishlistEntry,
  CompareEntry,
  CompareSettings,
  UserSession,
  WishlistCompareAnalytics,
  KitchenPlannerDesign,
  PlannerQuotationRequest,
  PlannerMaterialsConfig,
  PlannerCadAdminSettings,
  PlannerCustomShape,
  PlannerDesignVersionSnapshot,
  Product as ProductType,
  CustomerCartRecord,
  CartCoupon,
  CartCheckoutSettings,
  HydratedCustomerCart,
  AdminCartAnalytics,
  EmployeeAccount,
  PublicEmployeeAccount,
  EmployeeRole,
  EmployeePermission,
  LoginHistoryEntry,
  WebsiteCmsState,
  WebsiteCmsSectionContent,
  ExpenseRecord,
  PaymentLedgerEntry,
  CreditDebitNote,
  StockMovementRecord,
  EWayBillRecord,
  EWayBillPayload,
  EWayBillValidationRules,
  EWayBillConfigStatus,
  OrderStatusHistoryEntry,
  OrderEmailNotification,
  BankAccountProfile,
  DeliveryChallan,
  DocumentKind,
  DocumentNumberingConfig,
  DocumentSignatureAsset,
  DocumentStudioConfig,
  DocumentTemplateConfig,
  DocumentTermsTemplate,
  ProductHistoryEntry,
  ProductReferenceSummary,
  WebsitePageKey,
  WebsitePageContent,
  WebsitePageRecord,
  WebsiteGlobalSettings,
  FooterSettings,
  WebsiteChangeHistoryEntry,
  PublishedWebsiteBundle,
  AdminWebsiteBundle,
  ClientTestimonial,
  TrustedBrand,
  TrustedBrandsDisplaySettings,
  ProductReview,
  ProductReviewStatus,
  TestimonialsDisplaySettings,
  TestimonialStatus,
  StaffMember,
  StaffMemberRecord,
  StaffStatus,
  StaffWorkLocation,
  StaffTrashRecord,
  StaffCustomFieldDefinition,
  StaffCustomFieldType,
  StaffCustomFieldValue,
  DepartmentMasterItem,
  DesignationMasterItem,
  DailyAttendanceRecord,
  MonthlyAttendanceSummaryRow,
  AttendanceStatus,
  LeaveRequestRecord,
  LeaveType,
  HolidayRecord,
  ProjectSiteAssignment,
  SalaryAdvanceRecord,
  MonthlySalaryRecord,
  PayrollPaymentMode,
  StaffLoginHistoryRecord,
  AdministrationSettings,
  ShiftPolicyConfig,
  AttendanceEditAuditEntry,
  StaffOtOdSelfSummary,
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
  WelcomePopupCategoryTag,
  WelcomePopupCtaActionType,
  WelcomePopupImageAsset,
  WelcomePopupPublicBundle,
  WelcomePopupSettings,
  HeadingAnimationSettings,
  IndustrialMachineryCategoryRecord,
  IndustrialMachinerySearchParams,
  IndustrialMachinerySearchResponse,
  UserActivityLogEntry,
  ComplaintSettings,
  ComplaintSettingsChangeEntry,
  ComplaintRecord,
  ComplaintAttachmentRecord,
  ComplaintMessageRecord,
  ComplaintInternalNoteRecord,
  ComplaintAssignmentRecord,
  ComplaintVerificationRecord,
  ComplaintCustomerNotificationRecord,
  ExchangeRecord,
  ServiceRecord,
  RefundRequestRecord,
  RefundReceiptRecord,
  RecordDeletionLogEntry,
} from '../types/index.ts';
import {
  DEFAULT_HEADING_ANIMATION_SETTINGS,
  normalizeHeadingAnimationSettings,
} from '../utils/headingAnimation.ts';
import {
  buildManagedMachineryCategories,
  queryIndustrialMachinery,
  slugifyMachineryCategory,
} from '../utils/industrialMachinerySearch.ts';
import {
  ANNOUNCEMENT_CATEGORY_OPTIONS,
  DEFAULT_WELCOME_POPUP_SETTINGS,
  getActivePublicPopupSlides,
  validateAnnouncementCtaLink,
  validateAnnouncementImageUrl,
  validateAnnouncementPayload,
} from '../utils/welcomePopup.ts';
import {
  DEFAULT_PLANNER_CAD_SETTINGS,
  normalizePlannerLayers,
} from '../utils/plannerCad.ts';
import {
  buildDefaultWelcomePopupAnnouncements,
  createAnnouncementSnapshot,
} from './welcomePopupSeed.ts';
import {
  DEFAULT_SHIFT_POLICY,
  calculatePayrollWithOtOd,
  computeMonthlyAttendanceWithOtOd,
  convertOtHoursToDays,
  evaluateDailyAttendanceRecord,
  getNormalizedDefaultShiftPolicy,
  resolveShiftPolicyForStaff,
  round2,
} from '../utils/otOdPayroll.ts';
import {
  DEFAULT_MEDIA_SIZE_GUIDE,
  computeAspectRatioLabel,
  inferAssetTypeFromUrl,
  inferFileTypeFromUrl,
} from '../utils/mediaLibrary.ts';
import {
  buildPublicMediaOverrides,
  computeMediaAuditSummary,
  createNextVersionEntry,
  evaluateMediaDeletionSafety,
  probeMediaMetadata,
  propagateMediaUrlReplacement,
  runWebsiteMediaAudit,
  sanitizeMediaUrl,
  sanitizeSizeGuideInput,
} from './mediaStore.ts';
import { CentralPaymentService } from './centralPaymentService.ts';
import { CinematicVideoService } from './cinematicVideoService.ts';
import type {
  CentralPaymentSettings,
  CentralPaymentTransaction,
  CinematicVideoAuditEntry,
  CinematicVideoPageConfig,
  PaymentRefundRecord,
  RazorpayWebhookEventLog,
  InquiryEmailSettings,
  InquiryEmailDeliveryLog,
  IceCreamPageLayoutConfig,
  IceCreamPageManagerState,
  IceCreamSectionKey,
  ChefWelcomeConfig,
  ChefWelcomeManagerState,
  ChefWelcomeVersionEntry,
} from '../types';
import {
  DEFAULT_INQUIRY_EMAIL_SETTINGS,
  DEFAULT_INQUIRY_RECIPIENT_EMAIL,
  normalizeInquiryEmailSettings,
  validateAndUpdateInquiryEmailSettings,
} from '../utils/inquiryEmail.ts';
import {
  ICE_CREAM_SECTION_KEYS,
  ICE_CREAM_VIDEO_SLOT_META,
  createDefaultIceCreamPageManagerState,
  sanitizeIceCreamPageLayoutConfig,
} from '../utils/iceCreamPageConfig.ts';
import {
  createDefaultChefWelcomeManagerState,
  sanitizeChefWelcomeConfig,
} from '../utils/chefWelcomeConfig.ts';
import {
  DEFAULT_DIGITAL_HEADER_SETTINGS,
  validateAndSanitizeDigitalHeaderSettings,
} from '../utils/digitalHeader.ts';
import {
  DEFAULT_DASHBOARD_DESIGN_SETTINGS,
  validateAndSanitizeDashboardDesignSettings,
} from '../utils/dashboardDesign.ts';
import {
  WEBSITE_PAGE_KEYS,
  WEBSITE_PAGE_META,
  buildDefaultFooterSettings,
  buildDefaultWebsiteGlobalSettings,
  buildDefaultWebsitePages,
  isValidWebsitePageKey,
  sanitizeCmsHexColor,
  sanitizeCmsUrl,
  sanitizeFooterSettings,
  sanitizeWebsitePageContent,
} from '../utils/websitePages.ts';
import {
  buildProductDiffHistoryEntries,
  computeAvailableStock,
  computeReservedStockByProduct,
  resolveProductStatus,
  sanitizeProductUpdateForPermissions,
  statusToVisibility,
  validateProductPayload,
} from '../utils/productCatalog.ts';
import {
  computeInvoiceDeliverySummary,
  createDocumentSnapshot,
  formatSeriesDocumentNumber,
  getDefaultBankAccounts,
  getDefaultDocumentNumbering,
  getDefaultDocumentTemplates,
  getDefaultTermsTemplates,
  isSafeDocumentImageUrl,
  pickBankAccount,
  resolveTaxTreatment,
} from '../utils/documentEngine.ts';
import { validateSignatureDataUrlStrict } from '../utils/signatureValidation.ts';
import {
  calculateDepositSummary,
  resolveInvoiceDepositFields,
  roundCurrency,
  validateDepositAmount,
} from '../utils/invoiceDeposit.ts';
import {
  buildCatalog3DIntegrationReport,
  Catalog3DIntegrationReport,
  sanitizeAssetUrl,
} from '../utils/plannerMath.ts';
import {
  calculateDocumentLinesAndTotals,
  computeAccountingFinancialSummary,
  getRoleDisplayTitle,
  resolveEffectivePermissions,
  resolveStateCode,
  validateEWayBillPayload,
} from '../utils/erpRbac.ts';
import {
  computeFieldDiffs,
  evaluateDeletePolicy,
  RecordEntityType,
  RecordFieldDiff,
  RecordHistoryAction,
  RecordHistoryEntry,
  RecordLinkItem,
  RecordLinkSummary,
} from '../utils/recordManagement.ts';
import { isValidOrderStatus } from '../utils/orderStatus.ts';
import {
  getCustomerOrderDeleteBlockReason as getCustomerOrderDeleteBlockReasonPolicy,
  isCustomerOrderOwner,
} from '../utils/customerOrderDeletion.ts';
import { orderRealtimeHub } from './orderRealtime.ts';
import { sendOrderStatusEmail, sendSmtpMail, resolveSmtpConfig, resolveSmtpFromAddress } from './emailService.ts';
import { UserProfileService } from './userProfileService.ts';
import { ComplaintService } from './complaintService.ts';
import { normalizeComplaintSettings } from '../utils/complaintRules.ts';
import {
  DEFAULT_CART_SETTINGS,
  DEFAULT_COUPONS,
  addOrIncrementCartLine,
  computeAdminCartAnalytics,
  evaluateCouponDiscount,
  hydrateCustomerCart,
  setCartLineQuantity,
} from '../utils/cartLogic.ts';
import {
  addProductToCompareList,
  clampCompareLimit,
  computeWishlistCompareAnalytics,
  DEFAULT_MAX_COMPARE_ITEMS,
  isProductPubliclyActive,
  normalizeEmail,
  normalizePhone,
  resolveActiveCompareProducts,
  resolveActiveWishlistProducts,
} from '../utils/wishlistCompare.ts';
import {
  initialCategories,
  initialProducts,
  initialSettings,
  initialOrders,
  initialQuotations,
  initialInvoices,
  initialCRMLeads,
  initialSuppliers,
  initialPurchaseOrders,
  initialAuditLogs,
} from '../data/initialData.ts';
import { initialAboutData } from '../data/initialAboutData.ts';
import { initialMachineryProducts } from '../data/initialMachineryData.ts';
import {
  initialIceCreamProducts,
  initialProcessStages,
  initialComparisonData,
} from '../data/initialIceCreamData.ts';
import { initialCustomFabricationProducts } from '../data/initialCustomFabricationData.ts';
import {
  INDUSTRIAL_MACHINERY_CATEGORY_ID,
  INDUSTRIAL_MACHINERY_CATEGORY_NAME,
  LEGACY_CUSTOM_FABRICATION_CATEGORY_ID,
  migrateCategoriesRemoveCustomFabrication,
  migrateCustomFabricationProductsToIndustrial,
} from '../utils/industrialMachineryMigration.ts';
import { formatDocumentNumber, getCurrentFinancialYear } from '../utils/numbering.ts';
import { processPaymentVerification } from '../utils/payment-rules.ts';
import { deriveOrderPaymentFacts } from '../utils/paymentSync.ts';
import { migrateLegacyCompanySettings } from '../utils/companyProfile.ts';
import {
  DEFAULT_WHATSAPP_CHAT_SETTINGS,
  validateAndSanitizeWhatsAppSettings,
} from '../utils/whatsappChat.ts';
import {
  DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS,
  LEGACY_REMOVED_ADMIN_MOBILE_DIGITS,
  OFFICIAL_ADMIN_ROLES_CONFIG,
  buildTestimonialDuplicateKey,
  filterPublicHomepageTestimonials,
  normalizeTestimonialStatus,
  sanitizeTestimonialImageUrl,
  sanitizeTestimonialsDisplaySettings,
  sortTestimonialsForDisplay,
  validateTestimonialInput,
} from '../utils/testimonials.ts';
import {
  DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS,
  PRODUCT_REVIEW_MAX_IMAGES,
  PRODUCT_REVIEW_TEXT_MAX,
  PRODUCT_REVIEW_TITLE_MAX,
  buildPublicReviewerDisplayName,
  computeProductReviewSummary,
  filterPublicBrands,
  filterPublicProductReviews,
  hasActiveTrustedBrandName,
  isValidReviewRating,
  placeTrustedBrandAtOrder,
  sanitizeBrandLogoUrl,
  sanitizeTrustedBrandsDisplaySettings,
  sortTrustedBrands,
  validateBrandInput,
  validateProductReviewInput,
} from '../utils/brandsAndReviews.ts';
import {
  DEFAULT_ADMINISTRATION_SETTINGS,
  DEFAULT_STAFF_DEPARTMENTS,
  DEFAULT_STAFF_DESIGNATIONS,
  applyWorkLocationChangePolicy,
  calculateMonthlySalary,
  calculateWorkingHours,
  canStaffUseWebsiteLogin,
  computeMonthlyAttendanceForStaff,
  generateNextEmployeeId,
  listDatesInRange,
  resolvePayrollPaymentStatus,
  validateStaffPayload,
} from '../utils/staffAdmin.ts';

export interface DatabaseSchema {
  categories: Category[];
  products: Product[];
  settings: WebsiteSettings;
  aboutUs: AboutUsData;
  orders: Order[];
  quotations: Quotation[];
  invoices: Invoice[];
  crmLeads: CRMLead[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  auditLogs: AuditLog[];
  recordHistory?: RecordHistoryEntry[];
  iceCreamProcessFlow?: IceCreamProcessStage[];
  iceCreamComparison?: IceCreamComparisonData;
  customers: CustomerAccount[];
  sessions: Record<string, AuthSessionRecord>;
  wishlists: WishlistEntry[];
  comparisons: CompareEntry[];
  compareSettings: CompareSettings;
  customerCarts: CustomerCartRecord[];
  cartSettings: CartCheckoutSettings;
  coupons: CartCoupon[];
  plannerDesigns: KitchenPlannerDesign[];
  plannerEnquiries: PlannerQuotationRequest[];
  plannerMaterials: PlannerMaterialsConfig;
  plannerCadSettings?: PlannerCadAdminSettings;
  plannerEnquirySequence: number;
  invoiceSequence: number;
  quotationSequence: number;
  orderSequence: number;
  employees: EmployeeAccount[];
  loginHistory: LoginHistoryEntry[];
  websiteCms: WebsiteCmsState;
  expenses: ExpenseRecord[];
  paymentEntries: PaymentLedgerEntry[];
  creditDebitNotes: CreditDebitNote[];
  stockMovements: StockMovementRecord[];
  ewayBills: EWayBillRecord[];
  ewayBillRules: EWayBillValidationRules;
  passwordResetTokens: Record<string, { employeeId: string; email: string; code: string; expiresAt: string; failedAttempts?: number }>;
  customerPasswordResetTokens: Record<
    string,
    {
      customerId: string;
      email: string;
      salt: string;
      codeHash: string;
      requestId: string;
      expiresAt: string;
      failedAttempts: number;
    }
  >;
  noteSequence: number;
  deliveryChallans: DeliveryChallan[];
  documentTemplates: DocumentTemplateConfig[];
  documentSignatures: DocumentSignatureAsset[];
  documentTermsTemplates: DocumentTermsTemplate[];
  bankAccounts: BankAccountProfile[];
  documentNumbering: DocumentNumberingConfig;
  challanSequence: number;
  productHistory?: ProductHistoryEntry[];
  websitePages?: Record<WebsitePageKey, WebsitePageRecord>;
  websiteGlobalSettings?: WebsiteGlobalSettings;
  websiteHistory?: WebsiteChangeHistoryEntry[];
  testimonials?: ClientTestimonial[];
  testimonialsSettings?: TestimonialsDisplaySettings;
  trustedBrands?: TrustedBrand[];
  trustedBrandsSettings?: TrustedBrandsDisplaySettings;
  productReviews?: ProductReview[];
  staffMembers?: StaffMemberRecord[];
  staffSequence?: number;
  /** Soft-deleted staff records (history preserved, restorable). */
  staffTrash?: StaffTrashRecord[];
  /** Super-Admin-managed department and designation master data. */
  staffDepartments?: DepartmentMasterItem[];
  staffDesignations?: DesignationMasterItem[];
  /** Super-Admin-defined custom staff fields. */
  staffCustomFields?: StaffCustomFieldDefinition[];
  dailyAttendance?: DailyAttendanceRecord[];
  leaveRequests?: LeaveRequestRecord[];
  holidays?: HolidayRecord[];
  salaryAdvances?: SalaryAdvanceRecord[];
  monthlySalaries?: MonthlySalaryRecord[];
  projectSites?: ProjectSiteAssignment[];
  staffLoginHistory?: StaffLoginHistoryRecord[];
  administrationSettings?: AdministrationSettings;
  mediaAssets?: MediaAssetRecord[];
  mediaSizeGuide?: MediaSizeGuideItem[];
  mediaAuditLastRunAt?: string;
  welcomePopupSettings?: WelcomePopupSettings;
  welcomePopupAnnouncements?: WelcomePopupAnnouncement[];
  centralPaymentSettings?: CentralPaymentSettings;
  centralPaymentTransactions?: CentralPaymentTransaction[];
  centralPaymentRefunds?: PaymentRefundRecord[];
  razorpayWebhookLogs?: RazorpayWebhookEventLog[];
  centralPaymentSeq?: number;
  centralRefundSeq?: number;
  cinematicVideoPages?: CinematicVideoPageConfig[];
  cinematicVideoAuditLogs?: CinematicVideoAuditEntry[];
  industrialMachineryCategories?: IndustrialMachineryCategoryRecord[];
  userActivityLogs?: UserActivityLogEntry[];
  inquiryEmailSettings?: InquiryEmailSettings;
  inquiryEmailLogs?: InquiryEmailDeliveryLog[];
  iceCreamPageManager?: IceCreamPageManagerState;
  chefWelcomeManager?: ChefWelcomeManagerState;
  // Complaints, resolutions, refund workflow & record governance
  complaintSettings?: ComplaintSettings;
  complaintSettingsHistory?: ComplaintSettingsChangeEntry[];
  complaints?: ComplaintRecord[];
  complaintAttachments?: ComplaintAttachmentRecord[];
  complaintMessages?: ComplaintMessageRecord[];
  complaintInternalNotes?: ComplaintInternalNoteRecord[];
  complaintAssignments?: ComplaintAssignmentRecord[];
  complaintVerifications?: ComplaintVerificationRecord[];
  complaintNotifications?: ComplaintCustomerNotificationRecord[];
  exchangeRecords?: ExchangeRecord[];
  serviceRecords?: ServiceRecord[];
  refundRequests?: RefundRequestRecord[];
  refundReceipts?: RefundReceiptRecord[];
  recordDeletionLogs?: RecordDeletionLogEntry[];
  complaintSequence?: number;
}

// The data directory can be pointed at a persistent disk (e.g. a Render Disk mount) via
// KITCHKRAFT_DATA_DIR so the live database and uploads survive deploys/restarts.
const DATA_DIR = process.env.KITCHKRAFT_DATA_DIR?.trim()
  ? path.resolve(process.env.KITCHKRAFT_DATA_DIR.trim())
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'kitchkraft_db.json');
// Snapshot directory for pre-boot safety copies (never wiped by a bad start).
const DB_BACKUP_DIR = path.join(DATA_DIR, 'backups');

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(`kk_salt_2026:${password}`).digest('hex');
}

function hashEmployeePasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

const DEVELOPMENT_SEED_PASSWORDS = {
  super_admin: 'Kki@12345678900',
  sales_manager: 'sales@2026',
  accountant: 'accountent@2026',
} as const;

// Previous default seed passwords for Sales Manager & Accountant. Stored accounts
// still holding one of these hashes are transparently upgraded to the current seed
// password on startup (while their phone numbers / login identifiers stay unchanged).
const LEGACY_SEED_PASSWORDS_BY_ID: Record<string, string[]> = {
  'emp-sales-01': ['Sales@KitchKraft2026'],
  'emp-acct-01': ['Accounts@KitchKraft2026'],
};

function getSeedEmployeePasswords() {
  const configured = {
    super_admin: process.env.SUPER_ADMIN_PASSWORD?.trim(),
    sales_manager: process.env.SALES_MANAGER_PASSWORD?.trim(),
    accountant: process.env.ACCOUNTANT_PASSWORD?.trim(),
  };
  const isProduction = process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

  if (isProduction) {
    const missingOrWeak = Object.entries(configured)
      .filter(([, password]) => !password || password.length < 16)
      .map(([role]) => role);
    if (missingOrWeak.length) {
      throw new Error(
        `Production startup blocked: set a unique password of at least 16 characters for ${missingOrWeak.join(', ')} using the corresponding *_PASSWORD environment variables.`
      );
    }
    const uniquePasswords = new Set(Object.values(configured).map((password) => password!.toLowerCase()));
    if (uniquePasswords.size !== Object.keys(configured).length) {
      throw new Error('Production startup blocked: the seeded admin passwords must all be different.');
    }

    for (const [key, value] of [
      ['JWT_SECRET', process.env.JWT_SECRET],
      ['PAYMENT_SECRET_ENCRYPTION_KEY', process.env.PAYMENT_SECRET_ENCRYPTION_KEY],
    ]) {
      if (!value?.trim() || value.trim().length < 32) {
        throw new Error(`Production startup blocked: ${key} must be configured with at least 32 characters.`);
      }
    }
  }

  return {
    super_admin: configured.super_admin || DEVELOPMENT_SEED_PASSWORDS.super_admin,
    sales_manager: configured.sales_manager || DEVELOPMENT_SEED_PASSWORDS.sales_manager,
    accountant: configured.accountant || DEVELOPMENT_SEED_PASSWORDS.accountant,
  };
}

function migrateDefaultSeedEmployeePasswords(
  employees: EmployeeAccount[],
  defaults: EmployeeAccount[],
  configuredPasswords: ReturnType<typeof getSeedEmployeePasswords>
): EmployeeAccount[] {
  const defaultById = new Map(defaults.map((employee) => [employee.id, employee]));

  return employees.map((employee) => {
    const seededDefault = defaultById.get(employee.id);
    if (!seededDefault) {
      return employee;
    }
    const legacyPasswords = LEGACY_SEED_PASSWORDS_BY_ID[employee.id] || [];
    const holdsLegacySeed = legacyPasswords.some((legacy) =>
      verifyEmployeePasswordScrypt(legacy, employee.passwordHash)
    );
    if (!holdsLegacySeed) {
      return employee;
    }
    // Only upgrade when the stored hash is still an untouched default seed hash —
    // custom passwords set later by the employee are never overwritten.
    return { ...employee, passwordHash: seededDefault.passwordHash };
  });
}



function verifyEmployeePasswordScrypt(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexKey] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexKey, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  const legacy = Buffer.from(hashPassword(password), 'hex');
  const expectedLegacy = Buffer.from(storedHash, 'hex');
  if (legacy.length !== expectedLegacy.length) return false;
  return crypto.timingSafeEqual(legacy, expectedLegacy);
}

function getDefaultEmployees(): EmployeeAccount[] {
  const now = '2026-01-15T10:00:00.000Z';
  const passwords = getSeedEmployeePasswords();
  return [
    {
      id: 'emp-super-01',
      name: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.roleTitle,
      username: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.username,
      email: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.email,
      mobile: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.mobile,
      role: 'super_admin',
      designation: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.roleTitle,
      department: 'Executive Management',
      passwordHash: hashEmployeePasswordScrypt(passwords.super_admin),
      isActive: true,
      customPermissions: [],
      restrictedModules: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-sales-01',
      name: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.roleTitle,
      username: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.username,
      email: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.email,
      mobile: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.mobile,
      role: 'sales_manager',
      designation: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.roleTitle,
      department: 'Commercial Kitchen Sales & CRM',
      passwordHash: hashEmployeePasswordScrypt(passwords.sales_manager),
      isActive: true,
      customPermissions: [],
      restrictedModules: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-acct-01',
      name: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.roleTitle,
      username: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.username,
      email: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.email,
      mobile: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.mobile,
      role: 'accountant',
      designation: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.roleTitle,
      department: 'Accounts, Billing & ERP',
      passwordHash: hashEmployeePasswordScrypt(passwords.accountant),
      isActive: true,
      customPermissions: [],
      restrictedModules: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function getDefaultWebsiteCms(): WebsiteCmsState {
  const base: WebsiteCmsSectionContent = {
    announcementEnabled: false,
    announcementText: 'Direct Factory Turnkey Kitchen Installations & Custom SS 304 Fabrication Across India',
    announcementLinkText: 'Request Custom Quote',
    announcementTarget: 'contact',
    heroBadge: 'Certified AISI 304 Food-Grade Commercial Kitchen Manufacturer',
    heroHeadline: 'Engineered Commercial Kitchen Equipment',
    heroHighlightText: 'Krafting Your Needs.',
    heroSubheadline:
      'KitchKraft Industries manufactures heavy-duty cooking ranges, industrial refrigeration, bakery systems, and custom turnkey stainless steel kitchen layouts for premier hotels, restaurants, banquets, and cloud kitchens across India.',
    heroPrimaryCta: 'Browse Equipment Catalog',
    heroSecondaryCta: 'Request Custom Layout Quote',
    heroImageUrl: 'https://static.vecteezy.com/system/resources/previews/068/828/785/large_2x/stainless-steel-commercial-kitchen-interior-with-stove-oven-range-hood-sink-and-appliances-free-photo.jpeg',
    heroImageCropPosition: '50% 50%',
    heroCardBadge: 'Commercial Kitchen Interior',
    heroCardSubtitle: 'Factory Fabrication',
    heroCardCaption: 'AI-generated commercial kitchen interior by Diluwar Nusen on Vecteezy.',
    heroStats: [
      { value: '15+ Years', label: 'Engineering Excellence' },
      { value: '500+ Kitchens', label: 'Delivered Across India' },
      { value: 'SS 304 Prime', label: '100% Food-Grade Guarantee' },
    ],
    categoriesHeading: 'Commercial Kitchen Equipment Categories',
    categoriesSubheading: 'Direct Factory Product Lines',
    featuredHeading: 'Featured Commercial Equipment',
    featuredSubheading: 'Industry Standard Precision',
    customFabHeading: 'Custom Stainless Steel Kitchen Fabrication & Food Trucks',
    customFabSubheading: 'Turnkey Commercial Kitchen Solutions',
    customFabDescription:
      'Every hospitality kitchen has unique spatial, ventilation, and culinary workflows. Our in-house design engineering department works with your CAD drawings to fabricate tailored commercial cooking ranges, customized Bain-Maries, cold rooms, and self-contained mobile kitchen trucks.',
    customFabImageUrl: '',
    footerAboutText:
      'KitchKraft Industries Pvt. Ltd. is a premier manufacturer and turnkey solutions provider of heavy-duty commercial kitchen equipment, ice cream plant machinery, industrial food processing systems, and custom stainless steel fabrication across India.',
    footerCopyright: '© 2026 KitchKraft Industries Pvt. Ltd. All rights reserved. Krafting Your Needs.',
    seoTitle: 'KitchKraft Industries Pvt. Ltd. | Commercial Kitchen Equipment & Industrial Machinery',
    seoMetaDescription:
      'Manufacturer of AISI 304 commercial kitchen equipment, industrial food machinery, ice cream plants, food trucks, and turnkey stainless steel fabrication across India.',
    seoKeywords:
      'commercial kitchen equipment, SS 304 cooking range, ice cream plant machinery, food truck fabrication, KitchKraft Industries, Bihar, Patna, Delhi',
    socialLinks: {
      facebook: 'https://www.facebook.com/share/1FsRRqdUxd/',
      instagram: 'https://www.instagram.com/kitchkraftindustries/',
      linkedin: '',
      youtube: 'https://youtube.com/@kitchkraftindustries',
      whatsapp: 'https://wa.me/919431892187',
    },
    banners: [],
    customSections: [],
  };
  return {
    published: JSON.parse(JSON.stringify(base)),
    draft: JSON.parse(JSON.stringify(base)),
    hasUnpublishedChanges: false,
    lastPublishedAt: '2026-01-15T10:00:00.000Z',
    lastPublishedBy: 'Super Admin',
  };
}

function getDefaultEWayBillRules(): EWayBillValidationRules {
  return {
    gstConsignmentThresholdInr: 50000,
    requireVehicleForRoad: true,
    enforceSixDigitPin: true,
    allowManualPortalFallback: true,
    updatedAt: '2026-01-15T10:00:00.000Z',
    updatedBy: 'System',
  };
}

function getDefaultCustomers(): CustomerAccount[] {
  const now = '2026-01-15T10:00:00.000Z';
  return [
    {
      id: 'cust-vikram-01',
      name: 'Vikram Singh Rajput',
      email: 'vikram.rajput@royalspice.in',
      phone: '+91 98790 54321',
      passwordHash: hashPassword('Customer@123'),
      companyName: 'Royal Spice Hospitality Pvt Ltd',
      gstin: '24AADCR4567E1Z5',
      addresses: [
        {
          id: 'addr-vikram-01',
          label: 'Central Kitchen & Hotel',
          fullName: 'Vikram Singh Rajput',
          companyName: 'Royal Spice Hospitality Pvt Ltd',
          gstin: '24AADCR4567E1Z5',
          phone: '+91 98790 54321',
          email: 'vikram.rajput@royalspice.in',
          street: 'Plot 42, SG Highway Hospitality Park',
          city: 'Ahmedabad',
          state: 'Gujarat',
          pinCode: '380054',
          isDefault: true,
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function getDefaultCompareSettings(): CompareSettings {
  return {
    maxCompareItems: DEFAULT_MAX_COMPARE_ITEMS,
    allowCrossCategory: true,
    updatedAt: '2026-01-15T10:00:00.000Z',
    updatedBy: 'System',
  };
}

function getDefaultPlannerMaterials(): PlannerMaterialsConfig {
  return {
    wallFinishes: [
      { id: 'wall-white-tile', name: 'Hygienic White Glazed Tile', colorHex: '#f4f6f8', roughness: 0.35, metalness: 0.05, pattern: 'tile' },
      { id: 'wall-warm-ivory', name: 'Warm Cream Commercial Plaster', colorHex: '#efe9dc', roughness: 0.65, metalness: 0.0, pattern: 'solid' },
      { id: 'wall-cool-grey', name: 'Industrial Cool Grey', colorHex: '#d5dde5', roughness: 0.55, metalness: 0.05, pattern: 'solid' },
      { id: 'wall-ss-cladding', name: 'SS-304 Brushed Cladding', colorHex: '#c7cfd8', roughness: 0.32, metalness: 0.72, pattern: 'steel' },
      { id: 'wall-slate-blue', name: 'Architectural Slate Accent', colorHex: '#475569', roughness: 0.6, metalness: 0.08, pattern: 'solid' },
    ],
    floorFinishes: [
      { id: 'floor-antiskid-tile', name: 'Anti-Skid Tile', colorHex: '#c8d0d8', roughness: 0.72, metalness: 0.04, pattern: 'antiskid_tile' },
      { id: 'floor-epoxy-grey', name: 'Industrial Epoxy', colorHex: '#6e7f91', roughness: 0.24, metalness: 0.08, pattern: 'epoxy' },
      { id: 'floor-stainless-steel', name: 'Stainless Steel', colorHex: '#cfd6de', roughness: 0.28, metalness: 0.88, pattern: 'steel' },
      { id: 'floor-dark-slate', name: 'Heavy-Duty Charcoal Tile', colorHex: '#334155', roughness: 0.54, metalness: 0.1, pattern: 'tile' },
      { id: 'floor-polished-concrete', name: 'Troweled Industrial Concrete', colorHex: '#848d99', roughness: 0.68, metalness: 0.04, pattern: 'solid' },
      { id: 'floor-terracotta', name: 'Commercial Kitchen Terracotta', colorHex: '#9a5b44', roughness: 0.64, metalness: 0.04, pattern: 'tile' },
    ],
    defaultWallFinishId: 'wall-white-tile',
    defaultFloorFinishId: 'floor-antiskid-tile',
    updatedAt: '2026-01-15T10:00:00.000Z',
    updatedBy: 'System',
  };
}

class PersistentDatabase {
  private data: DatabaseSchema;
  private isLoaded: boolean = false;
  public readonly centralPayments: CentralPaymentService;
  public readonly cinematicVideos: CinematicVideoService;
  public readonly userProfiles: UserProfileService;
  public readonly complaints: ComplaintService;

  constructor() {
    this.data = this.getDefaultData();
    this.centralPayments = new CentralPaymentService({
      getData: () => this.data,
      persist: () => this.persist(),
      addAuditLog: (actorName, actorRole, action, entityType, entityId, details) =>
        this.addAuditLog(actorName, actorRole, action, entityType, entityId, details),
      recordAccountingReceipt: (payload, actorName, actorRole) => {
        const mappedMode: PaymentLedgerEntry['paymentMode'] =
          payload.paymentMode === 'UPI'
            ? 'UPI'
            : payload.paymentMode === 'NEFT'
            ? 'NEFT'
            : payload.paymentMode === 'RTGS'
            ? 'RTGS'
            : payload.paymentMode === 'Cheque'
            ? 'Cheque'
            : payload.paymentMode === 'Cash'
            ? 'Cash'
            : 'Bank Transfer';
        return this.recordPaymentEntry(
          {
            date: payload.date,
            type: payload.direction === 'Paid' ? 'Made' : 'Received',
            partyType: payload.partyType,
            partyName: payload.partyName,
            referenceType: payload.invoiceId
              ? 'Invoice'
              : payload.orderId
              ? 'Order'
              : 'Advance',
            referenceId: payload.invoiceId || payload.orderId,
            referenceNumber: payload.invoiceNumber || payload.orderId,
            amount: payload.amount,
            paymentMode: mappedMode,
            utrOrRef: payload.referenceNumber,
            notes: payload.notes,
          },
          actorName,
          actorRole
        );
      },
      // Auto-generate a Tax Invoice for an approved order that has none yet.
      generateInvoiceForOrder: (order, actorName) => this.generateInvoiceForOrder(order, actorName),
      // Synchronous Tax Invoice backfill for already-paid orders during boot reconciliation.
      backfillInvoiceForPaidOrder: (order, actorName) => this.backfillInvoiceForPaidOrder(order, actorName),
      // Publish realtime events to every dashboard whenever the ledger changes.
      onLedgerChange: ({ kind, transaction, order, invoice, actorName }) => {
        const ownerEmail =
          order?.customer?.email || invoice?.email || transaction.customerEmail || '';
        const eventType =
          kind === 'verified'
            ? 'payment:verified'
            : kind === 'rejected'
            ? 'payment:rejected'
            : kind === 'refunded'
            ? 'payment:verified'
            : 'payment:submitted';
        const timestamp = new Date().toISOString();
        if (order) {
          orderRealtimeHub.broadcast({
            type: eventType,
            order: { ...order },
            invoice: invoice ? { ...invoice } : undefined,
            actorName: actorName || 'Accounts',
            customerEmail: ownerEmail,
            timestamp,
          } as any);
        }
        if (invoice && !order) {
          orderRealtimeHub.broadcast({
            type: 'invoice:updated',
            invoice: { ...invoice },
            actorName: actorName || 'Accounts',
            customerEmail: ownerEmail,
            timestamp,
          } as any);
        }
      },
    });
    this.cinematicVideos = new CinematicVideoService({
      getData: () => this.data,
      persist: () => this.persist(),
      addAuditLog: (actorName, actorRole, action, entityType, entityId, details) =>
        this.addAuditLog(actorName, actorRole, action, entityType, entityId, details),
    });
    this.userProfiles = new UserProfileService({
      getData: () => this.data,
      persist: () => this.persist(),
      ensureStaffHydrated: () => this.ensureAdministrationHydrated(),
      hashCustomerPassword: (password) => hashEmployeePasswordScrypt(password),
      hashScryptPassword: (password) => hashEmployeePasswordScrypt(password),
      addAuditLog: async (actorName, actorRole, action, entityType, entityId, details) => {
        await this.addAuditLog(actorName, actorRole, action, entityType, entityId, details);
      },
    });
    this.complaints = new ComplaintService({
      getData: () => this.data as any,
      persist: () => this.persist(),
      addAuditLog: (actorName, actorRole, action, entityType, entityId, details) =>
        this.addAuditLog(actorName, actorRole, action, entityType, entityId, details),
      processCentralRefund: (refundId, payload, actorName, actorRole) =>
        this.centralPayments.processRefund(refundId, payload, actorName, actorRole),
      findOrderTransaction: (order) =>
        (this.data.centralPaymentTransactions || []).find(
          (t) =>
            (t.orderId && t.orderId === order.id) ||
            (t.orderNumber && t.orderNumber === order.orderNumber) ||
            (order.invoiceId && t.invoiceId === order.invoiceId)
        ),
      onComplaintEvent: (type, payload) => {
        try {
          const timestamp = new Date().toISOString();
          if (type === 'complaint:updated' || type === 'complaint:notification') {
            const complaint = (this.data.complaints || []).find((c) => c.id === payload.complaintId);
            const order = this.data.orders.find((o) => o.id === payload.orderId);
            orderRealtimeHub.broadcast({
              type,
              order: order ? { ...order } : undefined,
              actorName: payload.actorName,
              customerEmail: payload.customerEmail,
              timestamp,
              complaint: complaint ? { ...complaint } : undefined,
            } as any);
          } else if (type === 'refund:updated') {
            orderRealtimeHub.broadcast({
              type,
              actorName: payload.actorName,
              customerEmail: payload.customerEmail,
              timestamp,
            } as any);
          }
        } catch {
          // Realtime is best-effort and must never fail the mutation
        }
      },
      sendEmail: async ({ to, subject, text, html }) => {
        const cfg = resolveSmtpConfig();
        if (!cfg.configured) {
          return { sent: false, error: `SMTP not configured (${cfg.missing.join(', ') || 'unknown'})` };
        }
        // Use the shared From resolver so complaint emails also satisfy the sender/login
        // pinning that Titan and Gmail enforce (see resolveSmtpFromAddress).
        const res = await sendSmtpMail({ from: resolveSmtpFromAddress(this.data.settings), to, subject, text, html });
        return res.sent ? { sent: true, messageId: res.messageId } : { sent: false, error: res.error };
      },
      attachmentsDir: path.join(DATA_DIR, 'uploads', 'complaints'),
    });
  }

  private getDefaultData(): DatabaseSchema {
    return {
      categories: [...initialCategories],
      products: [
        ...initialProducts,
        ...initialMachineryProducts,
        ...initialIceCreamProducts,
        ...initialCustomFabricationProducts,
      ],
      settings: { ...initialSettings },
      aboutUs: JSON.parse(JSON.stringify(initialAboutData)),
      orders: [...initialOrders],
      quotations: [...initialQuotations],
      invoices: [...initialInvoices],
      crmLeads: [...initialCRMLeads],
      suppliers: [...initialSuppliers],
      purchaseOrders: [...initialPurchaseOrders],
      auditLogs: [...initialAuditLogs],
      iceCreamProcessFlow: JSON.parse(JSON.stringify(initialProcessStages)),
      iceCreamComparison: JSON.parse(JSON.stringify(initialComparisonData)),
      customers: getDefaultCustomers(),
      sessions: {},
      wishlists: [],
      comparisons: [],
      compareSettings: getDefaultCompareSettings(),
      customerCarts: [],
      cartSettings: { ...DEFAULT_CART_SETTINGS },
      coupons: DEFAULT_COUPONS.map((c) => ({ ...c })),
      plannerDesigns: [],
      plannerEnquiries: [],
      plannerMaterials: getDefaultPlannerMaterials(),
      plannerEnquirySequence: 1,
      invoiceSequence: 46,
      quotationSequence: 39,
      orderSequence: 3,
      employees: getDefaultEmployees(),
      loginHistory: [],
      websiteCms: getDefaultWebsiteCms(),
      expenses: [],
      paymentEntries: [],
      creditDebitNotes: [],
      stockMovements: [],
      ewayBills: [],
      ewayBillRules: getDefaultEWayBillRules(),
      passwordResetTokens: {},
      customerPasswordResetTokens: {},
      noteSequence: 1,
      deliveryChallans: [],
      documentTemplates: getDefaultDocumentTemplates(),
      documentSignatures: [],
      documentTermsTemplates: getDefaultTermsTemplates(),
      bankAccounts: getDefaultBankAccounts(initialSettings),
      documentNumbering: getDefaultDocumentNumbering({
        invoiceSequence: 46,
        quotationSequence: 39,
        challanSequence: 1,
      }),
      challanSequence: 0,
      websitePages: buildDefaultWebsitePages(initialSettings, getDefaultWebsiteCms().published, initialAboutData),
      websiteGlobalSettings: buildDefaultWebsiteGlobalSettings(initialSettings, getDefaultWebsiteCms().published),
      websiteHistory: [],
      testimonials: undefined,
      testimonialsSettings: { ...DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS },
      trustedBrands: undefined,
      trustedBrandsSettings: { ...DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS },
      productReviews: [],
      userActivityLogs: [],
      complaintSettings: normalizeComplaintSettings(undefined),
      complaintSettingsHistory: [],
      complaints: [],
      complaintAttachments: [],
      complaintMessages: [],
      complaintInternalNotes: [],
      complaintAssignments: [],
      complaintVerifications: [],
      complaintNotifications: [],
      exchangeRecords: [],
      serviceRecords: [],
      refundRequests: [],
      refundReceipts: [],
      recordDeletionLogs: [],
      complaintSequence: 0,
    };
  }

  /**
   * Operator-controlled production DB restore. Set ONE of these env vars on the host
   * (e.g. Render dashboard) to restore a preserved DB snapshot without shell access:
   *   KITCHKRAFT_DB_RESTORE_B64  - base64 of the DB JSON
   *   KITCHKRAFT_DB_RESTORE_FILE - absolute path to a DB JSON file on the host
   *
   * Safety: only applied when the current DB is missing OR still looks like a fresh default
   * seed (<= 2 orders and <= 1 customer). A DB that already holds real customer/order data is
   * NEVER overwritten. The restored snapshot is validated as JSON before writing.
   */
  private applyOperatorDbRestore(): void {
    const b64 = (process.env.KITCHKRAFT_DB_RESTORE_B64 || '').trim();
    const file = (process.env.KITCHKRAFT_DB_RESTORE_FILE || '').trim();
    if (!b64 && !file) return;

    // Safety check: never overwrite a DB that already has real data.
    if (fs.existsSync(DB_FILE)) {
      try {
        const current = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
        const orderCount = Array.isArray(current.orders) ? current.orders.length : 0;
        const customerCount = Array.isArray(current.customers) ? current.customers.length : 0;
        if (orderCount > 2 || customerCount > 1) {
          console.warn('[DB] Operator restore skipped: current DB already contains live data.');
          return;
        }
      } catch {
        // Unparseable current DB: allow the restore to proceed (it is a repair).
      }
    }

    let raw = '';
    try {
      raw = b64 ? Buffer.from(b64, 'base64').toString('utf-8') : fs.readFileSync(file, 'utf-8');
    } catch (err) {
      console.error('[DB] Operator restore failed to read snapshot:', err);
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.orders) || !Array.isArray(parsed.employees)) {
        console.error('[DB] Operator restore skipped: snapshot is not a valid KitchKraft DB.');
        return;
      }
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, raw, 'utf-8');
      console.log(
        `[DB] Operator restore applied: orders=${parsed.orders.length} customers=${
          Array.isArray(parsed.customers) ? parsed.customers.length : 0
        } employees=${parsed.employees.length}`
      );
    } catch (err) {
      console.error('[DB] Operator restore skipped: snapshot is not valid JSON.', err);
    }
  }

  public async init(): Promise<void> {
    if (this.isLoaded) return;
    // Validate production secrets before touching persistent data. Missing configuration must
    // never fall through the recovery path and seed known development credentials in production.
    getSeedEmployeePasswords();
    // Optional operator restore (no-op unless KITCHKRAFT_DB_RESTORE_* is set).
    this.applyOperatorDbRestore();
    // Safety snapshot of the existing DB before any boot-time migration/persist, so a bad
    // startup can never destroy live data. Best-effort: never blocks startup on IO errors.
    if (fs.existsSync(DB_FILE)) {
      try {
        if (!fs.existsSync(DB_BACKUP_DIR)) fs.mkdirSync(DB_BACKUP_DIR, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        fs.copyFileSync(DB_FILE, path.join(DB_BACKUP_DIR, `kitchkraft_db.pre-boot-${stamp}.json`));
      } catch (backupErr) {
        console.warn('[DB] Pre-boot safety snapshot skipped:', backupErr);
      }
    }
    let parsedFromDisk = false;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      const allInitialProducts = [
        ...initialProducts,
        ...initialMachineryProducts,
        ...initialIceCreamProducts,
        ...initialCustomFabricationProducts,
      ];

      if (fs.existsSync(DB_FILE)) {
        const raw = await fs.promises.readFile(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        parsedFromDisk = true;

        // Merge categories and products so newly added catalog categories always appear
        const existingCatIds = new Set((parsed.categories || []).map((c: any) => c.id));
        const rawMergedCategories = [
          ...(parsed.categories || []),
          ...initialCategories.filter((c) => !existingCatIds.has(c.id)),
        ].filter((c) => c.id !== 'swm-products' && c.slug !== 'swm-products');

        const hadLegacyCustomFabCategory = rawMergedCategories.some(
          (c: any) => c.id === LEGACY_CUSTOM_FABRICATION_CATEGORY_ID || c.slug === LEGACY_CUSTOM_FABRICATION_CATEGORY_ID
        );

        const existingProdIds = new Set((parsed.products || []).map((p: any) => p.id));
        const rawMergedProducts = [
          ...(parsed.products || []),
          ...allInitialProducts.filter((p) => !existingProdIds.has(p.id)),
        ].filter((p) => p.categoryId !== 'swm-products' && p.id !== 'prod-composter');

        // Losslessly migrate all Custom Fabrication machinery products into Industrial Machinery
        const migration = migrateCustomFabricationProductsToIndustrial(rawMergedProducts);
        const mergedProducts = migration.products;
        const mergedCategories = migrateCategoriesRemoveCustomFabrication(rawMergedCategories, mergedProducts);
        const needsMigrationPersist = migration.migratedCount > 0 || hadLegacyCustomFabCategory;

        const existingCustomers: CustomerAccount[] = Array.isArray(parsed.customers) ? parsed.customers : [];
        const defaultCustomers = getDefaultCustomers();
        const existingCustIds = new Set(existingCustomers.map((c) => c.id));
        const mergedCustomers = [
          ...existingCustomers,
          ...defaultCustomers.filter((c) => !existingCustIds.has(c.id)),
        ];

        this.data = {
          ...this.getDefaultData(),
          ...parsed,
          categories: mergedCategories,
          products: mergedProducts,
          settings: migrateLegacyCompanySettings(parsed.settings, initialSettings),
          aboutUs: parsed.aboutUs || JSON.parse(JSON.stringify(initialAboutData)),
          iceCreamProcessFlow: parsed.iceCreamProcessFlow || JSON.parse(JSON.stringify(initialProcessStages)),
          iceCreamComparison: parsed.iceCreamComparison || JSON.parse(JSON.stringify(initialComparisonData)),
          customers: mergedCustomers,
          sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
          wishlists: Array.isArray(parsed.wishlists) ? parsed.wishlists : [],
          comparisons: Array.isArray(parsed.comparisons) ? parsed.comparisons : [],
          compareSettings: {
            ...getDefaultCompareSettings(),
            ...(parsed.compareSettings || {}),
          },
          customerCarts: Array.isArray(parsed.customerCarts) ? parsed.customerCarts : [],
          cartSettings: {
            ...DEFAULT_CART_SETTINGS,
            ...(parsed.cartSettings || {}),
          },
          coupons:
            Array.isArray(parsed.coupons) && parsed.coupons.length > 0
              ? parsed.coupons
              : DEFAULT_COUPONS.map((c) => ({ ...c })),
          plannerDesigns: Array.isArray(parsed.plannerDesigns) ? parsed.plannerDesigns : [],
          plannerEnquiries: Array.isArray(parsed.plannerEnquiries) ? parsed.plannerEnquiries : [],
          plannerMaterials:
            parsed.plannerMaterials &&
            Array.isArray(parsed.plannerMaterials.wallFinishes) &&
            Array.isArray(parsed.plannerMaterials.floorFinishes)
              ? parsed.plannerMaterials
              : getDefaultPlannerMaterials(),
          plannerCadSettings: parsed.plannerCadSettings
            ? {
                ...DEFAULT_PLANNER_CAD_SETTINGS,
                ...parsed.plannerCadSettings,
                enabledToolCategories: {
                  ...DEFAULT_PLANNER_CAD_SETTINGS.enabledToolCategories,
                  ...(parsed.plannerCadSettings.enabledToolCategories || {}),
                },
                defaultSnapSettings: {
                  ...DEFAULT_PLANNER_CAD_SETTINGS.defaultSnapSettings,
                  ...(parsed.plannerCadSettings.defaultSnapSettings || {}),
                },
                validationRules: {
                  ...DEFAULT_PLANNER_CAD_SETTINGS.validationRules,
                  ...(parsed.plannerCadSettings.validationRules || {}),
                },
                rolePermissions: {
                  sales_manager: {
                    ...DEFAULT_PLANNER_CAD_SETTINGS.rolePermissions.sales_manager,
                    ...(parsed.plannerCadSettings.rolePermissions?.sales_manager || {}),
                  },
                  accountant: {
                    ...DEFAULT_PLANNER_CAD_SETTINGS.rolePermissions.accountant,
                    ...(parsed.plannerCadSettings.rolePermissions?.accountant || {}),
                  },
                },
              }
            : JSON.parse(JSON.stringify(DEFAULT_PLANNER_CAD_SETTINGS)),
          plannerEnquirySequence:
            typeof parsed.plannerEnquirySequence === 'number' && parsed.plannerEnquirySequence > 0
              ? parsed.plannerEnquirySequence
              : 1,
          employees: (() => {
            const rawEmployees: EmployeeAccount[] = Array.isArray(parsed.employees) ? parsed.employees : [];
            const defaults = getDefaultEmployees();
            const configuredPasswords = getSeedEmployeePasswords();
            const existingEmps = migrateDefaultSeedEmployeePasswords(rawEmployees, defaults, configuredPasswords);
            const existingEmails = new Set(existingEmps.map((e) => e.email.toLowerCase()));
            return [
              ...existingEmps,
              ...defaults.filter((d) => !existingEmails.has(d.email.toLowerCase())),
            ];
          })(),
          loginHistory: Array.isArray(parsed.loginHistory) ? parsed.loginHistory : [],
          userActivityLogs: Array.isArray(parsed.userActivityLogs) ? parsed.userActivityLogs : [],
          websiteCms:
            parsed.websiteCms && parsed.websiteCms.published && parsed.websiteCms.draft
              ? {
                  ...getDefaultWebsiteCms(),
                  ...parsed.websiteCms,
                  published: {
                    ...getDefaultWebsiteCms().published,
                    ...parsed.websiteCms.published,
                  },
                  draft: {
                    ...getDefaultWebsiteCms().draft,
                    ...parsed.websiteCms.draft,
                  },
                }
              : getDefaultWebsiteCms(),
          websitePages: (() => {
            const migratedSettings = migrateLegacyCompanySettings(parsed.settings, initialSettings);
            const fallbackPages = buildDefaultWebsitePages(
              migratedSettings,
              parsed.websiteCms?.published || getDefaultWebsiteCms().published,
              parsed.aboutUs || initialAboutData
            );
            if (!parsed.websitePages || typeof parsed.websitePages !== 'object') {
              return fallbackPages;
            }
            const merged = { ...fallbackPages };
            for (const key of WEBSITE_PAGE_KEYS) {
              const savedRec = parsed.websitePages[key];
              if (savedRec && savedRec.published && savedRec.draft) {
                merged[key] = {
                  ...fallbackPages[key],
                  ...savedRec,
                  published: { ...fallbackPages[key].published, ...savedRec.published },
                  draft: { ...fallbackPages[key].draft, ...savedRec.draft },
                  revisions: Array.isArray(savedRec.revisions) ? savedRec.revisions : [],
                };
              }
            }
            return merged;
          })(),
          websiteGlobalSettings: (() => {
            const migratedSettings = migrateLegacyCompanySettings(parsed.settings, initialSettings);
            const fallbackGlobal = buildDefaultWebsiteGlobalSettings(
              migratedSettings,
              parsed.websiteCms?.published || getDefaultWebsiteCms().published
            );
            if (!parsed.websiteGlobalSettings || typeof parsed.websiteGlobalSettings !== 'object') {
              return fallbackGlobal;
            }
            const fallbackFooter = fallbackGlobal.footerSettings || buildDefaultFooterSettings(migratedSettings, parsed.websiteCms?.published);
            return {
              ...fallbackGlobal,
              ...parsed.websiteGlobalSettings,
              socialLinks: {
                ...fallbackGlobal.socialLinks,
                ...(parsed.websiteGlobalSettings.socialLinks || {}),
              },
              navItems:
                Array.isArray(parsed.websiteGlobalSettings.navItems) &&
                parsed.websiteGlobalSettings.navItems.length > 0
                  ? parsed.websiteGlobalSettings.navItems
                  : fallbackGlobal.navItems,
              headingAnimation: normalizeHeadingAnimationSettings(
                parsed.websiteGlobalSettings.headingAnimation
              ),
              footerSettings: parsed.websiteGlobalSettings.footerSettings
                ? sanitizeFooterSettings(parsed.websiteGlobalSettings.footerSettings, fallbackFooter)
                : fallbackFooter,
            };
          })(),
          websiteHistory: Array.isArray(parsed.websiteHistory) ? parsed.websiteHistory : [],
          expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
          paymentEntries: Array.isArray(parsed.paymentEntries) ? parsed.paymentEntries : [],
          creditDebitNotes: Array.isArray(parsed.creditDebitNotes) ? parsed.creditDebitNotes : [],
          stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
          ewayBills: Array.isArray(parsed.ewayBills) ? parsed.ewayBills : [],
          ewayBillRules: parsed.ewayBillRules
            ? { ...getDefaultEWayBillRules(), ...parsed.ewayBillRules }
            : getDefaultEWayBillRules(),
          passwordResetTokens:
            parsed.passwordResetTokens && typeof parsed.passwordResetTokens === 'object'
              ? parsed.passwordResetTokens
              : {},
          customerPasswordResetTokens:
            parsed.customerPasswordResetTokens && typeof parsed.customerPasswordResetTokens === 'object'
              ? parsed.customerPasswordResetTokens
              : {},
          noteSequence:
            typeof parsed.noteSequence === 'number' && parsed.noteSequence > 0 ? parsed.noteSequence : 1,
          deliveryChallans: Array.isArray(parsed.deliveryChallans) ? parsed.deliveryChallans : [],
          documentTemplates:
            Array.isArray(parsed.documentTemplates) && parsed.documentTemplates.length > 0
              ? parsed.documentTemplates
              : getDefaultDocumentTemplates(),
          documentSignatures: Array.isArray(parsed.documentSignatures) ? parsed.documentSignatures : [],
          documentTermsTemplates:
            Array.isArray(parsed.documentTermsTemplates) && parsed.documentTermsTemplates.length > 0
              ? parsed.documentTermsTemplates
              : getDefaultTermsTemplates(),
          bankAccounts:
            Array.isArray(parsed.bankAccounts) && parsed.bankAccounts.length > 0
              ? parsed.bankAccounts
              : getDefaultBankAccounts(migrateLegacyCompanySettings(parsed.settings, initialSettings)),
          documentNumbering: parsed.documentNumbering
            ? {
                invoice: {
                  ...getDefaultDocumentNumbering({ invoiceSequence: parsed.invoiceSequence }).invoice,
                  ...(parsed.documentNumbering.invoice || {}),
                },
                quotation: {
                  ...getDefaultDocumentNumbering({ quotationSequence: parsed.quotationSequence }).quotation,
                  ...(parsed.documentNumbering.quotation || {}),
                },
                challan: {
                  ...getDefaultDocumentNumbering({ challanSequence: parsed.challanSequence || 1 }).challan,
                  ...(parsed.documentNumbering.challan || {}),
                },
              }
            : getDefaultDocumentNumbering({
                invoiceSequence: parsed.invoiceSequence ?? 46,
                quotationSequence: parsed.quotationSequence ?? 39,
                challanSequence: (parsed.challanSequence ?? 0) + 1,
              }),
          challanSequence:
            typeof parsed.challanSequence === 'number' && parsed.challanSequence >= 0 ? parsed.challanSequence : 0,
          testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : undefined,
          testimonialsSettings: sanitizeTestimonialsDisplaySettings(parsed.testimonialsSettings),
          trustedBrands: Array.isArray(parsed.trustedBrands) ? parsed.trustedBrands : undefined,
          trustedBrandsSettings: sanitizeTrustedBrandsDisplaySettings(parsed.trustedBrandsSettings),
          productReviews: Array.isArray(parsed.productReviews) ? parsed.productReviews : [],
          mediaAssets: Array.isArray(parsed.mediaAssets) ? parsed.mediaAssets : [],
          mediaSizeGuide:
            Array.isArray(parsed.mediaSizeGuide) && parsed.mediaSizeGuide.length > 0
              ? parsed.mediaSizeGuide
              : DEFAULT_MEDIA_SIZE_GUIDE.map((g) => ({ ...g })),
          mediaAuditLastRunAt: parsed.mediaAuditLastRunAt || undefined,
          cinematicVideoPages: Array.isArray(parsed.cinematicVideoPages)
            ? parsed.cinematicVideoPages
            : undefined,
          cinematicVideoAuditLogs: Array.isArray(parsed.cinematicVideoAuditLogs)
            ? parsed.cinematicVideoAuditLogs
            : [],
          industrialMachineryCategories: Array.isArray(parsed.industrialMachineryCategories)
            ? parsed.industrialMachineryCategories
            : [],
        };
        if (needsMigrationPersist) {
          await this.addAuditLog(
            'System Migration',
            'System',
            'CUSTOM_FABRICATION_MERGED_TO_INDUSTRIAL',
            'Category',
            INDUSTRIAL_MACHINERY_CATEGORY_ID,
            `Migrated ${migration.migratedCount} Custom Fabrication machinery product(s) into Industrial Machinery and removed legacy Custom Fabrication category.`
          );
        }
        this.migrateAdminRoleAccounts();
        this.migrateInquiryEmailRecipient();
        this.ensureTestimonialsHydrated();
        this.hydrateOrderTrackingFields();
        this.centralPayments.reconcileRazorpayModeOnStartup();
        // Repair historical payment-status drift (Admin showed Payment Confirmed while
        // the Accounts Invoice section, customer payment history, receipts and delivery
        // views still showed Pending). Idempotent: every status is re-derived from the
        // verified transaction ledger without touching amounts, GST, numbers or dates.
        const ledgerRepair = this.runLedgerReconciliationOnBoot();
        await this.hydrateInvoiceQrCodesAndDefaultTemplate();
        await this.cinematicVideos.ensureInitialized();
        this.complaints.ensureHydrated();
        await this.persist();
        if (
          ledgerRepair.reconciledOrders > 0 ||
          ledgerRepair.reconciledInvoices > 0 ||
          ledgerRepair.backfilledTransactions > 0
        ) {
          console.log(
            `[DB] Ledger reconciliation repaired ${ledgerRepair.reconciledOrders} order(s), ${ledgerRepair.reconciledInvoices} invoice(s) and backfilled ${ledgerRepair.backfilledTransactions} verified receipt row(s).`
          );
        }
      } else {
        this.migrateAdminRoleAccounts();
        this.migrateInquiryEmailRecipient();
        this.ensureTestimonialsHydrated();
        this.hydrateOrderTrackingFields();
        this.centralPayments.reconcileRazorpayModeOnStartup();
        this.runLedgerReconciliationOnBoot();
        await this.hydrateInvoiceQrCodesAndDefaultTemplate();
        await this.cinematicVideos.ensureInitialized();
        await this.persist();
      }
    } catch (err) {
      // A DB file exists: never overwrite it with seeded defaults (that would silently wipe
      // live customers, orders, employees and sessions). If the file was parsed successfully
      // and a later boot step failed, keep the loaded data and continue instead of reseeding.
      if (fs.existsSync(DB_FILE)) {
        if (!parsedFromDisk) {
          console.error('[DB] Failed to load existing database. Refusing to overwrite with defaults:', err);
          throw err;
        }
        console.error('[DB] Post-load boot step failed; keeping loaded database (not reseeding):', err);
        this.isLoaded = true;
        return;
      }
      console.error('[DB] No database file found, seeding defaults:', err);
      this.data = this.getDefaultData();
      this.migrateAdminRoleAccounts();
      this.migrateInquiryEmailRecipient();
      this.ensureTestimonialsHydrated();
      this.hydrateOrderTrackingFields();
      await this.hydrateInvoiceQrCodesAndDefaultTemplate();
      await this.cinematicVideos.ensureInitialized();
      await this.persist();
    }
    this.isLoaded = true;
  }

  /**
   * Idempotently normalizes the three built-in admin role accounts to role-only display names
   * ("Super Admin", "Sales Manager", "Accounts") and official role mobile numbers while preserving
   * account IDs, password hashes, custom permissions, and historical audit records.
   */
  private migrateAdminRoleAccounts(): void {
    const coreByIdOrEmail: Record<string, keyof typeof OFFICIAL_ADMIN_ROLES_CONFIG> = {
      'emp-super-01': 'super_admin',
      'admin@kitchkraft.in': 'super_admin',
      'ksaurabh.digital@gmail.com': 'super_admin',
      'emp-sales-01': 'sales_manager',
      'sales@kitchkraft.in': 'sales_manager',
      'emp-acct-01': 'accountant',
      'accounts@kitchkraft.in': 'accountant',
    };

    const employees = Array.isArray(this.data.employees) ? this.data.employees : [];
    const now = new Date().toISOString();

    for (const emp of employees) {
      const coreKey =
        coreByIdOrEmail[emp.id] ||
        coreByIdOrEmail[(emp.email || '').toLowerCase()];

      if (coreKey) {
        const cfg = OFFICIAL_ADMIN_ROLES_CONFIG[coreKey];
        if (emp.email !== cfg.email) {
          emp.email = cfg.email;
          emp.updatedAt = now;
        }
        if (emp.username !== cfg.username) {
          emp.username = cfg.username;
          emp.updatedAt = now;
        }
        if (emp.name !== cfg.roleTitle) {
          emp.name = cfg.roleTitle;
          emp.updatedAt = now;
        }
        if (emp.designation !== cfg.roleTitle) {
          emp.designation = cfg.roleTitle;
          emp.updatedAt = now;
        }
        if (emp.mobile !== cfg.mobile) {
          emp.mobile = cfg.mobile;
          emp.updatedAt = now;
        }
      } else if (
        String(emp.mobile || '')
          .replace(/\D/g, '')
          .endsWith(LEGACY_REMOVED_ADMIN_MOBILE_DIGITS)
      ) {
        const fallbackCfg = OFFICIAL_ADMIN_ROLES_CONFIG[emp.role];
        emp.mobile = fallbackCfg ? fallbackCfg.mobile : '';
        emp.updatedAt = now;
      }
    }

    // Keep existing active admin sessions aligned with role-only display names & updated phone numbers
    if (this.data.sessions && typeof this.data.sessions === 'object') {
      for (const sessionRec of Object.values(this.data.sessions)) {
        if (!sessionRec) continue;
        const coreKey =
          coreByIdOrEmail[sessionRec.userId] ||
          coreByIdOrEmail[(sessionRec.email || '').toLowerCase()];
        if (coreKey) {
          const cfg = OFFICIAL_ADMIN_ROLES_CONFIG[coreKey];
          sessionRec.name = cfg.roleTitle;
          sessionRec.phone = cfg.mobile;
        }
      }
    }
  }

  /**
   * Upgrades the stored inquiry notification recipient from the legacy default
   * (officekitchkraft@gmail.com) to the current official recipient
   * (kitchkraftindustries@gmail.com). Admin-customized recipients are preserved.
   */
  private migrateInquiryEmailRecipient(): void {
    const stored = this.data.inquiryEmailSettings;
    if (!stored || typeof stored.recipientEmail !== 'string') return;
    if (stored.recipientEmail.trim().toLowerCase() === 'officekitchkraft@gmail.com') {
      this.data.inquiryEmailSettings = {
        ...stored,
        recipientEmail: DEFAULT_INQUIRY_RECIPIENT_EMAIL,
      };
    }
  }

  /**
   * Migrates existing stored reviews into the unified Client Testimonials table once
   * without inventing any fake reviews.
   */
  private ensureTestimonialsHydrated(): void {
    this.data.testimonialsSettings = sanitizeTestimonialsDisplaySettings(
      this.data.testimonialsSettings,
      DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS
    );

    if (Array.isArray(this.data.testimonials)) {
      return;
    }

    const seeded: ClientTestimonial[] = [];
    const seenKeys = new Set<string>();
    const now = new Date().toISOString();

    const aboutItems = Array.isArray(this.data.aboutUs?.reviews?.items)
      ? this.data.aboutUs.reviews.items
      : [];

    aboutItems.forEach((rev, index) => {
      const clientName = String(rev.customerName || '').trim();
      const companyName = String(rev.companyName || '').trim();
      const reviewText = String(rev.reviewText || '').trim();
      if (!clientName || !reviewText) return;

      const dupKey = buildTestimonialDuplicateKey({ clientName, companyName, reviewText });
      if (seenKeys.has(dupKey)) return;
      seenKeys.add(dupKey);

      const status: TestimonialStatus =
        rev.status === 'Published'
          ? 'Published'
          : rev.status === 'Hidden'
          ? 'Unpublished'
          : 'Draft';

      seeded.push({
        id: `tst-${rev.id || index + 1}`,
        clientName,
        designation: rev.designation ? String(rev.designation).trim() : undefined,
        companyName: companyName || clientName,
        industryCategory: rev.projectRef ? String(rev.projectRef).trim() : 'Hospitality & Hotels',
        location: String(rev.city || 'India').trim(),
        reviewText,
        rating: Math.min(5, Math.max(1, Number(rev.rating) || 5)),
        reviewDate: String(rev.date || now.slice(0, 10)).trim(),
        displayOrder: Number(rev.order) || index + 1,
        status,
        verified: Boolean(rev.verified),
        showOnHomepage: rev.featured !== false,
        createdAt: now,
        updatedAt: now,
        createdBy: 'System Migration',
        updatedBy: 'System Migration',
      });
    });

    this.data.testimonials = sortTestimonialsForDisplay(seeded);
  }

  private async generateInvoiceQrPayload(
    publicBaseUrl?: string,
    existing?: {
      verificationToken?: string;
      verificationUrl?: string;
      qrCodeDataUrl?: string;
      qrGeneratedAt?: string;
    }
  ): Promise<{
    verificationToken: string;
    verificationUrl: string;
    qrCodeDataUrl: string;
    generatedAt: string;
  }> {
    // Once generated and stored on a finalized invoice, NEVER regenerate a different QR code
    if (
      existing?.verificationToken &&
      existing?.verificationUrl &&
      existing?.qrCodeDataUrl &&
      existing.qrCodeDataUrl.startsWith('data:image/')
    ) {
      return {
        verificationToken: existing.verificationToken,
        verificationUrl: existing.verificationUrl,
        qrCodeDataUrl: existing.qrCodeDataUrl,
        generatedAt: existing.qrGeneratedAt || new Date().toISOString(),
      };
    }

    const token = existing?.verificationToken || crypto.randomBytes(24).toString('base64url');
    const rawBase = (publicBaseUrl || process.env.APP_URL || 'https://www.kitchkraft.in').trim().replace(/\/+$/, '');
    const safeBase = /^https?:\/\//i.test(rawBase) ? rawBase : 'https://www.kitchkraft.in';
    const verificationUrl = existing?.verificationUrl || `${safeBase}/verify-invoice/${token}`;
    const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 180,
      color: {
        dark: '#0F294D',
        light: '#FFFFFF',
      },
    });
    return {
      verificationToken: token,
      verificationUrl,
      qrCodeDataUrl,
      generatedAt: existing?.qrGeneratedAt || new Date().toISOString(),
    };
  }

  private async hydrateInvoiceQrCodesAndDefaultTemplate(): Promise<void> {
    // Upgrade untouched v1 system default invoice template to the refined corporate palette & clean field defaults
    const defaultTemplates = getDefaultDocumentTemplates();
    const freshInvoiceTpl = defaultTemplates.find((t) => t.id === 'tpl-invoice-default');
    if (freshInvoiceTpl && Array.isArray(this.data.documentTemplates)) {
      const idx = this.data.documentTemplates.findIndex(
        (t) => t.id === 'tpl-invoice-default' && t.updatedBy === 'System' && (t.version || 1) < 2
      );
      if (idx >= 0) {
        this.data.documentTemplates[idx] = {
          ...this.data.documentTemplates[idx],
          name: freshInvoiceTpl.name,
          version: freshInvoiceTpl.version,
          titleBarColor: freshInvoiceTpl.titleBarColor,
          sectionHeaderColor: freshInvoiceTpl.sectionHeaderColor,
          tableHeaderColor: freshInvoiceTpl.tableHeaderColor,
          tableHeaderTextColor: freshInvoiceTpl.tableHeaderTextColor,
          totalHighlightColor: freshInvoiceTpl.totalHighlightColor,
          borderColor: freshInvoiceTpl.borderColor,
          fields: {
            ...this.data.documentTemplates[idx].fields,
            showPoNumber: false,
            showTime: true,
            showVehicleNumber: true,
            showStateCode: true,
          },
        };
      }
    }

    // Backfill permanent unique QR codes on any existing finalized invoices
    for (const inv of this.data.invoices || []) {
      const isFinalized = !inv.isDraft && inv.status !== 'Draft';
      if (isFinalized && (!inv.verificationToken || !inv.qrCodeDataUrl)) {
        const qr = await this.generateInvoiceQrPayload(undefined, {
          verificationToken: inv.verificationToken,
          verificationUrl: inv.verificationUrl,
          qrCodeDataUrl: inv.qrCodeDataUrl,
          qrGeneratedAt: inv.qrGeneratedAt,
        });
        inv.verificationToken = qr.verificationToken;
        inv.verificationUrl = qr.verificationUrl;
        inv.qrCodeDataUrl = qr.qrCodeDataUrl;
        inv.qrGeneratedAt = qr.generatedAt;
        if (inv.documentSnapshot && !inv.documentSnapshot.qrCode) {
          inv.documentSnapshot = {
            ...inv.documentSnapshot,
            qrCode: qr,
          };
        }
      }
    }
  }

  /**
   * Idempotent boot-time repair of payment status drift between the order flag,
   * the invoice section and the customer payment/receipt sections.
   */
  private runLedgerReconciliationOnBoot(): {
    reconciledOrders: number;
    reconciledInvoices: number;
    backfilledTransactions: number;
  } {
    try {
      return this.centralPayments.reconcileAllFromLedger();
    } catch (err) {
      console.error('[DB] Ledger reconciliation skipped:', err);
      return { reconciledOrders: 0, reconciledInvoices: 0, backfilledTransactions: 0 };
    }
  }

  private hydrateOrderTrackingFields(): void {
    for (const order of this.data.orders || []) {
      if (!Array.isArray(order.statusHistory) || order.statusHistory.length === 0) {
        order.statusHistory = [
          {
            id: `osh-init-${order.id}`,
            status: order.orderStatus,
            updatedAt: order.updatedAt || order.createdAt || new Date().toISOString(),
            updatedBy: 'System',
            note: 'Initial recorded order status',
            trackingCourier: order.trackingCourier,
            trackingNumber: order.trackingNumber,
            estimatedDeliveryDate: order.estimatedDeliveryDate,
          },
        ];
      }
      if (!Array.isArray(order.emailNotifications)) {
        order.emailNotifications = [];
      }
      if (!order.updatedAt) {
        order.updatedAt = order.createdAt;
      }
    }
  }

  private async persist(): Promise<void> {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${DB_FILE}.tmp.${Date.now()}`;
      await fs.promises.writeFile(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
      await fs.promises.rename(tmpPath, DB_FILE);
    } catch (err) {
      console.error('[DB] Error persisting database to disk:', err);
      throw err;
    }
  }

  // --- Audit Logs ---
  public async addAuditLog(
    actorName: string,
    actorRole: string,
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ): Promise<AuditLog> {
    const log: AuditLog = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      actorName,
      actorRole,
      action,
      entityType,
      entityId,
      details,
    };
    this.data.auditLogs.unshift(log);
    // keep last 500 logs
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
    await this.persist();
    return log;
  }

  public getAuditLogs(): AuditLog[] {
    return this.data.auditLogs;
  }

  // --- Settings ---
  public getSettings(): WebsiteSettings {
    return {
      ...this.data.settings,
      whatsappChat: this.getWhatsAppSettings(),
      digitalHeader: this.getDigitalHeaderSettings(),
      dashboardDesign: this.getDashboardDesignSettings(),
    };
  }

  public getDashboardDesignSettings(): DashboardDesignSettings {
    const { sanitized } = validateAndSanitizeDashboardDesignSettings(
      this.data.settings.dashboardDesign,
      DEFAULT_DASHBOARD_DESIGN_SETTINGS
    );
    return sanitized;
  }

  public async updateDashboardDesignSettings(
    updates: Partial<DashboardDesignSettings>,
    actorName = 'Super Admin'
  ): Promise<{ settings: WebsiteSettings; dashboardDesign: DashboardDesignSettings }> {
    const current = this.getDashboardDesignSettings();
    const { valid, errors, sanitized } = validateAndSanitizeDashboardDesignSettings(
      { ...current, ...updates },
      current
    );
    if (!valid) {
      throw new Error(errors.join(' '));
    }

    const updatedDesign: DashboardDesignSettings = {
      ...sanitized,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.settings = {
      ...this.data.settings,
      dashboardDesign: updatedDesign,
    };

    await this.addAuditLog(
      actorName,
      'Super Admin',
      'DASHBOARD_DESIGN_SETTINGS_UPDATED',
      'WebsiteSettings',
      'dashboardDesign',
      `Updated Admin Dashboard Green Card design (enabled=${updatedDesign.enabled}, primary=${updatedDesign.primaryGreen}, secondary=${updatedDesign.secondaryGreen}, size=${updatedDesign.cardSize}, layout=${updatedDesign.layoutColumns})`
    );
    await this.persist();
    return { settings: this.getSettings(), dashboardDesign: updatedDesign };
  }

  public async resetDashboardDesignSettings(
    actorName = 'Super Admin'
  ): Promise<{ settings: WebsiteSettings; dashboardDesign: DashboardDesignSettings }> {
    const resetDesign: DashboardDesignSettings = {
      ...DEFAULT_DASHBOARD_DESIGN_SETTINGS,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.settings = {
      ...this.data.settings,
      dashboardDesign: resetDesign,
    };

    await this.addAuditLog(
      actorName,
      'Super Admin',
      'DASHBOARD_DESIGN_SETTINGS_RESET',
      'WebsiteSettings',
      'dashboardDesign',
      'Restored Admin Dashboard Green Card design settings to official KitchKraft emerald defaults'
    );
    await this.persist();
    return { settings: this.getSettings(), dashboardDesign: resetDesign };
  }

  public getDigitalHeaderSettings(): DigitalHeaderSettings {
    const { sanitized } = validateAndSanitizeDigitalHeaderSettings(
      this.data.settings.digitalHeader,
      DEFAULT_DIGITAL_HEADER_SETTINGS
    );
    return sanitized;
  }

  public async updateDigitalHeaderSettings(
    updates: Partial<DigitalHeaderSettings>,
    actorName = 'Super Admin'
  ): Promise<{ settings: WebsiteSettings; digitalHeader: DigitalHeaderSettings }> {
    const current = this.getDigitalHeaderSettings();
    const { valid, errors, sanitized } = validateAndSanitizeDigitalHeaderSettings(
      { ...current, ...updates },
      current
    );
    if (!valid) {
      throw new Error(errors.join(' '));
    }

    const updatedHeader: DigitalHeaderSettings = {
      ...sanitized,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.settings = {
      ...this.data.settings,
      digitalHeader: updatedHeader,
    };

    await this.addAuditLog(
      actorName,
      'Super Admin',
      'DIGITAL_HEADER_SETTINGS_UPDATED',
      'WebsiteSettings',
      'digitalHeader',
      `Updated Digital Header & Theme settings (clock=${updatedHeader.showClock}, date=${updatedHeader.showDate}, themeBtn=${updatedHeader.showThemeToggle}, defaultTheme=${updatedHeader.defaultTheme}, format=${updatedHeader.clockFormat})`
    );
    await this.persist();
    return { settings: this.getSettings(), digitalHeader: updatedHeader };
  }

  public async resetDigitalHeaderSettings(
    actorName = 'Super Admin'
  ): Promise<{ settings: WebsiteSettings; digitalHeader: DigitalHeaderSettings }> {
    const resetHeader: DigitalHeaderSettings = {
      ...DEFAULT_DIGITAL_HEADER_SETTINGS,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.settings = {
      ...this.data.settings,
      digitalHeader: resetHeader,
    };

    await this.addAuditLog(
      actorName,
      'Super Admin',
      'DIGITAL_HEADER_SETTINGS_RESET',
      'WebsiteSettings',
      'digitalHeader',
      'Restored Digital Header & Theme settings to official KitchKraft defaults'
    );
    await this.persist();
    return { settings: this.getSettings(), digitalHeader: resetHeader };
  }

  // Contact Us Inquiry Automatic Email Notification Settings & Delivery Logs
  public getInquiryEmailSettings(): InquiryEmailSettings {
    return normalizeInquiryEmailSettings(
      this.data.inquiryEmailSettings,
      DEFAULT_INQUIRY_EMAIL_SETTINGS
    );
  }

  public async updateInquiryEmailSettings(
    updates: Partial<InquiryEmailSettings>,
    actorName = 'Super Admin'
  ): Promise<InquiryEmailSettings> {
    const current = this.getInquiryEmailSettings();
    const { valid, errors, sanitized } = validateAndUpdateInquiryEmailSettings(updates, current);
    if (!valid) {
      throw new Error(errors.join(' '));
    }
    const updated: InquiryEmailSettings = {
      ...sanitized,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.inquiryEmailSettings = updated;
    await this.addAuditLog(
      actorName,
      'Super Admin',
      'INQUIRY_EMAIL_SETTINGS_UPDATED',
      'InquiryEmailSettings',
      'contact-inquiry-email',
      `Updated Contact Us Inquiry Email Settings (enabled=${updated.enabled}, recipient=${updated.recipientEmail})`
    );
    await this.persist();
    return updated;
  }

  public getInquiryEmailLogs(limit = 50): InquiryEmailDeliveryLog[] {
    const list = Array.isArray(this.data.inquiryEmailLogs) ? this.data.inquiryEmailLogs : [];
    return [...list]
      .sort((a, b) => new Date(b.lastAttemptAt).getTime() - new Date(a.lastAttemptAt).getTime())
      .slice(0, Math.max(1, Math.min(200, limit)));
  }

  public getInquiryEmailLogById(logId: string): InquiryEmailDeliveryLog | undefined {
    const list = Array.isArray(this.data.inquiryEmailLogs) ? this.data.inquiryEmailLogs : [];
    return list.find((item) => item.id === logId);
  }

  public async recordInquiryEmailLog(
    entry: Omit<InquiryEmailDeliveryLog, 'id'>
  ): Promise<InquiryEmailDeliveryLog> {
    if (!Array.isArray(this.data.inquiryEmailLogs)) {
      this.data.inquiryEmailLogs = [];
    }
    const record: InquiryEmailDeliveryLog = {
      ...entry,
      id: `inq-eml-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    this.data.inquiryEmailLogs.unshift(record);
    if (this.data.inquiryEmailLogs.length > 250) {
      this.data.inquiryEmailLogs = this.data.inquiryEmailLogs.slice(0, 250);
    }
    await this.persist();
    return record;
  }

  public async updateInquiryEmailLog(
    logId: string,
    updater: (log: InquiryEmailDeliveryLog) => InquiryEmailDeliveryLog
  ): Promise<InquiryEmailDeliveryLog | null> {
    if (!Array.isArray(this.data.inquiryEmailLogs)) return null;
    const idx = this.data.inquiryEmailLogs.findIndex((item) => item.id === logId);
    if (idx === -1) return null;
    const updated = updater(this.data.inquiryEmailLogs[idx]);
    this.data.inquiryEmailLogs[idx] = updated;
    await this.persist();
    return updated;
  }

  // Ice Cream Machinery Page Manager (Layout + 3 Independent Cinematic Videos)
  public getIceCreamPageManagerState(): IceCreamPageManagerState {
    const defaults = createDefaultIceCreamPageManagerState();
    const raw = this.data.iceCreamPageManager;
    if (!raw || typeof raw !== 'object') {
      return defaults;
    }
    const published = sanitizeIceCreamPageLayoutConfig(raw.published, defaults.published);
    const draft = sanitizeIceCreamPageLayoutConfig(raw.draft, published);
    return {
      draft,
      published,
      hasUnpublishedChanges: Boolean(raw.hasUnpublishedChanges),
      updatedAt: raw.updatedAt || defaults.updatedAt,
      updatedBy: raw.updatedBy || defaults.updatedBy,
      publishedAt: raw.publishedAt || defaults.publishedAt,
      publishedBy: raw.publishedBy || defaults.publishedBy,
    };
  }

  public getPublishedIceCreamPageConfig(): IceCreamPageLayoutConfig {
    return this.getIceCreamPageManagerState().published;
  }

  public async saveIceCreamPageManagerConfig(
    incomingConfig: Partial<IceCreamPageLayoutConfig>,
    mode: 'draft' | 'publish',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<IceCreamPageManagerState> {
    const current = this.getIceCreamPageManagerState();
    const sanitized = sanitizeIceCreamPageLayoutConfig(incomingConfig, current.draft);
    const now = new Date().toISOString();

    const nextState: IceCreamPageManagerState =
      mode === 'publish'
        ? {
            draft: JSON.parse(JSON.stringify(sanitized)),
            published: JSON.parse(JSON.stringify(sanitized)),
            hasUnpublishedChanges: false,
            updatedAt: now,
            updatedBy: actorName,
            publishedAt: now,
            publishedBy: actorName,
          }
        : {
            draft: JSON.parse(JSON.stringify(sanitized)),
            published: current.published,
            hasUnpublishedChanges: true,
            updatedAt: now,
            updatedBy: actorName,
            publishedAt: current.publishedAt,
            publishedBy: current.publishedBy,
          };

    this.data.iceCreamPageManager = nextState;
    await this.addAuditLog(
      actorName,
      actorRole,
      mode === 'publish' ? 'ICE_CREAM_PAGE_PUBLISHED' : 'ICE_CREAM_PAGE_DRAFT_SAVED',
      'IceCreamPageManager',
      'ice-cream-machine',
      `${mode === 'publish' ? 'Published' : 'Saved draft'} Ice Cream Machinery Page layout and 3-section video configuration.`
    );
    await this.persist();
    return nextState;
  }

  public async removeIceCreamSectionVideo(
    slotKey: IceCreamSectionKey,
    mode: 'draft' | 'publish',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<IceCreamPageManagerState> {
    if (!ICE_CREAM_SECTION_KEYS.includes(slotKey)) {
      throw new Error(`Invalid Ice Cream video section key "${slotKey}".`);
    }
    const current = this.getIceCreamPageManagerState();
    const nextDraft: IceCreamPageLayoutConfig = JSON.parse(JSON.stringify(current.draft));
    const slot = nextDraft.sections[slotKey];
    slot.video = {
      ...slot.video,
      sourceType: 'none',
      videoUrl: '',
      fileName: undefined,
      format: undefined,
      fileSizeBytes: null,
      durationSec: null,
      width: null,
      height: null,
      embedUrl: '',
      embedProvider: null,
      desktopPosterUrl: slot.video.desktopPosterUrl || ICE_CREAM_VIDEO_SLOT_META[slotKey].defaultPoster,
    };
    return this.saveIceCreamPageManagerConfig(nextDraft, mode, actorName, actorRole);
  }

  // 3D Cinematic Chef Welcome Experience Manager (Draft / Publish / Version Rollback)
  public getChefWelcomeManagerState(): ChefWelcomeManagerState {
    const defaults = createDefaultChefWelcomeManagerState(this.data.settings?.logoUrl);
    const raw = this.data.chefWelcomeManager;
    if (!raw || typeof raw !== 'object') {
      return defaults;
    }
    const published = sanitizeChefWelcomeConfig(raw.published, defaults.published);
    const draft = sanitizeChefWelcomeConfig(raw.draft, published);
    const rawVersions = Array.isArray(raw.versions) ? raw.versions : defaults.versions;
    const versions: ChefWelcomeVersionEntry[] = rawVersions
      .filter((v) => v && typeof v === 'object' && v.versionId && v.snapshot)
      .slice(0, 20)
      .map((v, idx) => ({
        versionId: String(v.versionId),
        versionNumber: Number(v.versionNumber) || idx + 1,
        savedAt: String(v.savedAt || defaults.updatedAt),
        savedBy: String(v.savedBy || 'Super Admin'),
        actorRole: String(v.actorRole || 'super_admin'),
        action: v.action === 'restore' ? 'restore' : 'publish',
        note: v.note ? String(v.note).slice(0, 200) : undefined,
        snapshot: sanitizeChefWelcomeConfig(v.snapshot, defaults.published),
      }));

    return {
      draft,
      published,
      hasUnpublishedChanges: Boolean(raw.hasUnpublishedChanges),
      versions: versions.length > 0 ? versions : defaults.versions,
      updatedAt: raw.updatedAt || defaults.updatedAt,
      updatedBy: raw.updatedBy || defaults.updatedBy,
      publishedAt: raw.publishedAt || defaults.publishedAt,
      publishedBy: raw.publishedBy || defaults.publishedBy,
    };
  }

  public getPublishedChefWelcomeConfig(): ChefWelcomeConfig {
    return this.getChefWelcomeManagerState().published;
  }

  public async saveChefWelcomeManagerConfig(
    incomingConfig: Partial<ChefWelcomeConfig>,
    mode: 'draft' | 'publish',
    actorName = 'Super Admin',
    actorRole = 'super_admin',
    note?: string
  ): Promise<ChefWelcomeManagerState> {
    const current = this.getChefWelcomeManagerState();
    const sanitized = sanitizeChefWelcomeConfig(incomingConfig, current.draft);
    const now = new Date().toISOString();

    let nextVersions = [...current.versions];
    if (mode === 'publish') {
      const maxVer = nextVersions.reduce((acc, item) => Math.max(acc, Number(item.versionNumber) || 0), 0);
      const entry: ChefWelcomeVersionEntry = {
        versionId: `ver-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        versionNumber: maxVer + 1,
        savedAt: now,
        savedBy: actorName,
        actorRole,
        action: 'publish',
        note: note ? String(note).trim().slice(0, 200) : 'Published updated 3D Chef Welcome Experience',
        snapshot: JSON.parse(JSON.stringify(sanitized)),
      };
      nextVersions = [entry, ...nextVersions].slice(0, 20);
    }

    const nextState: ChefWelcomeManagerState =
      mode === 'publish'
        ? {
            draft: JSON.parse(JSON.stringify(sanitized)),
            published: JSON.parse(JSON.stringify(sanitized)),
            hasUnpublishedChanges: false,
            versions: nextVersions,
            updatedAt: now,
            updatedBy: actorName,
            publishedAt: now,
            publishedBy: actorName,
          }
        : {
            draft: JSON.parse(JSON.stringify(sanitized)),
            published: current.published,
            hasUnpublishedChanges: true,
            versions: nextVersions,
            updatedAt: now,
            updatedBy: actorName,
            publishedAt: current.publishedAt,
            publishedBy: current.publishedBy,
          };

    this.data.chefWelcomeManager = nextState;
    await this.addAuditLog(
      actorName,
      actorRole,
      mode === 'publish' ? 'CHEF_WELCOME_PUBLISHED' : 'CHEF_WELCOME_DRAFT_SAVED',
      'ChefWelcomeManager',
      'chef-welcome',
      `${mode === 'publish' ? 'Published' : 'Saved draft'} 3D Cinematic Chef Welcome Experience configuration.`
    );
    await this.persist();
    return nextState;
  }

  public async restoreChefWelcomeVersion(
    versionId: string,
    mode: 'draft' | 'publish',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ChefWelcomeManagerState> {
    const current = this.getChefWelcomeManagerState();
    const target = current.versions.find((v) => v.versionId === versionId);
    if (!target) {
      throw new Error('Requested welcome experience version was not found.');
    }
    const restoredSnapshot = sanitizeChefWelcomeConfig(target.snapshot, current.published);
    const now = new Date().toISOString();

    let nextVersions = [...current.versions];
    if (mode === 'publish') {
      const maxVer = nextVersions.reduce((acc, item) => Math.max(acc, Number(item.versionNumber) || 0), 0);
      const restoreEntry: ChefWelcomeVersionEntry = {
        versionId: `ver-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        versionNumber: maxVer + 1,
        savedAt: now,
        savedBy: actorName,
        actorRole,
        action: 'restore',
        note: `Restored from Version #${target.versionNumber}`,
        snapshot: JSON.parse(JSON.stringify(restoredSnapshot)),
      };
      nextVersions = [restoreEntry, ...nextVersions].slice(0, 20);
    }

    const nextState: ChefWelcomeManagerState =
      mode === 'publish'
        ? {
            draft: JSON.parse(JSON.stringify(restoredSnapshot)),
            published: JSON.parse(JSON.stringify(restoredSnapshot)),
            hasUnpublishedChanges: false,
            versions: nextVersions,
            updatedAt: now,
            updatedBy: actorName,
            publishedAt: now,
            publishedBy: actorName,
          }
        : {
            draft: JSON.parse(JSON.stringify(restoredSnapshot)),
            published: current.published,
            hasUnpublishedChanges: true,
            versions: nextVersions,
            updatedAt: now,
            updatedBy: actorName,
            publishedAt: current.publishedAt,
            publishedBy: current.publishedBy,
          };

    this.data.chefWelcomeManager = nextState;
    await this.addAuditLog(
      actorName,
      actorRole,
      mode === 'publish' ? 'CHEF_WELCOME_VERSION_RESTORED_LIVE' : 'CHEF_WELCOME_VERSION_RESTORED_DRAFT',
      'ChefWelcomeManager',
      versionId,
      `Restored 3D Chef Welcome Experience to Version #${target.versionNumber} (${mode}).`
    );
    await this.persist();
    return nextState;
  }

  public getWhatsAppSettings(): WhatsAppChatSettings {
    const { sanitized } = validateAndSanitizeWhatsAppSettings(
      this.data.settings.whatsappChat,
      DEFAULT_WHATSAPP_CHAT_SETTINGS
    );
    return sanitized;
  }

  public async updateWhatsAppSettings(
    updates: Partial<WhatsAppChatSettings>,
    actorName = 'Super Admin'
  ): Promise<{ settings: WebsiteSettings; whatsappChat: WhatsAppChatSettings }> {
    const current = this.getWhatsAppSettings();
    const { valid, errors, sanitized } = validateAndSanitizeWhatsAppSettings(
      { ...current, ...updates },
      current
    );
    if (!valid) {
      throw new Error(errors.join(' '));
    }

    const updatedWa: WhatsAppChatSettings = {
      ...sanitized,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.settings = {
      ...this.data.settings,
      whatsappChat: updatedWa,
    };

    await this.addAuditLog(
      actorName,
      'Super Admin',
      'WHATSAPP_SETTINGS_UPDATED',
      'WebsiteSettings',
      'whatsappChat',
      `Updated WhatsApp Live Chat settings (enabled=${updatedWa.enabled}, number=${updatedWa.phoneNumber}, position=${updatedWa.position}, speed=${updatedWa.animationSpeedSeconds}s)`
    );
    await this.persist();
    return { settings: this.getSettings(), whatsappChat: updatedWa };
  }

  public async resetWhatsAppSettings(
    actorName = 'Super Admin'
  ): Promise<{ settings: WebsiteSettings; whatsappChat: WhatsAppChatSettings }> {
    const resetWa: WhatsAppChatSettings = {
      ...DEFAULT_WHATSAPP_CHAT_SETTINGS,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.settings = {
      ...this.data.settings,
      whatsappChat: resetWa,
    };

    await this.addAuditLog(
      actorName,
      'Super Admin',
      'WHATSAPP_SETTINGS_RESET',
      'WebsiteSettings',
      'whatsappChat',
      `Reset WhatsApp Live Chat settings to official KitchKraft defaults (${resetWa.phoneNumber})`
    );
    await this.persist();
    return { settings: this.getSettings(), whatsappChat: resetWa };
  }

  public async updateSettings(updates: Partial<WebsiteSettings>, actorName = 'Admin'): Promise<WebsiteSettings> {
    const sanitized: Partial<WebsiteSettings> = { ...updates };
    delete (sanitized as any).adminName;

    // Never allow non-validated or accidental overwrites of whatsappChat from general settings updates
    let resolvedWhatsApp = this.getWhatsAppSettings();
    if (sanitized.whatsappChat && typeof sanitized.whatsappChat === 'object') {
      const checked = validateAndSanitizeWhatsAppSettings(
        { ...resolvedWhatsApp, ...sanitized.whatsappChat },
        resolvedWhatsApp
      );
      if (checked.valid) {
        resolvedWhatsApp = checked.sanitized;
      }
    }

    // Never allow non-validated or accidental overwrites of digitalHeader from general settings updates
    let resolvedDigitalHeader = this.getDigitalHeaderSettings();
    if (sanitized.digitalHeader && typeof sanitized.digitalHeader === 'object') {
      const checkedHeader = validateAndSanitizeDigitalHeaderSettings(
        { ...resolvedDigitalHeader, ...sanitized.digitalHeader },
        resolvedDigitalHeader
      );
      if (checkedHeader.valid) {
        resolvedDigitalHeader = checkedHeader.sanitized;
      }
    }

    // Never allow non-validated or accidental overwrites of dashboardDesign from general settings updates
    let resolvedDashboardDesign = this.getDashboardDesignSettings();
    if (sanitized.dashboardDesign && typeof sanitized.dashboardDesign === 'object') {
      const checkedDesign = validateAndSanitizeDashboardDesignSettings(
        { ...resolvedDashboardDesign, ...sanitized.dashboardDesign },
        resolvedDashboardDesign
      );
      if (checkedDesign.valid) {
        resolvedDashboardDesign = checkedDesign.sanitized;
      }
    }

    const merged: WebsiteSettings = {
      ...this.data.settings,
      ...sanitized,
      whatsappChat: resolvedWhatsApp,
      digitalHeader: resolvedDigitalHeader,
      dashboardDesign: resolvedDashboardDesign,
    };

    // Keep legacy address aliases aligned with Manufacturing Unit address
    if (typeof sanitized.manufacturingUnitAddress === 'string' && sanitized.manufacturingUnitAddress.trim()) {
      const singleLine = sanitized.manufacturingUnitAddress.replace(/\n+/g, ', ').trim();
      merged.factoryAddress = singleLine;
      merged.address = singleLine;
    }

    this.data.settings = merged;
    await this.addAuditLog(actorName, 'Admin', 'SETTINGS_UPDATED', 'WebsiteSettings', 'main', 'Updated company profile, addresses, contact details, or banking configurations');
    await this.persist();
    return this.getSettings();
  }

  // --- Categories & Products ---
  public getCategories(): Category[] {
    const activeProducts = this.data.products.filter((p) => !p.archived);
    return this.data.categories.map((cat) => ({
      ...cat,
      itemCount: activeProducts.filter((p) => p.categoryId === cat.id).length,
    }));
  }

  public async saveCategory(
    input: Partial<Category> & { id?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<Category> {
    const name = String(input.name || '').trim();
    if (!name || name.length < 2) {
      throw new Error('Category name is required (minimum 2 characters).');
    }
    const slug =
      String(input.slug || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const now = new Date().toISOString();
    const existingIdx = input.id ? this.data.categories.findIndex((c) => c.id === input.id) : -1;

    if (existingIdx === -1) {
      const id = (input.id && String(input.id).trim()) || slug || `cat-${Date.now()}`;
      if (this.data.categories.some((c) => c.id === id || c.slug.toLowerCase() === slug.toLowerCase())) {
        throw new Error(`Category with slug or ID "${id}" already exists.`);
      }
      const created: Category = {
        id,
        name,
        slug,
        description: String(input.description || '').trim() || `${name} commercial equipment range`,
        itemCount: 0,
        iconName: input.iconName || 'Boxes',
        bannerImage: input.bannerImage ? sanitizeAssetUrl(input.bannerImage) : '',
        createdAt: now,
        updatedAt: now,
      };
      this.data.categories.push(created);
      await this.addAuditLog(actorName, actorRole, 'CATEGORY_CREATED', 'Category', created.id, `Created product category "${created.name}"`);
      await this.persist();
      return created;
    }

    const existing = this.data.categories[existingIdx];
    const updated: Category = {
      ...existing,
      name,
      slug: slug || existing.slug,
      description: input.description !== undefined ? String(input.description).trim() : existing.description,
      iconName: input.iconName !== undefined ? input.iconName : existing.iconName,
      bannerImage: input.bannerImage !== undefined ? sanitizeAssetUrl(input.bannerImage) : existing.bannerImage,
      updatedAt: now,
    };
    this.data.categories[existingIdx] = updated;
    // Sync categoryName across all linked products in the central database
    for (const p of this.data.products) {
      if (p.categoryId === updated.id) {
        p.categoryName = updated.name;
      }
    }
    await this.addAuditLog(actorName, actorRole, 'CATEGORY_UPDATED', 'Category', updated.id, `Updated product category "${updated.name}"`);
    await this.persist();
    return updated;
  }

  public async deleteCategory(id: string, actorName = 'Super Admin', actorRole = 'super_admin'): Promise<boolean> {
    const idx = this.data.categories.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    const linked = this.data.products.filter((p) => p.categoryId === id && !p.archived);
    if (linked.length > 0) {
      throw new Error(
        `Cannot delete category "${this.data.categories[idx].name}" because ${linked.length} active product(s) are assigned to it. Reassign or archive those products first.`
      );
    }
    const removed = this.data.categories.splice(idx, 1)[0];
    await this.addAuditLog(actorName, actorRole, 'CATEGORY_DELETED', 'Category', id, `Deleted product category "${removed.name}"`);
    await this.persist();
    return true;
  }

  private hydrateProductStock(product: Product, reservedMap?: Map<string, number>): Product {
    const rMap = reservedMap || computeReservedStockByProduct(this.data.orders || []);
    const reservedStock = rMap.get(product.id) || 0;
    const availableStock = computeAvailableStock(product, reservedStock);
    const productStatus = resolveProductStatus(product);
    return {
      ...product,
      reservedStock,
      availableStock,
      productStatus,
    };
  }

  public getProducts(): Product[] {
    const reservedMap = computeReservedStockByProduct(this.data.orders || []);
    return this.data.products.map((p) => this.hydrateProductStock(p, reservedMap));
  }

  public getProductById(id: string): Product | undefined {
    const found = this.data.products.find((p) => p.id === id);
    return found ? this.hydrateProductStock(found) : undefined;
  }

  public appendProductHistory(entry: Omit<ProductHistoryEntry, 'id' | 'timestamp'>): ProductHistoryEntry {
    if (!Array.isArray(this.data.productHistory)) this.data.productHistory = [];
    const rec: ProductHistoryEntry = {
      id: `ph-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.productHistory.unshift(rec);
    if (this.data.productHistory.length > 1000) {
      this.data.productHistory = this.data.productHistory.slice(0, 1000);
    }
    return rec;
  }

  public getProductHistory(filters?: { productId?: string; eventType?: string; limit?: number }): ProductHistoryEntry[] {
    let list = this.data.productHistory || [];
    if (filters?.productId) {
      list = list.filter((e) => e.productId === filters.productId);
    }
    if (filters?.eventType && filters.eventType !== 'all') {
      list = list.filter((e) => e.eventType === filters.eventType);
    }
    const limit = Math.min(500, Math.max(1, Number(filters?.limit || 200)));
    return list.slice(0, limit);
  }

  public getProductReferences(productId: string): ProductReferenceSummary {
    const prod = this.data.products.find((p) => p.id === productId);
    const skuLower = String(prod?.sku || '').trim().toLowerCase();
    const matchesItem = (item: { productId?: string; sku?: string }) =>
      item.productId === productId || (skuLower && String(item.sku || '').trim().toLowerCase() === skuLower);

    const sampleDocuments: string[] = [];

    const invMatches = (this.data.invoices || []).filter((inv) => (inv.items || []).some(matchesItem));
    invMatches.slice(0, 3).forEach((inv) => sampleDocuments.push(`Invoice ${inv.invoiceNumber}`));

    const quotMatches = (this.data.quotations || []).filter((q) => (q.items || []).some(matchesItem));
    quotMatches.slice(0, 3).forEach((q) => sampleDocuments.push(`Quotation ${q.quotationNumber}`));

    const orderMatches = (this.data.orders || []).filter((o) => (o.items || []).some(matchesItem));
    orderMatches.slice(0, 3).forEach((o) => sampleDocuments.push(`Order ${o.orderNumber}`));

    const poMatches = (this.data.purchaseOrders || []).filter((po) =>
      (po.items || []).some((it: any) => matchesItem({ productId: it.productId, sku: it.sku }))
    );
    poMatches.slice(0, 2).forEach((po) => sampleDocuments.push(`PO ${po.poNumber}`));

    const challanMatches = (this.data.deliveryChallans || []).filter((c) =>
      (c.items || []).some((it: any) => matchesItem({ productId: it.productId, sku: it.sku }))
    );
    challanMatches.slice(0, 2).forEach((c) => sampleDocuments.push(`Challan ${c.challanNumber}`));

    const totalReferences =
      invMatches.length + quotMatches.length + orderMatches.length + poMatches.length + challanMatches.length;

    return {
      productId,
      invoicesCount: invMatches.length,
      quotationsCount: quotMatches.length,
      ordersCount: orderMatches.length,
      purchaseOrdersCount: poMatches.length,
      challansCount: challanMatches.length,
      totalReferences,
      canHardDelete: totalReferences === 0,
      sampleDocuments,
    };
  }

  public async saveProduct(
    product: Partial<Product> & { id?: string },
    actorName = 'Admin',
    options?: {
      actorRole?: string;
      permissions?: EmployeePermission[];
      isSuperAdmin?: boolean;
    }
  ): Promise<{ product: Product; blockedFields?: string[] }> {
    const actorRole = options?.actorRole || 'super_admin';
    const isSuperAdmin = options?.isSuperAdmin ?? (actorRole === 'super_admin' || actorRole === 'admin');
    const isNew = !product.id || !this.data.products.some((p) => p.id === product.id);
    const now = new Date().toISOString();

    const existingProduct = !isNew
      ? this.data.products.find((p) => p.id === product.id)
      : undefined;
    const validationTarget = existingProduct ? { ...existingProduct, ...product } : product;

    const validation = validateProductPayload(validationTarget, this.data.products, {
      isNew,
      ignoreProductId: isNew ? undefined : product.id,
    });
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    let saved: Product;
    let blockedFields: string[] = [];

    if (isNew) {
      const normalizedCatId =
        product.categoryId === LEGACY_CUSTOM_FABRICATION_CATEGORY_ID
          ? INDUSTRIAL_MACHINERY_CATEGORY_ID
          : product.categoryId || INDUSTRIAL_MACHINERY_CATEGORY_ID;
      const resolvedCat = this.data.categories.find((c) => c.id === normalizedCatId);
      const numericPrice = product.price !== undefined ? Math.max(0, Number(product.price) || 0) : 0;
      const resolvedStatus = resolveProductStatus(product);
      const resolvedVisibility = statusToVisibility(resolvedStatus);
      const resolvedPurchaseMode =
        product.purchaseMode ||
        (product.priceDisplaySetting === 'enquiry_only'
          ? 'request_quote'
          : product.priceDisplaySetting === 'price_on_request'
          ? 'price_on_request'
          : numericPrice > 0 && !product.isQuotationOnly
          ? 'add_to_cart'
          : 'price_on_request');
      const existingCategoryCount = this.data.products.filter((p) => p.categoryId === normalizedCatId).length;
      const openingQty = Math.max(
        0,
        Math.round(Number(product.openingStock ?? product.stockQuantity ?? 0) || 0)
      );

      const canSetPurchasePrice =
        isSuperAdmin || Boolean(options?.permissions?.includes('products.purchase_price'));
      const canSetGstHsn = isSuperAdmin || Boolean(options?.permissions?.includes('products.gst_hsn'));
      const canSet3D = isSuperAdmin || Boolean(options?.permissions?.includes('showroom3d.manage'));

      const safeImages = Array.isArray(product.images)
        ? product.images.map((img) => sanitizeAssetUrl(img)).filter(Boolean)
        : [];

      saved = {
        id: product.id || `prod-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: String(product.name || 'New Commercial Equipment').trim(),
        sku:
          String(product.sku || '').trim() ||
          `KK-SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        modelNumber:
          String(product.modelNumber || '').trim() ||
          `KK-MOD-${Math.floor(100 + Math.random() * 900)}`,
        categoryId: normalizedCatId,
        categoryName:
          normalizedCatId === INDUSTRIAL_MACHINERY_CATEGORY_ID
            ? INDUSTRIAL_MACHINERY_CATEGORY_NAME
            : product.categoryName || resolvedCat?.name || INDUSTRIAL_MACHINERY_CATEGORY_NAME,
        subcategory: product.subcategory ?? '',
        brand: String(product.brand || 'KitchKraft Industries').trim(),
        hsnCode: canSetGstHsn ? String(product.hsnCode || '84198120').trim() : '84198120',
        price: numericPrice,
        discountPrice:
          product.discountPrice !== undefined && product.discountPrice !== null && String(product.discountPrice) !== ''
            ? Number(product.discountPrice)
            : undefined,
        purchaseCost:
          canSetPurchasePrice &&
          product.purchaseCost !== undefined &&
          product.purchaseCost !== null &&
          String(product.purchaseCost) !== ''
            ? Math.max(0, Number(product.purchaseCost) || 0)
            : undefined,
        gstRate: canSetGstHsn ? Number(product.gstRate ?? 18) : 18,
        discountPercent: Number(product.discountPercent) || 0,
        purchaseMode: resolvedPurchaseMode,
        priceDisplaySetting:
          product.priceDisplaySetting ||
          (resolvedPurchaseMode === 'add_to_cart'
            ? 'show_price'
            : resolvedPurchaseMode === 'request_quote'
            ? 'enquiry_only'
            : 'price_on_request'),
        availability: product.availability || (openingQty > 0 ? 'In Stock' : 'Made to Order'),
        visibility: resolvedVisibility,
        productStatus: resolvedStatus,
        materialGrade: product.materialGrade ?? 'SS 304 (Food Grade)',
        dimensions: product.dimensions ?? '',
        lengthValue: product.lengthValue ? Number(product.lengthValue) : undefined,
        breadthValue: product.breadthValue ? Number(product.breadthValue) : undefined,
        heightValue: product.heightValue ? Number(product.heightValue) : undefined,
        dimensionUnit: product.dimensionUnit || 'mm',
        capacity: product.capacity ?? '',
        powerFuelType: product.powerFuelType ?? '3-Phase Electric',
        motorPower: product.motorPower ?? '',
        powerSupply: product.powerSupply ?? '415V AC, 50 Hz, 3-Phase',
        weight: product.weight ?? '',
        sheetThickness: product.sheetThickness ?? '16 SWG (1.5mm)',
        warrantyMonths: product.warrantyMonths !== undefined ? Number(product.warrantyMonths) : 12,
        warranty: product.warranty ?? '1 Year Manufacturer Warranty',
        openingStock: openingQty,
        stockQuantity: openingQty,
        lowStockThreshold: product.lowStockThreshold !== undefined ? Math.max(0, Number(product.lowStockThreshold) || 0) : 2,
        warehouseLocation: String(product.warehouseLocation || 'Main Factory Warehouse').trim(),
        unit: product.unit || 'Nos',
        shippingInfo: product.shippingInfo ?? 'Nationwide freight delivery with wooden crate packaging',
        installation: product.installation ?? 'Installation and commissioning support available on request',
        seoTitle: product.seoTitle || product.name,
        seoDescription: product.seoDescription || product.shortDescription || product.description,
        isQuotationOnly: Boolean(
          product.isQuotationOnly ||
            resolvedPurchaseMode === 'price_on_request' ||
            resolvedPurchaseMode === 'request_quote'
        ),
        featured: Boolean(product.featured),
        newArrival: Boolean(product.newArrival),
        archived: false,
        sortOrder:
          typeof product.sortOrder === 'number' && Number.isFinite(product.sortOrder)
            ? product.sortOrder
            : existingCategoryCount + 1,
        shortDescription: product.shortDescription ?? '',
        otherDetails: product.otherDetails ?? '',
        supportedCapacities: Array.isArray(product.supportedCapacities) ? product.supportedCapacities : undefined,
        models: Array.isArray(product.models) ? product.models : [],
        description: product.description || '',
        specifications: product.specifications || {},
        images: safeImages,
        thumbnailUrl: product.thumbnailUrl ? sanitizeAssetUrl(product.thumbnailUrl) : undefined,
        galleryImages: Array.isArray(product.galleryImages)
          ? product.galleryImages.map((img) => sanitizeAssetUrl(img)).filter(Boolean)
          : undefined,
        demoVideoUrl: product.demoVideoUrl ? sanitizeAssetUrl(product.demoVideoUrl) : undefined,
        demoVideoPosterUrl: product.demoVideoPosterUrl ? sanitizeAssetUrl(product.demoVideoPosterUrl) : undefined,
        mediaFitMode: product.mediaFitMode,
        mediaFocalPoint: product.mediaFocalPoint,
        documents: Array.isArray(product.documents) ? product.documents : [],
        showroomEnabled: canSet3D ? product.showroomEnabled !== false : true,
        showroomOrder:
          typeof product.showroomOrder === 'number' && Number.isFinite(product.showroomOrder)
            ? product.showroomOrder
            : undefined,
        model3dUrl: canSet3D && product.model3dUrl ? sanitizeAssetUrl(product.model3dUrl) : '',
        model3dName: canSet3D ? product.model3dName || '' : '',
        model3dSizeBytes: canSet3D && product.model3dSizeBytes ? Number(product.model3dSizeBytes) : undefined,
        model3dArchetype: product.model3dArchetype,
        finish: product.finish || 'Matte Brushed SS 304',
        plannerEnabled: canSet3D ? product.plannerEnabled !== false : false,
        plannerCategory: product.plannerCategory || '',
        plannerDimensions: product.plannerDimensions,
        createdBy: actorName,
        updatedBy: actorName,
        createdAt: now,
        updatedAt: now,
      };
      this.data.products.unshift(saved);
      this.data.categories = migrateCategoriesRemoveCustomFabrication(this.data.categories, this.data.products);

      if (openingQty > 0) {
        this.appendStockMovement({
          productId: saved.id,
          productName: saved.name,
          sku: saved.sku,
          movementType: 'Opening Stock',
          quantityChange: openingQty,
          previousStock: 0,
          newStock: openingQty,
          warehouseLocation: saved.warehouseLocation,
          reason: 'Opening stock recorded during new product creation',
          actorName,
        });
      }

      this.appendProductHistory({
        productId: saved.id,
        productName: saved.name,
        sku: saved.sku,
        eventType: 'Product Created',
        actorName,
        actorRole,
        summary: `Created product ${saved.name} (SKU: ${saved.sku}, Status: ${resolvedStatus}, Price: ₹${saved.price.toLocaleString('en-IN')}, Opening Stock: ${openingQty})`,
      });
      await this.addAuditLog(actorName, actorRole, 'PRODUCT_CREATED', 'Product', saved.id, `Created ${saved.name} (SKU: ${saved.sku})`);
    } else {
      const idx = this.data.products.findIndex((p) => p.id === product.id);
      const existing = this.data.products[idx];
      const { sanitized, blockedFields: blocked } = sanitizeProductUpdateForPermissions(
        existing,
        product,
        options?.permissions,
        isSuperAdmin
      );
      blockedFields = blocked;

      delete (sanitized as any).adminName;
      delete (sanitized as any).id; // Strictly preserve original product ID

      if (sanitized.categoryId === LEGACY_CUSTOM_FABRICATION_CATEGORY_ID) {
        sanitized.categoryId = INDUSTRIAL_MACHINERY_CATEGORY_ID;
        sanitized.categoryName = INDUSTRIAL_MACHINERY_CATEGORY_NAME;
      } else if (sanitized.categoryId) {
        const matchedCat = this.data.categories.find((c) => c.id === sanitized.categoryId);
        if (matchedCat) {
          sanitized.categoryName = matchedCat.name;
        }
      }

      if (Array.isArray(sanitized.images)) {
        sanitized.images = sanitized.images.map((img) => sanitizeAssetUrl(img)).filter(Boolean);
      }
      if (sanitized.thumbnailUrl !== undefined) {
        sanitized.thumbnailUrl = sanitized.thumbnailUrl ? sanitizeAssetUrl(sanitized.thumbnailUrl) : '';
      }
      if (Array.isArray(sanitized.galleryImages)) {
        sanitized.galleryImages = sanitized.galleryImages.map((img) => sanitizeAssetUrl(img)).filter(Boolean);
      }
      if (sanitized.demoVideoUrl !== undefined) {
        sanitized.demoVideoUrl = sanitized.demoVideoUrl ? sanitizeAssetUrl(sanitized.demoVideoUrl) : '';
      }
      if (sanitized.demoVideoPosterUrl !== undefined) {
        sanitized.demoVideoPosterUrl = sanitized.demoVideoPosterUrl
          ? sanitizeAssetUrl(sanitized.demoVideoPosterUrl)
          : '';
      }
      if (sanitized.model3dUrl !== undefined) {
        sanitized.model3dUrl = sanitized.model3dUrl ? sanitizeAssetUrl(sanitized.model3dUrl) : '';
      }

      if (sanitized.productStatus) {
        sanitized.visibility = statusToVisibility(sanitized.productStatus);
      } else if (sanitized.visibility) {
        sanitized.productStatus = resolveProductStatus({ visibility: sanitized.visibility });
      }

      const effectivePrice = Number(sanitized.price ?? existing.price);
      if (sanitized.purchaseMode === 'add_to_cart' && effectivePrice > 0) {
        sanitized.isQuotationOnly = false;
      } else if (
        sanitized.purchaseMode === 'price_on_request' ||
        sanitized.purchaseMode === 'request_quote' ||
        sanitized.priceDisplaySetting === 'enquiry_only' ||
        sanitized.priceDisplaySetting === 'price_on_request'
      ) {
        sanitized.isQuotationOnly = true;
      }

      saved = {
        ...existing,
        ...sanitized,
        id: existing.id,
        stockQuantity: existing.stockQuantity, // Never silently alter stock during product edit
        updatedBy: actorName,
        updatedAt: now,
      };
      this.data.products[idx] = saved;

      const historyDiffs = buildProductDiffHistoryEntries(existing, saved, actorName, actorRole);
      for (const entry of historyDiffs) {
        this.appendProductHistory(entry);
      }

      await this.addAuditLog(
        actorName,
        actorRole,
        'PRODUCT_UPDATED',
        'Product',
        saved.id,
        `Updated ${saved.name} (${saved.sku})${blockedFields.length ? ` [Restricted fields skipped: ${blockedFields.join(', ')}]` : ''}`
      );
    }

    await this.persist();
    return { product: this.hydrateProductStock(saved), blockedFields };
  }

  public async archiveProduct(
    id: string,
    actorName = 'Admin',
    actorRole = 'super_admin',
    reason = 'Archived from Product Management'
  ): Promise<Product | null> {
    const idx = this.data.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    const existing = this.data.products[idx];
    const archivedProd: Product = {
      ...existing,
      archived: true,
      visibility: 'Unpublished',
      productStatus: 'Inactive',
      archivedAt: now,
      archivedBy: actorName,
      archiveReason: reason.trim() || 'Archived from Product Management',
      updatedBy: actorName,
      updatedAt: now,
    };
    this.data.products[idx] = archivedProd;
    this.appendProductHistory({
      productId: archivedProd.id,
      productName: archivedProd.name,
      sku: archivedProd.sku,
      eventType: 'Product Archived',
      actorName,
      actorRole,
      summary: `Archived ${archivedProd.name} (${archivedProd.sku}). Reason: ${archivedProd.archiveReason}`,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'PRODUCT_ARCHIVED',
      'Product',
      archivedProd.id,
      `Archived product ${archivedProd.name} (${archivedProd.sku}). Reason: ${archivedProd.archiveReason}`
    );
    await this.persist();
    return this.hydrateProductStock(archivedProd);
  }

  public async restoreProduct(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<Product | null> {
    const idx = this.data.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    const existing = this.data.products[idx];
    const restored: Product = {
      ...existing,
      archived: false,
      visibility: 'Published',
      productStatus: 'Active',
      archivedAt: undefined,
      archivedBy: undefined,
      archiveReason: undefined,
      updatedBy: actorName,
      updatedAt: now,
    };
    this.data.products[idx] = restored;
    this.appendProductHistory({
      productId: restored.id,
      productName: restored.name,
      sku: restored.sku,
      eventType: 'Product Restored',
      actorName,
      actorRole,
      summary: `Restored archived product ${restored.name} (${restored.sku}) back to Active catalog`,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'PRODUCT_RESTORED',
      'Product',
      restored.id,
      `Restored product ${restored.name} (${restored.sku})`
    );
    await this.persist();
    return this.hydrateProductStock(restored);
  }

  public async reorderProducts(
    updates: Array<{ id: string; sortOrder: number }>,
    actorName = 'Admin'
  ): Promise<Product[]> {
    const map = new Map(updates.map((u) => [u.id, Number(u.sortOrder)]));
    const now = new Date().toISOString();
    this.data.products = this.data.products.map((p) => {
      if (map.has(p.id)) {
        return { ...p, sortOrder: map.get(p.id), updatedAt: now };
      }
      return p;
    });
    await this.addAuditLog(
      actorName,
      'Admin',
      'PRODUCTS_REORDERED',
      'Product',
      'batch',
      `Updated display order for ${updates.length} products`
    );
    await this.persist();
    return this.getProducts();
  }

  public async duplicateProduct(id: string, actorName = 'Admin', actorRole = 'super_admin'): Promise<Product> {
    const orig = this.data.products.find((p) => p.id === id);
    if (!orig) throw new Error(`Product ${id} not found to duplicate`);
    const now = new Date().toISOString();
    const newId = `prod-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    let copyIndex = 1;
    let newSku = `${orig.sku}-COPY`;
    while (this.data.products.some((p) => p.sku.toLowerCase() === newSku.toLowerCase())) {
      copyIndex += 1;
      newSku = `${orig.sku}-COPY-${copyIndex}`;
    }
    const duplicated: Product = {
      ...orig,
      id: newId,
      name: `${orig.name} (Copy)`,
      sku: newSku,
      openingStock: 0,
      stockQuantity: 0,
      archived: false,
      archivedAt: undefined,
      archivedBy: undefined,
      archiveReason: undefined,
      visibility: 'Draft',
      productStatus: 'Draft',
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    this.data.products.unshift(duplicated);
    this.appendProductHistory({
      productId: duplicated.id,
      productName: duplicated.name,
      sku: duplicated.sku,
      eventType: 'Product Created',
      actorName,
      actorRole,
      summary: `Duplicated from ${orig.name} (${orig.sku}) as Draft`,
    });
    await this.addAuditLog(actorName, actorRole, 'PRODUCT_DUPLICATED', 'Product', duplicated.id, `Duplicated from ${orig.name} (${orig.sku})`);
    await this.persist();
    return this.hydrateProductStock(duplicated);
  }

  public async deleteProduct(
    id: string,
    actorName = 'Admin',
    actorRole = 'super_admin',
    options?: { permanent?: boolean; reason?: string }
  ): Promise<{ deleted: boolean; archived: boolean; product?: Product; references: ProductReferenceSummary }> {
    const idx = this.data.products.findIndex((p) => p.id === id);
    if (idx === -1) {
      return {
        deleted: false,
        archived: false,
        references: this.getProductReferences(id),
      };
    }

    const references = this.getProductReferences(id);
    // Strictly prefer soft archiving, and NEVER permanently delete products linked to invoices, quotations, orders, POs, or challans
    if (!options?.permanent || !references.canHardDelete) {
      const archived = await this.archiveProduct(
        id,
        actorName,
        actorRole,
        options?.reason ||
          (references.totalReferences > 0
            ? `Auto-archived to preserve ${references.totalReferences} linked transaction(s)`
            : 'Archived by authorized staff')
      );
      return { deleted: false, archived: true, product: archived || undefined, references };
    }

    const removed = this.data.products.splice(idx, 1)[0];
    this.appendProductHistory({
      productId: id,
      productName: removed.name,
      sku: removed.sku,
      eventType: 'Product Archived',
      actorName,
      actorRole,
      summary: `Permanently removed unreferenced product ${removed.name} (${removed.sku})`,
    });
    await this.addAuditLog(actorName, actorRole, 'PRODUCT_DELETED', 'Product', id, `Permanently removed unreferenced product ${removed.name} (${removed.sku})`);
    await this.persist();
    return { deleted: true, archived: false, references };
  }

  // --- Orders ---
  public getOrders(): Order[] {
    // Re-derive payment + delivery facts from the verified ledger on every read so
    // Admin, Accounts, Sales Manager and Customer views can never display a stale
    // "Pending" status for a payment that was already confirmed.
    for (const order of this.data.orders || []) {
      const linkedTx = (this.data.centralPaymentTransactions || []).filter((t) => t.orderId === order.id);
      if (linkedTx.length > 0 || order.paymentStatus === 'Approved') {
        try {
          const facts = deriveOrderPaymentFacts(order, linkedTx);
          if (facts.isFullyPaid && order.paymentStatus !== 'Approved') order.paymentStatus = 'Approved';
          if (
            facts.isFullyPaid &&
            ['Pending Payment', 'Payment Submitted', 'Payment Under Review', 'Payment Rejected'].includes(order.orderStatus)
          ) {
            order.orderStatus = 'Confirmed';
          }
        } catch {
          // Never let a derived read break order listing.
        }
      }
    }
    return this.data.orders;
  }

  public getOrderById(id: string): Order | undefined {
    return this.data.orders.find((o) => o.id === id || o.orderNumber === id);
  }

  public async createOrder(orderData: Partial<Order>): Promise<Order> {
    this.data.orderSequence += 1;
    const orderNumber = `KK-ORD-${getCurrentFinancialYear()}-${String(this.data.orderSequence).padStart(3, '0')}`;
    const now = new Date().toISOString();
    const orderId = `ord-${Date.now()}`;
    const initialHistoryEntry: OrderStatusHistoryEntry = {
      id: `osh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Pending Payment',
      updatedAt: now,
      updatedBy: orderData.customer?.fullName || 'Customer',
      note: 'Order placed',
    };
    const newOrder: Order = {
      id: orderId,
      orderNumber,
      createdAt: now,
      updatedAt: now,
      customer: orderData.customer!,
      items: orderData.items || [],
      taxableAmount: orderData.taxableAmount || 0,
      cgstAmount: orderData.cgstAmount || 0,
      sgstAmount: orderData.sgstAmount || 0,
      igstAmount: orderData.igstAmount || 0,
      totalGst: orderData.totalGst || 0,
      shippingCharge: orderData.shippingCharge || 0,
      grossAmount: orderData.grossAmount || 0,
      netPayable: orderData.netPayable || 0,
      orderStatus: 'Pending Payment',
      paymentStatus: 'Unpaid',
      statusHistory: [initialHistoryEntry],
      emailNotifications: [],
      notes: orderData.notes,
    };

    // Auto decrement inventory stock
    for (const item of newOrder.items) {
      const p = this.data.products.find((prod) => prod.id === item.productId);
      if (p) {
        p.stockQuantity = Math.max(0, p.stockQuantity - item.quantity);
      }
    }

    this.data.orders.unshift(newOrder);
    await this.addAuditLog(
      newOrder.customer.fullName,
      'Customer',
      'ORDER_PLACED',
      'Order',
      newOrder.id,
      `Placed order ${orderNumber} for ₹${newOrder.netPayable}`
    );
    await this.persist();
    return newOrder;
  }

  public async submitPaymentProof(
    orderId: string,
    proofData: {
      utrNumber: string;
      paymentMethod: 'UPI' | 'NEFT' | 'RTGS' | 'IMPS' | 'Direct Bank Transfer' | 'Razorpay';
      screenshotUrl?: string;
      claimedAmount: number;
      customerName: string;
      customerEmail: string;
      customerPhone: string;
    }
  ): Promise<Order | null> {
    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return null;

    if (
      order.paymentStatus === 'Approved' ||
      order.paymentStatus === 'Refunded' ||
      order.orderStatus === 'Cancelled' ||
      order.orderStatus === 'Delivered'
    ) {
      throw new Error(`Payment proof cannot be submitted for an order with status "${order.orderStatus}" / payment "${order.paymentStatus}".`);
    }

    const safeScreenshotUrl = proofData.screenshotUrl ? sanitizeAssetUrl(proofData.screenshotUrl) : undefined;
    const now = new Date().toISOString();
    const previousStatus = order.orderStatus;
    const paymentProof: PaymentProof = {
      id: `proof-${Date.now()}`,
      orderId: order.id,
      customerName: proofData.customerName,
      customerEmail: proofData.customerEmail,
      customerPhone: proofData.customerPhone,
      amount: proofData.claimedAmount,
      utrNumber: proofData.utrNumber,
      paymentMethod: proofData.paymentMethod,
      screenshotUrl: safeScreenshotUrl,
      submittedAt: now,
      status: 'Pending',
    };

    order.paymentProof = paymentProof;
    order.paymentStatus = 'Submitted';
    order.orderStatus = 'Payment Submitted';
    order.updatedAt = now;
    if (!Array.isArray(order.statusHistory)) order.statusHistory = [];
    order.statusHistory.push({
      id: `osh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Payment Submitted',
      previousStatus,
      updatedAt: now,
      updatedBy: proofData.customerName,
      note: `Payment proof submitted (UTR: ${proofData.utrNumber})`,
    });

    await this.addAuditLog(
      proofData.customerName,
      'Customer',
      'PAYMENT_PROOF_SUBMITTED',
      'Order',
      order.id,
      `Submitted UTR ${proofData.utrNumber} for ₹${proofData.claimedAmount}`
    );
    await this.persist();
    return order;
  }

  public async verifyOrderPayment(
    orderId: string,
    action: 'approve' | 'reject',
    adminNotes: string,
    adminName: string,
    adminId: string
  ): Promise<{ success: boolean; order?: Order; error?: string }> {
    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return { success: false, error: 'Order not found' };

    const claimedAmount = order.paymentProof?.amount || order.netPayable;
    const previousStatus = order.orderStatus;
    const ruleResult = processPaymentVerification({
      currentOrderStatus: order.orderStatus,
      currentPaymentStatus: order.paymentStatus,
      action,
      adminNotes,
      adminId,
      adminName,
      orderTotal: order.netPayable,
      submittedAmount: claimedAmount,
    });

    if (!ruleResult.success) {
      return { success: false, error: ruleResult.error };
    }

    const now = new Date().toISOString();
    // Payment and delivery are independent tracks: approving a payment must NEVER
    // pull an already Dispatched / Delivered order back to "Processing".
    const deliveryLocked = ['Dispatched', 'Delivered'].includes(order.orderStatus);
    order.orderStatus = deliveryLocked && action === 'approve' ? order.orderStatus : ruleResult.newOrderStatus;
    order.paymentStatus = ruleResult.newPaymentStatus;
    order.updatedAt = now;

    if (order.paymentProof) {
      order.paymentProof.status = action === 'approve' ? 'Approved' : 'Rejected';
      order.paymentProof.verifiedBy = `${adminName} (${adminId})`;
      order.paymentProof.verifiedAt = now;
      order.paymentProof.adminNotes = adminNotes;
      if (action === 'reject') {
        order.paymentProof.rejectionReason = adminNotes;
      }
    }

    // If approved and no invoice exists, generate Tax Invoice automatically!
    if (action === 'approve' && !order.invoiceId) {
      const invoice = await this.generateInvoiceForOrder(order, adminName);
      order.invoiceId = invoice.id;
      order.invoiceNumber = invoice.invoiceNumber;
    }

    if (!Array.isArray(order.statusHistory)) order.statusHistory = [];
    order.statusHistory.push({
      id: `osh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: ruleResult.newOrderStatus,
      previousStatus,
      updatedAt: now,
      updatedBy: adminName,
      note: ruleResult.auditMessage,
    });

    await this.addAuditLog(adminName, 'Staff', action === 'approve' ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED', 'Order', order.id, ruleResult.auditMessage);
    await this.persist();
    return { success: true, order };
  }

  public async updateOrderStatus(
    orderId: string,
    status: Order['orderStatus'],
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
    statusEntry: OrderStatusHistoryEntry;
    emailNotification?: OrderEmailNotification;
  } | null> {
    if (!isValidOrderStatus(status)) {
      throw new Error(`Invalid order status "${String(status)}".`);
    }

    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return null;

    // ---- Delivered Order Lock (Module 1.1 / 6) ----
    // Once an order is Delivered it becomes a read-only historical record: normal
    // order-processing actions (status edits, re-dispatch, reopen) are locked so admin,
    // sales manager and accounts cannot accidentally reopen a completed delivery
    // workflow. Complaints operate independently through their own workflow.
    if (order.orderStatus === 'Delivered' || order.deliveryStatus === 'Delivered' || order.deliveredAt) {
      // Idempotent no-op: already Delivered, keep the original delivery timestamp untouched.
      if (status === 'Delivered') {
        return {
          order,
          statusEntry: {
            id: `osh-${Date.now()}-noop`,
            status: 'Delivered',
            previousStatus: order.orderStatus,
            updatedAt: order.deliveredAt || order.updatedAt || new Date().toISOString(),
            updatedBy: order.deliveredBy || adminName,
            note: 'Order already Delivered — delivery timestamp preserved.',
          },
        };
      }
      throw new Error(
        `Order ${order.orderNumber} is Delivered and locked. Normal processing actions are disabled; register or manage complaints through the Complaint workflow.`
      );
    }

    const now = new Date().toISOString();
    const previousStatus = order.orderStatus;
    const cleanCourier = typeof options?.courier === 'string' ? options.courier.trim().slice(0, 120) : '';
    const cleanTracking = typeof options?.trackingNumber === 'string' ? options.trackingNumber.trim().slice(0, 120) : '';
    const cleanEta = typeof options?.estimatedDeliveryDate === 'string' ? options.estimatedDeliveryDate.trim().slice(0, 40) : '';
    const cleanNote = typeof options?.note === 'string' ? options.note.trim().slice(0, 500) : '';

    order.orderStatus = status;
    order.updatedAt = now;
    order.updatedBy = adminName;
    if (cleanCourier) order.trackingCourier = cleanCourier;
    if (cleanTracking) order.trackingNumber = cleanTracking;
    if (cleanEta) order.estimatedDeliveryDate = cleanEta;

    if (status === 'Confirmed' && !order.confirmedAt) {
      order.confirmedAt = now;
    } else if (status === 'Dispatched') {
      order.dispatchedAt = now;
    } else if (status === 'Delivered') {
      // Record the ACTUAL delivery timestamp once (server clock — never client supplied).
      order.deliveredAt = order.deliveredAt || now;
      order.deliveredBy = adminName;
      order.deliveryLocked = true;
    }

    // Keep an explicit, independent delivery lifecycle in sync with the order
    // status. Delivery NEVER touches paymentStatus - payment stays its own track.
    if (status === 'Confirmed' || status === 'Processing') {
      order.deliveryStatus = status === 'Processing' ? 'Processing' : order.deliveryStatus || 'Processing';
    } else if (status === 'Dispatched') {
      order.deliveryStatus = 'Dispatched';
    } else if (status === 'Delivered') {
      order.deliveryStatus = 'Delivered';
      order.deliveredAt = order.deliveredAt || now;
      order.deliveredBy = adminName;
      order.deliveryLocked = true;
    } else if (status === 'Cancelled') {
      order.cancelledAt = now;
      order.cancelledBy = adminName;
    }

    // Keep any linked Delivery Challan in step with the dispatch/delivery event.
    if (status === 'Dispatched' || status === 'Delivered') {
      const linkedChallan = (this.data.deliveryChallans || []).find(
        (c) => (c.orderId && c.orderId === order.id) || (order.challanId && c.id === order.challanId)
      );
      if (linkedChallan && linkedChallan.status !== 'Cancelled') {
        if (status === 'Dispatched' && ['Draft', 'Issued'].includes(linkedChallan.status)) {
          linkedChallan.status = 'Dispatched';
          linkedChallan.dispatchedAt = linkedChallan.dispatchedAt || now;
          linkedChallan.updatedAt = now;
        } else if (status === 'Delivered') {
          linkedChallan.status = 'Delivered';
          linkedChallan.deliveredAt = linkedChallan.deliveredAt || now;
          linkedChallan.updatedAt = now;
        }
      }
    }

    let emailNotification: OrderEmailNotification | undefined;
    const shouldSendEmail = options?.sendEmailNotification !== false;
    if (shouldSendEmail) {
      emailNotification = await sendOrderStatusEmail({
        order,
        status,
        settings: this.data.settings,
        triggeredBy: adminName,
        note: cleanNote || undefined,
      });
      if (!Array.isArray(order.emailNotifications)) order.emailNotifications = [];
      order.emailNotifications.unshift(emailNotification);
      order.lastNotificationSentAt = emailNotification.sentAt;
      order.lastNotificationStatus = emailNotification.deliveryStatus;
    }

    const statusEntry: OrderStatusHistoryEntry = {
      id: `osh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status,
      previousStatus,
      updatedAt: now,
      updatedBy: adminName,
      note: cleanNote || undefined,
      trackingCourier: cleanCourier || (status === 'Dispatched' ? order.trackingCourier : undefined),
      trackingNumber: cleanTracking || (status === 'Dispatched' ? order.trackingNumber : undefined),
      estimatedDeliveryDate: cleanEta || (status === 'Dispatched' ? order.estimatedDeliveryDate : undefined),
      emailNotificationId: emailNotification?.id,
    };

    if (!Array.isArray(order.statusHistory)) order.statusHistory = [];
    order.statusHistory.push(statusEntry);

    const logDetails = [
      `Status updated from ${previousStatus} to ${status}`,
      cleanCourier ? `Courier: ${cleanCourier}` : '',
      cleanTracking ? `Tracking: ${cleanTracking}` : '',
      cleanNote ? `Note: ${cleanNote}` : '',
      emailNotification ? `Email (${emailNotification.recipientEmail}): ${emailNotification.deliveryStatus}` : 'Email skipped',
    ]
      .filter(Boolean)
      .join(' | ');

    await this.addAuditLog(adminName, 'Staff', 'ORDER_STATUS_CHANGED', 'Order', order.id, logDetails);
    await this.persist();
    return { order, statusEntry, emailNotification };
  }

  public async resendOrderStatusEmail(
    orderId: string,
    adminName = 'Admin',
    note?: string
  ): Promise<{ order: Order; emailNotification: OrderEmailNotification } | null> {
    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return null;

    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 500) : undefined;
    const emailNotification = await sendOrderStatusEmail({
      order,
      status: order.orderStatus,
      settings: this.data.settings,
      triggeredBy: adminName,
      note: cleanNote || 'Resent order status update notification',
    });

    if (!Array.isArray(order.emailNotifications)) order.emailNotifications = [];
    order.emailNotifications.unshift(emailNotification);
    order.lastNotificationSentAt = emailNotification.sentAt;
    order.lastNotificationStatus = emailNotification.deliveryStatus;
    order.updatedAt = new Date().toISOString();

    await this.addAuditLog(
      adminName,
      'Staff',
      'ORDER_EMAIL_RESENT',
      'Order',
      order.id,
      `Resent "${order.orderStatus}" notification to ${emailNotification.recipientEmail} (${emailNotification.deliveryStatus})`
    );
    await this.persist();
    return { order, emailNotification };
  }

  // --- Quotations ---
  public getQuotations(): Quotation[] {
    return this.data.quotations;
  }

  public getQuotationById(id: string): Quotation | undefined {
    return this.data.quotations.find((q) => q.id === id || q.quotationNumber === id);
  }

  public async saveQuotation(quoteData: Partial<Quotation>, actorName = 'Sales Executive'): Promise<Quotation> {
    const isNew = !quoteData.id || !this.data.quotations.some((q) => q.id === quoteData.id);
    let saved: Quotation;

    if (isNew) {
      this.data.quotationSequence += 1;
      const quotationNumber = formatDocumentNumber('KK/QT', this.data.quotationSequence, getCurrentFinancialYear(), 4);
      saved = {
        id: `qt-${Date.now()}`,
        quotationNumber,
        createdAt: new Date().toISOString(),
        validUntil: quoteData.validUntil || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        customerName: quoteData.customerName || 'Valued Client',
        companyName: quoteData.companyName || '',
        email: quoteData.email || '',
        phone: quoteData.phone || '',
        billingAddress: quoteData.billingAddress || '',
        shippingAddress: quoteData.shippingAddress || '',
        gstin: quoteData.gstin,
        placeOfSupply: quoteData.placeOfSupply || 'Gujarat',
        isInterState: Boolean(quoteData.isInterState),
        items: quoteData.items || [],
        subtotal: quoteData.subtotal || 0,
        discountAmount: quoteData.discountAmount || 0,
        taxableAmount: quoteData.taxableAmount || 0,
        cgstAmount: quoteData.cgstAmount || 0,
        sgstAmount: quoteData.sgstAmount || 0,
        igstAmount: quoteData.igstAmount || 0,
        freightInstallationCharges: quoteData.freightInstallationCharges || 0,
        grandTotal: quoteData.grandTotal || 0,
        status: quoteData.status || 'Draft',
        paymentTerms: quoteData.paymentTerms || '50% advance along with PO, 50% prior to dispatch.',
        deliveryTerms: quoteData.deliveryTerms || 'Within 10-14 working days Ex-Works.',
        warrantyTerms: quoteData.warrantyTerms || '12 Months comprehensive manufacturer warranty on SS fabrication & components.',
        notes: quoteData.notes,
      };
      this.data.quotations.unshift(saved);
      await this.addAuditLog(actorName, 'Sales', 'QUOTATION_CREATED', 'Quotation', saved.id, `Created quotation ${quotationNumber}`);
    } else {
      const idx = this.data.quotations.findIndex((q) => q.id === quoteData.id);
      saved = { ...this.data.quotations[idx], ...quoteData };
      this.data.quotations[idx] = saved;
      await this.addAuditLog(actorName, 'Sales', 'QUOTATION_UPDATED', 'Quotation', saved.id, `Updated quotation ${saved.quotationNumber}`);
    }

    await this.persist();
    return saved;
  }

  // --- Invoices ---
  private normalizeInvoiceDepositRecord(inv: Invoice): Invoice {
    // Verified ledger payments (paidAmount) and the legacy deposit amount both
    // represent money received. Previously only depositAmount fed the derived
    // payment status, so an invoice with paidAmount > 0 could still read
    // "Payment Pending". Use the effective received amount.
    const paidAmount = Number(inv.paidAmount || 0);
    const depositAmount = Number(inv.depositAmount ?? inv.deposit_amount ?? 0);
    const received = Math.max(Number.isFinite(paidAmount) ? paidAmount : 0, Number.isFinite(depositAmount) ? depositAmount : 0);
    // A cancelled invoice keeps its historical payment snapshot untouched -
    // never flip its payment status based on derived amounts.
    if (inv.status === 'Cancelled') {
      return inv;
    }
    const summary = resolveInvoiceDepositFields(inv);
    const derivedStatus = calculateDepositSummary(inv.grandTotal, received).paymentStatus;
    const effectiveStatus = derivedStatus;
    const effectiveDeposit = Math.min(Number(inv.grandTotal) || 0, received);
    const effectiveRemaining = roundCurrency(Math.max(0, (Number(inv.grandTotal) || 0) - effectiveDeposit));
    if (
      inv.depositAmount === effectiveDeposit &&
      inv.remainingBalance === effectiveRemaining &&
      inv.paymentStatus === effectiveStatus &&
      inv.deposit_amount === effectiveDeposit &&
      inv.remaining_balance === effectiveRemaining &&
      inv.payment_status === effectiveStatus
    ) {
      return inv;
    }
    inv.depositAmount = effectiveDeposit;
    inv.remainingBalance = effectiveRemaining;
    inv.paymentStatus = effectiveStatus;
    inv.deposit_amount = effectiveDeposit;
    inv.remaining_balance = effectiveRemaining;
    inv.payment_status = effectiveStatus;
    return inv;
  }

  public getInvoices(): Invoice[] {
    return this.data.invoices.map((inv) => this.normalizeInvoiceDepositRecord(inv));
  }

  public getInvoiceById(id: string): Invoice | undefined {
    const found = this.data.invoices.find((inv) => inv.id === id || inv.invoiceNumber === id);
    return found ? this.normalizeInvoiceDepositRecord(found) : undefined;
  }

  public getInvoicePayments(invoiceId: string): PaymentLedgerEntry[] {
    const inv = this.getInvoiceById(invoiceId);
    if (!inv) return [];
    return (this.data.paymentEntries || []).filter(
      (entry) =>
        entry.type === 'Received' &&
        entry.referenceType === 'Invoice' &&
        (entry.referenceId === inv.id || entry.referenceNumber === inv.invoiceNumber)
    );
  }

  public getPublicInvoiceVerification(token: string): PublicInvoiceVerification | null {
    const cleanToken = String(token || '').trim();
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(cleanToken)) {
      return null;
    }
    const inv = this.data.invoices.find(
      (i) =>
        i.verificationToken === cleanToken ||
        i.documentSnapshot?.qrCode?.verificationToken === cleanToken
    );
    if (!inv || inv.isDraft || inv.status === 'Draft') {
      return null;
    }
    const companyName =
      inv.documentSnapshot?.companyProfile?.companyName ||
      this.data.settings.companyName ||
      'KitchKraft Industries Pvt. Ltd.';
    const gstin =
      inv.documentSnapshot?.companyProfile?.gstin ||
      this.data.settings.gstin ||
      '10AAJCK7521N1ZF';
    const publicStatus =
      inv.status === 'Cancelled'
        ? 'Cancelled'
        : inv.status === 'Paid'
        ? 'Finalized — Paid'
        : inv.status === 'Partially Paid'
        ? 'Finalized — Partially Paid'
        : inv.status === 'Overdue'
        ? 'Finalized — Overdue'
        : 'Finalized';

    return {
      verified: true,
      companyName,
      gstin,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate,
      invoiceTime: inv.invoiceTime,
      customerName: inv.companyName ? `${inv.customerName} (${inv.companyName})` : inv.customerName,
      grandTotal: inv.grandTotal,
      status: publicStatus,
      isCancelled: inv.status === 'Cancelled',
      verifiedAt: new Date().toISOString(),
    };
  }

  public async generateInvoiceForOrder(
    order: Order,
    actorName = 'Accountant',
    publicBaseUrl?: string
  ): Promise<Invoice> {
    const invoiceNumber = this.nextFormattedDocumentNumber('invoice');
    const settings = this.data.settings;
    const bank = pickBankAccount(this.data.bankAccounts, 'invoice', undefined, settings);
    const qrPayload = await this.generateInvoiceQrPayload(publicBaseUrl);
    const snapshot = createDocumentSnapshot({
      documentType: 'invoice',
      documentNumber: invoiceNumber,
      actorName,
      settings,
      studioConfig: this.getDocumentStudioConfig(),
      selectedBankId: bank?.id,
      qrCode: qrPayload,
    });
    const nowIso = new Date().toISOString();

    // Derive the opening invoice payment state from the verified ledger (or the
    // legacy approved flag for pre-ledger orders) so a Tax Invoice generated for
    // an already-confirmed payment never starts out as "Payment Pending".
    const orderTx = (this.data.centralPaymentTransactions || []).filter((t) => t.orderId === order.id);
    const ledgerVerified = orderTx
      .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
      .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0);
    const legacyApproved = order.paymentStatus === 'Approved' ? order.netPayable : 0;
    const paidOnGeneration = Math.min(
      order.netPayable,
      roundCurrency(Math.max(ledgerVerified, legacyApproved))
    );
    const openingPaymentStatus =
      paidOnGeneration >= order.netPayable - 0.01
        ? 'Fully Paid'
        : paidOnGeneration > 0
        ? 'Partially Paid'
        : 'Payment Pending';

    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber,
      invoiceDate: nowIso.split('T')[0],
      invoiceTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      dueDate: nowIso.split('T')[0],
      orderId: order.id,
      customerName: order.customer.fullName,
      companyName: order.customer.companyName || '',
      email: order.customer.email,
      phone: order.customer.phone,
      billingAddress: `${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
      shippingAddress: `${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
      gstin: order.customer.gstin,
      placeOfSupply: `${order.customer.state}`,
      stateName: order.customer.state,
      stateCode: resolveStateCode(order.customer.state),
      isInterState: order.igstAmount > 0,
      taxMode: order.igstAmount > 0 ? 'igst' : 'cgst_sgst',
      items: order.items.map((i, idx) => ({
        sNo: idx + 1,
        productId: i.productId,
        description: `${i.name} (Model: ${i.modelNumber})`,
        sku: i.sku,
        hsnCode: i.hsnCode,
        quantity: i.quantity,
        unit: 'Nos',
        rate: i.unitPrice,
        discountAmount: 0,
        taxableValue: i.totalTaxable,
        gstRate: i.gstRate,
        cgstAmount: order.igstAmount > 0 ? 0 : i.totalGst / 2,
        sgstAmount: order.igstAmount > 0 ? 0 : i.totalGst / 2,
        igstAmount: order.igstAmount > 0 ? i.totalGst : 0,
        totalAmount: i.totalAmount,
      })),
      taxableTotal: order.taxableAmount,
      cgstTotal: order.cgstAmount,
      sgstTotal: order.sgstAmount,
      igstTotal: order.igstAmount,
      totalGst: order.totalGst,
      freightCharges: order.shippingCharge,
      roundOff: Number((order.netPayable - order.grossAmount).toFixed(2)),
      grandTotal: order.netPayable,
      depositAmount: paidOnGeneration,
      remainingBalance: Math.max(0, roundCurrency(order.netPayable - paidOnGeneration)),
      paymentStatus: openingPaymentStatus,
      deposit_amount: paidOnGeneration,
      remaining_balance: Math.max(0, roundCurrency(order.netPayable - paidOnGeneration)),
      payment_status: openingPaymentStatus,
      depositAuditHistory: [],
      amountInWords: '',
      status:
        openingPaymentStatus === 'Fully Paid'
          ? 'Paid'
          : openingPaymentStatus === 'Partially Paid'
          ? 'Partially Paid'
          : 'Unpaid',
      paidAmount: paidOnGeneration,
      createdAt: nowIso,
      createdBy: actorName,
      updatedAt: nowIso,
      updatedBy: actorName,
      verificationToken: qrPayload.verificationToken,
      verificationUrl: qrPayload.verificationUrl,
      qrCodeDataUrl: qrPayload.qrCodeDataUrl,
      qrGeneratedAt: qrPayload.generatedAt,
      bankDetails: bank
        ? {
            bankName: bank.bankName,
            accountHolder: bank.accountHolder,
            accountNumber: bank.accountNumber,
            ifscCode: bank.ifscCode,
            branch: bank.branch,
            upiId: bank.upiId,
            qrCodeUrl: bank.qrCodeUrl,
          }
        : {
            bankName: settings.bankName,
            accountHolder: settings.accountHolder,
            accountNumber: settings.accountNumber,
            ifscCode: settings.ifscCode,
            branch: settings.branch,
            upiId: settings.upiId,
          },
      selectedBankId: bank?.id,
      templateId: snapshot.template.id,
      pdfReference: snapshot.pdfReference,
      documentSnapshot: snapshot,
      linkedChallanIds: [],
    };

    this.data.invoices.unshift(invoice);
    await this.addAuditLog(actorName, 'Accounts', 'INVOICE_GENERATED', 'Invoice', invoice.id, `Generated Tax Invoice ${invoiceNumber} for Order ${order.orderNumber}`);
    await this.persist();
    return invoice;
  }

  /**
   * Synchronous Tax Invoice backfill used only by ledger reconciliation for an
   * already-paid order that has no invoice (e.g. a payment confirmed through a
   * legacy route before an invoice was generated). Mirrors generateInvoiceForOrder
   * but skips QR generation so it can run inside a synchronous boot repair.
   */
  public backfillInvoiceForPaidOrder(order: Order, actorName = 'System Reconciliation'): Invoice | null {
    if (this.data.invoices.some((i) => i.orderId === order.id)) return null;
    const invoiceNumber = this.nextFormattedDocumentNumber('invoice');
    const settings = this.data.settings;
    const bank = pickBankAccount(this.data.bankAccounts, 'invoice', undefined, settings);
    const nowIso = new Date().toISOString();
    const orderTx = (this.data.centralPaymentTransactions || []).filter((t) => t.orderId === order.id);
    const ledgerVerified = orderTx
      .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
      .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0);
    const legacyApproved = order.paymentStatus === 'Approved' ? order.netPayable : 0;
    const paidOnGeneration = Math.min(order.netPayable, roundCurrency(Math.max(ledgerVerified, legacyApproved)));
    const openingPaymentStatus =
      paidOnGeneration >= order.netPayable - 0.01
        ? 'Fully Paid'
        : paidOnGeneration > 0
        ? 'Partially Paid'
        : 'Payment Pending';
    const invoice: Invoice = {
      id: `inv-${Date.now()}-backfill`,
      invoiceNumber,
      invoiceDate: (order.confirmedAt || order.createdAt || nowIso).split('T')[0],
      invoiceTime: new Date(order.confirmedAt || order.createdAt || nowIso).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      dueDate: nowIso.split('T')[0],
      orderId: order.id,
      customerName: order.customer.fullName,
      companyName: order.customer.companyName || '',
      email: order.customer.email,
      phone: order.customer.phone,
      billingAddress: `${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
      shippingAddress: `${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
      gstin: order.customer.gstin,
      placeOfSupply: `${order.customer.state}`,
      stateName: order.customer.state,
      stateCode: resolveStateCode(order.customer.state),
      isInterState: order.igstAmount > 0,
      taxMode: order.igstAmount > 0 ? 'igst' : 'cgst_sgst',
      items: order.items.map((i, idx) => ({
        sNo: idx + 1,
        productId: i.productId,
        description: `${i.name} (Model: ${i.modelNumber})`,
        sku: i.sku,
        hsnCode: i.hsnCode,
        quantity: i.quantity,
        unit: 'Nos',
        rate: i.unitPrice,
        discountAmount: 0,
        taxableValue: i.totalTaxable,
        gstRate: i.gstRate,
        cgstAmount: order.igstAmount > 0 ? 0 : i.totalGst / 2,
        sgstAmount: order.igstAmount > 0 ? 0 : i.totalGst / 2,
        igstAmount: order.igstAmount > 0 ? i.totalGst : 0,
        totalAmount: i.totalAmount,
      })),
      taxableTotal: order.taxableAmount,
      cgstTotal: order.cgstAmount,
      sgstTotal: order.sgstAmount,
      igstTotal: order.igstAmount,
      totalGst: order.totalGst,
      freightCharges: order.shippingCharge,
      roundOff: Number((order.netPayable - order.grossAmount).toFixed(2)),
      grandTotal: order.netPayable,
      depositAmount: paidOnGeneration,
      remainingBalance: Math.max(0, roundCurrency(order.netPayable - paidOnGeneration)),
      paymentStatus: openingPaymentStatus,
      deposit_amount: paidOnGeneration,
      remaining_balance: Math.max(0, roundCurrency(order.netPayable - paidOnGeneration)),
      payment_status: openingPaymentStatus,
      depositAuditHistory: [],
      amountInWords: '',
      status:
        openingPaymentStatus === 'Fully Paid'
          ? 'Paid'
          : openingPaymentStatus === 'Partially Paid'
          ? 'Partially Paid'
          : 'Unpaid',
      paidAmount: paidOnGeneration,
      paymentDate: (orderTx.find((t) => t.paymentStatus === 'Paid')?.paymentDate) || undefined,
      paymentReference:
        orderTx.find((t) => t.paymentStatus === 'Paid')?.utrReference || order.paymentProof?.utrNumber,
      createdAt: nowIso,
      createdBy: actorName,
      updatedAt: nowIso,
      updatedBy: actorName,
      bankDetails: bank
        ? {
            bankName: bank.bankName,
            accountHolder: bank.accountHolder,
            accountNumber: bank.accountNumber,
            ifscCode: bank.ifscCode,
            branch: bank.branch,
            upiId: bank.upiId,
            qrCodeUrl: bank.qrCodeUrl,
          }
        : {
            bankName: settings.bankName,
            accountHolder: settings.accountHolder,
            accountNumber: settings.accountNumber,
            ifscCode: settings.ifscCode,
            branch: settings.branch,
            upiId: settings.upiId,
          },
      selectedBankId: bank?.id,
      linkedChallanIds: [],
    };
    this.data.invoices.unshift(invoice);
    this.data.auditLogs.unshift({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      actorName,
      actorRole: 'System',
      action: 'INVOICE_GENERATED',
      entityType: 'Invoice',
      entityId: invoice.id,
      details: `Backfilled Tax Invoice ${invoiceNumber} for already-paid Order ${order.orderNumber} during ledger reconciliation.`,
    } as any);
    return invoice;
  }

  // --- CRM Leads ---
  public getCRMLeads(): CRMLead[] {
    return this.data.crmLeads;
  }

  public async saveCRMLead(leadData: Partial<CRMLead>, actorName = 'Sales'): Promise<CRMLead> {
    const isNew = !leadData.id || !this.data.crmLeads.some((l) => l.id === leadData.id);
    let saved: CRMLead;

    if (isNew) {
      saved = {
        id: `lead-${Date.now()}`,
        title: leadData.title || 'New Kitchen Inquiry',
        contactPerson: leadData.contactPerson || 'Client Contact',
        companyName: leadData.companyName || '',
        phone: leadData.phone || '',
        email: leadData.email || '',
        city: leadData.city || '',
        source: leadData.source || 'Website Inquiry',
        productId: leadData.productId,
        productName: leadData.productName,
        assignedTo: leadData.assignedTo || 'Sales Team',
        stage: leadData.stage || 'New',
        estimatedBudget: Number(leadData.estimatedBudget) || 0,
        requirements: leadData.requirements || '',
        createdAt: new Date().toISOString(),
        followUpDate: leadData.followUpDate,
        notes: leadData.notes || [],
      };
      this.data.crmLeads.unshift(saved);
      await this.addAuditLog(actorName, 'Sales', 'CRM_LEAD_CREATED', 'CRMLead', saved.id, `Created inquiry from ${saved.companyName || saved.contactPerson}`);
    } else {
      const idx = this.data.crmLeads.findIndex((l) => l.id === leadData.id);
      const sanitizedLead: Partial<CRMLead> = { ...leadData };
      delete (sanitizedLead as any).actorName;
      saved = { ...this.data.crmLeads[idx], ...sanitizedLead };
      this.data.crmLeads[idx] = saved;
      await this.addAuditLog(actorName, 'Sales', 'CRM_LEAD_UPDATED', 'CRMLead', saved.id, `Updated lead stage to ${saved.stage}`);
    }

    await this.persist();
    return saved;
  }

  // --- Suppliers & Purchase Orders ---
  public getSuppliers(): Supplier[] {
    return this.data.suppliers;
  }

  public getPurchaseOrders(): PurchaseOrder[] {
    return this.data.purchaseOrders;
  }

  public async createPurchaseOrder(poData: Partial<PurchaseOrder>, actorName = 'Procurement'): Promise<PurchaseOrder> {
    const count = this.data.purchaseOrders.length + 1;
    const poNumber = `KK-PO-${getCurrentFinancialYear()}-${String(count).padStart(3, '0')}`;
    const po: PurchaseOrder = {
      id: `po-${Date.now()}`,
      poNumber,
      date: new Date().toISOString().split('T')[0],
      supplierId: poData.supplierId || 'sup-1',
      supplierName: poData.supplierName || 'General Supplier',
      items: poData.items || [],
      totalAmount: poData.totalAmount || 0,
      status: 'Sent',
      expectedDelivery: poData.expectedDelivery || new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
    };

    this.data.purchaseOrders.unshift(po);
    await this.addAuditLog(actorName, 'Procurement', 'PO_CREATED', 'PurchaseOrder', po.id, `Generated PO ${poNumber} for ₹${po.totalAmount}`);
    await this.persist();
    return po;
  }

  // --- Overview Metrics ---
  public getMetrics() {
    const totalOrders = this.data.orders.length;
    const totalRevenue = this.data.orders
      .filter((o) => o.paymentStatus === 'Approved')
      .reduce((sum, o) => sum + o.netPayable, 0);

    const pendingVerification = this.data.orders.filter(
      (o) => o.paymentStatus === 'Submitted' || o.orderStatus === 'Payment Submitted'
    ).length;

    const lowStockCount = this.data.products.filter(
      (p) => p.stockQuantity <= p.lowStockThreshold
    ).length;

    const openLeads = this.data.crmLeads.filter(
      (l) => l.stage !== 'Won' && l.stage !== 'Lost'
    ).length;

    const activeQuotations = this.data.quotations.filter(
      (q) => q.status === 'Sent' || q.status === 'Draft'
    ).length;

    return {
      totalOrders,
      totalRevenue,
      pendingVerification,
      lowStockCount,
      openLeads,
      activeQuotations,
      totalProducts: this.data.products.length,
      totalCustomers: this.data.customers.length,
    };
  }

  // --- About Us CMS & Reviews ---
  public getAboutData(): AboutUsData {
    if (!this.data.aboutUs) {
      this.data.aboutUs = JSON.parse(JSON.stringify(initialAboutData));
    }
    return this.data.aboutUs;
  }

  public async updateAboutData(
    updatedData: Partial<AboutUsData>,
    actorName = 'Admin'
  ): Promise<AboutUsData> {
    if (!this.data.aboutUs) {
      this.data.aboutUs = JSON.parse(JSON.stringify(initialAboutData));
    }
    this.data.aboutUs = {
      ...this.data.aboutUs,
      ...updatedData,
      hero: {
        ...this.data.aboutUs.hero,
        ...(updatedData.hero || {}),
      },
      sectionVisibility: {
        ...this.data.aboutUs.sectionVisibility,
        ...(updatedData.sectionVisibility || {}),
      },
      workProcess: {
        ...this.data.aboutUs.workProcess,
        ...(updatedData.workProcess || {}),
      },
      certificates: {
        ...this.data.aboutUs.certificates,
        ...(updatedData.certificates || {}),
      },
      vision: {
        ...this.data.aboutUs.vision,
        ...(updatedData.vision || {}),
      },
      mission: {
        ...this.data.aboutUs.mission,
        ...(updatedData.mission || {}),
      },
      approach: {
        ...this.data.aboutUs.approach,
        ...(updatedData.approach || {}),
      },
      reviews: {
        ...this.data.aboutUs.reviews,
        ...(updatedData.reviews || {}),
      },
    };

    await this.addAuditLog(
      actorName,
      'Admin',
      'ABOUT_PAGE_UPDATED',
      'WebsiteContent',
      'about-us',
      'Updated About Us page content, certificates, and presentation'
    );
    await this.persist();
    return this.data.aboutUs;
  }

  public async addClientReview(
    reviewData: Partial<ClientReview>,
    actorName = 'Client / Admin'
  ): Promise<ClientReview> {
    if (!this.data.aboutUs) {
      this.data.aboutUs = JSON.parse(JSON.stringify(initialAboutData));
    }
    const currentItems = this.data.aboutUs.reviews.items || [];
    const newReview: ClientReview = {
      id: `rev-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      customerName: reviewData.customerName || 'Anonymous Client',
      companyName: reviewData.companyName || 'Food Business Operator',
      designation: reviewData.designation || 'Proprietor',
      city: reviewData.city || 'India',
      rating: Math.min(5, Math.max(1, reviewData.rating || 5)),
      reviewText: reviewData.reviewText || '',
      date: reviewData.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      projectRef: reviewData.projectRef || 'Commercial Kitchen Equipment',
      avatarUrl: reviewData.avatarUrl,
      verified: reviewData.verified !== undefined ? reviewData.verified : true,
      featured: reviewData.featured !== undefined ? reviewData.featured : false,
      status: reviewData.status || 'Published',
      order: currentItems.length + 1,
    };

    this.data.aboutUs.reviews.items.push(newReview);
    await this.addAuditLog(
      actorName,
      'Admin',
      'REVIEW_ADDED',
      'ClientReview',
      newReview.id,
      `Added testimonial from ${newReview.customerName} (${newReview.companyName})`
    );
    await this.persist();
    return newReview;
  }

  public async updateClientReview(
    id: string,
    updates: Partial<ClientReview>,
    actorName = 'Admin'
  ): Promise<ClientReview> {
    if (!this.data.aboutUs) {
      this.data.aboutUs = JSON.parse(JSON.stringify(initialAboutData));
    }
    const items = this.data.aboutUs.reviews.items;
    const index = items.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error(`Review with id ${id} not found`);
    }

    const updated = {
      ...items[index],
      ...updates,
    };
    items[index] = updated;
    await this.addAuditLog(
      actorName,
      'Admin',
      'REVIEW_UPDATED',
      'ClientReview',
      id,
      `Updated testimonial status/details for ${updated.customerName}`
    );
    await this.persist();
    return updated;
  }

  public async deleteClientReview(id: string, actorName = 'Admin'): Promise<boolean> {
    if (!this.data.aboutUs) {
      this.data.aboutUs = JSON.parse(JSON.stringify(initialAboutData));
    }
    const items = this.data.aboutUs.reviews.items;
    const initialLen = items.length;
    this.data.aboutUs.reviews.items = items.filter((r) => r.id !== id);
    if (this.data.aboutUs.reviews.items.length < initialLen) {
      await this.addAuditLog(
        actorName,
        'Admin',
        'REVIEW_DELETED',
        'ClientReview',
        id,
        `Deleted client review ${id}`
      );
      await this.persist();
      return true;
    }
    return false;
  }

  // --- Ice Cream Plant Solutions CMS & Inquiries ---
  public getIceCreamProcessFlow(): IceCreamProcessStage[] {
    if (!this.data.iceCreamProcessFlow || this.data.iceCreamProcessFlow.length === 0) {
      this.data.iceCreamProcessFlow = JSON.parse(JSON.stringify(initialProcessStages));
    }
    return this.data.iceCreamProcessFlow!;
  }

  public async updateIceCreamProcessFlow(
    stages: IceCreamProcessStage[],
    actorName = 'Admin'
  ): Promise<IceCreamProcessStage[]> {
    this.data.iceCreamProcessFlow = stages;
    await this.addAuditLog(
      actorName,
      'Admin',
      'ICE_CREAM_PROCESS_UPDATED',
      'IceCreamPlant',
      'process-flow',
      `Updated ${stages.length} ice cream manufacturing process stages`
    );
    await this.persist();
    return this.data.iceCreamProcessFlow;
  }

  public getIceCreamComparison(): IceCreamComparisonData {
    if (!this.data.iceCreamComparison) {
      this.data.iceCreamComparison = JSON.parse(JSON.stringify(initialComparisonData));
    }
    return this.data.iceCreamComparison!;
  }

  public async updateIceCreamComparison(
    comparison: IceCreamComparisonData,
    actorName = 'Admin'
  ): Promise<IceCreamComparisonData> {
    this.data.iceCreamComparison = comparison;
    await this.addAuditLog(
      actorName,
      'Admin',
      'ICE_CREAM_COMPARISON_UPDATED',
      'IceCreamPlant',
      'comparison-table',
      `Updated Small vs Medium Ice Cream Plant comparison matrix (${comparison.rows.length} parameters)`
    );
    await this.persist();
    return this.data.iceCreamComparison;
  }

  public async createIceCreamInquiry(
    inquiry: IceCreamPlantInquiry,
    actorName = 'Website Visitor'
  ): Promise<{ quotation: Quotation; lead: CRMLead; referenceNumber: string }> {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const referenceNumber = `KK-ICP-2026-${randomSuffix}`;

    // Resolve any selected products to build items list
    const selectedProds = (inquiry.selectedProductIds || [])
      .map((pid) => this.data.products.find((p) => p.id === pid))
      .filter(Boolean) as Product[];

    const quoteItems = selectedProds.length > 0
      ? selectedProds.map((prod) => {
          const taxable = prod.price || 0;
          const gstRate = prod.gstRate || 18;
          const totalAmount = Math.round(taxable * (1 + gstRate / 100));
          return {
            productId: prod.id,
            description: `${prod.name} - ${prod.capacity || 'Standard'}`,
            sku: prod.sku,
            hsnCode: prod.hsnCode || '84388090',
            unit: 'Unit',
            quantity: 1,
            unitPrice: taxable,
            discountPercent: 0,
            gstRate,
            taxableAmount: taxable,
            totalAmount,
          };
        })
      : [
          {
            productId: 'plant-setup-pkg',
            description: `${inquiry.plantScale === 'small' ? 'Small-Scale' : inquiry.plantScale === 'medium' ? 'Medium-Scale' : 'Custom'} Ice Cream Plant Machinery Package - Target Capacity: ${inquiry.plannedCapacity || 'Custom'}`,
            sku: referenceNumber,
            hsnCode: '84388090',
            unit: 'Package',
            quantity: 1,
            unitPrice: inquiry.plantScale === 'small' ? 950000 : inquiry.plantScale === 'medium' ? 2850000 : 500000,
            discountPercent: 0,
            gstRate: 18,
            taxableAmount: inquiry.plantScale === 'small' ? 950000 : inquiry.plantScale === 'medium' ? 2850000 : 500000,
            totalAmount: Math.round(
              (inquiry.plantScale === 'small' ? 950000 : inquiry.plantScale === 'medium' ? 2850000 : 500000) * 1.18
            ),
          },
        ];

    const subtotal = quoteItems.reduce((acc, it) => acc + it.taxableAmount, 0);
    const gstTotal = Math.round(subtotal * 0.18);
    const grandTotal = subtotal + gstTotal;

    this.data.quotationSequence += 1;
    const quotationNumber = referenceNumber;

    const quotation: Quotation = {
      id: `qt-icp-${Date.now()}`,
      quotationNumber,
      createdAt: new Date().toISOString(),
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      customerName: inquiry.fullName,
      companyName: inquiry.companyName || '',
      email: inquiry.email,
      phone: inquiry.phone,
      billingAddress: `${inquiry.city}, ${inquiry.state || 'Gujarat'} - India`,
      shippingAddress: `${inquiry.city}, ${inquiry.state || 'Gujarat'} - India`,
      placeOfSupply: inquiry.state || 'Gujarat',
      isInterState: inquiry.state?.toLowerCase() !== 'gujarat',
      items: quoteItems,
      subtotal,
      discountAmount: 0,
      taxableAmount: subtotal,
      cgstAmount: inquiry.state?.toLowerCase() === 'gujarat' ? Math.round(gstTotal / 2) : 0,
      sgstAmount: inquiry.state?.toLowerCase() === 'gujarat' ? Math.round(gstTotal / 2) : 0,
      igstAmount: inquiry.state?.toLowerCase() !== 'gujarat' ? gstTotal : 0,
      freightInstallationCharges: 0,
      grandTotal,
      status: 'Draft',
      paymentTerms: '50% advance booking with confirmed PO, 40% before dispatch inspection, 10% on commissioning.',
      deliveryTerms: 'Ex-Works manufacturing facility within 3 to 4 weeks with on-site technician commissioning.',
      warrantyTerms: '12 Months comprehensive manufacturer warranty on SS fabrication, drives, refrigeration compressors, and electrical panels.',
      notes: `Target Capacity: ${inquiry.plannedCapacity}. Timeline: ${inquiry.timeline}. Client Notes: ${inquiry.notes || 'None provided'}.`,
    };

    this.data.quotations.unshift(quotation);

    const lead: CRMLead = {
      id: `lead-icp-${Date.now()}`,
      title: `Ice Cream Plant Setup: ${inquiry.plantScale.toUpperCase()} (${inquiry.plannedCapacity || 'Custom'})`,
      contactPerson: inquiry.fullName,
      companyName: inquiry.companyName || `${inquiry.fullName} Dairy/Food Venture`,
      phone: inquiry.phone,
      email: inquiry.email,
      city: `${inquiry.city}, ${inquiry.state || ''}`,
      source: 'Website Inquiry',
      assignedTo: 'Industrial Food Processing Projects Lead',
      stage: 'New',
      estimatedBudget: inquiry.plantScale === 'small' ? 1200000 : 3500000,
      requirements: `Scale: ${inquiry.plantScale}. Target Capacity: ${inquiry.plannedCapacity}. Timeline: ${inquiry.timeline}. Quotation Ref: ${referenceNumber}. Specific Equipment Selected: ${selectedProds.map((p) => p.name).join(', ') || 'Complete Plant Line'}. Notes: ${inquiry.notes || 'N/A'}`,
      createdAt: new Date().toISOString(),
      notes: [
        {
          id: `note-${Date.now()}`,
          author: 'System',
          date: new Date().toISOString(),
          text: `Generated automatic proposal reference ${referenceNumber} on ${new Date().toLocaleDateString('en-IN')}`,
        },
      ],
    };

    this.data.crmLeads.unshift(lead);

    await this.addAuditLog(
      actorName,
      'Website',
      'ICE_CREAM_PLANT_INQUIRY',
      'Quotation',
      quotation.id,
      `Received Ice Cream Plant Inquiry ${referenceNumber} from ${inquiry.fullName} (${inquiry.companyName || inquiry.city})`
    );

    await this.persist();
    return { quotation, lead, referenceNumber };
  }

  // --- Customer Authentication, Sessions & Profiles ---
  private toUserSession(account: CustomerAccount): UserSession {
    return {
      id: account.id,
      name: account.name,
      fullName: account.name,
      loginDisplayName: account.name,
      email: account.email,
      phone: account.phone,
      companyName: account.companyName,
      gstin: account.gstin,
      department: account.department || 'Customer Portal',
      designation: account.designation || 'Customer Account',
      profilePhotoUrl: account.profilePhotoUrl,
      lastLoginAt: account.lastLoginAt,
      profileUpdatedAt: account.updatedAt,
      role: 'customer',
    };
  }

  public async createSessionToken(user: UserSession): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    if (!this.data.sessions) this.data.sessions = {};
    const nowMs = Date.now();
    // Prune expired sessions to prevent unbounded session growth
    for (const [existingToken, rec] of Object.entries(this.data.sessions)) {
      if (rec?.expiresAt && nowMs > new Date(rec.expiresAt).getTime()) {
        delete this.data.sessions[existingToken];
      }
    }
    const timeoutMins =
      user.role === 'customer'
        ? Math.max(60, Number(process.env.CUSTOMER_SESSION_TIMEOUT_MINUTES) || 60 * 24 * 7)
        : Math.max(15, Number(process.env.ADMIN_SESSION_TIMEOUT_MINUTES) || 480);
    const now = new Date(nowMs);
    const expiresAt = new Date(nowMs + timeoutMins * 60 * 1000).toISOString();
    this.data.sessions[token] = {
      token,
      userId: user.id,
      name: user.name,
      fullName: user.fullName || user.name,
      loginDisplayName: user.loginDisplayName || user.name,
      username: user.username,
      email: user.email,
      phone: user.phone,
      companyName: user.companyName,
      gstin: user.gstin,
      department: user.department,
      designation: user.designation,
      profilePhotoUrl: this.resolveExistingProfilePhotoUrl(user.profilePhotoUrl),
      lastLoginAt: user.lastLoginAt || now.toISOString(),
      profileUpdatedAt: user.profileUpdatedAt,
      role: user.role,
      permissions: user.permissions,
      restrictedModules: user.restrictedModules,
      createdAt: now.toISOString(),
      lastActivityAt: now.toISOString(),
      expiresAt,
    };
    await this.persist();
    return token;
  }

  private resolveExistingProfilePhotoUrl(url?: string): string | undefined {
    if (!url) return undefined;
    if (url.startsWith('/api/uploads/profile-photos/')) {
      const fileName = path.basename(url);
      const diskPath = path.join(DATA_DIR, 'uploads', 'profile-photos', fileName);
      if (!fs.existsSync(diskPath)) return undefined;
    }
    return url;
  }

  public getSessionByToken(token: string | undefined): AuthSessionRecord | null {
    if (!token || !this.data.sessions) return null;
    const record = this.data.sessions[token];
    if (!record) return null;

    // Enforce session timeout for all roles
    if (record.expiresAt && Date.now() > new Date(record.expiresAt).getTime()) {
      delete this.data.sessions[token];
      void this.persist();
      return null;
    }

    if (record.role !== 'customer') {
      // Refresh live employee role, active status, profile photo, and permissions from EmployeeAccount
      const emp = (this.data.employees || []).find((e) => e.id === record.userId);
      if (emp) {
        if (!emp.isActive) {
          delete this.data.sessions[token];
          void this.persist();
          return null;
        }
        const isCoreAdmin =
          emp.id === 'emp-super-01' || emp.id === 'emp-sales-01' || emp.id === 'emp-acct-01';
        const loginDisplayName = isCoreAdmin ? getRoleDisplayTitle(emp.role) : emp.name;
        const safePhotoUrl = this.resolveExistingProfilePhotoUrl(emp.profilePhotoUrl);
        if (emp.profilePhotoUrl && !safePhotoUrl) {
          emp.profilePhotoUrl = undefined;
          void this.persist();
        }
        return {
          ...record,
          name: loginDisplayName,
          fullName: emp.fullName || emp.name,
          loginDisplayName,
          username: emp.username,
          email: emp.email,
          phone: emp.mobile,
          department: emp.department,
          designation: emp.designation,
          profilePhotoUrl: safePhotoUrl,
          lastLoginAt: emp.lastLoginAt,
          profileUpdatedAt: emp.updatedAt,
          role: emp.role,
          permissions: resolveEffectivePermissions(emp.role, emp.customPermissions, emp.revokedPermissions),
          restrictedModules: emp.restrictedModules || [],
        };
      }
    }

    // If customer updated profile, refresh fields from latest CustomerAccount
    if (record.role === 'customer') {
      const cust = this.data.customers.find((c) => c.id === record.userId);
      if (cust) {
        const block = this.getCustomerLoginBlockMessage(cust);
        if (block) {
          delete this.data.sessions[token];
          void this.persist();
          return null;
        }
        return {
          ...record,
          name: cust.name,
          fullName: cust.name,
          loginDisplayName: cust.name,
          email: cust.email,
          phone: cust.phone,
          companyName: cust.companyName,
          gstin: cust.gstin,
          department: cust.department || 'Customer Portal',
          designation: cust.designation || 'Customer Account',
          profilePhotoUrl: cust.profilePhotoUrl,
          lastLoginAt: cust.lastLoginAt,
          profileUpdatedAt: cust.updatedAt,
        };
      }
    }
    return record;
  }

  public async revokeSessionToken(token: string): Promise<void> {
    if (this.data.sessions && this.data.sessions[token]) {
      const rec = this.data.sessions[token];
      if (rec.role !== 'customer') {
        this.recordLoginHistoryEntry({
          employeeId: rec.userId,
          identifier: rec.email,
          employeeName: rec.name,
          requestedRole: rec.role,
          actualRole: rec.role,
          status: 'Logout',
          details: `${rec.name} (${rec.role}) signed out safely.`,
        });
      }
      delete this.data.sessions[token];
      await this.persist();
    }
  }

  public findCustomerByIdentifier(identifier: string): CustomerAccount | undefined {
    const cleanEmail = normalizeEmail(identifier);
    const cleanPhone = normalizePhone(identifier);
    return this.data.customers.find((c) => {
      if (cleanEmail && normalizeEmail(c.email) === cleanEmail) return true;
      if (cleanPhone && cleanPhone.length >= 7 && normalizePhone(c.phone) === cleanPhone) return true;
      return false;
    });
  }

  public getCustomerById(customerId: string): CustomerAccount | undefined {
    return this.data.customers.find((c) => c.id === customerId);
  }

  public async registerCustomer(payload: {
    fullName: string;
    email: string;
    phone?: string;
    password?: string;
    companyName?: string;
    gstin?: string;
  }): Promise<{ success: boolean; user?: UserSession; token?: string; error?: string }> {
    const cleanEmail = normalizeEmail(payload.email);
    const cleanPhone = normalizePhone(payload.phone || '');
    if (!payload.fullName?.trim() || !cleanEmail) {
      return { success: false, error: 'Full name and email address are required.' };
    }

    const duplicate = this.data.customers.find(
      (c) =>
        normalizeEmail(c.email) === cleanEmail ||
        (cleanPhone.length >= 10 && normalizePhone(c.phone) === cleanPhone)
    );

    if (duplicate) {
      return {
        success: false,
        error: 'An account with this email or mobile number already exists. Please sign in instead.',
      };
    }

    const rawPassword = String(payload.password || '').trim();
    if (rawPassword.length < 6) {
      return { success: false, error: 'Please choose a password with at least 6 characters.' };
    }

    const now = new Date().toISOString();
    const newAccount: CustomerAccount = {
      id: `cust-${crypto.randomBytes(6).toString('hex')}`,
      name: payload.fullName.trim(),
      email: cleanEmail,
      phone: (payload.phone || '').trim(),
      passwordHash: hashEmployeePasswordScrypt(rawPassword),
      companyName: payload.companyName?.trim() || '',
      gstin: payload.gstin?.trim() || '',
      addresses: [],
      createdAt: now,
      updatedAt: now,
    };

    this.data.customers.push(newAccount);
    const user = this.toUserSession(newAccount);
    const token = await this.createSessionToken(user);
    await this.addAuditLog(
      newAccount.name,
      'Customer',
      'CUSTOMER_REGISTERED',
      'CustomerAccount',
      newAccount.id,
      `Registered customer account (${newAccount.email})`
    );
    return { success: true, user, token };
  }

  public async loginCustomer(
    identifier: string,
    password?: string
  ): Promise<{ success: boolean; user?: UserSession; token?: string; error?: string }> {
    const raw = (identifier || '').trim();
    // Registration and password reset trim passwords before hashing; use the same
    // normalization at sign-in so pasted leading/trailing whitespace is harmless.
    const pwd = typeof password === 'string' ? password.trim() : '';
    if (!raw) {
      return { success: false, error: 'Registered email or mobile number is required.' };
    }
    if (!pwd) {
      return { success: false, error: 'Account password is required to sign in.' };
    }

    const account = this.findCustomerByIdentifier(raw);
    if (!account || !account.passwordHash) {
      return {
        success: false,
        error: 'Invalid email/mobile or password. Please verify your credentials or register a new customer account.',
      };
    }

    if (!verifyEmployeePasswordScrypt(pwd, account.passwordHash)) {
      return {
        success: false,
        error: 'Invalid email/mobile or password. Please verify your credentials and try again.',
      };
    }

    const loginBlock = this.getCustomerLoginBlockMessage(account);
    if (loginBlock) {
      return { success: false, error: loginBlock };
    }

    // Transparently upgrade legacy SHA-256 hashes to per-user salted scrypt on successful verification
    if (!account.passwordHash.startsWith('scrypt:')) {
      account.passwordHash = hashEmployeePasswordScrypt(pwd);
      account.updatedAt = new Date().toISOString();
    }

    account.lastLoginAt = new Date().toISOString();
    const user = this.toUserSession(account);
    const token = await this.createSessionToken(user);
    return { success: true, user, token };
  }

  public getCustomerLoginBlockMessage(account: CustomerAccount): string | null {
    const status = this.resolveCustomerStatus(account);
    if (account.archived || status === 'Deleted / Archived') {
      return 'This customer account has been archived/deactivated. Please contact KitchKraft support for assistance.';
    }
    if (status === 'Suspended') {
      return 'Your account has been SUSPENDED by the administrator. Please contact KitchKraft support to reactivate your account.';
    }
    if (status === 'Inactive' || account.isActive === false) {
      return 'Your customer account is inactive. Please contact KitchKraft support to activate your account.';
    }
    if (status === 'Pending Verification') {
      return 'Your customer account is pending verification. Please contact KitchKraft support to complete verification.';
    }
    return null;
  }

  public async loginCustomerWithGoogle(
    email: string,
    displayName: string
  ): Promise<{ success: boolean; user?: UserSession; token?: string; error?: string }> {
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail) {
      return { success: false, error: 'Your Google account did not provide an email address.' };
    }

    let account = this.findCustomerByIdentifier(cleanEmail);
    if (!account) {
      const now = new Date().toISOString();
      account = {
        id: `cust-${crypto.randomBytes(6).toString('hex')}`,
        name: displayName.trim().slice(0, 100) || cleanEmail.split('@')[0],
        email: cleanEmail,
        phone: '',
        passwordHash: '',
        companyName: '',
        gstin: '',
        addresses: [],
        createdAt: now,
        updatedAt: now,
      };
      this.data.customers.push(account);
      await this.addAuditLog(
        account.name,
        'Customer',
        'CUSTOMER_REGISTERED',
        'CustomerAccount',
        account.id,
        `Registered customer account with Google (${account.email})`
      );
    }

    const googleBlock = this.getCustomerLoginBlockMessage(account);
    if (googleBlock) {
      return { success: false, error: googleBlock };
    }

    account.lastLoginAt = new Date().toISOString();
    account.updatedAt = account.lastLoginAt;
    await this.persist();
    const user = this.toUserSession(account);
    const token = await this.createSessionToken(user);
    return { success: true, user, token };
  }

  public async createCustomerPasswordReset(email: string): Promise<{
    customerId: string;
    recipientEmail: string;
    recipientName: string;
    code: string;
    requestId: string;
  } | null> {
    const account = this.findCustomerByIdentifier(normalizeEmail(email));
    if (!account) return null;

    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16);
    const codeHash = crypto.scryptSync(code, salt, 64).toString('hex');
    const requestId = crypto.randomBytes(12).toString('hex');
    const emailKey = normalizeEmail(account.email);
    if (!this.data.customerPasswordResetTokens) this.data.customerPasswordResetTokens = {};
    this.data.customerPasswordResetTokens[emailKey] = {
      customerId: account.id,
      email: emailKey,
      salt: salt.toString('hex'),
      codeHash,
      requestId,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      failedAttempts: 0,
    };
    await this.persist();

    return {
      customerId: account.id,
      recipientEmail: account.email,
      recipientName: account.name,
      code,
      requestId,
    };
  }

  public async cancelCustomerPasswordReset(email: string, requestId: string): Promise<void> {
    const emailKey = normalizeEmail(email);
    const token = this.data.customerPasswordResetTokens?.[emailKey];
    if (token?.requestId === requestId) {
      delete this.data.customerPasswordResetTokens[emailKey];
      await this.persist();
    }
  }

  public async completeCustomerPasswordReset(
    email: string,
    code: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    if (newPassword.trim().length < 6) {
      return { success: false, error: 'Choose a password with at least 6 characters.' };
    }

    const emailKey = normalizeEmail(email);
    const account = this.findCustomerByIdentifier(emailKey);
    const token = this.data.customerPasswordResetTokens?.[emailKey];
    if (!account || !token || token.customerId !== account.id) {
      return { success: false, error: 'Invalid or expired reset code. Request a new code and try again.' };
    }
    if (Date.now() > new Date(token.expiresAt).getTime()) {
      delete this.data.customerPasswordResetTokens[emailKey];
      await this.persist();
      return { success: false, error: 'This reset code has expired. Request a new code and try again.' };
    }

    const salt = Buffer.from(token.salt, 'hex');
    const suppliedHash = crypto.scryptSync(String(code || '').trim(), salt, 64);
    const expectedHash = Buffer.from(token.codeHash, 'hex');
    const codeMatches =
      suppliedHash.length === expectedHash.length && crypto.timingSafeEqual(suppliedHash, expectedHash);
    if (!codeMatches) {
      token.failedAttempts += 1;
      const attemptsExhausted = token.failedAttempts >= 5;
      if (attemptsExhausted) delete this.data.customerPasswordResetTokens[emailKey];
      await this.persist();
      return {
        success: false,
        error: attemptsExhausted
          ? 'Too many incorrect attempts. Request a new reset code.'
          : 'Invalid or expired reset code. Check the code and try again.',
      };
    }

    account.passwordHash = hashEmployeePasswordScrypt(newPassword.trim());
    account.updatedAt = new Date().toISOString();
    delete this.data.customerPasswordResetTokens[emailKey];
    await this.addAuditLog(
      account.name,
      'Customer',
      'CUSTOMER_PASSWORD_RESET',
      'CustomerAccount',
      account.id,
      'Customer password reset completed using a verified email code.'
    );
    await this.persist();
    return { success: true };
  }

  public async updateCustomerProfile(
    customerId: string,
    updates: {
      name?: string;
      phone?: string;
      companyName?: string;
      gstin?: string;
      newPassword?: string;
    }
  ): Promise<CustomerAccount | null> {
    const account = this.data.customers.find((c) => c.id === customerId);
    if (!account) return null;

    if (updates.name !== undefined && updates.name.trim()) account.name = updates.name.trim();
    if (updates.phone !== undefined) account.phone = updates.phone.trim();
    if (updates.companyName !== undefined) account.companyName = updates.companyName.trim();
    if (updates.gstin !== undefined) account.gstin = updates.gstin.trim();
    if (updates.newPassword && updates.newPassword.trim().length >= 6) {
      account.passwordHash = hashEmployeePasswordScrypt(updates.newPassword.trim());
    }
    account.updatedAt = new Date().toISOString();

    await this.persist();
    return account;
  }

  public async saveCustomerAddress(
    customerId: string,
    address: Omit<CustomerAddress, 'id'> & { id?: string }
  ): Promise<CustomerAddress[] | null> {
    const account = this.data.customers.find((c) => c.id === customerId);
    if (!account) return null;
    if (!Array.isArray(account.addresses)) account.addresses = [];

    if (address.isDefault) {
      account.addresses.forEach((a) => {
        a.isDefault = false;
      });
    }

    const existingIdx = address.id ? account.addresses.findIndex((a) => a.id === address.id) : -1;
    if (existingIdx >= 0) {
      account.addresses[existingIdx] = {
        ...account.addresses[existingIdx],
        ...address,
        id: account.addresses[existingIdx].id,
      };
    } else {
      account.addresses.push({
        ...address,
        id: `addr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        isDefault: account.addresses.length === 0 ? true : Boolean(address.isDefault),
      });
    }
    account.updatedAt = new Date().toISOString();
    await this.persist();
    return account.addresses;
  }

  public async deleteCustomerAddress(customerId: string, addressId: string): Promise<CustomerAddress[] | null> {
    const account = this.data.customers.find((c) => c.id === customerId);
    if (!account) return null;
    account.addresses = (account.addresses || []).filter((a) => a.id !== addressId);
    account.updatedAt = new Date().toISOString();
    await this.persist();
    return account.addresses;
  }

  // --- Customer Wishlist (Persisted & Ownership-Enforced) ---
  public getCustomerWishlist(customerId: string): Array<{ id: string; productId: string; addedAt: string; product: Product }> {
    const resolved = resolveActiveWishlistProducts(this.data.wishlists || [], customerId, this.data.products);
    return resolved.map(({ entry, product }) => ({
      id: entry.id,
      productId: entry.productId,
      addedAt: entry.addedAt,
      product,
    }));
  }

  public async addToWishlist(
    customerId: string,
    productId: string
  ): Promise<{ success: boolean; alreadyExists?: boolean; items: ReturnType<PersistentDatabase['getCustomerWishlist']>; error?: string }> {
    const product = this.getProductById(productId);
    if (!isProductPubliclyActive(product)) {
      return {
        success: false,
        items: this.getCustomerWishlist(customerId),
        error: 'This product is no longer available.',
      };
    }

    if (!Array.isArray(this.data.wishlists)) this.data.wishlists = [];
    const existing = this.data.wishlists.find(
      (w) => w.customerId === customerId && w.productId === productId
    );
    if (existing) {
      return {
        success: true,
        alreadyExists: true,
        items: this.getCustomerWishlist(customerId),
      };
    }

    this.data.wishlists.unshift({
      id: `wl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      customerId,
      productId,
      addedAt: new Date().toISOString(),
    });
    await this.persist();
    return {
      success: true,
      alreadyExists: false,
      items: this.getCustomerWishlist(customerId),
    };
  }

  public async removeFromWishlist(
    customerId: string,
    productId: string
  ): Promise<ReturnType<PersistentDatabase['getCustomerWishlist']>> {
    this.data.wishlists = (this.data.wishlists || []).filter(
      (w) => !(w.customerId === customerId && w.productId === productId)
    );
    await this.persist();
    return this.getCustomerWishlist(customerId);
  }

  public async mergeGuestWishlist(customerId: string, productIds: string[]) {
    for (const pid of productIds) {
      await this.addToWishlist(customerId, pid);
    }
    return this.getCustomerWishlist(customerId);
  }

  // --- Customer Product Comparison (Persisted & Limit-Enforced) ---
  public getCompareSettings(): CompareSettings {
    if (!this.data.compareSettings) {
      this.data.compareSettings = getDefaultCompareSettings();
    }
    return {
      ...this.data.compareSettings,
      maxCompareItems: clampCompareLimit(this.data.compareSettings.maxCompareItems),
    };
  }

  public async updateCompareSettings(
    updates: Partial<CompareSettings>,
    actorName = 'Admin',
    actorRole = 'super_admin'
  ): Promise<CompareSettings> {
    const current = this.getCompareSettings();
    const updated: CompareSettings = {
      maxCompareItems: clampCompareLimit(
        updates.maxCompareItems !== undefined ? updates.maxCompareItems : current.maxCompareItems
      ),
      allowCrossCategory:
        updates.allowCrossCategory !== undefined
          ? Boolean(updates.allowCrossCategory)
          : current.allowCrossCategory,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.compareSettings = updated;
    await this.addAuditLog(
      actorName,
      actorRole,
      'COMPARE_SETTINGS_UPDATED',
      'CompareSettings',
      'global',
      `Updated max comparison limit to ${updated.maxCompareItems} products (cross-category: ${updated.allowCrossCategory ? 'enabled' : 'disabled'})`
    );
    await this.persist();
    return updated;
  }

  public getCustomerCompare(customerId: string): {
    products: Product[];
    productIds: string[];
    maxCompareItems: number;
    updatedAt?: string;
  } {
    const settings = this.getCompareSettings();
    const entry = (this.data.comparisons || []).find((c) => c.customerId === customerId);
    const products = resolveActiveCompareProducts(entry, this.data.products, settings.maxCompareItems);
    return {
      products,
      productIds: products.map((p) => p.id),
      maxCompareItems: settings.maxCompareItems,
      updatedAt: entry?.updatedAt,
    };
  }

  public async addToCompare(
    customerId: string,
    productId: string
  ): Promise<{
    success: boolean;
    reason?: 'already_added' | 'limit_reached' | 'invalid_product';
    error?: string;
    products: Product[];
    productIds: string[];
    maxCompareItems: number;
  }> {
    const settings = this.getCompareSettings();
    if (!Array.isArray(this.data.comparisons)) this.data.comparisons = [];
    let entry = this.data.comparisons.find((c) => c.customerId === customerId);
    const currentIds = entry ? entry.productIds : [];

    const mutation = addProductToCompareList(
      currentIds,
      productId,
      this.data.products,
      settings.maxCompareItems
    );

    if (!mutation.success) {
      const currentState = this.getCustomerCompare(customerId);
      const error =
        mutation.reason === 'limit_reached'
          ? `Comparison limit reached. You can compare up to ${mutation.maxLimit} products at a time. Remove a product to add another.`
          : 'This product is currently unavailable for comparison.';
      return {
        success: false,
        reason: mutation.reason,
        error,
        ...currentState,
      };
    }

    const now = new Date().toISOString();
    if (!entry) {
      entry = {
        id: `cmp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        customerId,
        productIds: mutation.productIds,
        addedAt: now,
        updatedAt: now,
      };
      this.data.comparisons.unshift(entry);
    } else {
      entry.productIds = mutation.productIds;
      entry.updatedAt = now;
    }

    await this.persist();
    const state = this.getCustomerCompare(customerId);
    return {
      success: true,
      reason: mutation.reason,
      ...state,
    };
  }

  public async removeFromCompare(customerId: string, productId: string) {
    const entry = (this.data.comparisons || []).find((c) => c.customerId === customerId);
    if (entry) {
      entry.productIds = entry.productIds.filter((id) => id !== productId);
      entry.updatedAt = new Date().toISOString();
      await this.persist();
    }
    return this.getCustomerCompare(customerId);
  }

  public async clearCustomerCompare(customerId: string) {
    const entry = (this.data.comparisons || []).find((c) => c.customerId === customerId);
    if (entry) {
      entry.productIds = [];
      entry.updatedAt = new Date().toISOString();
      await this.persist();
    }
    return this.getCustomerCompare(customerId);
  }

  public async mergeGuestCompare(customerId: string, productIds: string[]) {
    for (const pid of productIds) {
      const res = await this.addToCompare(customerId, pid);
      if (!res.success && res.reason === 'limit_reached') break;
    }
    return this.getCustomerCompare(customerId);
  }

  // --- Admin Analytics for Wishlist & Compare ---
  public async getWishlistCompareAnalytics(
    actorName: string,
    actorRole: string,
    logInspection = false
  ): Promise<WishlistCompareAnalytics> {
    const settings = this.getCompareSettings();
    const analytics = computeWishlistCompareAnalytics(
      this.data.wishlists || [],
      this.data.comparisons || [],
      this.data.products,
      this.data.customers || [],
      settings
    );

    if (logInspection) {
      await this.addAuditLog(
        actorName,
        actorRole,
        'WISHLIST_COMPARE_ANALYTICS_VIEWED',
        'WishlistCompareAnalytics',
        'report',
        `Authorized admin accessed customer wishlist & comparison analytics (${analytics.summary.totalWishlistAdditions} wishlisted items, ${analytics.summary.activeCompareCustomers} active comparison sessions)`
      );
    }

    return analytics;
  }

  // --- 3D Showroom & 3D Setup Planner Management ---
  public getPlannerMaterials(): PlannerMaterialsConfig {
    if (
      !this.data.plannerMaterials ||
      !Array.isArray(this.data.plannerMaterials.wallFinishes) ||
      !Array.isArray(this.data.plannerMaterials.floorFinishes)
    ) {
      this.data.plannerMaterials = getDefaultPlannerMaterials();
      return this.data.plannerMaterials;
    }
    const existing = this.data.plannerMaterials.floorFinishes;
    const defaults = getDefaultPlannerMaterials().floorFinishes;
    const missingCore = defaults.filter((core) => {
      if (core.pattern === 'antiskid_tile') {
        return !existing.some((f) => f.pattern === 'antiskid_tile' || f.id === core.id);
      }
      if (core.pattern === 'steel') {
        return !existing.some((f) => f.pattern === 'steel' || f.id === core.id);
      }
      if (core.pattern === 'epoxy') {
        return !existing.some((f) => f.pattern === 'epoxy' || f.id === core.id);
      }
      return false;
    });
    if (missingCore.length > 0) {
      this.data.plannerMaterials = {
        ...this.data.plannerMaterials,
        floorFinishes: [...missingCore, ...existing],
      };
    }
    return this.data.plannerMaterials;
  }

  public async updatePlannerMaterials(
    updates: Partial<PlannerMaterialsConfig>,
    actorName = 'Admin'
  ): Promise<PlannerMaterialsConfig> {
    const current = this.getPlannerMaterials();
    const updated: PlannerMaterialsConfig = {
      wallFinishes: Array.isArray(updates.wallFinishes) && updates.wallFinishes.length > 0
        ? updates.wallFinishes
        : current.wallFinishes,
      floorFinishes: Array.isArray(updates.floorFinishes) && updates.floorFinishes.length > 0
        ? updates.floorFinishes
        : current.floorFinishes,
      defaultWallFinishId: updates.defaultWallFinishId || current.defaultWallFinishId,
      defaultFloorFinishId: updates.defaultFloorFinishId || current.defaultFloorFinishId,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.plannerMaterials = updated;
    await this.addAuditLog(
      actorName,
      'Admin',
      'PLANNER_MATERIALS_UPDATED',
      'PlannerMaterials',
      'global',
      `Updated 3D Setup Planner materials (${updated.wallFinishes.length} wall finishes, ${updated.floorFinishes.length} floor finishes)`
    );
    await this.persist();
    return updated;
  }

  public async updateProduct3DConfig(
    productId: string,
    updates: {
      name?: string;
      categoryId?: string;
      categoryName?: string;
      showroomEnabled?: boolean;
      showroomOrder?: number;
      model3dUrl?: string;
      model3dName?: string;
      model3dArchetype?: ProductType['model3dArchetype'] | '';
      proceduralModelId?: 'range' | 'pulverizer' | 'softy' | '';
      plannerEnabled?: boolean;
      plannerCategory?: string;
      plannerDimensions?: ProductType['plannerDimensions'];
      images?: string[];
      dimensions?: string;
      materialGrade?: string;
      finish?: string;
      specifications?: Record<string, string>;
      visibility?: ProductType['visibility'];
      description?: string;
      price?: number;
      isQuotationOnly?: boolean;
    },
    actorName = 'Admin'
  ): Promise<Product | null> {
    const idx = this.data.products.findIndex((p) => p.id === productId);
    if (idx === -1) return null;

    const existing = this.data.products[idx];
    const next: Product = { ...existing, updatedAt: new Date().toISOString() };

    if (updates.name !== undefined && String(updates.name).trim()) {
      next.name = String(updates.name).trim();
    }
    if (updates.categoryId !== undefined && String(updates.categoryId).trim()) {
      const catId = String(updates.categoryId).trim();
      const cat = this.data.categories.find((c) => c.id === catId);
      next.categoryId = (cat?.id || catId) as Product['categoryId'];
      next.categoryName = updates.categoryName || cat?.name || next.categoryName;
    } else if (updates.categoryName !== undefined && String(updates.categoryName).trim()) {
      next.categoryName = String(updates.categoryName).trim();
    }
    if (updates.showroomEnabled !== undefined) next.showroomEnabled = Boolean(updates.showroomEnabled);
    if (updates.showroomOrder !== undefined) {
      const ord = Number(updates.showroomOrder);
      next.showroomOrder = Number.isFinite(ord) && ord >= 0 ? Math.round(ord) : undefined;
    }
    if (updates.model3dUrl !== undefined) {
      next.model3dUrl = updates.model3dUrl ? sanitizeAssetUrl(updates.model3dUrl) : '';
    }
    if (updates.model3dName !== undefined) next.model3dName = String(updates.model3dName || '').trim();
    if (updates.model3dArchetype !== undefined) {
      next.model3dArchetype = updates.model3dArchetype ? (updates.model3dArchetype as ProductType['model3dArchetype']) : undefined;
    }
    if (updates.proceduralModelId !== undefined) {
      next.proceduralModelId =
        updates.proceduralModelId === 'range' ||
        updates.proceduralModelId === 'pulverizer' ||
        updates.proceduralModelId === 'softy'
          ? updates.proceduralModelId
          : undefined;
    }
    if (updates.plannerEnabled !== undefined) next.plannerEnabled = Boolean(updates.plannerEnabled);
    if (updates.plannerCategory !== undefined) next.plannerCategory = String(updates.plannerCategory || '').trim();
    if (updates.plannerDimensions !== undefined) {
      const pd = updates.plannerDimensions;
      const numOrUndef = (v: unknown) =>
        typeof v === 'number' && Number.isFinite(v) && v > 0 ? Number(v.toFixed(4)) : undefined;
      if (
        !pd ||
        (!pd.lengthM &&
          !pd.widthM &&
          !pd.heightM &&
          !pd.minLengthM &&
          !pd.maxLengthM &&
          !pd.minWidthM &&
          !pd.maxWidthM &&
          !pd.minHeightM &&
          !pd.maxHeightM &&
          pd.allowResize === undefined &&
          pd.allowRotate === undefined &&
          pd.allowDuplicate === undefined &&
          pd.dimensionsVerified === undefined &&
          pd.operatingClearanceM === undefined)
      ) {
        next.plannerDimensions = undefined;
      } else {
        next.plannerDimensions = {
          lengthM: numOrUndef(pd.lengthM),
          widthM: numOrUndef(pd.widthM),
          heightM: numOrUndef(pd.heightM),
          minLengthM: numOrUndef(pd.minLengthM),
          maxLengthM: numOrUndef(pd.maxLengthM),
          minWidthM: numOrUndef(pd.minWidthM),
          maxWidthM: numOrUndef(pd.maxWidthM),
          minHeightM: numOrUndef(pd.minHeightM),
          maxHeightM: numOrUndef(pd.maxHeightM),
          allowResize: pd.allowResize !== false,
          allowRotate: pd.allowRotate !== false,
          allowDuplicate: pd.allowDuplicate !== false,
          dimensionsVerified:
            pd.dimensionsVerified === undefined ? undefined : Boolean(pd.dimensionsVerified),
          operatingClearanceM: numOrUndef(pd.operatingClearanceM),
        };
      }
    }
    if (Array.isArray(updates.images)) {
      const cleanImages = updates.images.map((u) => sanitizeAssetUrl(u)).filter(Boolean);
      if (cleanImages.length > 0) next.images = cleanImages;
    }
    if (updates.dimensions !== undefined) next.dimensions = String(updates.dimensions);
    if (updates.materialGrade !== undefined) next.materialGrade = String(updates.materialGrade).trim();
    if (updates.finish !== undefined) next.finish = String(updates.finish).trim();
    if (updates.specifications && typeof updates.specifications === 'object') {
      next.specifications = updates.specifications;
    }
    if (updates.visibility !== undefined) {
      next.visibility = updates.visibility;
      next.productStatus = resolveProductStatus(next);
    }
    if (updates.description !== undefined) next.description = String(updates.description);
    if (typeof updates.price === 'number' && Number.isFinite(updates.price) && updates.price >= 0) {
      next.price = updates.price;
    }
    if (updates.isQuotationOnly !== undefined) next.isQuotationOnly = Boolean(updates.isQuotationOnly);
    next.updatedBy = actorName;

    this.data.products[idx] = next;
    const historyDiffs = buildProductDiffHistoryEntries(existing, next, actorName, 'Admin');
    for (const h of historyDiffs) {
      this.appendProductHistory(h);
    }
    await this.addAuditLog(
      actorName,
      'Admin',
      'PRODUCT_3D_CONFIG_UPDATED',
      'Product',
      productId,
      `Updated 3D Showroom / Equipment Library configuration for ${next.name}`
    );
    await this.persist();
    return this.hydrateProductStock(next);
  }

  public getCustomerPlannerDesigns(customerId: string): KitchenPlannerDesign[] {
    return (this.data.plannerDesigns || [])
      .filter((d) => d.customerId === customerId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public getAllPlannerDesigns(): KitchenPlannerDesign[] {
    return [...(this.data.plannerDesigns || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  public async savePlannerDesign(
    customerId: string,
    customerName: string,
    customerEmail: string,
    payload: Partial<KitchenPlannerDesign> & { saveAsNewVersion?: boolean; versionNote?: string }
  ): Promise<KitchenPlannerDesign> {
    if (!Array.isArray(this.data.plannerDesigns)) this.data.plannerDesigns = [];
    const now = new Date().toISOString();

    const existingIdx =
      payload.id && !payload.saveAsNewVersion
        ? this.data.plannerDesigns.findIndex((d) => d.id === payload.id && d.customerId === customerId)
        : -1;

    const safeLayout2d = payload.layout2dImage ? sanitizeAssetUrl(payload.layout2dImage) : undefined;
    const safePreview3d = payload.preview3dImage ? sanitizeAssetUrl(payload.preview3dImage) : undefined;

    if (existingIdx !== -1) {
      const existing = this.data.plannerDesigns[existingIdx];
      const nextVersion = (existing.version || 1) + 1;
      const nextRoom = payload.room || existing.room;
      const nextItems = Array.isArray(payload.items) ? payload.items : existing.items;
      const nextShapes = Array.isArray(payload.customShapes) ? payload.customShapes : (existing.customShapes || []);
      const nextRoutes = Array.isArray(payload.utilityRoutes) ? payload.utilityRoutes : (existing.utilityRoutes || []);
      const nextDrawings = Array.isArray(payload.drawings) ? payload.drawings : (existing.drawings || []);
      const nextLayers = Array.isArray(payload.layers) ? normalizePlannerLayers(payload.layers) : (existing.layers || normalizePlannerLayers(null));
      const nextSnap = payload.snapSettings || existing.snapSettings;

      const snapshotEntry: PlannerDesignVersionSnapshot = {
        versionNumber: nextVersion,
        savedAt: now,
        savedBy: customerName,
        note: payload.versionNote || `Saved v${nextVersion}`,
        room: JSON.parse(JSON.stringify(nextRoom)),
        items: JSON.parse(JSON.stringify(nextItems)),
        customShapes: JSON.parse(JSON.stringify(nextShapes)),
        utilityRoutes: JSON.parse(JSON.stringify(nextRoutes)),
        drawings: JSON.parse(JSON.stringify(nextDrawings)),
        layers: JSON.parse(JSON.stringify(nextLayers)),
        wallFinishId: payload.wallFinishId || existing.wallFinishId || this.getPlannerMaterials().defaultWallFinishId,
        floorFinishId: payload.floorFinishId || existing.floorFinishId || this.getPlannerMaterials().defaultFloorFinishId,
      };
      const prevHistory = Array.isArray(existing.versionHistory) ? existing.versionHistory : [];
      const versionHistory = [...prevHistory, snapshotEntry].slice(-25);

      const updated: KitchenPlannerDesign = {
        ...existing,
        name: (payload.name || existing.name || 'Commercial Kitchen Design').trim(),
        version: nextVersion,
        kitchenType: payload.kitchenType || existing.kitchenType,
        unit: payload.unit || existing.unit,
        room: nextRoom,
        items: nextItems,
        customShapes: nextShapes,
        utilityRoutes: nextRoutes,
        drawings: nextDrawings,
        layers: nextLayers,
        snapSettings: nextSnap,
        versionHistory,
        wallFinishId: payload.wallFinishId || existing.wallFinishId,
        floorFinishId: payload.floorFinishId || existing.floorFinishId,
        layout2dImage: safeLayout2d ?? existing.layout2dImage,
        preview3dImage: safePreview3d ?? existing.preview3dImage,
        notes: payload.notes !== undefined ? payload.notes : existing.notes,
        updatedAt: now,
      };
      this.data.plannerDesigns[existingIdx] = updated;
      await this.persist();
      return updated;
    }

    const customerExistingCount = this.data.plannerDesigns.filter((d) => d.customerId === customerId).length;
    const initRoom = payload.room || { lengthM: 6.096, widthM: 4.572, heightM: 3.048, openings: [], pillars: [], customWalls: [], utilities: [] };
    const initItems = Array.isArray(payload.items) ? payload.items : [];
    const initShapes = Array.isArray(payload.customShapes) ? payload.customShapes : [];
    const initRoutes = Array.isArray(payload.utilityRoutes) ? payload.utilityRoutes : [];
    const initDrawings = Array.isArray(payload.drawings) ? payload.drawings : [];
    const initLayers = normalizePlannerLayers(payload.layers);

    const firstSnapshot: PlannerDesignVersionSnapshot = {
      versionNumber: 1,
      savedAt: now,
      savedBy: customerName,
      note: payload.versionNote || 'Initial version',
      room: JSON.parse(JSON.stringify(initRoom)),
      items: JSON.parse(JSON.stringify(initItems)),
      customShapes: JSON.parse(JSON.stringify(initShapes)),
      utilityRoutes: JSON.parse(JSON.stringify(initRoutes)),
      drawings: JSON.parse(JSON.stringify(initDrawings)),
      layers: JSON.parse(JSON.stringify(initLayers)),
      wallFinishId: payload.wallFinishId || this.getPlannerMaterials().defaultWallFinishId,
      floorFinishId: payload.floorFinishId || this.getPlannerMaterials().defaultFloorFinishId,
    };

    const created: KitchenPlannerDesign = {
      id: `kpd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      customerId,
      customerName,
      customerEmail,
      name: (payload.name || `Kitchen Layout #${customerExistingCount + 1}`).trim(),
      version: 1,
      kitchenType: payload.kitchenType || 'Restaurant Kitchen',
      unit: payload.unit || 'ft',
      room: initRoom,
      items: initItems,
      customShapes: initShapes,
      utilityRoutes: initRoutes,
      drawings: initDrawings,
      layers: initLayers,
      snapSettings: payload.snapSettings,
      versionHistory: [firstSnapshot],
      wallFinishId: payload.wallFinishId || this.getPlannerMaterials().defaultWallFinishId,
      floorFinishId: payload.floorFinishId || this.getPlannerMaterials().defaultFloorFinishId,
      layout2dImage: safeLayout2d,
      preview3dImage: safePreview3d,
      notes: payload.notes || '',
      createdAt: now,
      updatedAt: now,
    };

    this.data.plannerDesigns.unshift(created);
    await this.persist();
    return created;
  }

  public async restorePlannerDesignVersion(
    customerId: string,
    designId: string,
    versionNumber: number,
    isAdmin = false
  ): Promise<KitchenPlannerDesign | null> {
    if (!Array.isArray(this.data.plannerDesigns)) return null;
    const idx = this.data.plannerDesigns.findIndex((d) =>
      isAdmin ? d.id === designId : d.id === designId && d.customerId === customerId
    );
    if (idx === -1) return null;
    const existing = this.data.plannerDesigns[idx];
    const targetSnap = (existing.versionHistory || []).find((v) => v.versionNumber === versionNumber);
    if (!targetSnap) return null;

    const now = new Date().toISOString();
    const nextVersion = (existing.version || 1) + 1;
    const restoredSnap: PlannerDesignVersionSnapshot = {
      versionNumber: nextVersion,
      savedAt: now,
      savedBy: existing.customerName,
      note: `Restored from v${versionNumber}`,
      room: JSON.parse(JSON.stringify(targetSnap.room)),
      items: JSON.parse(JSON.stringify(targetSnap.items)),
      customShapes: JSON.parse(JSON.stringify(targetSnap.customShapes || [])),
      utilityRoutes: JSON.parse(JSON.stringify(targetSnap.utilityRoutes || [])),
      drawings: JSON.parse(JSON.stringify(targetSnap.drawings || [])),
      layers: normalizePlannerLayers(targetSnap.layers),
      wallFinishId: targetSnap.wallFinishId || existing.wallFinishId || this.getPlannerMaterials().defaultWallFinishId,
      floorFinishId: targetSnap.floorFinishId || existing.floorFinishId || this.getPlannerMaterials().defaultFloorFinishId,
    };

    const updated: KitchenPlannerDesign = {
      ...existing,
      version: nextVersion,
      room: JSON.parse(JSON.stringify(targetSnap.room)),
      items: JSON.parse(JSON.stringify(targetSnap.items)),
      customShapes: JSON.parse(JSON.stringify(targetSnap.customShapes || [])),
      utilityRoutes: JSON.parse(JSON.stringify(targetSnap.utilityRoutes || [])),
      drawings: JSON.parse(JSON.stringify(targetSnap.drawings || [])),
      layers: normalizePlannerLayers(targetSnap.layers),
      versionHistory: [...(existing.versionHistory || []), restoredSnap].slice(-25),
      updatedAt: now,
    };
    this.data.plannerDesigns[idx] = updated;
    await this.persist();
    return updated;
  }

  public getPlannerCadSettings(): PlannerCadAdminSettings {
    if (!this.data.plannerCadSettings) {
      this.data.plannerCadSettings = JSON.parse(JSON.stringify(DEFAULT_PLANNER_CAD_SETTINGS));
    }
    return this.data.plannerCadSettings!;
  }

  public async updatePlannerCadSettings(
    updates: Partial<PlannerCadAdminSettings>,
    actorName = 'Super Admin'
  ): Promise<PlannerCadAdminSettings> {
    const current = this.getPlannerCadSettings();
    const merged: PlannerCadAdminSettings = {
      ...current,
      ...updates,
      enabledToolCategories: {
        ...current.enabledToolCategories,
        ...(updates.enabledToolCategories || {}),
      },
      defaultSnapSettings: {
        ...current.defaultSnapSettings,
        ...(updates.defaultSnapSettings || {}),
      },
      validationRules: {
        ...current.validationRules,
        ...(updates.validationRules || {}),
      },
      rolePermissions: {
        sales_manager: {
          ...current.rolePermissions.sales_manager,
          ...(updates.rolePermissions?.sales_manager || {}),
        },
        accountant: {
          ...current.rolePermissions.accountant,
          ...(updates.rolePermissions?.accountant || {}),
        },
      },
      utilityStyles: Array.isArray(updates.utilityStyles) && updates.utilityStyles.length > 0 ? updates.utilityStyles : current.utilityStyles,
      customShapePresets: Array.isArray(updates.customShapePresets) && updates.customShapePresets.length > 0 ? updates.customShapePresets : current.customShapePresets,
      layerDefaults: Array.isArray(updates.layerDefaults) && updates.layerDefaults.length > 0 ? normalizePlannerLayers(updates.layerDefaults) : current.layerDefaults,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.plannerCadSettings = merged;
    await this.addAuditLog(actorName, 'Super Admin', 'UPDATE_PLANNER_CAD_SETTINGS', 'PlannerCAD', 'planner_cad', 'Updated 3D CAD Setup Planner settings & role permissions');
    await this.persist();
    return merged;
  }

  public async convertCustomShapeToProduct(
    shape: PlannerCustomShape,
    actorName = 'Super Admin'
  ): Promise<Product> {
    const now = new Date().toISOString();
    const defaultCat = this.data.categories[0] || { id: 'custom-fabrication', name: 'Custom Fabrication' };
    const dimsStr = `${Math.round(shape.lengthM * 1000)} x ${Math.round(shape.widthM * 1000)} x ${Math.round(shape.heightM * 1000)} mm`;
    const newProduct: Product = {
      id: `prod-fab-${Date.now()}`,
      name: shape.name.trim() || 'Custom Fabricated Kitchen Unit',
      sku: `KK-FAB-${String(Date.now()).slice(-5)}`,
      categoryId: defaultCat.id,
      categoryName: defaultCat.name,
      price: 0,
      isQuotationOnly: true,
      gstRate: 18,
      hsnCode: '8419',
      stock: 5,
      minOrderQty: 1,
      unit: 'Unit',
      description: shape.description || `Custom fabricated commercial kitchen unit converted from 3D CAD Planner (${shape.shapeType}, ${dimsStr}).`,
      dimensions: dimsStr,
      materialGrade: shape.material === 'stainless_steel' ? 'SS-304 Food Grade' : shape.material,
      images: [],
      specifications: {
        Dimensions: dimsStr,
        'Fabrication Type': shape.shapeType.replace(/_/g, ' '),
        Material: shape.material.replace(/_/g, ' '),
      },
      visibility: 'Published',
      plannerEnabled: true,
      plannerCategory: 'Prep Tables & Fabrication',
      plannerDimensions: {
        lengthM: shape.lengthM,
        widthM: shape.widthM,
        heightM: shape.heightM,
        allowResize: true,
        dimensionsVerified: true,
      },
      createdAt: now,
      updatedAt: now,
    } as unknown as Product;

    this.data.products.unshift(newProduct);
    await this.addAuditLog(actorName, 'Super Admin', 'CONVERT_CUSTOM_SHAPE_TO_PRODUCT', 'Product', newProduct.id, `Converted custom shape "${shape.name}" into catalog product ${newProduct.sku}`);
    await this.persist();
    return newProduct;
  }

  public async deletePlannerDesign(
    customerId: string,
    designId: string,
    isAdmin = false
  ): Promise<boolean> {
    if (!Array.isArray(this.data.plannerDesigns)) return false;
    const idx = this.data.plannerDesigns.findIndex((d) =>
      isAdmin ? d.id === designId : d.id === designId && d.customerId === customerId
    );
    if (idx === -1) return false;
    this.data.plannerDesigns.splice(idx, 1);
    await this.persist();
    return true;
  }

  public async duplicatePlannerDesign(
    customerId: string,
    designId: string
  ): Promise<KitchenPlannerDesign | null> {
    if (!Array.isArray(this.data.plannerDesigns)) return null;
    const source = this.data.plannerDesigns.find(
      (d) => d.id === designId && d.customerId === customerId
    );
    if (!source) return null;
    const now = new Date().toISOString();
    const copy: KitchenPlannerDesign = {
      ...JSON.parse(JSON.stringify(source)),
      id: `kpd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `${source.name} (Copy)`,
      version: 1,
      shareToken: undefined,
      createdAt: now,
      updatedAt: now,
    };
    this.data.plannerDesigns.unshift(copy);
    await this.persist();
    return copy;
  }

  public async ensureDesignShareToken(
    customerId: string,
    designId: string,
    isAdmin = false
  ): Promise<{ design: KitchenPlannerDesign; shareToken: string } | null> {
    if (!Array.isArray(this.data.plannerDesigns)) return null;
    const idx = this.data.plannerDesigns.findIndex((d) =>
      isAdmin ? d.id === designId : d.id === designId && d.customerId === customerId
    );
    if (idx === -1) return null;
    const existing = this.data.plannerDesigns[idx];
    const token = existing.shareToken || crypto.randomBytes(16).toString('hex');
    if (!existing.shareToken) {
      this.data.plannerDesigns[idx] = {
        ...existing,
        shareToken: token,
        updatedAt: new Date().toISOString(),
      };
      await this.persist();
    }
    return { design: this.data.plannerDesigns[idx], shareToken: token };
  }

  public getSharedPlannerDesign(shareToken: string): Omit<KitchenPlannerDesign, 'customerEmail'> | null {
    if (!shareToken || !Array.isArray(this.data.plannerDesigns)) return null;
    const found = this.data.plannerDesigns.find((d) => d.shareToken === shareToken);
    if (!found) return null;
    const { customerEmail: _redacted, ...publicDesign } = found;
    return publicDesign;
  }

  public getCatalog3DIntegrationReport(): Catalog3DIntegrationReport {
    return buildCatalog3DIntegrationReport(this.data.products || [], this.data.categories || []);
  }

  public getPlannerEnquiries(): PlannerQuotationRequest[] {
    return [...(this.data.plannerEnquiries || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public async createPlannerQuotationRequest(
    payload: Omit<PlannerQuotationRequest, 'id' | 'enquiryNumber' | 'status' | 'createdAt' | 'updatedAt' | 'crmLeadId'>
  ): Promise<{ enquiry: PlannerQuotationRequest; lead: CRMLead }> {
    if (!Array.isArray(this.data.plannerEnquiries)) this.data.plannerEnquiries = [];
    const seq = this.data.plannerEnquirySequence || 1;
    this.data.plannerEnquirySequence = seq + 1;
    const year = new Date().getFullYear();
    const enquiryNumber = `KK-PLAN-${year}-${String(seq).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const safeLayout2d = payload.layout2dImage ? sanitizeAssetUrl(payload.layout2dImage) : undefined;
    const safePreview3d = payload.preview3dImage ? sanitizeAssetUrl(payload.preview3dImage) : undefined;

    const itemSummary = payload.items.length > 0
      ? payload.items.map((it) => `${it.productName} (${it.sku || it.plannerCategory})`).join(', ')
      : 'No equipment items placed yet';

    const roomLabel = `${(payload.room.lengthM / 0.3048).toFixed(1)} ft × ${(payload.room.widthM / 0.3048).toFixed(1)} ft × ${(payload.room.heightM / 0.3048).toFixed(1)} ft (${payload.room.lengthM.toFixed(2)}m × ${payload.room.widthM.toFixed(2)}m × ${payload.room.heightM.toFixed(2)}m)`;

    const estimatedBudget = payload.items.reduce(
      (sum, it) => sum + (it.price > 0 && !it.isQuotationOnly ? it.price : 0),
      0
    );

    const lead = await this.saveCRMLead(
      {
        title: `3D Setup Planner Quote (${enquiryNumber}) - ${payload.companyName || payload.customerName}`,
        contactPerson: payload.customerName,
        companyName: payload.companyName || payload.customerName,
        phone: payload.phone,
        email: payload.email,
        city: [payload.city, payload.state].filter(Boolean).join(', ') || 'India',
        source: '3D Setup Planner Quotation',
        productName: `${payload.kitchenType} (${payload.items.length} units)`,
        stage: 'New',
        estimatedBudget,
        requirements: `Enquiry ID: ${enquiryNumber} | Kitchen Type: ${payload.kitchenType} | Room: ${roomLabel} | Equipment (${payload.items.length}): ${itemSummary}${payload.additionalRequirements ? ` | Notes: ${payload.additionalRequirements}` : ''}`,
      },
      payload.customerName
    );

    const enquiry: PlannerQuotationRequest = {
      id: `plq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      enquiryNumber,
      designId: payload.designId,
      customerId: payload.customerId,
      customerName: payload.customerName.trim(),
      companyName: (payload.companyName || '').trim(),
      phone: payload.phone.trim(),
      email: payload.email.trim(),
      city: (payload.city || '').trim(),
      state: (payload.state || '').trim(),
      kitchenType: payload.kitchenType,
      unit: payload.unit,
      room: payload.room,
      items: payload.items,
      wallFinishId: payload.wallFinishId,
      floorFinishId: payload.floorFinishId,
      layout2dImage: safeLayout2d,
      preview3dImage: safePreview3d,
      additionalRequirements: (payload.additionalRequirements || '').trim(),
      crmLeadId: lead.id,
      status: 'New',
      createdAt: now,
      updatedAt: now,
    };

    this.data.plannerEnquiries.unshift(enquiry);
    await this.addAuditLog(
      payload.customerName,
      'Customer',
      'PLANNER_QUOTATION_REQUESTED',
      'PlannerQuotationRequest',
      enquiry.id,
      `Submitted 3D Setup Planner quotation request ${enquiryNumber} (${payload.kitchenType}, ${payload.items.length} equipment items)`
    );
    await this.persist();
    return { enquiry, lead };
  }

  public async updatePlannerEnquiry(
    id: string,
    updates: Partial<Pick<PlannerQuotationRequest, 'status' | 'adminNotes' | 'quotationId'>>,
    actorName = 'Admin'
  ): Promise<PlannerQuotationRequest | null> {
    const idx = (this.data.plannerEnquiries || []).findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const updated: PlannerQuotationRequest = {
      ...this.data.plannerEnquiries[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.data.plannerEnquiries[idx] = updated;
    await this.addAuditLog(
      actorName,
      'Admin',
      'PLANNER_ENQUIRY_UPDATED',
      'PlannerQuotationRequest',
      id,
      `Updated planner enquiry ${updated.enquiryNumber} status to ${updated.status}`
    );
    await this.persist();
    return updated;
  }

  public async convertPlannerEnquiryToQuotation(
    enquiryId: string,
    actorName = 'Admin'
  ): Promise<{ quotation: Quotation; enquiry: PlannerQuotationRequest } | null> {
    const enquiry = (this.data.plannerEnquiries || []).find((e) => e.id === enquiryId);
    if (!enquiry) return null;

    // Group placed equipment by productId to compute clean quantities
    const grouped = new Map<string, { item: PlannerQuotationRequest['items'][number]; qty: number }>();
    for (const placed of enquiry.items) {
      const existing = grouped.get(placed.productId);
      if (existing) {
        existing.qty += 1;
      } else {
        grouped.set(placed.productId, { item: placed, qty: 1 });
      }
    }

    const quotationItems = Array.from(grouped.values()).map(({ item, qty }) => {
      const prod = this.data.products.find((p) => p.id === item.productId);
      const unitPrice = prod && prod.price > 0 && !prod.isQuotationOnly ? prod.price : item.price || 0;
      const gstRate = prod?.gstRate ?? 18;
      const taxableAmount = unitPrice * qty;
      const totalAmount = taxableAmount * (1 + gstRate / 100);
      return {
        productId: item.productId,
        description: item.productName,
        size: `${item.lengthM.toFixed(2)}m × ${item.widthM.toFixed(2)}m × ${item.heightM.toFixed(2)}m`,
        sku: item.sku,
        hsnCode: prod?.hsnCode || '84198190',
        quantity: qty,
        unit: prod?.unit || 'Nos',
        unitPrice,
        gstRate,
        taxableAmount,
        totalAmount,
      };
    });

    const isInterState = enquiry.state.trim().toLowerCase() !== 'bihar';
    const subtotal = quotationItems.reduce((s, i) => s + i.taxableAmount, 0);
    const totalGst = quotationItems.reduce((s, i) => s + (i.totalAmount - i.taxableAmount), 0);

    const quotation = await this.saveQuotation(
      {
        customerName: enquiry.customerName,
        companyName: enquiry.companyName || enquiry.customerName,
        email: enquiry.email,
        phone: enquiry.phone,
        billingAddress: [enquiry.city, enquiry.state].filter(Boolean).join(', ') || 'India',
        shippingAddress: [enquiry.city, enquiry.state].filter(Boolean).join(', ') || 'India',
        placeOfSupply: enquiry.state || 'Bihar',
        isInterState,
        items: quotationItems,
        subtotal,
        discountAmount: 0,
        taxableAmount: subtotal,
        cgstAmount: isInterState ? 0 : totalGst / 2,
        sgstAmount: isInterState ? 0 : totalGst / 2,
        igstAmount: isInterState ? totalGst : 0,
        freightInstallationCharges: 0,
        grandTotal: subtotal + totalGst,
        status: 'Draft',
        notes: `Generated from 3D Setup Planner Enquiry ${enquiry.enquiryNumber} (${enquiry.kitchenType}). Room: ${enquiry.room.lengthM.toFixed(2)}m × ${enquiry.room.widthM.toFixed(2)}m × ${enquiry.room.heightM.toFixed(2)}m. ${enquiry.additionalRequirements || ''}`,
      },
      actorName
    );

    const updatedEnquiry = (await this.updatePlannerEnquiry(
      enquiry.id,
      { status: 'Quotation Sent', quotationId: quotation.id },
      actorName
    ))!;

    return { quotation, enquiry: updatedEnquiry };
  }

  // --- Customer-Wise Persistent Shopping Cart ---

  public getCartSettings(): CartCheckoutSettings {
    return {
      ...DEFAULT_CART_SETTINGS,
      ...(this.data.cartSettings || {}),
    };
  }

  public getCoupons(): CartCoupon[] {
    if (!Array.isArray(this.data.coupons)) {
      this.data.coupons = DEFAULT_COUPONS.map((c) => ({ ...c }));
    }
    return this.data.coupons;
  }

  private getOrCreateCartRecord(customerId: string): CustomerCartRecord {
    if (!Array.isArray(this.data.customerCarts)) {
      this.data.customerCarts = [];
    }
    let record = this.data.customerCarts.find((c) => c.customerId === customerId);
    if (!record) {
      const now = new Date().toISOString();
      record = {
        customerId,
        items: [],
        createdAt: now,
        updatedAt: now,
      };
      this.data.customerCarts.push(record);
    }
    return record;
  }

  private buildHydratedCustomerCart(record: CustomerCartRecord): HydratedCustomerCart {
    const cartSettings = this.getCartSettings();
    const coupons = this.getCoupons();
    const hydrated = hydrateCustomerCart(
      record,
      this.data.products,
      coupons,
      cartSettings,
      this.data.settings
    );
    const activeCoupons = cartSettings.couponsEnabled
      ? coupons.filter((c) => c.active && (!c.expiresAt || new Date(c.expiresAt).getTime() >= Date.now()))
      : [];

    return {
      customerId: record.customerId,
      items: hydrated.items,
      unavailableItems: hydrated.unavailableItems,
      summary: hydrated.summary,
      settings: cartSettings,
      availableCoupons: activeCoupons,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  public getCustomerCart(customerId: string): HydratedCustomerCart {
    const existing = (this.data.customerCarts || []).find((c) => c.customerId === customerId);
    const record: CustomerCartRecord = existing || {
      customerId,
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return this.buildHydratedCustomerCart(record);
  }

  public async addItemToCustomerCart(
    customerId: string,
    productId: string,
    quantity = 1
  ): Promise<{
    success: boolean;
    cart: HydratedCustomerCart;
    error?: string;
    reason?: string;
  }> {
    const product = this.getProductById(productId);
    const cartSettings = this.getCartSettings();
    const record = this.getOrCreateCartRecord(customerId);
    const now = new Date().toISOString();

    const result = addOrIncrementCartLine(record.items, product, quantity, cartSettings, now);
    if (!result.success) {
      return {
        success: false,
        cart: this.buildHydratedCustomerCart(record),
        error: result.error,
        reason: result.reason,
      };
    }

    record.items = result.lines;
    record.updatedAt = now;
    await this.persist();

    return {
      success: true,
      cart: this.buildHydratedCustomerCart(record),
      reason: result.reason,
    };
  }

  public async updateCustomerCartItemQuantity(
    customerId: string,
    productId: string,
    quantity: number
  ): Promise<{
    success: boolean;
    cart: HydratedCustomerCart;
    error?: string;
    reason?: string;
  }> {
    const product = this.getProductById(productId);
    const cartSettings = this.getCartSettings();
    const record = this.getOrCreateCartRecord(customerId);
    const now = new Date().toISOString();

    const result = setCartLineQuantity(record.items, productId, quantity, product, cartSettings, now);
    record.items = result.lines;
    if (record.items.length === 0) {
      record.couponCode = undefined;
    }
    record.updatedAt = now;
    await this.persist();

    return {
      success: result.success,
      cart: this.buildHydratedCustomerCart(record),
      error: result.error,
      reason: result.reason,
    };
  }

  public async removeItemFromCustomerCart(
    customerId: string,
    productId: string
  ): Promise<HydratedCustomerCart> {
    const record = this.getOrCreateCartRecord(customerId);
    record.items = record.items.filter((l) => l.productId !== productId);
    if (record.items.length === 0) {
      record.couponCode = undefined;
    }
    record.updatedAt = new Date().toISOString();
    await this.persist();
    return this.buildHydratedCustomerCart(record);
  }

  public async applyCustomerCartCoupon(
    customerId: string,
    couponCode: string
  ): Promise<{ success: boolean; cart: HydratedCustomerCart; error?: string }> {
    const record = this.getOrCreateCartRecord(customerId);
    const cartSettings = this.getCartSettings();
    const coupons = this.getCoupons();
    const normalized = (couponCode || '').trim().toUpperCase();

    if (!normalized) {
      return {
        success: false,
        cart: this.buildHydratedCustomerCart(record),
        error: 'Please enter a coupon or promotional code.',
      };
    }

    const currentHydrated = hydrateCustomerCart(
      { ...record, couponCode: undefined },
      this.data.products,
      coupons,
      cartSettings,
      this.data.settings
    );

    if (currentHydrated.items.length === 0) {
      return {
        success: false,
        cart: this.buildHydratedCustomerCart(record),
        error: 'Add at least one purchasable product before applying a coupon.',
      };
    }

    const evaluation = evaluateCouponDiscount(
      normalized,
      currentHydrated.summary.subtotal,
      coupons,
      cartSettings
    );

    if (evaluation.couponError || !evaluation.appliedCoupon) {
      return {
        success: false,
        cart: this.buildHydratedCustomerCart(record),
        error: evaluation.couponError || 'Invalid coupon code.',
      };
    }

    record.couponCode = evaluation.appliedCoupon.code;
    record.updatedAt = new Date().toISOString();
    await this.persist();

    return {
      success: true,
      cart: this.buildHydratedCustomerCart(record),
    };
  }

  public async removeCustomerCartCoupon(customerId: string): Promise<HydratedCustomerCart> {
    const record = this.getOrCreateCartRecord(customerId);
    record.couponCode = undefined;
    record.updatedAt = new Date().toISOString();
    await this.persist();
    return this.buildHydratedCustomerCart(record);
  }

  public async cleanupUnavailableCartItems(customerId: string): Promise<HydratedCustomerCart> {
    const record = this.getOrCreateCartRecord(customerId);
    const hydrated = this.buildHydratedCustomerCart(record);
    const validIds = new Set(hydrated.items.map((i) => i.product.id));
    record.items = record.items.filter((l) => validIds.has(l.productId));
    if (record.items.length === 0) {
      record.couponCode = undefined;
    }
    record.updatedAt = new Date().toISOString();
    await this.persist();
    return this.buildHydratedCustomerCart(record);
  }

  public async clearCustomerCart(customerId: string): Promise<HydratedCustomerCart> {
    const record = this.getOrCreateCartRecord(customerId);
    record.items = [];
    record.couponCode = undefined;
    record.updatedAt = new Date().toISOString();
    await this.persist();
    return this.buildHydratedCustomerCart(record);
  }

  // --- Admin Customer Cart Management (Authorized & Audit-Logged) ---

  public async getAdminCartAnalytics(
    actorName = 'Admin',
    actorRole = 'Admin',
    auditCustomerInspect = false
  ): Promise<AdminCartAnalytics> {
    const cartSettings = this.getCartSettings();
    const coupons = this.getCoupons();
    const analytics = computeAdminCartAnalytics(
      this.data.customerCarts || [],
      this.data.customers || [],
      this.data.products,
      coupons,
      cartSettings,
      this.data.settings
    );

    if (auditCustomerInspect) {
      await this.addAuditLog(
        actorName,
        actorRole,
        'ADMIN_VIEW_CUSTOMER_CARTS',
        'CustomerCart',
        'ALL',
        `Authorized inspection of ${analytics.summary.activeCartsCount} active customer cart(s) and ${analytics.summary.abandonedCartsCount} abandoned cart(s)`
      );
      await this.persist();
    }

    return analytics;
  }

  public async updateAdminCartSettings(
    updates: Partial<CartCheckoutSettings> & {
      freeShippingThreshold?: number;
      standardShippingFee?: number;
    },
    actorName = 'Admin',
    actorRole = 'Admin'
  ): Promise<{ settings: CartCheckoutSettings; shippingSettings: { freeShippingThreshold: number; standardShippingFee: number } }> {
    const current = this.getCartSettings();
    const next: CartCheckoutSettings = {
      abandonedCartHours:
        typeof updates.abandonedCartHours === 'number' && Number.isFinite(updates.abandonedCartHours)
          ? Math.max(1, Math.min(720, Math.round(updates.abandonedCartHours)))
          : current.abandonedCartHours,
      maxQuantityPerItem:
        typeof updates.maxQuantityPerItem === 'number' && Number.isFinite(updates.maxQuantityPerItem)
          ? Math.max(1, Math.min(200, Math.round(updates.maxQuantityPerItem)))
          : current.maxQuantityPerItem,
      minOrderAmount:
        typeof updates.minOrderAmount === 'number' && Number.isFinite(updates.minOrderAmount)
          ? Math.max(0, Math.round(updates.minOrderAmount))
          : current.minOrderAmount,
      couponsEnabled:
        typeof updates.couponsEnabled === 'boolean' ? updates.couponsEnabled : current.couponsEnabled,
      requireStockValidation:
        typeof updates.requireStockValidation === 'boolean'
          ? updates.requireStockValidation
          : current.requireStockValidation,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };

    this.data.cartSettings = next;

    if (
      typeof updates.freeShippingThreshold === 'number' &&
      Number.isFinite(updates.freeShippingThreshold) &&
      updates.freeShippingThreshold >= 0
    ) {
      this.data.settings.freeShippingThreshold = Math.round(updates.freeShippingThreshold);
    }
    if (
      typeof updates.standardShippingFee === 'number' &&
      Number.isFinite(updates.standardShippingFee) &&
      updates.standardShippingFee >= 0
    ) {
      this.data.settings.standardShippingFee = Math.round(updates.standardShippingFee);
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      'UPDATE_CART_SETTINGS',
      'CartCheckoutSettings',
      'global',
      `Updated cart settings: abandoned threshold ${next.abandonedCartHours}h, max qty ${next.maxQuantityPerItem}, min order ₹${next.minOrderAmount}, coupons ${next.couponsEnabled ? 'enabled' : 'disabled'}, stock validation ${next.requireStockValidation ? 'on' : 'off'}`
    );
    await this.persist();

    return {
      settings: next,
      shippingSettings: {
        freeShippingThreshold: this.data.settings.freeShippingThreshold,
        standardShippingFee: this.data.settings.standardShippingFee,
      },
    };
  }

  public async saveAdminCoupon(
    couponInput: Partial<CartCoupon>,
    actorName = 'Admin',
    actorRole = 'Admin'
  ): Promise<CartCoupon> {
    const code = (couponInput.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code || code.length < 3 || code.length > 24) {
      throw new Error('Coupon code must be 3–24 alphanumeric characters.');
    }
    const discountType: 'percentage' | 'flat' =
      couponInput.discountType === 'flat' ? 'flat' : 'percentage';
    const rawValue = Number(couponInput.value);
    if (!Number.isFinite(rawValue) || rawValue <= 0) {
      throw new Error('Coupon discount value must be greater than zero.');
    }
    const value = discountType === 'percentage' ? Math.min(80, rawValue) : Math.round(rawValue);
    const minOrderAmount = Math.max(0, Math.round(Number(couponInput.minOrderAmount) || 0));
    const maxDiscountAmount =
      couponInput.maxDiscountAmount && Number(couponInput.maxDiscountAmount) > 0
        ? Math.round(Number(couponInput.maxDiscountAmount))
        : undefined;

    const coupons = this.getCoupons();
    const existingIdx = coupons.findIndex((c) => c.code.toUpperCase() === code);
    const saved: CartCoupon = {
      code,
      description: (couponInput.description || `${value}${discountType === 'percentage' ? '%' : ' INR'} Commercial Discount`).trim(),
      discountType,
      value,
      minOrderAmount,
      maxDiscountAmount,
      active: couponInput.active !== false,
      expiresAt: couponInput.expiresAt ? String(couponInput.expiresAt) : undefined,
      createdAt: existingIdx >= 0 ? coupons[existingIdx].createdAt : new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      coupons[existingIdx] = saved;
    } else {
      coupons.unshift(saved);
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      existingIdx >= 0 ? 'UPDATE_CART_COUPON' : 'CREATE_CART_COUPON',
      'CartCoupon',
      code,
      `${existingIdx >= 0 ? 'Updated' : 'Created'} coupon ${code} (${discountType === 'percentage' ? `${value}%` : `₹${value}`}, active=${saved.active})`
    );
    await this.persist();
    return saved;
  }

  public async deleteAdminCoupon(
    codeInput: string,
    actorName = 'Admin',
    actorRole = 'Admin'
  ): Promise<boolean> {
    const code = (codeInput || '').trim().toUpperCase();
    const coupons = this.getCoupons();
    const before = coupons.length;
    this.data.coupons = coupons.filter((c) => c.code.toUpperCase() !== code);
    if (this.data.coupons.length === before) return false;

    await this.addAuditLog(
      actorName,
      actorRole,
      'DELETE_CART_COUPON',
      'CartCoupon',
      code,
      `Deleted promotional coupon ${code}`
    );
    await this.persist();
    return true;
  }

  // =========================================================================
  // ROLE-BASED EMPLOYEE AUTH, PERMISSIONS & LOGIN HISTORY
  // =========================================================================

  private toPublicEmployee(emp: EmployeeAccount): PublicEmployeeAccount {
    const { passwordHash: _omit, ...rest } = emp;
    return {
      ...rest,
      effectivePermissions: resolveEffectivePermissions(emp.role, emp.customPermissions, emp.revokedPermissions),
    };
  }

  private recordLoginHistoryEntry(entry: Omit<LoginHistoryEntry, 'id' | 'timestamp'>): LoginHistoryEntry {
    if (!Array.isArray(this.data.loginHistory)) this.data.loginHistory = [];
    const rec: LoginHistoryEntry = {
      id: `lh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.loginHistory.unshift(rec);
    if (this.data.loginHistory.length > 500) {
      this.data.loginHistory = this.data.loginHistory.slice(0, 500);
    }
    return rec;
  }

  public getLoginHistory(): LoginHistoryEntry[] {
    return this.data.loginHistory || [];
  }

  public getEmployees(): PublicEmployeeAccount[] {
    return (this.data.employees || []).map((e) => this.toPublicEmployee(e));
  }

  public findEmployeeByIdentifier(identifier: string): EmployeeAccount | undefined {
    const raw = String(identifier || '').trim().toLowerCase();
    const digits = raw.replace(/\D/g, '');
    return (this.data.employees || []).find((e) => {
      if (e.email.toLowerCase() === raw) return true;
      if (e.username.toLowerCase() === raw) return true;
      if (raw === 'officekitchkraft@gmail.com' && e.role === 'super_admin') return true;
      if (digits.length >= 10 && e.mobile.replace(/\D/g, '').endsWith(digits.slice(-10))) return true;
      return false;
    });
  }

  public async authenticateEmployee(
    identifier: string,
    password: string,
    selectedRole: EmployeeRole,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<{ success: boolean; statusCode?: number; error?: string; user?: UserSession; token?: string }> {
    const emp = this.findEmployeeByIdentifier(identifier);
    if (!emp) {
      this.recordLoginHistoryEntry({
        identifier,
        requestedRole: selectedRole,
        status: 'Failed',
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
        details: `Login attempt failed: unknown employee identifier "${identifier}".`,
      });
      await this.persist();
      return { success: false, statusCode: 401, error: 'Invalid credentials. Please verify your email, username, or mobile number and password.' };
    }

    if (!emp.isActive) {
      this.recordLoginHistoryEntry({
        employeeId: emp.id,
        identifier,
        employeeName: emp.name,
        requestedRole: selectedRole,
        actualRole: emp.role,
        status: 'Account Inactive',
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
        details: `Blocked login for deactivated employee account ${emp.email}.`,
      });
      await this.persist();
      return { success: false, statusCode: 403, error: 'This employee account is deactivated. Contact Super Admin for reactivation.' };
    }

    const passwordMatches = verifyEmployeePasswordScrypt(password, emp.passwordHash);

    if (!passwordMatches) {
      this.recordLoginHistoryEntry({
        employeeId: emp.id,
        identifier,
        employeeName: emp.name,
        requestedRole: selectedRole,
        actualRole: emp.role,
        status: 'Failed',
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
        details: `Incorrect password submitted for ${emp.email} (${selectedRole}).`,
      });
      await this.persist();
      return { success: false, statusCode: 401, error: 'Incorrect password. Please try again or use Forgot Password.' };
    }

    // CRITICAL RBAC CHECK: Selected role MUST match employee's assigned role on the server
    if (emp.role !== selectedRole) {
      this.recordLoginHistoryEntry({
        employeeId: emp.id,
        identifier,
        employeeName: emp.name,
        requestedRole: selectedRole,
        actualRole: emp.role,
        status: 'Role Mismatch Blocked',
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
        details: `Access blocked: ${emp.email} (assigned ${emp.role}) attempted to sign in as ${selectedRole}.`,
      });
      await this.addAuditLog(
        emp.name,
        emp.role,
        'ROLE_MISMATCH_BLOCKED',
        'EmployeeAuth',
        emp.id,
        `Blocked unauthorized role login attempt as "${selectedRole}" (assigned role: "${emp.role}")`
      );
      await this.persist();
      return {
        success: false,
        statusCode: 403,
        error: `Access denied. Your account is assigned to the ${getRoleDisplayTitle(emp.role)} role and cannot sign in as ${getRoleDisplayTitle(selectedRole)}.`,
      };
    }

    const effectivePermissions = resolveEffectivePermissions(emp.role, emp.customPermissions, emp.revokedPermissions);
    const timeoutMins = Math.max(15, Number(process.env.ADMIN_SESSION_TIMEOUT_MINUTES) || 480);
    const expiresAt = new Date(Date.now() + timeoutMins * 60 * 1000).toISOString();



    const isCoreAdminAccount =
      emp.id === 'emp-super-01' || emp.id === 'emp-sales-01' || emp.id === 'emp-acct-01';
    const sessionDisplayName = isCoreAdminAccount ? getRoleDisplayTitle(emp.role) : emp.name;

    emp.lastLoginAt = new Date().toISOString();
    const sessionUser: UserSession = {
      id: emp.id,
      name: sessionDisplayName,
      fullName: emp.fullName || emp.name,
      loginDisplayName: sessionDisplayName,
      username: emp.username,
      email: emp.email,
      phone: emp.mobile,
      department: emp.department,
      designation: emp.designation,
      profilePhotoUrl: emp.profilePhotoUrl,
      lastLoginAt: emp.lastLoginAt,
      profileUpdatedAt: emp.updatedAt,
      role: emp.role,
      companyName: this.data.settings.companyName,
      permissions: effectivePermissions,
      restrictedModules: emp.restrictedModules || [],
      sessionExpiresAt: expiresAt,
    };

    const token = await this.createSessionToken(sessionUser);
    this.recordLoginHistoryEntry({
      employeeId: emp.id,
      identifier,
      employeeName: emp.name,
      requestedRole: selectedRole,
      actualRole: emp.role,
      status: 'Success',
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
      details: `Authenticated ${emp.name} into ${emp.role} workspace.`,
    });
    await this.addAuditLog(
      emp.name,
      emp.role,
      'EMPLOYEE_LOGIN',
      'EmployeeAuth',
      emp.id,
      `Signed into ${emp.role} dashboard`
    );
    await this.persist();
    return { success: true, user: sessionUser, token };
  }

  public async requestEmployeePasswordReset(identifier: string): Promise<{ success: boolean; message: string; resetCodePreview?: string }> {
    const emp = this.findEmployeeByIdentifier(identifier);
    if (!emp || !emp.isActive) {
      return {
        success: true,
        message: 'If an active employee account matches that identifier, a password reset verification code has been logged for Super Admin approval.',
      };
    }
    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    if (!this.data.passwordResetTokens) this.data.passwordResetTokens = {};
    this.data.passwordResetTokens[emp.email.toLowerCase()] = {
      employeeId: emp.id,
      email: emp.email,
      code,
      expiresAt,
      failedAttempts: 0,
    };
    await this.addAuditLog(
      emp.name,
      emp.role,
      'PASSWORD_RESET_REQUESTED',
      'EmployeeAccount',
      emp.id,
      `Password reset requested for ${emp.email}. Expires in 15 minutes.`
    );
    await this.persist();
    return {
      success: true,
      message: 'Password reset verification initiated. Enter the 6-digit verification code provided by your Super Admin / email dispatch to set a new password.',
    };
  }

  public async completeEmployeePasswordReset(
    identifier: string,
    code: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!newPassword || newPassword.length < 8) {
      return { success: false, error: 'New password must be at least 8 characters long.' };
    }
    const emp = this.findEmployeeByIdentifier(identifier);
    if (!emp) return { success: false, error: 'Invalid verification details.' };
    const emailKey = emp.email.toLowerCase();
    const tokenRec = this.data.passwordResetTokens?.[emailKey];
    if (!tokenRec || Date.now() > new Date(tokenRec.expiresAt).getTime()) {
      if (tokenRec) {
        delete this.data.passwordResetTokens[emailKey];
        await this.persist();
      }
      return { success: false, error: 'Invalid or expired verification code.' };
    }
    const supplied = Buffer.from(String(code || '').trim(), 'utf8');
    const expected = Buffer.from(String(tokenRec.code || '').trim(), 'utf8');
    const codeMatches = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
    if (!codeMatches) {
      tokenRec.failedAttempts = (tokenRec.failedAttempts || 0) + 1;
      if (tokenRec.failedAttempts >= 5) {
        delete this.data.passwordResetTokens[emailKey];
      }
      await this.persist();
      return {
        success: false,
        error:
          tokenRec.failedAttempts >= 5
            ? 'Too many incorrect verification attempts. Please request a new password reset code.'
            : 'Invalid or expired verification code.',
      };
    }
    emp.passwordHash = hashEmployeePasswordScrypt(newPassword);
    emp.updatedAt = new Date().toISOString();
    delete this.data.passwordResetTokens[emailKey];
    this.recordLoginHistoryEntry({
      employeeId: emp.id,
      identifier: emp.email,
      employeeName: emp.name,
      requestedRole: emp.role,
      actualRole: emp.role,
      status: 'Password Reset',
      details: `Employee ${emp.email} completed password reset.`,
    });
    await this.addAuditLog(emp.name, emp.role, 'PASSWORD_RESET_COMPLETED', 'EmployeeAccount', emp.id, `Password updated via verified reset code`);
    await this.persist();
    return { success: true };
  }

  public async createEmployee(
    input: {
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
    },
    actorName = 'Super Admin'
  ): Promise<PublicEmployeeAccount> {
    const email = String(input.email || '').trim().toLowerCase();
    const username = String(input.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!input.name?.trim() || !email || !username || !input.password || input.password.length < 8) {
      throw new Error('Name, username, email, and a password of at least 8 characters are required.');
    }
    if ((this.data.employees || []).some((e) => e.email.toLowerCase() === email || e.username.toLowerCase() === username)) {
      throw new Error('An employee with this email or username already exists.');
    }
    const now = new Date().toISOString();
    const emp: EmployeeAccount = {
      id: `emp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: input.name.trim(),
      username,
      email,
      mobile: String(input.mobile || '').trim(),
      role: input.role,
      designation: String(input.designation || input.role.replace('_', ' ')).trim(),
      department: String(input.department || 'Operations').trim(),
      passwordHash: hashEmployeePasswordScrypt(input.password),
      isActive: true,
      customPermissions: Array.isArray(input.customPermissions) ? input.customPermissions : [],
      restrictedModules: Array.isArray(input.restrictedModules) ? input.restrictedModules : [],
      createdAt: now,
      updatedAt: now,
    };
    this.data.employees.push(emp);
    await this.addAuditLog(actorName, 'super_admin', 'EMPLOYEE_CREATED', 'EmployeeAccount', emp.id, `Created ${emp.role} account for ${emp.name} (${emp.email})`);
    await this.persist();
    return this.toPublicEmployee(emp);
  }

  public async updateEmployee(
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
    }>,
    actorName = 'Super Admin'
  ): Promise<PublicEmployeeAccount | null> {
    const emp = (this.data.employees || []).find((e) => e.id === id);
    if (!emp) return null;
    // Prevent deactivating the last active Super Admin
    if (
      emp.role === 'super_admin' &&
      (updates.isActive === false || (updates.role && updates.role !== 'super_admin'))
    ) {
      const otherActiveSupers = this.data.employees.filter(
        (e) => e.id !== id && e.role === 'super_admin' && e.isActive
      );
      if (otherActiveSupers.length === 0) {
        throw new Error('Cannot deactivate or demote the only active Super Admin account.');
      }
    }

    if (updates.name !== undefined && updates.name.trim()) emp.name = updates.name.trim();
    if (updates.mobile !== undefined) emp.mobile = updates.mobile.trim();
    if (updates.role !== undefined) emp.role = updates.role;
    if (updates.designation !== undefined) emp.designation = updates.designation.trim();
    if (updates.department !== undefined) emp.department = updates.department.trim();
    if (updates.isActive !== undefined) emp.isActive = Boolean(updates.isActive);
    if (Array.isArray(updates.customPermissions)) emp.customPermissions = updates.customPermissions;
    if (Array.isArray(updates.revokedPermissions)) emp.revokedPermissions = updates.revokedPermissions;
    if (Array.isArray(updates.restrictedModules)) emp.restrictedModules = updates.restrictedModules;
    emp.updatedAt = new Date().toISOString();

    await this.addAuditLog(
      actorName,
      'super_admin',
      'EMPLOYEE_UPDATED',
      'EmployeeAccount',
      emp.id,
      `Updated employee ${emp.email}: role=${emp.role}, active=${emp.isActive}, customPerms=${emp.customPermissions.length}, revokedPerms=${(emp.revokedPermissions || []).length}, restricted=${emp.restrictedModules.length}`
    );
    await this.persist();
    return this.toPublicEmployee(emp);
  }

  public async resetEmployeePasswordByAdmin(
    id: string,
    newPassword: string,
    actorName = 'Super Admin'
  ): Promise<boolean> {
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    const emp = (this.data.employees || []).find((e) => e.id === id);
    if (!emp) return false;
    emp.passwordHash = hashEmployeePasswordScrypt(newPassword);
    emp.updatedAt = new Date().toISOString();
    // Revoke existing sessions for this employee so they must re-login
    for (const [tok, sess] of Object.entries(this.data.sessions || {})) {
      if (sess.userId === emp.id) delete this.data.sessions[tok];
    }
    this.recordLoginHistoryEntry({
      employeeId: emp.id,
      identifier: emp.email,
      employeeName: emp.name,
      requestedRole: emp.role,
      actualRole: emp.role,
      status: 'Password Reset',
      details: `Password reset by Super Admin (${actorName}). Existing sessions revoked.`,
    });
    await this.addAuditLog(actorName, 'super_admin', 'EMPLOYEE_PASSWORD_RESET', 'EmployeeAccount', emp.id, `Reset password for ${emp.email}`);
    await this.persist();
    return true;
  }

  // =========================================================================
  // SUPER ADMIN WEBSITE CONTENT CMS (DRAFT / PREVIEW / PUBLISH)
  // =========================================================================

  public getPublishedWebsiteCms(): WebsiteCmsSectionContent {
    if (!this.data.websiteCms) this.data.websiteCms = getDefaultWebsiteCms();
    return this.data.websiteCms.published;
  }

  public getAdminWebsiteCms(): WebsiteCmsState {
    if (!this.data.websiteCms) this.data.websiteCms = getDefaultWebsiteCms();
    return this.data.websiteCms;
  }

  public async saveWebsiteCmsDraft(
    draftUpdates: Partial<WebsiteCmsSectionContent>,
    actorName = 'Super Admin'
  ): Promise<WebsiteCmsState> {
    if (!this.data.websiteCms) this.data.websiteCms = getDefaultWebsiteCms();
    this.data.websiteCms.draft = {
      ...this.data.websiteCms.draft,
      ...draftUpdates,
      socialLinks: {
        ...this.data.websiteCms.draft.socialLinks,
        ...(draftUpdates.socialLinks || {}),
      },
    };
    this.data.websiteCms.hasUnpublishedChanges = true;
    this.data.websiteCms.lastSavedDraftAt = new Date().toISOString();
    this.data.websiteCms.lastSavedDraftBy = actorName;
    await this.addAuditLog(actorName, 'super_admin', 'CMS_DRAFT_SAVED', 'WebsiteCms', 'main', `Saved website CMS draft changes`);
    await this.persist();
    return this.data.websiteCms;
  }

  public async publishWebsiteCms(actorName = 'Super Admin'): Promise<WebsiteCmsState> {
    if (!this.data.websiteCms) this.data.websiteCms = getDefaultWebsiteCms();
    this.data.websiteCms.published = JSON.parse(JSON.stringify(this.data.websiteCms.draft));
    this.data.websiteCms.hasUnpublishedChanges = false;
    this.data.websiteCms.lastPublishedAt = new Date().toISOString();
    this.data.websiteCms.lastPublishedBy = actorName;
    await this.addAuditLog(actorName, 'super_admin', 'CMS_PUBLISHED', 'WebsiteCms', 'main', `Published website CMS changes to live website`);
    await this.persist();
    return this.data.websiteCms;
  }

  // =========================================================================
  // SUPER ADMIN PAGE-WISE WEBSITE MANAGEMENT SYSTEM (ALL 7 PAGES + GLOBAL)
  // =========================================================================

  private ensureWebsitePagesInitialized(): void {
    if (!this.data.websitePages) {
      this.data.websitePages = buildDefaultWebsitePages(
        this.data.settings,
        this.data.websiteCms?.published,
        this.data.aboutUs
      );
    } else {
      const defaults = buildDefaultWebsitePages(
        this.data.settings,
        this.data.websiteCms?.published,
        this.data.aboutUs
      );
      for (const key of WEBSITE_PAGE_KEYS) {
        if (!this.data.websitePages[key]) {
          this.data.websitePages[key] = defaults[key];
        }
      }
    }
    if (!this.data.websiteGlobalSettings) {
      this.data.websiteGlobalSettings = buildDefaultWebsiteGlobalSettings(
        this.data.settings,
        this.data.websiteCms?.published
      );
    }
    if (!this.data.websiteGlobalSettings.footerSettings) {
      this.data.websiteGlobalSettings.footerSettings = buildDefaultFooterSettings(
        this.data.settings,
        this.data.websiteCms?.published
      );
    }
    if (!Array.isArray(this.data.websiteHistory)) {
      this.data.websiteHistory = [];
    }
  }

  private appendWebsiteHistory(entry: Omit<WebsiteChangeHistoryEntry, 'id' | 'timestamp'>): WebsiteChangeHistoryEntry {
    this.ensureWebsitePagesInitialized();
    const record: WebsiteChangeHistoryEntry = {
      id: `wh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.websiteHistory = [record, ...(this.data.websiteHistory || [])].slice(0, 300);
    return record;
  }

  public getPublishedWebsiteBundle(): PublishedWebsiteBundle {
    this.ensureWebsitePagesInitialized();
    const pages = {} as Record<WebsitePageKey, WebsitePageContent>;
    for (const key of WEBSITE_PAGE_KEYS) {
      const rec = this.data.websitePages![key];
      pages[key] = {
        ...rec.published,
        isPublished: rec.isPublished !== false,
      };
    }
    return {
      pages,
      globalSettings: this.data.websiteGlobalSettings!,
    };
  }

  public getAdminWebsiteBundle(): AdminWebsiteBundle {
    this.ensureWebsitePagesInitialized();
    return {
      pages: this.data.websitePages!,
      globalSettings: this.data.websiteGlobalSettings!,
      history: this.getWebsiteChangeHistory(),
    };
  }

  public getWebsiteChangeHistory(): WebsiteChangeHistoryEntry[] {
    this.ensureWebsitePagesInitialized();
    const pageHistory = this.data.websiteHistory || [];
    const productHistoryMapped: WebsiteChangeHistoryEntry[] = (this.data.productHistory || [])
      .slice(0, 80)
      .map((ph) => ({
        id: `prod-hist-${ph.id}`,
        timestamp: ph.timestamp,
        actorName: ph.actorName,
        actorRole: ph.actorRole,
        targetType: 'product',
        targetKey: ph.productId,
        targetLabel: `${ph.productName} (${ph.sku})`,
        action: ph.eventType,
        summary: ph.summary,
        previousSummary: ph.changes?.map((c) => `${c.field}: ${c.from}`).join(' | '),
        updatedSummary: ph.changes?.map((c) => `${c.field}: ${c.to}`).join(' | '),
      }));
    return [...pageHistory, ...productHistoryMapped]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 250);
  }

  public async saveWebsitePageDraft(
    pageKey: WebsitePageKey,
    draftInput: Partial<WebsitePageContent>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WebsitePageRecord> {
    if (!isValidWebsitePageKey(pageKey)) {
      throw new Error(`Invalid website page key "${pageKey}".`);
    }
    this.ensureWebsitePagesInitialized();
    const record = this.data.websitePages![pageKey];
    const merged: WebsitePageContent = sanitizeWebsitePageContent({
      ...record.draft,
      ...draftInput,
      pageKey,
    });
    if (!merged.headline) {
      throw new Error('Page headline is required.');
    }
    const prevHeadline = record.draft.headline;
    record.draft = merged;
    record.hasUnpublishedChanges = true;
    record.lastSavedDraftAt = new Date().toISOString();
    record.lastSavedDraftBy = actorName;

    this.appendWebsiteHistory({
      actorName,
      actorRole,
      targetType: 'page',
      targetKey: pageKey,
      targetLabel: WEBSITE_PAGE_META[pageKey].label,
      action: 'Draft Saved',
      summary: `Saved draft changes for ${WEBSITE_PAGE_META[pageKey].label}.`,
      previousSummary: prevHeadline ? `Headline: ${prevHeadline}` : undefined,
      updatedSummary: `Headline: ${merged.headline} (${merged.sections.length} custom sections)`,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'WEBSITE_PAGE_DRAFT_SAVED',
      'WebsitePage',
      pageKey,
      `Saved draft for ${WEBSITE_PAGE_META[pageKey].label}`
    );
    await this.persist();
    return record;
  }

  public async publishWebsitePage(
    pageKey: WebsitePageKey,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ page: WebsitePageRecord; settings: WebsiteSettings; websiteCms: WebsiteCmsSectionContent }> {
    if (!isValidWebsitePageKey(pageKey)) {
      throw new Error(`Invalid website page key "${pageKey}".`);
    }
    this.ensureWebsitePagesInitialized();
    const record = this.data.websitePages![pageKey];
    const now = new Date().toISOString();
    const prevSnapshot: WebsitePageContent = JSON.parse(JSON.stringify(record.published));
    const revisionId = `rev-${pageKey}-${Date.now()}`;

    record.revisions = [
      {
        id: revisionId,
        savedAt: now,
        savedBy: actorName,
        actorRole,
        action: 'Published' as const,
        summary: `Previous live snapshot before publishing "${record.draft.headline}"`,
        snapshot: prevSnapshot,
      },
      ...(record.revisions || []),
    ].slice(0, 15);

    record.published = JSON.parse(JSON.stringify(record.draft));
    record.published.isPublished = true;
    record.isPublished = true;
    record.hasUnpublishedChanges = false;
    record.lastPublishedAt = now;
    record.lastPublishedBy = actorName;

    // Cross-sync with legacy WebsiteCms when Home page publishes
    if (pageKey === 'home') {
      if (!this.data.websiteCms) this.data.websiteCms = getDefaultWebsiteCms();
      const pub = record.published;
      const cmsPatch: Partial<WebsiteCmsSectionContent> = {
        heroBadge: pub.badge || this.data.websiteCms.published.heroBadge,
        heroHeadline: pub.headline,
        heroHighlightText: pub.highlightText || this.data.websiteCms.published.heroHighlightText,
        heroSubheadline: pub.subheadline,
        heroPrimaryCta: pub.primaryCtaText || this.data.websiteCms.published.heroPrimaryCta,
        heroSecondaryCta: pub.secondaryCtaText || this.data.websiteCms.published.heroSecondaryCta,
        heroImageUrl: pub.heroImageUrl ?? this.data.websiteCms.published.heroImageUrl,
        heroStats: pub.heroStats && pub.heroStats.length > 0 ? pub.heroStats : this.data.websiteCms.published.heroStats,
        seoTitle: pub.seoTitle || this.data.websiteCms.published.seoTitle,
        seoMetaDescription: pub.seoDescription || this.data.websiteCms.published.seoMetaDescription,
        seoKeywords: pub.seoKeywords || this.data.websiteCms.published.seoKeywords,
      };
      this.data.websiteCms.draft = { ...this.data.websiteCms.draft, ...cmsPatch };
      this.data.websiteCms.published = { ...this.data.websiteCms.published, ...cmsPatch };
      this.data.websiteCms.hasUnpublishedChanges = false;
      this.data.websiteCms.lastPublishedAt = now;
      this.data.websiteCms.lastPublishedBy = actorName;
    }

    // Cross-sync with AboutUsData when About Us page publishes
    if (pageKey === 'about' && this.data.aboutUs) {
      const pub = record.published;
      this.data.aboutUs = {
        ...this.data.aboutUs,
        hero: {
          ...this.data.aboutUs.hero,
          badge: pub.badge || this.data.aboutUs.hero.badge,
          heading: pub.headline || this.data.aboutUs.hero.heading,
          tagline: pub.highlightText || pub.subheadline || this.data.aboutUs.hero.tagline,
          paragraphs: [
            pub.companyIntro || pub.subheadline || this.data.aboutUs.hero.paragraphs[0] || '',
            pub.companyHistory || pub.description || this.data.aboutUs.hero.paragraphs[1] || '',
          ].filter((p) => Boolean(p && p.trim())),
          imageUrl: pub.heroImageUrl || this.data.aboutUs.hero.imageUrl,
        },
        vision: {
          ...this.data.aboutUs.vision,
          heading: pub.visionTitle || this.data.aboutUs.vision.heading,
          content: pub.visionBody || this.data.aboutUs.vision.content,
        },
        mission: {
          ...this.data.aboutUs.mission,
          heading: pub.missionTitle || this.data.aboutUs.mission.heading,
          content: pub.missionBody || this.data.aboutUs.mission.content,
        },
      };
    }

    // Cross-sync official contact details when Contact Us page publishes
    if (pageKey === 'contact') {
      const pub = record.published;
      this.data.settings = {
        ...this.data.settings,
        companyName: pub.contactCompanyName?.trim() || this.data.settings.companyName,
        manufacturingUnitAddress: pub.manufacturingAddress?.trim() || this.data.settings.manufacturingUnitAddress,
        corporateOfficeAddress: pub.corporateAddress?.trim() || this.data.settings.corporateOfficeAddress,
        branchOfficeAddress: pub.branchAddress?.trim() || this.data.settings.branchOfficeAddress,
        phone: pub.contactPhone?.trim() || this.data.settings.phone,
        altPhone: pub.contactAltPhone?.trim() ?? this.data.settings.altPhone,
        email: pub.contactEmail?.trim() || this.data.settings.email,
      };
      if (this.data.websiteGlobalSettings) {
        this.data.websiteGlobalSettings = {
          ...this.data.websiteGlobalSettings,
          contactPhone: this.data.settings.phone,
          contactAltPhone: this.data.settings.altPhone,
          contactEmail: this.data.settings.email,
          whatsappLink: pub.whatsappLink || this.data.websiteGlobalSettings.whatsappLink,
          socialLinks: pub.socialLinks
            ? { ...this.data.websiteGlobalSettings.socialLinks, ...pub.socialLinks }
            : this.data.websiteGlobalSettings.socialLinks,
          updatedAt: now,
          updatedBy: actorName,
        };
      }
      if (this.data.websiteCms && pub.socialLinks) {
        this.data.websiteCms.published.socialLinks = {
          ...this.data.websiteCms.published.socialLinks,
          ...pub.socialLinks,
        };
        this.data.websiteCms.draft.socialLinks = {
          ...this.data.websiteCms.draft.socialLinks,
          ...pub.socialLinks,
        };
      }
    }

    this.appendWebsiteHistory({
      actorName,
      actorRole,
      targetType: 'page',
      targetKey: pageKey,
      targetLabel: WEBSITE_PAGE_META[pageKey].label,
      action: 'Published Live',
      summary: `Published live changes to ${WEBSITE_PAGE_META[pageKey].label}.`,
      previousSummary: `Headline: ${prevSnapshot.headline}`,
      updatedSummary: `Headline: ${record.published.headline}`,
      revisionId,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'WEBSITE_PAGE_PUBLISHED',
      'WebsitePage',
      pageKey,
      `Published ${WEBSITE_PAGE_META[pageKey].label} to live website`
    );
    await this.persist();
    return {
      page: record,
      settings: this.data.settings,
      websiteCms: this.getPublishedWebsiteCms(),
    };
  }

  public async setWebsitePagePublishedStatus(
    pageKey: WebsitePageKey,
    isPublished: boolean,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WebsitePageRecord> {
    if (!isValidWebsitePageKey(pageKey)) {
      throw new Error(`Invalid website page key "${pageKey}".`);
    }
    this.ensureWebsitePagesInitialized();
    const record = this.data.websitePages![pageKey];
    record.isPublished = Boolean(isPublished);
    record.published.isPublished = Boolean(isPublished);
    this.appendWebsiteHistory({
      actorName,
      actorRole,
      targetType: 'page',
      targetKey: pageKey,
      targetLabel: WEBSITE_PAGE_META[pageKey].label,
      action: isPublished ? 'Page Published' : 'Page Unpublished',
      summary: `${WEBSITE_PAGE_META[pageKey].label} marked as ${isPublished ? 'Published' : 'Unpublished'}.`,
    });
    await this.persist();
    return record;
  }

  public async restoreWebsitePageRevision(
    pageKey: WebsitePageKey,
    revisionId: string,
    publishImmediately = false,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WebsitePageRecord> {
    if (!isValidWebsitePageKey(pageKey)) {
      throw new Error(`Invalid website page key "${pageKey}".`);
    }
    this.ensureWebsitePagesInitialized();
    const record = this.data.websitePages![pageKey];
    const rev = (record.revisions || []).find((r) => r.id === revisionId);
    if (!rev) {
      throw new Error('Revision snapshot not found.');
    }
    const restored: WebsitePageContent = JSON.parse(JSON.stringify(rev.snapshot));
    const now = new Date().toISOString();
    record.draft = restored;
    record.lastSavedDraftAt = now;
    record.lastSavedDraftBy = actorName;
    if (publishImmediately) {
      record.published = JSON.parse(JSON.stringify(restored));
      record.hasUnpublishedChanges = false;
      record.lastPublishedAt = now;
      record.lastPublishedBy = actorName;
    } else {
      record.hasUnpublishedChanges = true;
    }

    this.appendWebsiteHistory({
      actorName,
      actorRole,
      targetType: 'page',
      targetKey: pageKey,
      targetLabel: WEBSITE_PAGE_META[pageKey].label,
      action: publishImmediately ? 'Revision Restored & Published' : 'Revision Restored to Draft',
      summary: `Restored revision from ${new Date(rev.savedAt).toLocaleString('en-IN')} for ${WEBSITE_PAGE_META[pageKey].label}.`,
      revisionId: rev.id,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'WEBSITE_PAGE_RESTORED',
      'WebsitePage',
      pageKey,
      `Restored revision ${revisionId} for ${WEBSITE_PAGE_META[pageKey].label}`
    );
    await this.persist();
    return record;
  }

  public async saveWebsiteGlobalSettings(
    updates: Partial<WebsiteGlobalSettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ globalSettings: WebsiteGlobalSettings; settings: WebsiteSettings }> {
    this.ensureWebsitePagesInitialized();
    const prev = this.data.websiteGlobalSettings!;
    const now = new Date().toISOString();

    const next: WebsiteGlobalSettings = {
      ...prev,
      ...updates,
      logoUrl: updates.logoUrl !== undefined ? sanitizeCmsUrl(updates.logoUrl) || prev.logoUrl : prev.logoUrl,
      companyName: updates.companyName !== undefined ? String(updates.companyName).trim() || prev.companyName : prev.companyName,
      tagline: updates.tagline !== undefined ? String(updates.tagline).trim() : prev.tagline,
      primaryColor: sanitizeCmsHexColor(updates.primaryColor, prev.primaryColor || '#1e3a8a'),
      accentColor: sanitizeCmsHexColor(updates.accentColor, prev.accentColor || '#ea580c'),
      fontFamily: updates.fontFamily !== undefined ? String(updates.fontFamily).trim() || prev.fontFamily : prev.fontFamily,
      whatsappLink: updates.whatsappLink !== undefined ? sanitizeCmsUrl(updates.whatsappLink) : prev.whatsappLink,
      commonBannerCtaLink:
        updates.commonBannerCtaLink !== undefined
          ? sanitizeCmsUrl(updates.commonBannerCtaLink)
          : prev.commonBannerCtaLink,
      socialLinks: {
        facebook: sanitizeCmsUrl(updates.socialLinks?.facebook ?? prev.socialLinks.facebook),
        instagram: sanitizeCmsUrl(updates.socialLinks?.instagram ?? prev.socialLinks.instagram),
        linkedin: sanitizeCmsUrl(updates.socialLinks?.linkedin ?? prev.socialLinks.linkedin),
        youtube: sanitizeCmsUrl(updates.socialLinks?.youtube ?? prev.socialLinks.youtube),
        whatsapp: sanitizeCmsUrl(updates.socialLinks?.whatsapp ?? prev.socialLinks.whatsapp),
      },
      navItems:
        Array.isArray(updates.navItems) && updates.navItems.length > 0
          ? updates.navItems.map((n, idx) => ({
              ...n,
              label: String(n.label || '').trim() || WEBSITE_PAGE_META[n.key]?.navLabel || n.key,
              order: Number.isFinite(Number(n.order)) ? Number(n.order) : idx,
              visible: n.visible !== false,
            }))
          : prev.navItems,
      headingAnimation:
        updates.headingAnimation !== undefined
          ? normalizeHeadingAnimationSettings({
              ...updates.headingAnimation,
              updatedAt: now,
              updatedBy: actorName,
            })
          : normalizeHeadingAnimationSettings(prev.headingAnimation),
      footerSettings:
        updates.footerSettings !== undefined
          ? sanitizeFooterSettings({ ...updates.footerSettings, updatedBy: actorName }, prev.footerSettings || buildDefaultFooterSettings(this.data.settings, this.data.websiteCms?.published))
          : prev.footerSettings,
      updatedAt: now,
      updatedBy: actorName,
    };

    this.data.websiteGlobalSettings = next;

    // Consistently update shared global identity/contact fields without touching page-specific copy
    this.data.settings = {
      ...this.data.settings,
      logoUrl: next.logoUrl || this.data.settings.logoUrl,
      companyName: next.companyName || this.data.settings.companyName,
      tagline: next.tagline || this.data.settings.tagline,
      phone: next.contactPhone || this.data.settings.phone,
      altPhone: next.contactAltPhone ?? this.data.settings.altPhone,
      email: next.contactEmail || this.data.settings.email,
    };
    if (this.data.websiteCms) {
      this.data.websiteCms.published.footerAboutText = next.footerAboutText;
      this.data.websiteCms.published.footerCopyright = next.footerCopyright;
      this.data.websiteCms.published.socialLinks = { ...next.socialLinks };
      this.data.websiteCms.published.announcementEnabled = next.headerAnnouncementEnabled;
      this.data.websiteCms.published.announcementText = next.headerAnnouncementText;
      this.data.websiteCms.draft.footerAboutText = next.footerAboutText;
      this.data.websiteCms.draft.footerCopyright = next.footerCopyright;
      this.data.websiteCms.draft.socialLinks = { ...next.socialLinks };
    }

    this.appendWebsiteHistory({
      actorName,
      actorRole,
      targetType: 'global_settings',
      targetKey: 'global',
      targetLabel: 'Website Global Settings',
      action: 'Global Settings Updated',
      summary: `Updated global website settings (Company: ${next.companyName}, Theme: ${next.primaryColor}, Font: ${next.fontFamily}).`,
      previousSummary: `Company: ${prev.companyName} | Color: ${prev.primaryColor}`,
      updatedSummary: `Company: ${next.companyName} | Color: ${next.primaryColor}`,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'WEBSITE_GLOBAL_SETTINGS_UPDATED',
      'WebsiteGlobalSettings',
      'global',
      `Updated Website Global Settings`
    );
    await this.persist();
    return { globalSettings: next, settings: this.data.settings };
  }

  /**
   * Super Admin Footer Management: saves all footer sections/content/styles.
   * Persisted immediately to the database so every website page reflects it.
   */
  public async saveFooterSettings(
    updates: Partial<FooterSettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin',
    publish = true
  ): Promise<{ footerSettings: FooterSettings; globalSettings: WebsiteGlobalSettings }> {
    this.ensureWebsitePagesInitialized();
    const prev = this.data.websiteGlobalSettings!;
    const prevFooter = prev.footerSettings || buildDefaultFooterSettings(this.data.settings, this.data.websiteCms?.published);
    const now = new Date().toISOString();
    const sanitized = sanitizeFooterSettings({ ...updates, updatedBy: actorName }, prevFooter);
    const nextFooter: FooterSettings = publish
      ? { ...sanitized, updatedAt: now, updatedBy: actorName, publishedAt: now, publishedBy: actorName }
      : sanitized;

    const nextGlobal: WebsiteGlobalSettings = {
      ...prev,
      footerSettings: nextFooter,
      footerAboutText: nextFooter.aboutText,
      footerCopyright: `${nextFooter.copyrightText}`,
      socialLinks: {
        ...prev.socialLinks,
        instagram: nextFooter.socialLinks.find((s) => s.icon === 'instagram')?.url || prev.socialLinks.instagram,
        facebook: nextFooter.socialLinks.find((s) => s.icon === 'facebook')?.url || prev.socialLinks.facebook,
        youtube: nextFooter.socialLinks.find((s) => s.icon === 'youtube')?.url || prev.socialLinks.youtube,
      },
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.websiteGlobalSettings = nextGlobal;
    if (this.data.websiteCms) {
      this.data.websiteCms.published.footerAboutText = nextFooter.aboutText;
      this.data.websiteCms.published.footerCopyright = nextFooter.copyrightText;
      this.data.websiteCms.draft.footerAboutText = nextFooter.aboutText;
      this.data.websiteCms.draft.footerCopyright = nextFooter.copyrightText;
      this.data.websiteCms.published.socialLinks = { ...nextGlobal.socialLinks };
      this.data.websiteCms.draft.socialLinks = { ...nextGlobal.socialLinks };
    }
    if (nextFooter.companyName && nextFooter.companyName !== this.data.settings.companyName) {
      // Keep company identity synchronized when admin updates the footer company name.
      this.data.settings = { ...this.data.settings, companyName: nextFooter.companyName };
    }

    this.appendWebsiteHistory({
      actorName,
      actorRole,
      targetType: 'footer_settings',
      targetKey: 'footer',
      targetLabel: 'Website Footer',
      action: publish ? 'Footer Published' : 'Footer Draft Saved',
      summary: `Updated footer management (${nextFooter.bottomBarItems.length} bottom items, ${nextFooter.quickLinks.length} quick links, ${nextFooter.productLinks.length} product links).`,
      previousSummary: `Sections: ${prevFooter.sections.filter((s) => s.enabled).length} enabled`,
      updatedSummary: `Sections: ${nextFooter.sections.filter((s) => s.enabled).length} enabled`,
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      publish ? 'WEBSITE_FOOTER_PUBLISHED' : 'WEBSITE_FOOTER_SAVED',
      'WebsiteFooterSettings',
      'footer',
      `Footer management ${publish ? 'published' : 'saved'} (${nextFooter.bottomBarItems.length} bottom items)`
    );
    await this.persist();
    return { footerSettings: nextFooter, globalSettings: nextGlobal };
  }

  // =========================================================================
  // ADVANCED GST INVOICE & QUOTATION SYSTEM (VERSIONED & IMMUTABLE AUDIT)
  // =========================================================================

  private nextFormattedDocumentNumber(kind: DocumentKind, customPrefix?: string): string {
    if (!this.data.documentNumbering) {
      this.data.documentNumbering = getDefaultDocumentNumbering({
        invoiceSequence: this.data.invoiceSequence,
        quotationSequence: this.data.quotationSequence,
        challanSequence: (this.data.challanSequence || 0) + 1,
      });
    }
    const series = this.data.documentNumbering[kind];
    const effectiveSeries = customPrefix
      ? {
          ...series,
          prefix: customPrefix.trim().toUpperCase().replace(/[^A-Z0-9/-]/g, '') || series.prefix,
        }
      : series;

    const existingNums = new Set<string>(
      kind === 'invoice'
        ? (this.data.invoices || []).map((i) => i.invoiceNumber.toUpperCase())
        : kind === 'quotation'
        ? (this.data.quotations || []).map((q) => q.quotationNumber.toUpperCase())
        : (this.data.deliveryChallans || []).map((c) => c.challanNumber.toUpperCase())
    );

    let seq = Math.max(1, Number(series.nextSequence) || 1);
    let candidate = '';
    do {
      candidate = formatSeriesDocumentNumber(effectiveSeries, seq);
      seq += 1;
    } while (existingNums.has(candidate.toUpperCase()));

    series.nextSequence = seq;
    if (kind === 'invoice') this.data.invoiceSequence = Math.max(this.data.invoiceSequence, seq - 1);
    if (kind === 'quotation') this.data.quotationSequence = Math.max(this.data.quotationSequence, seq - 1);
    if (kind === 'challan') this.data.challanSequence = Math.max(this.data.challanSequence || 0, seq - 1);
    return candidate;
  }

  private nextSequentialInvoiceNumber(customPrefix?: string): string {
    return this.nextFormattedDocumentNumber('invoice', customPrefix);
  }

  public async saveCustomInvoice(
    payload: Partial<Invoice> & {
      customPrefix?: string;
      finalize?: boolean;
      allowRevision?: boolean;
      revisionReason?: string;
      overallDiscountAmount?: number;
      deductStockOnFinalize?: boolean;
      publicBaseUrl?: string;
    },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<Invoice> {
    const settings = this.data.settings;
    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    if (rawItems.length === 0) {
      throw new Error('At least one product row is required to save an invoice.');
    }

    const companyStateCode = resolveStateCode(settings.state || 'Bihar');
    const customerStateCode = payload.stateCode || resolveStateCode(payload.stateName || payload.placeOfSupply || settings.state || 'Bihar');
    const taxTreatment = resolveTaxTreatment(payload.taxMode, companyStateCode, customerStateCode);
    const isInterState =
      payload.taxMode
        ? taxTreatment.isInterState
        : payload.isInterState !== undefined
        ? Boolean(payload.isInterState)
        : taxTreatment.isInterState;

    const computed = calculateDocumentLinesAndTotals(
      rawItems.map((it) => ({
        productId: it.productId,
        description: it.description,
        size: it.size,
        sku: it.sku,
        hsnCode: it.hsnCode || '84198120',
        quantity: Number(it.quantity) || 1,
        unit: it.unit || 'Nos',
        rate: Number(it.rate) || 0,
        discountAmount: Number(it.discountAmount) || 0,
        gstRate: Number(it.gstRate) || 18,
      })),
      {
        isInterState,
        isExempt: taxTreatment.isExempt,
        freightCharges: Number(payload.freightCharges) || 0,
        otherCharges: Number(payload.otherCharges) || 0,
        overallDiscountAmount: Number(payload.overallDiscountAmount) || 0,
      }
    );

    const existingIdx = payload.id ? this.data.invoices.findIndex((i) => i.id === payload.id) : -1;
    const isDraft =
      payload.finalize === true
        ? false
        : payload.finalize === false || payload.isDraft === true || payload.status === 'Draft';
    const selectedBank = pickBankAccount(
      this.data.bankAccounts,
      'invoice',
      payload.selectedBankId,
      settings
    );
    const customBankOverride =
      payload.bankDetails &&
      payload.bankDetails.bankName?.trim() &&
      payload.bankDetails.accountNumber?.trim() &&
      payload.bankDetails.ifscCode?.trim()
        ? {
            bankName: payload.bankDetails.bankName.trim(),
            accountHolder: payload.bankDetails.accountHolder?.trim() || settings.accountHolder,
            accountNumber: payload.bankDetails.accountNumber.trim(),
            ifscCode: payload.bankDetails.ifscCode.trim().toUpperCase(),
            branch: payload.bankDetails.branch?.trim() || settings.branch,
            upiId: payload.bankDetails.upiId?.trim() || selectedBank?.upiId || settings.upiId,
            qrCodeUrl: payload.bankDetails.qrCodeUrl || selectedBank?.qrCodeUrl,
          }
        : null;
    const resolvedBankDetails = customBankOverride
      ? customBankOverride
      : selectedBank
      ? {
          bankName: selectedBank.bankName,
          accountHolder: selectedBank.accountHolder,
          accountNumber: selectedBank.accountNumber,
          ifscCode: selectedBank.ifscCode,
          branch: selectedBank.branch,
          upiId: selectedBank.upiId,
          qrCodeUrl: selectedBank.qrCodeUrl,
        }
      : {
          bankName: settings.bankName,
          accountHolder: settings.accountHolder,
          accountNumber: settings.accountNumber,
          ifscCode: settings.ifscCode,
          branch: settings.branch,
          upiId: settings.upiId,
        };

    if (existingIdx >= 0) {
      const prev = this.normalizeInvoiceDepositRecord(this.data.invoices[existingIdx]);
      if (prev.status === 'Cancelled') {
        throw new Error('Cancelled invoices cannot be edited. Please duplicate the invoice instead.');
      }

      const wasFinalized = !prev.isDraft && prev.status !== 'Draft';
      if (wasFinalized && !payload.allowRevision && !payload.revisionReason?.trim()) {
        throw new Error(
          'Finalized financial invoices are immutable to protect statutory accounting history. Provide an authorized revision reason, duplicate as a new draft, or issue a Credit/Debit Note.'
        );
      }

      const rawDepositInput =
        payload.depositAmount !== undefined
          ? payload.depositAmount
          : payload.deposit_amount !== undefined
          ? payload.deposit_amount
          : prev.depositAmount ?? 0;
      const depositValidation = validateDepositAmount(rawDepositInput, computed.grandTotal);
      if (!depositValidation.valid) {
        throw new Error(depositValidation.error || 'Invalid Deposit Amount.');
      }
      const depositSummary = calculateDepositSummary(computed.grandTotal, depositValidation.value);
      const prevDeposit = Number(prev.depositAmount ?? prev.deposit_amount ?? 0);

      const nowIso = new Date().toISOString();
      const depositAuditHistory = Array.isArray(prev.depositAuditHistory) ? [...prev.depositAuditHistory] : [];
      const depositChanged = Math.abs(prevDeposit - depositSummary.depositAmount) > 0.001;
      if (depositChanged) {
        depositAuditHistory.push({
          changedAt: nowIso,
          changedBy: actorName,
          actorRole,
          previousDeposit: prevDeposit,
          newDeposit: depositSummary.depositAmount,
          grandTotal: computed.grandTotal,
          remainingBalance: depositSummary.remainingBalance,
          paymentStatus: depositSummary.paymentStatus,
          reason: payload.revisionReason?.trim() || 'Deposit amount updated on invoice',
        });
      }

      const versionHistory = Array.isArray(prev.versionHistory) ? [...prev.versionHistory] : [];
      if (wasFinalized) {
        versionHistory.push({
          version: prev.version || 1,
          savedAt: nowIso,
          savedBy: actorName,
          reason: payload.revisionReason?.trim() || 'Authorized invoice correction',
          grandTotal: prev.grandTotal,
          depositAmount: prevDeposit,
          remainingBalance: prev.remainingBalance,
          status: prev.status,
        });
      }

      const nextStatus: Invoice['status'] = isDraft
        ? 'Draft'
        : prev.status === 'Draft'
        ? 'Unpaid'
        : payload.status || prev.status;

      const resolvedInvoiceNumber =
        prev.isDraft && !isDraft && prev.invoiceNumber.startsWith('DRAFT-')
          ? this.nextSequentialInvoiceNumber(payload.customPrefix)
          : prev.invoiceNumber;

      const qrPayload = !isDraft
        ? await this.generateInvoiceQrPayload(payload.publicBaseUrl, {
            verificationToken: prev.verificationToken || prev.documentSnapshot?.qrCode?.verificationToken,
            verificationUrl: prev.verificationUrl || prev.documentSnapshot?.qrCode?.verificationUrl,
            qrCodeDataUrl: prev.qrCodeDataUrl || prev.documentSnapshot?.qrCode?.qrCodeDataUrl,
            qrGeneratedAt: prev.qrGeneratedAt || prev.documentSnapshot?.qrCode?.generatedAt,
          })
        : undefined;

      // Capture snapshot when finalizing from draft, or preserve frozen snapshot on already finalized docs unless explicitly revised
      const snapshot =
        !isDraft && (!prev.documentSnapshot || prev.isDraft || payload.allowRevision)
          ? createDocumentSnapshot({
              documentType: 'invoice',
              documentNumber: resolvedInvoiceNumber,
              actorName,
              settings,
              studioConfig: this.getDocumentStudioConfig(),
              templateId: payload.templateId || prev.templateId,
              selectedSignatureId: payload.selectedSignatureId ?? prev.selectedSignatureId,
              selectedStampId: payload.selectedStampId ?? prev.selectedStampId,
              selectedBankId: payload.selectedBankId || prev.selectedBankId || selectedBank?.id,
              explicitBankDetails: resolvedBankDetails,
              qrCode: qrPayload,
            })
          : prev.documentSnapshot;

      const updated: Invoice = {
        ...prev,
        invoiceNumber: resolvedInvoiceNumber,
        invoiceDate: payload.invoiceDate || prev.invoiceDate,
        invoiceTime: payload.invoiceTime ?? prev.invoiceTime,
        dueDate: payload.dueDate || prev.dueDate,
        poNumber: payload.poNumber ?? prev.poNumber,
        referenceNumber: payload.referenceNumber ?? prev.referenceNumber,
        customerName: String(payload.customerName || prev.customerName).trim(),
        companyName: String(payload.companyName ?? prev.companyName).trim(),
        email: String(payload.email ?? prev.email).trim(),
        phone: String(payload.phone ?? prev.phone).trim(),
        billingAddress: String(payload.billingAddress ?? prev.billingAddress).trim(),
        shippingAddress: String(payload.shippingAddress ?? prev.shippingAddress).trim(),
        gstin: payload.gstin !== undefined ? payload.gstin.trim().toUpperCase() : prev.gstin,
        placeOfSupply: payload.stateName || payload.placeOfSupply || prev.placeOfSupply,
        stateName: payload.stateName || payload.placeOfSupply || prev.stateName,
        stateCode: customerStateCode,
        vehicleNumber: payload.vehicleNumber !== undefined ? String(payload.vehicleNumber).trim().toUpperCase() : prev.vehicleNumber,
        isInterState,
        taxMode: payload.taxMode || prev.taxMode || 'auto',
        items: computed.lines.map((l) => ({
          sNo: l.sNo,
          productId: l.productId,
          description: l.description,
          size: l.size,
          sku: l.sku,
          hsnCode: l.hsnCode,
          quantity: l.quantity,
          unit: l.unit,
          rate: l.rate,
          discountAmount: l.discountAmount,
          taxableValue: l.taxableValue,
          gstRate: l.gstRate,
          cgstAmount: l.cgstAmount,
          sgstAmount: l.sgstAmount,
          igstAmount: l.igstAmount,
          totalAmount: l.totalAmount,
        })),
        subtotal: computed.subtotal,
        discountTotal: computed.discountTotal,
        taxableTotal: computed.taxableTotal,
        cgstTotal: computed.cgstTotal,
        sgstTotal: computed.sgstTotal,
        igstTotal: computed.igstTotal,
        totalGst: computed.totalGst,
        freightCharges: computed.freightCharges,
        otherCharges: computed.otherCharges,
        otherChargesLabel: payload.otherChargesLabel ?? prev.otherChargesLabel,
        roundOff: computed.roundOff,
        grandTotal: computed.grandTotal,
        depositAmount: depositSummary.depositAmount,
        remainingBalance: depositSummary.remainingBalance,
        paymentStatus: depositSummary.paymentStatus,
        deposit_amount: depositSummary.depositAmount,
        remaining_balance: depositSummary.remainingBalance,
        payment_status: depositSummary.paymentStatus,
        depositAuditHistory,
        amountInWords: computed.amountInWords,
        status: nextStatus,
        isDraft,
        // Payment record safety: never auto-mutate confirmed received payments (paidAmount) from depositAmount
        paidAmount: Number(prev.paidAmount || 0),
        version: wasFinalized ? (prev.version || 1) + 1 : prev.version || 1,
        versionHistory,
        createdAt: prev.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: actorName,
        notes: payload.notes ?? prev.notes,
        extraNote: payload.extraNote !== undefined ? String(payload.extraNote) : prev.extraNote,
        termsTemplateId: payload.termsTemplateId ?? prev.termsTemplateId,
        termsAndConditions: payload.termsAndConditions || prev.termsAndConditions || settings.defaultTerms,
        bankDetails: resolvedBankDetails,
        selectedBankId: payload.selectedBankId || prev.selectedBankId || selectedBank?.id,
        selectedSignatureId: payload.selectedSignatureId ?? prev.selectedSignatureId,
        selectedStampId: payload.selectedStampId ?? prev.selectedStampId,
        templateId: payload.templateId || prev.templateId || snapshot?.template.id,
        pdfReference: snapshot?.pdfReference || prev.pdfReference,
        verificationToken: qrPayload?.verificationToken || prev.verificationToken,
        verificationUrl: qrPayload?.verificationUrl || prev.verificationUrl,
        qrCodeDataUrl: qrPayload?.qrCodeDataUrl || prev.qrCodeDataUrl,
        qrGeneratedAt: qrPayload?.generatedAt || prev.qrGeneratedAt,
        documentSnapshot: snapshot,
      };

      this.data.invoices[existingIdx] = updated;
      const invDiffs = computeFieldDiffs(prev as any, updated as any, {
        customerName: 'Customer Name',
        companyName: 'Company Name',
        phone: 'Mobile',
        email: 'Email',
        gstin: 'GSTIN',
        placeOfSupply: 'Place of Supply',
        invoiceDate: 'Invoice Date',
        dueDate: 'Due Date',
        vehicleNumber: 'Vehicle No.',
        taxableTotal: 'Taxable Total (₹)',
        totalGst: 'Total GST (₹)',
        grandTotal: 'Grand Total (₹)',
        depositAmount: 'Deposit Amount (₹)',
        remainingBalance: 'Remaining Balance (₹)',
        status: 'Status',
        notes: 'Notes',
      });
      this.recordEntityHistory({
        entityType: 'invoice',
        entityId: updated.id,
        recordLabel: updated.invoiceNumber,
        action: prev.isDraft && !isDraft ? 'status_changed' : 'updated',
        actorName,
        actorRole,
        reason: payload.revisionReason,
        summary: `Updated invoice ${updated.invoiceNumber} (v${updated.version}, status=${updated.status}, total=₹${updated.grandTotal})`,
        changes: invDiffs,
      });
      await this.addAuditLog(
        actorName,
        actorRole,
        prev.isDraft && !isDraft ? 'INVOICE_FINALIZED' : 'INVOICE_UPDATED',
        'Invoice',
        updated.id,
        `Updated invoice ${updated.invoiceNumber} (v${updated.version}, status=${updated.status}, total=₹${updated.grandTotal}, deposit=₹${updated.depositAmount}, balance=₹${updated.remainingBalance})`
      );
      if (depositChanged) {
        await this.addAuditLog(
          actorName,
          actorRole,
          'INVOICE_DEPOSIT_UPDATED',
          'Invoice',
          updated.id,
          `Deposit Amount changed on ${updated.invoiceNumber}: ₹${prevDeposit} → ₹${depositSummary.depositAmount} (Remaining Balance: ₹${depositSummary.remainingBalance}, Payment Status: ${depositSummary.paymentStatus})`
        );
      }
      await this.persist();
      return updated;
    }

    const rawNewDeposit =
      payload.depositAmount !== undefined
        ? payload.depositAmount
        : payload.deposit_amount !== undefined
        ? payload.deposit_amount
        : 0;
    const newDepositValidation = validateDepositAmount(rawNewDeposit, computed.grandTotal);
    if (!newDepositValidation.valid) {
      throw new Error(newDepositValidation.error || 'Invalid Deposit Amount.');
    }
    const newDepositSummary = calculateDepositSummary(computed.grandTotal, newDepositValidation.value);

    const invoiceNumber = isDraft
      ? `DRAFT-INV-${Date.now().toString().slice(-6)}`
      : this.nextSequentialInvoiceNumber(payload.customPrefix);

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const qrPayload = !isDraft
      ? await this.generateInvoiceQrPayload(payload.publicBaseUrl)
      : undefined;
    const snapshot = !isDraft
      ? createDocumentSnapshot({
          documentType: 'invoice',
          documentNumber: invoiceNumber,
          actorName,
          settings,
          studioConfig: this.getDocumentStudioConfig(),
          templateId: payload.templateId,
          selectedSignatureId: payload.selectedSignatureId,
          selectedStampId: payload.selectedStampId,
          selectedBankId: payload.selectedBankId || selectedBank?.id,
          explicitBankDetails: resolvedBankDetails,
          qrCode: qrPayload,
        })
      : undefined;

    const invoice: Invoice = {
      id: `inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      invoiceNumber,
      invoiceDate: payload.invoiceDate || today,
      invoiceTime:
        payload.invoiceTime ||
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      dueDate: payload.dueDate || new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
      orderId: payload.orderId,
      quotationId: payload.quotationId,
      poNumber: payload.poNumber,
      referenceNumber: payload.referenceNumber,
      customerName: String(payload.customerName || 'Valued Customer').trim(),
      companyName: String(payload.companyName || '').trim(),
      email: String(payload.email || '').trim(),
      phone: String(payload.phone || '').trim(),
      billingAddress: String(payload.billingAddress || '').trim(),
      shippingAddress: String(payload.shippingAddress || payload.billingAddress || '').trim(),
      gstin: payload.gstin ? payload.gstin.trim().toUpperCase() : undefined,
      placeOfSupply: payload.stateName || payload.placeOfSupply || settings.state || 'Bihar',
      stateName: payload.stateName || payload.placeOfSupply || settings.state || 'Bihar',
      stateCode: customerStateCode,
      vehicleNumber: payload.vehicleNumber ? String(payload.vehicleNumber).trim().toUpperCase() : '',
      isInterState,
      taxMode: payload.taxMode || 'auto',
      items: computed.lines.map((l) => ({
        sNo: l.sNo,
        productId: l.productId,
        description: l.description,
        size: l.size,
        sku: l.sku,
        hsnCode: l.hsnCode,
        quantity: l.quantity,
        unit: l.unit,
        rate: l.rate,
        discountAmount: l.discountAmount,
        taxableValue: l.taxableValue,
        gstRate: l.gstRate,
        cgstAmount: l.cgstAmount,
        sgstAmount: l.sgstAmount,
        igstAmount: l.igstAmount,
        totalAmount: l.totalAmount,
      })),
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxableTotal: computed.taxableTotal,
      cgstTotal: computed.cgstTotal,
      sgstTotal: computed.sgstTotal,
      igstTotal: computed.igstTotal,
      totalGst: computed.totalGst,
      freightCharges: computed.freightCharges,
      otherCharges: computed.otherCharges,
      otherChargesLabel: payload.otherChargesLabel || 'Other Charges',
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      depositAmount: newDepositSummary.depositAmount,
      remainingBalance: newDepositSummary.remainingBalance,
      paymentStatus: newDepositSummary.paymentStatus,
      deposit_amount: newDepositSummary.depositAmount,
      remaining_balance: newDepositSummary.remainingBalance,
      payment_status: newDepositSummary.paymentStatus,
      depositAuditHistory:
        newDepositSummary.depositAmount > 0
          ? [
              {
                changedAt: nowIso,
                changedBy: actorName,
                actorRole,
                previousDeposit: 0,
                newDeposit: newDepositSummary.depositAmount,
                grandTotal: computed.grandTotal,
                remainingBalance: newDepositSummary.remainingBalance,
                paymentStatus: newDepositSummary.paymentStatus,
                reason: 'Initial deposit entered during invoice creation',
              },
            ]
          : [],
      amountInWords: computed.amountInWords,
      status: isDraft ? 'Draft' : 'Unpaid',
      isDraft,
      // Payment record safety: confirmed received payments stay 0 until explicitly recorded
      paidAmount: 0,
      version: 1,
      versionHistory: [],
      createdAt: nowIso,
      createdBy: actorName,
      updatedAt: nowIso,
      updatedBy: actorName,
      notes: payload.notes,
      extraNote: payload.extraNote !== undefined ? String(payload.extraNote) : '',
      termsTemplateId: payload.termsTemplateId,
      bankDetails: resolvedBankDetails,
      selectedBankId: payload.selectedBankId || selectedBank?.id,
      selectedSignatureId: payload.selectedSignatureId,
      selectedStampId: payload.selectedStampId,
      templateId: payload.templateId || snapshot?.template.id,
      pdfReference: snapshot?.pdfReference,
      verificationToken: qrPayload?.verificationToken,
      verificationUrl: qrPayload?.verificationUrl,
      qrCodeDataUrl: qrPayload?.qrCodeDataUrl,
      qrGeneratedAt: qrPayload?.generatedAt,
      documentSnapshot: snapshot,
      linkedChallanIds: [],
      termsAndConditions: payload.termsAndConditions || settings.defaultTerms,
    };

    this.data.invoices.unshift(invoice);

    // Optional audited stock deduction on finalized sales invoice
    if (!isDraft && payload.deductStockOnFinalize) {
      for (const line of invoice.items) {
        if (!line.sku) continue;
        const prod = this.data.products.find((p) => p.sku === line.sku);
        if (prod && line.quantity > 0) {
          const prevStock = prod.stockQuantity;
          prod.stockQuantity = Math.max(0, prevStock - line.quantity);
          this.appendStockMovement({
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            movementType: 'Sales Dispatch',
            quantityChange: -line.quantity,
            previousStock: prevStock,
            newStock: prod.stockQuantity,
            referenceNumber: invoice.invoiceNumber,
            reason: `Invoiced via ${invoice.invoiceNumber}`,
            actorName,
          });
        }
      }
    }

    this.recordEntityHistory({
      entityType: 'invoice',
      entityId: invoice.id,
      recordLabel: invoice.invoiceNumber,
      action: 'created',
      actorName,
      actorRole,
      summary: `Created ${isDraft ? 'draft' : 'finalized GST'} invoice ${invoice.invoiceNumber} for ${invoice.companyName || invoice.customerName} (₹${invoice.grandTotal})`,
      changes: [],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      isDraft ? 'INVOICE_DRAFT_CREATED' : 'INVOICE_GENERATED',
      'Invoice',
      invoice.id,
      `Created ${isDraft ? 'draft' : 'finalized GST'} invoice ${invoice.invoiceNumber} for ${invoice.companyName || invoice.customerName} (₹${invoice.grandTotal})`
    );
    await this.persist();
    return invoice;
  }

  public async duplicateInvoice(invoiceId: string, actorName = 'Accountant', actorRole = 'accountant'): Promise<Invoice | null> {
    const src = this.getInvoiceById(invoiceId);
    if (!src) return null;
    const copy = await this.saveCustomInvoice(
      {
        ...src,
        id: undefined,
        invoiceNumber: undefined,
        invoiceDate: new Date().toISOString().split('T')[0],
        invoiceTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        status: 'Draft',
        isDraft: true,
        finalize: false,
        paidAmount: 0,
        depositAmount: 0,
        deposit_amount: 0,
        depositAuditHistory: [],
        ewayBillId: undefined,
        ewayBillNumber: undefined,
        verificationToken: undefined,
        verificationUrl: undefined,
        qrCodeDataUrl: undefined,
        qrGeneratedAt: undefined,
        documentSnapshot: undefined,
        linkedChallanIds: [],
        pdfReference: undefined,
      },
      actorName,
      actorRole
    );
    return copy;
  }

  public async cancelInvoice(
    invoiceId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<Invoice | null> {
    const inv = this.getInvoiceById(invoiceId);
    if (!inv) return null;
    if (!reason || reason.trim().length < 5) {
      throw new Error('A valid accounting reason (min 5 characters) is required to cancel an invoice.');
    }
    if (inv.status === 'Cancelled') return inv;
    const versionHistory = Array.isArray(inv.versionHistory) ? [...inv.versionHistory] : [];
    versionHistory.push({
      version: inv.version || 1,
      savedAt: new Date().toISOString(),
      savedBy: actorName,
      reason: `Cancelled: ${reason.trim()}`,
      grandTotal: inv.grandTotal,
      status: inv.status,
    });
    inv.status = 'Cancelled';
    inv.cancelledReason = reason.trim();
    inv.cancelledAt = new Date().toISOString();
    inv.cancelledBy = actorName;
    inv.versionHistory = versionHistory;

    this.recordEntityHistory({
      entityType: 'invoice',
      entityId: inv.id,
      recordLabel: inv.invoiceNumber,
      action: 'cancelled',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Cancelled invoice ${inv.invoiceNumber}. Reason: ${reason.trim()}`,
      changes: [{ field: 'status', label: 'Status', before: versionHistory[versionHistory.length - 1]?.status || 'Unpaid', after: 'Cancelled' }],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'INVOICE_CANCELLED',
      'Invoice',
      inv.id,
      `Cancelled invoice ${inv.invoiceNumber}. Reason: ${reason.trim()}`
    );
    await this.persist();
    return inv;
  }

  public async recordInvoicePayment(
    invoiceId: string,
    payment: {
      amount: number;
      paymentMode: PaymentLedgerEntry['paymentMode'];
      utrOrRef: string;
      date?: string;
      notes?: string;
    },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{ invoice: Invoice; paymentEntry: PaymentLedgerEntry; payments: PaymentLedgerEntry[] }> {
    const inv = this.getInvoiceById(invoiceId);
    if (!inv) throw new Error('Invoice not found.');
    if (inv.status === 'Cancelled' || inv.status === 'Draft') {
      throw new Error('Payments can only be recorded against finalized active invoices.');
    }
    const amt = Number(payment.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    const currentConfirmedPaid = Number(inv.paidAmount || 0);
    const ledgerOutstandingBefore = Math.max(0, Number((inv.grandTotal - currentConfirmedPaid).toFixed(2)));
    if (amt > ledgerOutstandingBefore + 0.01) {
      throw new Error(
        `Amount received (₹${amt.toFixed(2)}) exceeds the remaining unpaid ledger balance (₹${ledgerOutstandingBefore.toFixed(2)}).`
      );
    }

    // Confirmed payment ledger is applied to the single received-amount field
    // (paidAmount) and mirrored into the derived deposit / payment status fields.
    inv.paidAmount = Number((currentConfirmedPaid + amt).toFixed(2));
    inv.paymentDate = payment.date || new Date().toISOString().split('T')[0];
    inv.paymentReference = payment.utrOrRef;
    const depositSummary = calculateDepositSummary(inv.grandTotal, inv.paidAmount);
    inv.depositAmount = depositSummary.depositAmount;
    inv.deposit_amount = depositSummary.depositAmount;
    inv.remainingBalance = depositSummary.remainingBalance;
    inv.remaining_balance = depositSummary.remainingBalance;
    inv.paymentStatus = depositSummary.paymentStatus;
    inv.payment_status = depositSummary.paymentStatus;
    inv.status =
      depositSummary.paymentStatus === 'Fully Paid'
        ? 'Paid'
        : depositSummary.paymentStatus === 'Partially Paid'
        ? 'Partially Paid'
        : 'Unpaid';
    inv.updatedAt = new Date().toISOString();
    inv.updatedBy = actorName;

    const entry = await this.recordPaymentEntry(
      {
        date: inv.paymentDate,
        type: 'Received',
        partyType: 'Customer',
        partyName: inv.companyName || inv.customerName,
        referenceType: 'Invoice',
        referenceId: inv.id,
        referenceNumber: inv.invoiceNumber,
        amount: amt,
        paymentMode: payment.paymentMode,
        utrOrRef: payment.utrOrRef,
        notes: payment.notes,
      },
      actorName,
      actorRole
    );
    await this.persist();
    return { invoice: inv, paymentEntry: entry, payments: this.getInvoicePayments(inv.id) };
  }

  public async saveQuotationVersioned(
    quoteData: Partial<Quotation> & { revisionReason?: string },
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<Quotation> {
    const settings = this.data.settings;
    const rawItems = Array.isArray(quoteData.items) ? quoteData.items : [];
    const companyStateCode = resolveStateCode(settings.state || 'Bihar');
    const customerStateCode = quoteData.stateCode || resolveStateCode(quoteData.placeOfSupply || settings.state || 'Bihar');
    const taxTreatment = resolveTaxTreatment(quoteData.taxMode, companyStateCode, customerStateCode);
    const isInterState = quoteData.taxMode
      ? taxTreatment.isInterState
      : quoteData.isInterState !== undefined
      ? Boolean(quoteData.isInterState)
      : taxTreatment.isInterState;

    const computed = calculateDocumentLinesAndTotals(
      rawItems.map((it) => ({
        productId: it.productId,
        description: it.description,
        size: it.size,
        sku: it.sku,
        hsnCode: it.hsnCode || '84198120',
        quantity: Number(it.quantity) || 1,
        unit: it.unit || 'Nos',
        rate: Number(it.unitPrice) || 0,
        discountPercent: Number(it.discountPercent) || 0,
        gstRate: Number(it.gstRate) || 18,
      })),
      {
        isInterState,
        isExempt: taxTreatment.isExempt,
        freightCharges: Number(quoteData.freightInstallationCharges) || 0,
        otherCharges: Number(quoteData.otherCharges) || 0,
        overallDiscountAmount: Number(quoteData.discountAmount) || 0,
      }
    );

    const existingIdx = quoteData.id ? this.data.quotations.findIndex((q) => q.id === quoteData.id) : -1;
    const selectedBank = pickBankAccount(
      this.data.bankAccounts,
      'quotation',
      quoteData.selectedBankId,
      settings
    );

    if (existingIdx >= 0) {
      const prev = this.data.quotations[existingIdx];
      const versionHistory = Array.isArray(prev.versionHistory) ? [...prev.versionHistory] : [];
      if (prev.status !== 'Draft') {
        versionHistory.push({
          version: prev.version || 1,
          savedAt: new Date().toISOString(),
          savedBy: actorName,
          reason: quoteData.revisionReason || 'Quotation revision',
          grandTotal: prev.grandTotal,
          status: prev.status,
          itemsCount: prev.items.length,
        });
      }

      const nextStatus = quoteData.status || prev.status;
      const shouldFreezeSnapshot = nextStatus !== 'Draft';
      const snapshot = shouldFreezeSnapshot
        ? createDocumentSnapshot({
            documentType: 'quotation',
            documentNumber: prev.quotationNumber,
            actorName,
            settings,
            studioConfig: this.getDocumentStudioConfig(),
            templateId: quoteData.templateId || prev.templateId,
            selectedSignatureId: quoteData.selectedSignatureId ?? prev.selectedSignatureId,
            selectedStampId: quoteData.selectedStampId ?? prev.selectedStampId,
            selectedBankId: quoteData.selectedBankId || prev.selectedBankId || selectedBank?.id,
          })
        : prev.documentSnapshot;

      const updated: Quotation = {
        ...prev,
        ...quoteData,
        stateCode: customerStateCode,
        isInterState,
        taxMode: quoteData.taxMode || prev.taxMode || 'auto',
        items: computed.lines.map((l) => ({
          productId: l.productId,
          description: l.description,
          size: l.size,
          sku: l.sku,
          hsnCode: l.hsnCode,
          quantity: l.quantity,
          unit: l.unit,
          unitPrice: l.rate,
          discountPercent: l.discountPercent,
          gstRate: l.gstRate,
          taxableAmount: l.taxableValue,
          totalAmount: l.totalAmount,
        })),
        subtotal: computed.subtotal,
        discountAmount: computed.discountTotal,
        taxableAmount: computed.taxableTotal,
        cgstAmount: computed.cgstTotal,
        sgstAmount: computed.sgstTotal,
        igstAmount: computed.igstTotal,
        freightInstallationCharges: computed.freightCharges,
        otherCharges: computed.otherCharges,
        otherChargesLabel: quoteData.otherChargesLabel ?? prev.otherChargesLabel,
        roundOff: computed.roundOff,
        grandTotal: computed.grandTotal,
        amountInWords: computed.amountInWords,
        extraNote: quoteData.extraNote !== undefined ? String(quoteData.extraNote) : prev.extraNote,
        termsTemplateId: quoteData.termsTemplateId ?? prev.termsTemplateId,
        termsAndConditions: quoteData.termsAndConditions ?? prev.termsAndConditions,
        selectedBankId: quoteData.selectedBankId || prev.selectedBankId || selectedBank?.id,
        selectedSignatureId: quoteData.selectedSignatureId ?? prev.selectedSignatureId,
        selectedStampId: quoteData.selectedStampId ?? prev.selectedStampId,
        templateId: quoteData.templateId || prev.templateId || snapshot?.template.id,
        pdfReference: snapshot?.pdfReference || prev.pdfReference,
        documentSnapshot: snapshot,
        version: prev.status !== 'Draft' ? (prev.version || 1) + 1 : prev.version || 1,
        versionHistory,
        paymentConfig: quoteData.paymentConfig
          ? {
              ...prev.paymentConfig,
              ...quoteData.paymentConfig,
              // Preserve previously generated payment link amount & history on revision
              paymentLinkUrl: quoteData.paymentConfig.paymentLinkUrl ?? prev.paymentConfig?.paymentLinkUrl,
              paymentLinkAmount: quoteData.paymentConfig.paymentLinkAmount ?? prev.paymentConfig?.paymentLinkAmount,
              paymentLinkCreatedAt: quoteData.paymentConfig.paymentLinkCreatedAt ?? prev.paymentConfig?.paymentLinkCreatedAt,
            }
          : prev.paymentConfig,
        advancePaidAmount: prev.advancePaidAmount,
        advancePaymentStatus: prev.advancePaymentStatus,
      };
      updated.updatedAt = new Date().toISOString();
      updated.updatedBy = actorName;
      this.data.quotations[existingIdx] = updated;
      const qtDiffs = computeFieldDiffs(prev as any, updated as any, {
        customerName: 'Customer Name',
        companyName: 'Company Name',
        phone: 'Phone',
        email: 'Email',
        validUntil: 'Valid Until',
        taxableAmount: 'Taxable Amount (₹)',
        grandTotal: 'Grand Total (₹)',
        status: 'Status',
        notes: 'Notes',
      });
      this.recordEntityHistory({
        entityType: 'quotation',
        entityId: updated.id,
        recordLabel: updated.quotationNumber,
        action: 'updated',
        actorName,
        actorRole,
        reason: quoteData.revisionReason,
        summary: `Updated quotation ${updated.quotationNumber} (v${updated.version}, status=${updated.status}, ₹${updated.grandTotal})`,
        changes: qtDiffs,
      });
      await this.addAuditLog(
        actorName,
        actorRole,
        'QUOTATION_UPDATED',
        'Quotation',
        updated.id,
        `Updated quotation ${updated.quotationNumber} (v${updated.version}, status=${updated.status}, ₹${updated.grandTotal})`
      );
      await this.persist();
      return updated;
    }

    const quotationNumber = this.nextFormattedDocumentNumber('quotation');
    const nextStatus = quoteData.status || 'Draft';
    const snapshot =
      nextStatus !== 'Draft'
        ? createDocumentSnapshot({
            documentType: 'quotation',
            documentNumber: quotationNumber,
            actorName,
            settings,
            studioConfig: this.getDocumentStudioConfig(),
            templateId: quoteData.templateId,
            selectedSignatureId: quoteData.selectedSignatureId,
            selectedStampId: quoteData.selectedStampId,
            selectedBankId: quoteData.selectedBankId || selectedBank?.id,
          })
        : undefined;

    const created: Quotation = {
      id: `qt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      quotationNumber,
      quotationDate: quoteData.quotationDate || new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      validUntil: quoteData.validUntil || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      referenceNumber: quoteData.referenceNumber,
      customerName: String(quoteData.customerName || 'Valued Client').trim(),
      companyName: String(quoteData.companyName || '').trim(),
      email: String(quoteData.email || '').trim(),
      phone: String(quoteData.phone || '').trim(),
      billingAddress: String(quoteData.billingAddress || '').trim(),
      shippingAddress: String(quoteData.shippingAddress || quoteData.billingAddress || '').trim(),
      gstin: quoteData.gstin?.trim().toUpperCase(),
      placeOfSupply: quoteData.placeOfSupply || settings.state || 'Bihar',
      stateCode: customerStateCode,
      isInterState,
      taxMode: quoteData.taxMode || 'auto',
      items: computed.lines.map((l) => ({
        productId: l.productId,
        description: l.description,
        size: l.size,
        sku: l.sku,
        hsnCode: l.hsnCode,
        quantity: l.quantity,
        unit: l.unit,
        unitPrice: l.rate,
        discountPercent: l.discountPercent,
        gstRate: l.gstRate,
        taxableAmount: l.taxableValue,
        totalAmount: l.totalAmount,
      })),
      subtotal: computed.subtotal,
      discountAmount: computed.discountTotal,
      taxableAmount: computed.taxableTotal,
      cgstAmount: computed.cgstTotal,
      sgstAmount: computed.sgstTotal,
      igstAmount: computed.igstTotal,
      freightInstallationCharges: computed.freightCharges,
      otherCharges: computed.otherCharges,
      otherChargesLabel: quoteData.otherChargesLabel || 'Other Charges',
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      amountInWords: computed.amountInWords,
      status: nextStatus,
      paymentTerms: quoteData.paymentTerms || '50% advance along with confirmed PO, 50% prior to dispatch.',
      deliveryTerms: quoteData.deliveryTerms || 'Ex-Works within 10–14 working days from PO & advance receipt.',
      warrantyTerms: quoteData.warrantyTerms || '12 Months comprehensive manufacturer warranty on SS 304 fabrication & burners.',
      installationTerms: quoteData.installationTerms || 'On-site commissioning by KitchKraft factory technicians (travel & lodging at actuals if outstation).',
      otherConditions: quoteData.otherConditions || 'GST extra as applicable. Jurisdiction: Patna / Vaishali, Bihar.',
      termsTemplateId: quoteData.termsTemplateId,
      termsAndConditions: quoteData.termsAndConditions,
      extraNote: quoteData.extraNote !== undefined ? String(quoteData.extraNote) : '',
      selectedBankId: quoteData.selectedBankId || selectedBank?.id,
      selectedSignatureId: quoteData.selectedSignatureId,
      selectedStampId: quoteData.selectedStampId,
      templateId: quoteData.templateId || snapshot?.template.id,
      pdfReference: snapshot?.pdfReference,
      documentSnapshot: snapshot,
      authorizedSignatory: quoteData.authorizedSignatory || actorName,
      assignedSalesperson: quoteData.assignedSalesperson || actorName,
      approvalStatus: actorRole === 'super_admin' || actorRole === 'accountant' ? 'Approved' : quoteData.approvalStatus || 'Pending',
      version: 1,
      versionHistory: [],
      paymentConfig: quoteData.paymentConfig,
      advancePaidAmount: 0,
      advancePaymentStatus: 'Unpaid',
      notes: quoteData.notes,
    };

    this.data.quotations.unshift(created);
    this.recordEntityHistory({
      entityType: 'quotation',
      entityId: created.id,
      recordLabel: created.quotationNumber,
      action: 'created',
      actorName,
      actorRole,
      summary: `Created quotation ${quotationNumber} (₹${created.grandTotal})`,
      changes: [],
    });
    await this.addAuditLog(actorName, actorRole, 'QUOTATION_CREATED', 'Quotation', created.id, `Created quotation ${quotationNumber} (₹${created.grandTotal})`);
    await this.persist();
    return created;
  }

  public async duplicateQuotation(quotationId: string, actorName = 'Sales Manager', actorRole = 'sales_manager'): Promise<Quotation | null> {
    const src = this.getQuotationById(quotationId);
    if (!src) return null;
    return this.saveQuotationVersioned(
      {
        ...src,
        id: undefined,
        quotationNumber: undefined,
        quotationDate: new Date().toISOString().split('T')[0],
        status: 'Draft',
        convertedOrderId: undefined,
        convertedInvoiceId: undefined,
        documentSnapshot: undefined,
        pdfReference: undefined,
        versionHistory: [],
      },
      actorName,
      actorRole
    );
  }

  public async updateQuotationStatus(
    quotationId: string,
    status: Quotation['status'],
    actorName = 'Sales Manager',
    actorRole = 'sales_manager',
    approvalStatus?: Quotation['approvalStatus']
  ): Promise<Quotation | null> {
    const qt = this.getQuotationById(quotationId);
    if (!qt) return null;
    const prevStatus = qt.status;
    qt.status = status;
    if (status !== 'Draft' && !qt.documentSnapshot) {
      const snap = createDocumentSnapshot({
        documentType: 'quotation',
        documentNumber: qt.quotationNumber,
        actorName,
        settings: this.data.settings,
        studioConfig: this.getDocumentStudioConfig(),
        templateId: qt.templateId,
        selectedSignatureId: qt.selectedSignatureId,
        selectedStampId: qt.selectedStampId,
        selectedBankId: qt.selectedBankId,
      });
      qt.documentSnapshot = snap;
      qt.pdfReference = snap.pdfReference;
    }
    if (approvalStatus) {
      qt.approvalStatus = approvalStatus;
      if (approvalStatus === 'Approved') {
        qt.approvedBy = actorName;
        qt.approvedAt = new Date().toISOString();
      }
    }
    await this.addAuditLog(
      actorName,
      actorRole,
      'QUOTATION_STATUS_UPDATED',
      'Quotation',
      qt.id,
      `Quotation ${qt.quotationNumber} status changed ${prevStatus} → ${status}`
    );
    await this.persist();
    return qt;
  }

  public async convertQuotationToInvoice(
    quotationId: string,
    actorName = 'Accountant',
    actorRole = 'accountant',
    publicBaseUrl?: string
  ): Promise<{ invoice: Invoice; quotation: Quotation } | null> {
    const qt = this.getQuotationById(quotationId);
    if (!qt) return null;
    if (qt.convertedInvoiceId) {
      const existing = this.getInvoiceById(qt.convertedInvoiceId);
      if (existing) return { invoice: existing, quotation: qt };
    }
    const invoice = await this.saveCustomInvoice(
      {
        quotationId: qt.id,
        referenceNumber: qt.referenceNumber || qt.quotationNumber,
        publicBaseUrl,
        customerName: qt.customerName,
        companyName: qt.companyName,
        email: qt.email,
        phone: qt.phone,
        billingAddress: qt.billingAddress,
        shippingAddress: qt.shippingAddress,
        gstin: qt.gstin,
        placeOfSupply: qt.placeOfSupply,
        stateCode: qt.stateCode,
        isInterState: qt.isInterState,
        taxMode: qt.taxMode,
        freightCharges: qt.freightInstallationCharges,
        otherCharges: qt.otherCharges,
        otherChargesLabel: qt.otherChargesLabel,
        extraNote: qt.extraNote,
        selectedBankId: qt.selectedBankId,
        selectedSignatureId: qt.selectedSignatureId,
        selectedStampId: qt.selectedStampId,
        items: qt.items.map((it, idx) => ({
          sNo: idx + 1,
          productId: it.productId,
          description: it.description,
          size: it.size,
          sku: it.sku,
          hsnCode: it.hsnCode,
          quantity: it.quantity,
          unit: it.unit,
          rate: it.unitPrice,
          discountAmount: it.discountPercent ? Number(((it.quantity * it.unitPrice * it.discountPercent) / 100).toFixed(2)) : 0,
          taxableValue: it.taxableAmount,
          gstRate: it.gstRate,
          totalAmount: it.totalAmount,
        })),
        finalize: true,
        notes: `Converted from Quotation ${qt.quotationNumber}`,
      },
      actorName,
      actorRole
    );
    qt.status = 'Converted';
    qt.convertedInvoiceId = invoice.id;
    await this.addAuditLog(
      actorName,
      actorRole,
      'QUOTATION_CONVERTED_TO_INVOICE',
      'Quotation',
      qt.id,
      `Converted Quotation ${qt.quotationNumber} directly into GST Invoice ${invoice.invoiceNumber}`
    );
    await this.persist();
    return { invoice, quotation: qt };
  }

  // =========================================================================
  // ACCOUNTANT ERP: SUPPLIERS, PURCHASES, EXPENSES, PAYMENTS, NOTES, STOCK
  // =========================================================================

  public async saveSupplier(supplierData: Partial<Supplier>, actorName = 'Accountant', actorRole = 'accountant'): Promise<Supplier> {
    const now = new Date().toISOString();
    const idx = supplierData.id ? this.data.suppliers.findIndex((s) => s.id === supplierData.id) : -1;
    if (idx >= 0) {
      const prev = this.data.suppliers[idx];
      const updated = {
        ...prev,
        ...supplierData,
        id: prev.id,
        gstin: supplierData.gstin !== undefined ? String(supplierData.gstin).trim().toUpperCase() : prev.gstin,
        updatedAt: now,
        updatedBy: actorName,
      } as Supplier;
      this.data.suppliers[idx] = updated;
      const diffs = computeFieldDiffs(prev as any, updated as any, {
        name: 'Supplier Name',
        contactPerson: 'Contact Person',
        phone: 'Phone',
        email: 'Email',
        gstin: 'GSTIN',
        city: 'City',
        state: 'State',
        supplies: 'Supplies',
        openingBalance: 'Opening Balance (₹)',
      });
      this.recordEntityHistory({
        entityType: 'supplier',
        entityId: updated.id,
        recordLabel: updated.name,
        action: 'updated',
        actorName,
        actorRole,
        summary: `Updated supplier ${updated.name}`,
        changes: diffs,
      });
      await this.addAuditLog(actorName, actorRole, 'SUPPLIER_UPDATED', 'Supplier', updated.id, `Updated supplier ${updated.name}`);
      await this.persist();
      return updated;
    }
    const created: Supplier = {
      id: `sup-${Date.now()}`,
      name: String(supplierData.name || 'New Vendor').trim(),
      contactPerson: String(supplierData.contactPerson || '').trim(),
      phone: String(supplierData.phone || '').trim(),
      email: String(supplierData.email || '').trim(),
      gstin: String(supplierData.gstin || '').trim().toUpperCase(),
      city: String(supplierData.city || '').trim(),
      state: supplierData.state,
      address: supplierData.address,
      supplies: String(supplierData.supplies || 'Raw Materials & Components').trim(),
      rating: Number(supplierData.rating) || 4.5,
      openingBalance: Number(supplierData.openingBalance) || 0,
      createdAt: now,
      createdBy: actorName,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.suppliers.unshift(created);
    this.recordEntityHistory({
      entityType: 'supplier',
      entityId: created.id,
      recordLabel: created.name,
      action: 'created',
      actorName,
      actorRole,
      summary: `Added supplier ${created.name} (${created.gstin || 'Unregistered'})`,
      changes: [],
    });
    await this.addAuditLog(actorName, actorRole, 'SUPPLIER_CREATED', 'Supplier', created.id, `Added supplier ${created.name} (${created.gstin || 'Unregistered'})`);
    await this.persist();
    return created;
  }

  public async savePurchaseOrderFull(
    poData: Partial<PurchaseOrder> & { applyStockUpdate?: boolean },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<PurchaseOrder> {
    const items = Array.isArray(poData.items) ? poData.items : [];
    const taxableAmount = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unitPrice || 0), 0);
    const gstAmount = items.reduce(
      (s, it) => s + ((Number(it.quantity || 0) * Number(it.unitPrice || 0)) * (Number(it.gstRate ?? 18))) / 100,
      0
    );
    const totalAmount = Number((taxableAmount + gstAmount).toFixed(2)) || Number(poData.totalAmount) || 0;
    const isReturn = Boolean(poData.isReturn) || poData.status === 'Returned';

    const existingIdx = poData.id ? this.data.purchaseOrders.findIndex((p) => p.id === poData.id) : -1;
    let saved: PurchaseOrder;

    if (existingIdx >= 0) {
      const prev = this.data.purchaseOrders[existingIdx];
      const sup = poData.supplierId
        ? this.data.suppliers.find((s) => s.id === poData.supplierId)
        : undefined;
      saved = {
        ...prev,
        ...poData,
        id: prev.id,
        poNumber: prev.poNumber,
        supplierName: poData.supplierName || sup?.name || prev.supplierName,
        supplierGstin: poData.supplierGstin ?? sup?.gstin ?? prev.supplierGstin,
        items:
          items.length > 0
            ? items.map((it) => {
                const lineBase = Number(it.quantity || 0) * Number(it.unitPrice || 0);
                const gRate = Number(it.gstRate ?? 18);
                const gAmt = (lineBase * gRate) / 100;
                return {
                  productId: it.productId,
                  description: it.description,
                  hsnCode: it.hsnCode,
                  quantity: Number(it.quantity || 1),
                  unit: it.unit || 'Nos',
                  unitPrice: Number(it.unitPrice || 0),
                  gstRate: gRate,
                  gstAmount: Number(gAmt.toFixed(2)),
                  total: Number((lineBase + gAmt).toFixed(2)),
                };
              })
            : prev.items,
        taxableAmount: items.length > 0 ? Number(taxableAmount.toFixed(2)) : prev.taxableAmount,
        gstAmount: items.length > 0 ? Number(gstAmount.toFixed(2)) : prev.gstAmount,
        totalAmount: items.length > 0 ? totalAmount : prev.totalAmount,
        isReturn,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
      };
      this.data.purchaseOrders[existingIdx] = saved;
      const poDiffs = computeFieldDiffs(prev as any, saved as any, {
        supplierName: 'Supplier',
        supplierInvoiceNumber: 'Supplier Bill #',
        date: 'Date',
        totalAmount: 'Total Amount (₹)',
        paymentStatus: 'Payment Status',
        status: 'Status',
        expectedDelivery: 'Expected Delivery',
        notes: 'Notes',
      });
      this.recordEntityHistory({
        entityType: 'purchase_order',
        entityId: saved.id,
        recordLabel: saved.poNumber,
        action: 'updated',
        actorName,
        actorRole,
        summary: `Updated Purchase Order ${saved.poNumber} (${saved.supplierName}) ₹${saved.totalAmount}`,
        changes: poDiffs,
      });
    } else {
      const count = this.data.purchaseOrders.length + 1;
      const poNumber = poData.poNumber || `KK-PO-${getCurrentFinancialYear()}-${String(count).padStart(3, '0')}`;
      const sup = this.data.suppliers.find((s) => s.id === poData.supplierId);
      const nowIso = new Date().toISOString();
      saved = {
        id: `po-${Date.now()}`,
        poNumber,
        supplierInvoiceNumber: poData.supplierInvoiceNumber,
        date: poData.date || nowIso.split('T')[0],
        supplierId: poData.supplierId || sup?.id || 'sup-1',
        supplierName: poData.supplierName || sup?.name || 'Supplier',
        supplierGstin: poData.supplierGstin || sup?.gstin,
        items: items.map((it) => {
          const lineBase = Number(it.quantity || 0) * Number(it.unitPrice || 0);
          const gRate = Number(it.gstRate ?? 18);
          const gAmt = (lineBase * gRate) / 100;
          return {
            productId: it.productId,
            description: it.description,
            hsnCode: it.hsnCode,
            quantity: Number(it.quantity || 1),
            unit: it.unit || 'Nos',
            unitPrice: Number(it.unitPrice || 0),
            gstRate: gRate,
            gstAmount: Number(gAmt.toFixed(2)),
            total: Number((lineBase + gAmt).toFixed(2)),
          };
        }),
        taxableAmount: Number(taxableAmount.toFixed(2)),
        gstAmount: Number(gstAmount.toFixed(2)),
        totalAmount,
        paidAmount: Number(poData.paidAmount) || 0,
        paymentStatus: poData.paymentStatus || 'Unpaid',
        isReturn,
        stockUpdated: false,
        status: poData.status || (isReturn ? 'Returned' : 'Completed'),
        expectedDelivery: poData.expectedDelivery || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        notes: poData.notes,
        createdAt: nowIso,
        createdBy: actorName,
        updatedAt: nowIso,
        updatedBy: actorName,
      };
      this.data.purchaseOrders.unshift(saved);
      this.recordEntityHistory({
        entityType: 'purchase_order',
        entityId: saved.id,
        recordLabel: saved.poNumber,
        action: 'created',
        actorName,
        actorRole,
        summary: `Created ${isReturn ? 'Purchase Return' : 'Purchase Order'} ${saved.poNumber} (${saved.supplierName}) ₹${saved.totalAmount}`,
        changes: [],
      });
    }

    // Apply audited purchase-based stock update only once when requested
    if (poData.applyStockUpdate && !saved.stockUpdated) {
      for (const item of saved.items) {
        if (!item.productId || item.quantity <= 0) continue;
        const prod = this.data.products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const prevStock = prod.stockQuantity;
        const delta = isReturn ? -item.quantity : item.quantity;
        prod.stockQuantity = Math.max(0, prevStock + delta);
        this.appendStockMovement({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          movementType: isReturn ? 'Purchase Return' : 'Purchase Receipt',
          quantityChange: delta,
          previousStock: prevStock,
          newStock: prod.stockQuantity,
          referenceNumber: saved.poNumber,
          reason: isReturn
            ? `Purchase Return against ${saved.poNumber} (${saved.supplierName})`
            : `Purchase Receipt via ${saved.poNumber} (${saved.supplierName})`,
          actorName,
        });
      }
      saved.stockUpdated = true;
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      isReturn ? 'PURCHASE_RETURN_RECORDED' : 'PURCHASE_SAVED',
      'PurchaseOrder',
      saved.id,
      `${isReturn ? 'Purchase Return' : 'Purchase Entry'} ${saved.poNumber} (${saved.supplierName}) ₹${saved.totalAmount}`
    );
    await this.persist();
    return saved;
  }

  public getExpenses(): ExpenseRecord[] {
    return this.data.expenses || [];
  }

  public async addExpense(expenseData: Partial<ExpenseRecord>, actorName = 'Accountant', actorRole = 'accountant'): Promise<ExpenseRecord> {
    const amount = Number(expenseData.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Expense amount must be greater than zero.');
    }
    const exp: ExpenseRecord = {
      id: `exp-${Date.now()}`,
      date: expenseData.date || new Date().toISOString().split('T')[0],
      category: expenseData.category || 'Miscellaneous',
      description: String(expenseData.description || '').trim() || 'Operational Expense',
      amount: Number(amount.toFixed(2)),
      paidTo: String(expenseData.paidTo || '').trim() || 'Vendor',
      paymentMode: expenseData.paymentMode || 'Bank Transfer',
      receiptReference: expenseData.receiptReference,
    };
    if (!Array.isArray(this.data.expenses)) this.data.expenses = [];
    this.data.expenses.unshift(exp);

    await this.recordPaymentEntry(
      {
        date: exp.date,
        type: 'Made',
        partyType: 'Expense',
        partyName: exp.paidTo,
        referenceType: 'Expense',
        referenceId: exp.id,
        referenceNumber: exp.receiptReference || exp.id,
        amount: exp.amount,
        paymentMode: exp.paymentMode,
        utrOrRef: exp.receiptReference || 'EXP-VOUCHER',
        notes: `${exp.category}: ${exp.description}`,
      },
      actorName,
      actorRole
    );
    await this.addAuditLog(actorName, actorRole, 'EXPENSE_RECORDED', 'Expense', exp.id, `Recorded ${exp.category} expense ₹${exp.amount} to ${exp.paidTo}`);
    await this.persist();
    return exp;
  }

  public getPaymentEntries(): PaymentLedgerEntry[] {
    return this.data.paymentEntries || [];
  }

  public async recordPaymentEntry(
    entry: Omit<PaymentLedgerEntry, 'id' | 'createdAt' | 'recordedBy'>,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<PaymentLedgerEntry> {
    if (!Array.isArray(this.data.paymentEntries)) this.data.paymentEntries = [];
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }
    const rec: PaymentLedgerEntry = {
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ...entry,
      amount: Number(amount.toFixed(2)),
      recordedBy: actorName,
      createdAt: new Date().toISOString(),
    };
    this.data.paymentEntries.unshift(rec);

    // If payment made against a PurchaseOrder, update PO paidAmount & status
    if (entry.type === 'Made' && entry.referenceType === 'PurchaseOrder' && entry.referenceId) {
      const po = this.data.purchaseOrders.find((p) => p.id === entry.referenceId || p.poNumber === entry.referenceNumber);
      if (po) {
        po.paidAmount = Number((Number(po.paidAmount || 0) + rec.amount).toFixed(2));
        po.paymentStatus = po.paidAmount >= po.totalAmount ? 'Paid' : 'Partially Paid';
      }
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      entry.type === 'Received' ? 'PAYMENT_RECEIVED_RECORDED' : 'PAYMENT_MADE_RECORDED',
      'PaymentLedger',
      rec.id,
      `Payment ${entry.type} ₹${rec.amount} (${entry.partyName}) via ${entry.paymentMode} Ref: ${entry.utrOrRef}`
    );
    await this.persist();
    return rec;
  }

  public getCreditDebitNotes(): CreditDebitNote[] {
    return this.data.creditDebitNotes || [];
  }

  public async createCreditDebitNote(
    noteData: Partial<CreditDebitNote>,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<CreditDebitNote> {
    const taxable = Number(noteData.taxableAmount);
    if (!Number.isFinite(taxable) || taxable <= 0) {
      throw new Error('Taxable amount must be greater than zero.');
    }
    const gstRate = Number(noteData.gstRate ?? 18);
    const gstAmount = Number(((taxable * gstRate) / 100).toFixed(2));
    const totalAmount = Number((taxable + gstAmount).toFixed(2));
    const noteType: 'Credit Note' | 'Debit Note' = noteData.noteType === 'Debit Note' ? 'Debit Note' : 'Credit Note';
    const seq = (this.data.noteSequence || 1);
    this.data.noteSequence = seq + 1;
    const prefix = noteType === 'Credit Note' ? 'KK/CN' : 'KK/DN';
    const noteNumber = formatDocumentNumber(prefix, seq, getCurrentFinancialYear(), 4);

    const note: CreditDebitNote = {
      id: `note-${Date.now()}`,
      noteNumber,
      noteType,
      date: noteData.date || new Date().toISOString().split('T')[0],
      partyName: String(noteData.partyName || '').trim() || 'Party',
      partyGstin: noteData.partyGstin?.trim().toUpperCase(),
      referenceInvoiceNumber: noteData.referenceInvoiceNumber?.trim(),
      reason: String(noteData.reason || 'Billing / rate / quantity adjustment').trim(),
      taxableAmount: Number(taxable.toFixed(2)),
      gstRate,
      gstAmount,
      totalAmount,
      status: 'Issued',
      createdBy: actorName,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(this.data.creditDebitNotes)) this.data.creditDebitNotes = [];
    this.data.creditDebitNotes.unshift(note);
    await this.addAuditLog(actorName, actorRole, 'CREDIT_DEBIT_NOTE_ISSUED', 'CreditDebitNote', note.id, `Issued ${noteType} ${noteNumber} for ${note.partyName} (₹${totalAmount})`);
    await this.persist();
    return note;
  }

  private appendStockMovement(m: Omit<StockMovementRecord, 'id' | 'timestamp'>): StockMovementRecord {
    if (!Array.isArray(this.data.stockMovements)) this.data.stockMovements = [];
    const rec: StockMovementRecord = {
      id: `stk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...m,
    };
    this.data.stockMovements.unshift(rec);
    if (this.data.stockMovements.length > 500) {
      this.data.stockMovements = this.data.stockMovements.slice(0, 500);
    }
    return rec;
  }

  public getStockMovements(): StockMovementRecord[] {
    return this.data.stockMovements || [];
  }

  public async recordAuditedStockAdjustment(
    input: {
      productId: string;
      movementType: StockMovementRecord['movementType'];
      quantity: number;
      reason: string;
      referenceNumber?: string;
      warehouseLocation?: string;
    },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{ product: Product; movement: StockMovementRecord }> {
    const prod = this.data.products.find((p) => p.id === input.productId);
    if (!prod) throw new Error('Product not found.');
    if (!input.reason || input.reason.trim().length < 3) {
      throw new Error('A valid reason is required for every stock adjustment.');
    }
    const qty = Math.round(Number(input.quantity));
    if (!Number.isFinite(qty) || (input.movementType !== 'Opening Stock' && qty === 0)) {
      throw new Error('Quantity must be a non-zero integer.');
    }

    const prevStock = prod.stockQuantity;
    let newStock: number;
    if (input.movementType === 'Opening Stock') {
      newStock = Math.max(0, qty);
      prod.openingStock = newStock;
    } else {
      const isOut =
        input.movementType === 'Stock Out' ||
        input.movementType === 'Sales Dispatch' ||
        input.movementType === 'Purchase Return';
      const delta = input.movementType === 'Manual Adjustment' ? qty : isOut ? -Math.abs(qty) : Math.abs(qty);
      newStock = Math.max(0, prevStock + delta);
    }

    prod.stockQuantity = newStock;
    if (input.warehouseLocation && input.warehouseLocation.trim()) {
      prod.warehouseLocation = input.warehouseLocation.trim();
    }
    prod.availability = newStock <= 0 ? 'Out of Stock' : 'In Stock';
    prod.updatedBy = actorName;
    prod.updatedAt = new Date().toISOString();

    const actualDelta = newStock - prevStock;
    const movement = this.appendStockMovement({
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      movementType: input.movementType,
      quantityChange: actualDelta,
      previousStock: prevStock,
      newStock,
      referenceNumber: input.referenceNumber?.trim(),
      warehouseLocation: prod.warehouseLocation,
      reason: input.reason.trim(),
      actorName,
    });

    this.appendProductHistory({
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      eventType: 'Stock Adjusted',
      actorName,
      actorRole,
      summary: `${input.movementType}: ${prevStock} → ${newStock} (${actualDelta >= 0 ? '+' : ''}${actualDelta})${input.referenceNumber ? ` · Ref: ${input.referenceNumber.trim()}` : ''} · ${input.reason.trim()}`,
      changes: [{ field: 'Current Stock', from: String(prevStock), to: String(newStock) }],
    });

    await this.addAuditLog(
      actorName,
      actorRole,
      'STOCK_MOVEMENT',
      'Product',
      prod.id,
      `${input.movementType} for ${prod.sku}: ${prevStock} → ${newStock} (${actualDelta >= 0 ? '+' : ''}${actualDelta}). Reason: ${input.reason.trim()}`
    );
    await this.persist();
    return { product: this.hydrateProductStock(prod), movement };
  }

  public getFinancialSummary() {
    return computeAccountingFinancialSummary({
      invoices: this.data.invoices || [],
      orders: this.data.orders || [],
      quotations: this.data.quotations || [],
      purchaseOrders: this.data.purchaseOrders || [],
      expenses: this.data.expenses || [],
      payments: this.data.paymentEntries || [],
    });
  }

  public getSafeDatabaseBackup() {
    const {
      sessions: _s,
      passwordResetTokens: _p,
      customerPasswordResetTokens: _customerResetTokens,
      ...safeRest
    } = this.data;
    return {
      exportedAt: new Date().toISOString(),
      company: this.data.settings.companyName,
      ...safeRest,
      employees: this.getEmployees(),
      customers: this.data.customers.map(({ passwordHash: _h, ...c }) => c),
    };
  }

  // =========================================================================
  // E-WAY BILL PORTAL & SERVER-ONLY API INTEGRATION LAYER
  // =========================================================================

  public getEWayBillConfigStatus(): EWayBillConfigStatus {
    const rawEnv = String(process.env.EWAYBILL_ENV || 'unconfigured').trim().toLowerCase();
    const baseUrl = String(process.env.EWAYBILL_API_BASE_URL || '').trim();
    const clientId = String(process.env.EWAYBILL_GSP_CLIENT_ID || '').trim();
    const clientSecret = String(process.env.EWAYBILL_GSP_CLIENT_SECRET || '').trim();
    const gstUser = String(process.env.EWAYBILL_GSTIN_USERNAME || '').trim();
    const gstPass = String(process.env.EWAYBILL_GSTIN_PASSWORD || '').trim();

    const envMode: 'unconfigured' | 'sandbox' | 'production' =
      rawEnv === 'production' ? 'production' : rawEnv === 'sandbox' ? 'sandbox' : 'unconfigured';

    const providerConfigured = Boolean(clientId && clientSecret && gstUser && gstPass);
    const baseUrlConfigured = Boolean(baseUrl && /^https:\/\//i.test(baseUrl));
    const configured = envMode !== 'unconfigured' && providerConfigured && baseUrlConfigured;

    return {
      configured,
      environment: configured ? envMode : 'unconfigured',
      providerConfigured,
      baseUrlConfigured,
      message: configured
        ? `Official GST E-Way Bill API (${envMode.toUpperCase()}) configured via server environment.`
        : 'API Integration Not Configured – Please use the Official E-Way Bill Portal.',
      officialPortalUrl: 'https://ewaybillgst.gov.in/',
      officialEInvoiceUrl: 'https://einvoice1.gst.gov.in/',
      rules: this.data.ewayBillRules || getDefaultEWayBillRules(),
    };
  }

  public async updateEWayBillRules(
    updates: Partial<EWayBillValidationRules>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<EWayBillValidationRules> {
    const curr = this.data.ewayBillRules || getDefaultEWayBillRules();
    const next: EWayBillValidationRules = {
      gstConsignmentThresholdInr:
        typeof updates.gstConsignmentThresholdInr === 'number' && updates.gstConsignmentThresholdInr >= 0
          ? Math.round(updates.gstConsignmentThresholdInr)
          : curr.gstConsignmentThresholdInr,
      requireVehicleForRoad:
        typeof updates.requireVehicleForRoad === 'boolean' ? updates.requireVehicleForRoad : curr.requireVehicleForRoad,
      enforceSixDigitPin:
        typeof updates.enforceSixDigitPin === 'boolean' ? updates.enforceSixDigitPin : curr.enforceSixDigitPin,
      allowManualPortalFallback:
        typeof updates.allowManualPortalFallback === 'boolean'
          ? updates.allowManualPortalFallback
          : curr.allowManualPortalFallback,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.ewayBillRules = next;
    await this.addAuditLog(actorName, actorRole, 'EWAYBILL_RULES_UPDATED', 'EWayBillRules', 'global', `Updated E-Way Bill threshold to ₹${next.gstConsignmentThresholdInr}`);
    await this.persist();
    return next;
  }

  public getEWayBills(): EWayBillRecord[] {
    return this.data.ewayBills || [];
  }

  public async submitEWayBillRequest(
    payload: EWayBillPayload,
    options: { saveAsPendingIfUnconfigured?: boolean },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{
    configured: boolean;
    generated: boolean;
    message: string;
    validationWarnings: string[];
    record?: EWayBillRecord;
  }> {
    const config = this.getEWayBillConfigStatus();
    const validation = validateEWayBillPayload(payload, config.rules);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    // Duplicate protection: block generating a second active E-Way Bill for the same invoice
    const existingActive = (this.data.ewayBills || []).find(
      (eb) => eb.invoiceId === payload.invoiceId && eb.status === 'Generated'
    );
    if (existingActive) {
      throw new Error(
        `An active E-Way Bill (${existingActive.ewayBillNumber}) already exists for Invoice ${payload.invoiceNumber}. Cancel it first or update Part-B.`
      );
    }

    const now = new Date().toISOString();

    // CRITICAL HONESTY RULE: Never fabricate success when official NIC/GSP credentials are not configured!
    if (!config.configured) {
      let pendingRec: EWayBillRecord | undefined;
      if (options.saveAsPendingIfUnconfigured) {
        pendingRec = {
          id: `ewb-${Date.now()}`,
          invoiceId: payload.invoiceId,
          invoiceNumber: payload.invoiceNumber,
          customerName: payload.recipientName,
          payload,
          status: 'Pending',
          apiEnvironment: 'unconfigured',
          apiResponseCode: 'API_NOT_CONFIGURED',
          apiResponseMessage: 'API Integration Not Configured – Please use the Official E-Way Bill Portal.',
          generatedBy: actorName,
          createdAt: now,
          updatedAt: now,
        };
        if (!Array.isArray(this.data.ewayBills)) this.data.ewayBills = [];
        this.data.ewayBills.unshift(pendingRec);
        await this.addAuditLog(
          actorName,
          actorRole,
          'EWAYBILL_SAVED_PENDING',
          'EWayBill',
          pendingRec.id,
          `Prepared E-Way Bill review data for Invoice ${payload.invoiceNumber} (Pending manual portal submission — API unconfigured)`
        );
        await this.persist();
      }
      return {
        configured: false,
        generated: false,
        message: 'API Integration Not Configured – Please use the Official E-Way Bill Portal.',
        validationWarnings: validation.warnings,
        record: pendingRec,
      };
    }

    // Configured official GSP/NIC endpoint call with strict host allowlist & timeout
    const baseUrl = String(process.env.EWAYBILL_API_BASE_URL || '').trim();
    const parsedUrl = new URL(baseUrl);
    if (parsedUrl.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/i.test(parsedUrl.hostname)) {
      throw new Error('Configured E-Way Bill API base URL is invalid or blocked by security policy.');
    }

    const record: EWayBillRecord = {
      id: `ewb-${Date.now()}`,
      invoiceId: payload.invoiceId,
      invoiceNumber: payload.invoiceNumber,
      customerName: payload.recipientName,
      payload,
      status: 'Failed',
      apiEnvironment: config.environment,
      apiResponseCode: 'GSP_CALL_FAILED',
      apiResponseMessage: 'Unable to confirm E-Way Bill generation from official API.',
      generatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/ewayapi/genewaybill`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'client_id': process.env.EWAYBILL_GSP_CLIENT_ID || '',
          'client_secret': process.env.EWAYBILL_GSP_CLIENT_SECRET || '',
          'gstin': payload.supplierGstin,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data: any = await response.json().catch(() => ({}));
      if (response.ok && data?.ewayBillNo) {
        record.status = 'Generated';
        record.ewayBillNumber = String(data.ewayBillNo);
        record.generationDate = String(data.ewayBillDate || now);
        record.validityDate = String(data.validUpto || '');
        record.apiResponseCode = '200';
        record.apiResponseMessage = 'Confirmed by official E-Way Bill API.';
        record.pdfUrl = typeof data.pdfUrl === 'string' ? sanitizeAssetUrl(data.pdfUrl) : undefined;

        const inv = this.getInvoiceById(payload.invoiceId);
        if (inv) {
          inv.ewayBillId = record.id;
          inv.ewayBillNumber = record.ewayBillNumber;
        }
      } else {
        record.status = 'Failed';
        record.apiResponseCode = String(response.status);
        record.apiResponseMessage = String(data?.message || data?.error || 'Official E-Way Bill API rejected the request.');
      }
    } catch (err: any) {
      record.status = 'Failed';
      record.apiResponseCode = 'NETWORK_ERROR';
      record.apiResponseMessage = `GSP/NIC API connection error: ${err?.message || 'Request failed'}`;
    }

    if (!Array.isArray(this.data.ewayBills)) this.data.ewayBills = [];
    this.data.ewayBills.unshift(record);
    await this.addAuditLog(
      actorName,
      actorRole,
      record.status === 'Generated' ? 'EWAYBILL_GENERATED' : 'EWAYBILL_FAILED',
      'EWayBill',
      record.id,
      `E-Way Bill for ${payload.invoiceNumber}: status=${record.status} (${record.apiResponseMessage})`
    );
    await this.persist();
    return {
      configured: true,
      generated: record.status === 'Generated',
      message: record.apiResponseMessage,
      validationWarnings: validation.warnings,
      record,
    };
  }

  public async updateEWayBillPartB(
    ewayBillId: string,
    update: { vehicleNumber: string; transportMode: EWayBillPayload['transportMode']; reason: string },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<EWayBillRecord> {
    const rec = (this.data.ewayBills || []).find((e) => e.id === ewayBillId);
    if (!rec) throw new Error('E-Way Bill record not found.');
    if (rec.status !== 'Generated') {
      throw new Error('Part-B vehicle update is only applicable to Generated E-Way Bills per official GST rules.');
    }
    const config = this.getEWayBillConfigStatus();
    if (!config.configured) {
      throw new Error('API Integration Not Configured – Please update Part-B directly on the Official E-Way Bill Portal.');
    }
    if (!update.vehicleNumber?.trim() || !update.reason?.trim()) {
      throw new Error('Vehicle number and reason for Part-B update are required.');
    }
    rec.payload.vehicleNumber = update.vehicleNumber.trim().toUpperCase();
    rec.payload.transportMode = update.transportMode;
    rec.partBHistory = [
      ...(rec.partBHistory || []),
      {
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
        vehicleNumber: rec.payload.vehicleNumber,
        transportMode: update.transportMode,
        reason: update.reason.trim(),
      },
    ];
    rec.updatedAt = new Date().toISOString();
    await this.addAuditLog(actorName, actorRole, 'EWAYBILL_PARTB_UPDATED', 'EWayBill', rec.id, `Updated Part-B vehicle to ${rec.payload.vehicleNumber} for EWB ${rec.ewayBillNumber}`);
    await this.persist();
    return rec;
  }

  public async cancelEWayBill(
    ewayBillId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<EWayBillRecord> {
    const rec = (this.data.ewayBills || []).find((e) => e.id === ewayBillId);
    if (!rec) throw new Error('E-Way Bill record not found.');
    if (!reason || reason.trim().length < 5) {
      throw new Error('A valid cancellation reason (min 5 characters) is required.');
    }
    if (rec.status === 'Generated' && !this.getEWayBillConfigStatus().configured) {
      throw new Error('API Integration Not Configured – Cancel generated E-Way Bills directly on https://ewaybillgst.gov.in/.');
    }
    rec.status = 'Cancelled';
    rec.cancellationReason = reason.trim();
    rec.cancelledAt = new Date().toISOString();
    rec.cancelledBy = actorName;
    rec.updatedAt = new Date().toISOString();
    await this.addAuditLog(actorName, actorRole, 'EWAYBILL_CANCELLED', 'EWayBill', rec.id, `Cancelled E-Way Bill record for Invoice ${rec.invoiceNumber}. Reason: ${reason.trim()}`);
    await this.persist();
    return rec;
  }

  // =========================================================================
  // DOCUMENT STUDIO (TEMPLATES, SIGNATURES, TERMS, BANKS, NUMBERING) & CHALLANS
  // =========================================================================

  public getDocumentStudioConfig(): DocumentStudioConfig {
    if (!Array.isArray(this.data.documentTemplates) || this.data.documentTemplates.length === 0) {
      this.data.documentTemplates = getDefaultDocumentTemplates();
    }
    if (!Array.isArray(this.data.documentSignatures)) {
      this.data.documentSignatures = [];
    }
    if (!Array.isArray(this.data.documentTermsTemplates) || this.data.documentTermsTemplates.length === 0) {
      this.data.documentTermsTemplates = getDefaultTermsTemplates();
    }
    if (!Array.isArray(this.data.bankAccounts) || this.data.bankAccounts.length === 0) {
      this.data.bankAccounts = getDefaultBankAccounts(this.data.settings);
    }
    if (!this.data.documentNumbering) {
      this.data.documentNumbering = getDefaultDocumentNumbering({
        invoiceSequence: this.data.invoiceSequence,
        quotationSequence: this.data.quotationSequence,
        challanSequence: (this.data.challanSequence || 0) + 1,
      });
    }
    return {
      templates: this.data.documentTemplates,
      signatures: this.data.documentSignatures,
      termsTemplates: this.data.documentTermsTemplates,
      bankAccounts: this.data.bankAccounts,
      numbering: this.data.documentNumbering,
    };
  }

  public async saveDocumentTemplate(
    tpl: Partial<DocumentTemplateConfig> & { documentType: DocumentKind },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentTemplateConfig> {
    const config = this.getDocumentStudioConfig();
    const now = new Date().toISOString();
    const defaults = getDefaultDocumentTemplates();
    const baseDefault = defaults.find((d) => d.documentType === tpl.documentType) || defaults[0];
    const idx = tpl.id ? config.templates.findIndex((t) => t.id === tpl.id) : -1;

    if (tpl.logoUrlOverride && !isSafeDocumentImageUrl(tpl.logoUrlOverride)) {
      throw new Error('Invalid logo image format. Please upload a PNG, JPG, or WebP image under 4MB.');
    }

    let saved: DocumentTemplateConfig;
    if (idx >= 0) {
      const prev = config.templates[idx];
      saved = {
        ...prev,
        ...tpl,
        columnWidths: { ...prev.columnWidths, ...(tpl.columnWidths || {}) },
        fields: { ...prev.fields, ...(tpl.fields || {}) },
        version: (prev.version || 1) + 1,
        updatedAt: now,
        updatedBy: actorName,
      };
      config.templates[idx] = saved;
    } else {
      saved = {
        ...JSON.parse(JSON.stringify(baseDefault)),
        ...tpl,
        id: tpl.id || `tpl-${tpl.documentType}-${Date.now()}`,
        name: String(tpl.name || `Custom ${tpl.documentType.toUpperCase()} Template`).trim(),
        columnWidths: { ...baseDefault.columnWidths, ...(tpl.columnWidths || {}) },
        fields: { ...baseDefault.fields, ...(tpl.fields || {}) },
        version: 1,
        isDefault: Boolean(tpl.isDefault),
        isPublished: tpl.isPublished !== false,
        updatedAt: now,
        updatedBy: actorName,
      };
      config.templates.push(saved);
    }

    if (saved.isDefault) {
      for (const item of config.templates) {
        if (item.documentType === saved.documentType && item.id !== saved.id) {
          item.isDefault = false;
        }
      }
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      'DOCUMENT_TEMPLATE_SAVED',
      'DocumentTemplate',
      saved.id,
      `Saved ${saved.documentType} template "${saved.name}" (v${saved.version}, default=${saved.isDefault}, published=${saved.isPublished})`
    );
    await this.persist();
    return saved;
  }

  public async duplicateDocumentTemplate(
    templateId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentTemplateConfig | null> {
    const config = this.getDocumentStudioConfig();
    const src = config.templates.find((t) => t.id === templateId);
    if (!src) return null;
    const copy: DocumentTemplateConfig = {
      ...JSON.parse(JSON.stringify(src)),
      id: `tpl-${src.documentType}-${Date.now()}`,
      name: `${src.name} (Copy)`,
      isDefault: false,
      version: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    config.templates.push(copy);
    await this.addAuditLog(actorName, actorRole, 'DOCUMENT_TEMPLATE_DUPLICATED', 'DocumentTemplate', copy.id, `Duplicated template "${src.name}"`);
    await this.persist();
    return copy;
  }

  public async setDefaultDocumentTemplate(
    templateId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentTemplateConfig | null> {
    const config = this.getDocumentStudioConfig();
    const target = config.templates.find((t) => t.id === templateId);
    if (!target) return null;
    for (const item of config.templates) {
      if (item.documentType === target.documentType) {
        item.isDefault = item.id === target.id;
      }
    }
    target.isPublished = true;
    target.updatedAt = new Date().toISOString();
    target.updatedBy = actorName;
    await this.addAuditLog(actorName, actorRole, 'DOCUMENT_TEMPLATE_DEFAULT_SET', 'DocumentTemplate', target.id, `Set "${target.name}" as default ${target.documentType} template`);
    await this.persist();
    return target;
  }

  public async restoreDefaultDocumentTemplate(
    documentType: DocumentKind,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentTemplateConfig> {
    const config = this.getDocumentStudioConfig();
    const factoryDefaults = getDefaultDocumentTemplates();
    const factoryTpl = factoryDefaults.find((t) => t.documentType === documentType) || factoryDefaults[0];
    const fresh: DocumentTemplateConfig = {
      ...JSON.parse(JSON.stringify(factoryTpl)),
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    const existingIdx = config.templates.findIndex((t) => t.id === fresh.id);
    for (const item of config.templates) {
      if (item.documentType === documentType) item.isDefault = false;
    }
    if (existingIdx >= 0) {
      config.templates[existingIdx] = fresh;
    } else {
      config.templates.unshift(fresh);
    }
    await this.addAuditLog(actorName, actorRole, 'DOCUMENT_TEMPLATE_RESTORED', 'DocumentTemplate', fresh.id, `Restored factory default ${documentType} template`);
    await this.persist();
    return fresh;
  }

  public async deleteDocumentTemplate(
    templateId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<boolean> {
    const config = this.getDocumentStudioConfig();
    const idx = config.templates.findIndex((t) => t.id === templateId);
    if (idx === -1) return false;
    const target = config.templates[idx];
    const sameTypeCount = config.templates.filter((t) => t.documentType === target.documentType).length;
    if (sameTypeCount <= 1) {
      throw new Error('At least one template must remain for each document type.');
    }
    config.templates.splice(idx, 1);
    if (target.isDefault) {
      const replacement = config.templates.find((t) => t.documentType === target.documentType);
      if (replacement) replacement.isDefault = true;
    }
    await this.addAuditLog(actorName, actorRole, 'DOCUMENT_TEMPLATE_DELETED', 'DocumentTemplate', templateId, `Deleted template "${target.name}"`);
    await this.persist();
    return true;
  }

  public async saveDocumentSignature(
    sig: Partial<DocumentSignatureAsset>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentSignatureAsset> {
    const config = this.getDocumentStudioConfig();
    const now = new Date().toISOString();
    if (!sig.imageUrl || !isSafeDocumentImageUrl(sig.imageUrl)) {
      throw new Error('A valid PNG, JPG, or JPEG signature image (600 × 600 px, max 600 KB) is required.');
    }
    if (sig.imageUrl.trim().toLowerCase().startsWith('data:')) {
      const strictCheck = validateSignatureDataUrlStrict(sig.imageUrl);
      if (!strictCheck.valid) {
        throw new Error(
          strictCheck.error || 'Signature image must be PNG/JPG/JPEG, 600 × 600 px, and under 600 KB.'
        );
      }
    }
    if (!sig.label?.trim()) {
      throw new Error('Signature label is required.');
    }

    const idx = sig.id ? config.signatures.findIndex((s) => s.id === sig.id) : -1;
    let saved: DocumentSignatureAsset;
    if (idx >= 0) {
      const prev = config.signatures[idx];
      saved = {
        ...prev,
        ...sig,
        label: sig.label.trim(),
        role: (sig.role || prev.role || 'Authorized Signatory') as DocumentSignatureAsset['role'],
        signerName: sig.signerName !== undefined ? sig.signerName.trim() : prev.signerName,
        isStamp: Boolean(sig.isStamp ?? prev.isStamp),
        isEnabled: sig.isEnabled !== undefined ? Boolean(sig.isEnabled) : prev.isEnabled,
        isApproved: sig.isApproved !== undefined ? Boolean(sig.isApproved) : prev.isApproved,
        isDefaultFor: {
          invoice: Boolean(sig.isDefaultFor?.invoice ?? prev.isDefaultFor?.invoice),
          quotation: Boolean(sig.isDefaultFor?.quotation ?? prev.isDefaultFor?.quotation),
          challan: Boolean(sig.isDefaultFor?.challan ?? prev.isDefaultFor?.challan),
        },
        position: sig.position || prev.position || 'right',
        widthPx: Math.min(280, Math.max(48, Number(sig.widthPx ?? prev.widthPx) || 140)),
        heightPx: Math.min(160, Math.max(24, Number(sig.heightPx ?? prev.heightPx) || 54)),
        updatedAt: now,
      };
      config.signatures[idx] = saved;
    } else {
      saved = {
        id: `sig-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: sig.label.trim(),
        role: (sig.role || 'Authorized Signatory') as DocumentSignatureAsset['role'],
        signerName: sig.signerName?.trim() || '',
        imageUrl: sig.imageUrl,
        isStamp: Boolean(sig.isStamp),
        isEnabled: sig.isEnabled !== false,
        isApproved: sig.isApproved !== false,
        isDefaultFor: {
          invoice: Boolean(sig.isDefaultFor?.invoice),
          quotation: Boolean(sig.isDefaultFor?.quotation),
          challan: Boolean(sig.isDefaultFor?.challan),
        },
        position: sig.position || 'right',
        widthPx: Math.min(280, Math.max(48, Number(sig.widthPx) || (sig.isStamp ? 84 : 140))),
        heightPx: Math.min(160, Math.max(24, Number(sig.heightPx) || (sig.isStamp ? 84 : 54))),
        uploadedBy: actorName,
        uploadedAt: now,
        updatedAt: now,
      };
      config.signatures.unshift(saved);
    }

    // Ensure only one default per document type among same kind (signature vs stamp)
    (['invoice', 'quotation', 'challan'] as DocumentKind[]).forEach((docKind) => {
      if (saved.isDefaultFor?.[docKind]) {
        for (const other of config.signatures) {
          if (other.id !== saved.id && Boolean(other.isStamp) === Boolean(saved.isStamp)) {
            if (!other.isDefaultFor) other.isDefaultFor = {};
            other.isDefaultFor[docKind] = false;
          }
        }
      }
    });

    await this.addAuditLog(
      actorName,
      actorRole,
      'DOCUMENT_SIGNATURE_SAVED',
      'DocumentSignature',
      saved.id,
      `Saved ${saved.isStamp ? 'company seal' : 'signature'} "${saved.label}" (enabled=${saved.isEnabled}, approved=${saved.isApproved})`
    );
    await this.persist();
    return saved;
  }

  public async deleteDocumentSignature(
    signatureId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<boolean> {
    const config = this.getDocumentStudioConfig();
    const idx = config.signatures.findIndex((s) => s.id === signatureId);
    if (idx === -1) return false;
    const removed = config.signatures.splice(idx, 1)[0];
    await this.addAuditLog(actorName, actorRole, 'DOCUMENT_SIGNATURE_DELETED', 'DocumentSignature', signatureId, `Removed signature/seal "${removed.label}"`);
    await this.persist();
    return true;
  }

  public async saveTermsTemplate(
    payload: Partial<DocumentTermsTemplate>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentTermsTemplate> {
    const config = this.getDocumentStudioConfig();
    const now = new Date().toISOString();
    if (!payload.name?.trim()) {
      throw new Error('Terms & Conditions template name is required.');
    }
    const cleanedItems = (Array.isArray(payload.items) ? payload.items : [])
      .map((item, idx) => ({
        id: item.id || `tc-${Date.now()}-${idx}`,
        text: String(item.text || '').trim(),
        enabled: item.enabled !== false,
        order: Number(item.order) || idx + 1,
      }))
      .filter((item) => item.text.length > 0);

    const idx = payload.id ? config.termsTemplates.findIndex((t) => t.id === payload.id) : -1;
    let saved: DocumentTermsTemplate;
    if (idx >= 0) {
      const prev = config.termsTemplates[idx];
      saved = {
        ...prev,
        ...payload,
        name: payload.name.trim(),
        category: payload.category || prev.category || 'Custom',
        appliesTo: Array.isArray(payload.appliesTo) && payload.appliesTo.length > 0 ? payload.appliesTo : prev.appliesTo,
        items: cleanedItems,
        isDefaultFor: { ...(prev.isDefaultFor || {}), ...(payload.isDefaultFor || {}) },
        updatedAt: now,
        updatedBy: actorName,
      };
      config.termsTemplates[idx] = saved;
    } else {
      saved = {
        id: `terms-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: payload.name.trim(),
        category: payload.category || 'Custom',
        appliesTo:
          Array.isArray(payload.appliesTo) && payload.appliesTo.length > 0
            ? payload.appliesTo
            : ['invoice', 'quotation'],
        isDefaultFor: payload.isDefaultFor || {},
        isArchived: Boolean(payload.isArchived),
        items: cleanedItems,
        updatedAt: now,
        updatedBy: actorName,
      };
      config.termsTemplates.push(saved);
    }

    (['invoice', 'quotation', 'challan'] as DocumentKind[]).forEach((docKind) => {
      if (saved.isDefaultFor?.[docKind]) {
        for (const other of config.termsTemplates) {
          if (other.id !== saved.id && other.isDefaultFor) {
            other.isDefaultFor[docKind] = false;
          }
        }
      }
    });

    await this.addAuditLog(actorName, actorRole, 'TERMS_TEMPLATE_SAVED', 'TermsTemplate', saved.id, `Saved Terms template "${saved.name}" (${saved.items.length} clauses)`);
    await this.persist();
    return saved;
  }

  public async deleteTermsTemplate(
    termsId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<boolean> {
    const config = this.getDocumentStudioConfig();
    const idx = config.termsTemplates.findIndex((t) => t.id === termsId);
    if (idx === -1) return false;
    const removed = config.termsTemplates.splice(idx, 1)[0];
    await this.addAuditLog(actorName, actorRole, 'TERMS_TEMPLATE_DELETED', 'TermsTemplate', termsId, `Deleted Terms template "${removed.name}"`);
    await this.persist();
    return true;
  }

  public async saveBankAccount(
    payload: Partial<BankAccountProfile>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<BankAccountProfile> {
    const config = this.getDocumentStudioConfig();
    const now = new Date().toISOString();
    if (!payload.bankName?.trim() || !payload.accountNumber?.trim() || !payload.ifscCode?.trim()) {
      throw new Error('Bank name, account number, and IFSC code are required.');
    }
    if (payload.qrCodeUrl && !isSafeDocumentImageUrl(payload.qrCodeUrl)) {
      throw new Error('Invalid payment QR code image format.');
    }

    const idx = payload.id ? config.bankAccounts.findIndex((b) => b.id === payload.id) : -1;
    let saved: BankAccountProfile;
    if (idx >= 0) {
      const prev = config.bankAccounts[idx];
      saved = {
        ...prev,
        ...payload,
        label: (payload.label || prev.label || payload.bankName).trim(),
        bankName: payload.bankName.trim(),
        branch: String(payload.branch ?? prev.branch ?? '').trim(),
        accountHolder: String(payload.accountHolder ?? prev.accountHolder ?? this.data.settings.companyName).trim(),
        accountNumber: payload.accountNumber.trim(),
        ifscCode: payload.ifscCode.trim().toUpperCase(),
        upiId: payload.upiId !== undefined ? payload.upiId.trim() : prev.upiId,
        qrCodeUrl: payload.qrCodeUrl !== undefined ? payload.qrCodeUrl : prev.qrCodeUrl,
        isDefaultForInvoice: Boolean(payload.isDefaultForInvoice ?? prev.isDefaultForInvoice),
        isDefaultForQuotation: Boolean(payload.isDefaultForQuotation ?? prev.isDefaultForQuotation),
        showOnChallanByDefault: Boolean(payload.showOnChallanByDefault ?? prev.showOnChallanByDefault),
        isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : prev.isActive,
        updatedAt: now,
      };
      config.bankAccounts[idx] = saved;
    } else {
      saved = {
        id: `bank-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: (payload.label || payload.bankName).trim(),
        bankName: payload.bankName.trim(),
        branch: String(payload.branch || '').trim(),
        accountHolder: String(payload.accountHolder || this.data.settings.companyName).trim(),
        accountNumber: payload.accountNumber.trim(),
        ifscCode: payload.ifscCode.trim().toUpperCase(),
        upiId: payload.upiId?.trim() || '',
        qrCodeUrl: payload.qrCodeUrl || '',
        isDefaultForInvoice: Boolean(payload.isDefaultForInvoice),
        isDefaultForQuotation: Boolean(payload.isDefaultForQuotation),
        showOnChallanByDefault: Boolean(payload.showOnChallanByDefault),
        isActive: payload.isActive !== false,
        updatedAt: now,
      };
      config.bankAccounts.push(saved);
    }

    if (saved.isDefaultForInvoice) {
      for (const b of config.bankAccounts) {
        if (b.id !== saved.id) b.isDefaultForInvoice = false;
      }
      // Keep primary company settings in sync for convenience
      this.data.settings.bankName = saved.bankName;
      this.data.settings.branch = saved.branch;
      this.data.settings.accountHolder = saved.accountHolder;
      this.data.settings.accountNumber = saved.accountNumber;
      this.data.settings.ifscCode = saved.ifscCode;
      if (saved.upiId) this.data.settings.upiId = saved.upiId;
      if (saved.qrCodeUrl) this.data.settings.qrCodeUrl = saved.qrCodeUrl;
    }
    if (saved.isDefaultForQuotation) {
      for (const b of config.bankAccounts) {
        if (b.id !== saved.id) b.isDefaultForQuotation = false;
      }
    }

    await this.addAuditLog(actorName, actorRole, 'BANK_ACCOUNT_SAVED', 'BankAccount', saved.id, `Saved bank profile "${saved.label}" (${saved.bankName}, IFSC ${saved.ifscCode})`);
    await this.persist();
    return saved;
  }

  public async deleteBankAccount(
    bankId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<boolean> {
    const config = this.getDocumentStudioConfig();
    if (config.bankAccounts.length <= 1) {
      throw new Error('At least one active bank account profile must remain.');
    }
    const idx = config.bankAccounts.findIndex((b) => b.id === bankId);
    if (idx === -1) return false;
    const removed = config.bankAccounts.splice(idx, 1)[0];
    if (removed.isDefaultForInvoice && config.bankAccounts[0]) {
      config.bankAccounts[0].isDefaultForInvoice = true;
    }
    if (removed.isDefaultForQuotation && config.bankAccounts[0]) {
      config.bankAccounts[0].isDefaultForQuotation = true;
    }
    await this.addAuditLog(actorName, actorRole, 'BANK_ACCOUNT_DELETED', 'BankAccount', bankId, `Deleted bank profile "${removed.label}"`);
    await this.persist();
    return true;
  }

  public async updateDocumentNumbering(
    updates: Partial<DocumentNumberingConfig>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DocumentNumberingConfig> {
    const config = this.getDocumentStudioConfig();
    (['invoice', 'quotation', 'challan'] as DocumentKind[]).forEach((kind) => {
      if (updates[kind]) {
        const incoming = updates[kind]!;
        config.numbering[kind] = {
          ...config.numbering[kind],
          ...incoming,
          prefix: String(incoming.prefix || config.numbering[kind].prefix)
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9/-]/g, ''),
          separator: incoming.separator || config.numbering[kind].separator || '/',
          paddingDigits: Math.min(8, Math.max(2, Number(incoming.paddingDigits ?? config.numbering[kind].paddingDigits) || 4)),
          nextSequence: Math.max(1, Math.floor(Number(incoming.nextSequence ?? config.numbering[kind].nextSequence) || 1)),
        };
      }
    });
    await this.addAuditLog(actorName, actorRole, 'DOCUMENT_NUMBERING_UPDATED', 'DocumentNumbering', 'main', 'Updated document numbering series configuration');
    await this.persist();
    return config.numbering;
  }

  // --- Delivery Challans ---
  public getDeliveryChallans(): DeliveryChallan[] {
    return this.data.deliveryChallans || [];
  }

  public getDeliveryChallanById(id: string): DeliveryChallan | undefined {
    return (this.data.deliveryChallans || []).find((c) => c.id === id || c.challanNumber === id);
  }

  public async saveDeliveryChallan(
    payload: Partial<DeliveryChallan> & { finalize?: boolean },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<DeliveryChallan> {
    if (!Array.isArray(this.data.deliveryChallans)) {
      this.data.deliveryChallans = [];
    }
    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    const validItems = rawItems
      .map((it, idx) => ({
        sNo: idx + 1,
        productId: it.productId,
        description: String(it.description || '').trim(),
        size: it.size ? String(it.size).trim() : '',
        sku: it.sku ? String(it.sku).trim() : '',
        hsnCode: String(it.hsnCode || '').trim(),
        quantity: Number(it.quantity) || 0,
        invoicedQuantity: it.invoicedQuantity !== undefined ? Number(it.invoicedQuantity) : undefined,
        previouslyDeliveredQuantity:
          it.previouslyDeliveredQuantity !== undefined ? Number(it.previouslyDeliveredQuantity) : undefined,
        remainingQuantity: it.remainingQuantity !== undefined ? Number(it.remainingQuantity) : undefined,
        unit: String(it.unit || 'Nos').trim() || 'Nos',
        remarks: it.remarks ? String(it.remarks).trim() : '',
      }))
      .filter((it) => it.description.length > 0 && it.quantity > 0);

    if (validItems.length === 0) {
      throw new Error('At least one product row with quantity greater than 0 is required for a Delivery Challan.');
    }

    const existingIdx = payload.id ? this.data.deliveryChallans.findIndex((c) => c.id === payload.id) : -1;
    const isDraft = payload.finalize === false || payload.isDraft === true || payload.status === 'Draft';
    const settings = this.data.settings;
    const now = new Date().toISOString();
    const today = now.split('T')[0];

    // If linked to an invoice, validate partial delivery quantities against remaining quantities
    const linkedInvoice = payload.invoiceId ? this.getInvoiceById(payload.invoiceId) : undefined;
    let isPartialDelivery = Boolean(payload.isPartialDelivery);
    if (linkedInvoice) {
      const otherChallans = this.data.deliveryChallans.filter((c) => c.id !== payload.id);
      const summary = computeInvoiceDeliverySummary(linkedInvoice, otherChallans);
      let anyRemainingAfter = false;
      for (const item of validItems) {
        const match = summary.items.find(
          (si) =>
            (item.productId && si.productId === item.productId) ||
            (item.sku && si.sku === item.sku) ||
            si.description.trim().toLowerCase() === item.description.trim().toLowerCase()
        );
        if (match) {
          item.invoicedQuantity = match.invoicedQuantity;
          item.previouslyDeliveredQuantity = match.deliveredQuantity;
          item.remainingQuantity = Math.max(0, Number((match.remainingQuantity - item.quantity).toFixed(3)));
          if (item.remainingQuantity > 0) anyRemainingAfter = true;
        }
      }
      if (anyRemainingAfter || summary.linkedChallans.length > 0 || validItems.length < linkedInvoice.items.length) {
        isPartialDelivery = true;
      }
    }

    const totalQuantity = Number(validItems.reduce((sum, it) => sum + it.quantity, 0).toFixed(3));

    if (existingIdx >= 0) {
      const prev = this.data.deliveryChallans[existingIdx];
      if (prev.status === 'Cancelled') {
        throw new Error('Cancelled Delivery Challans cannot be modified.');
      }
      const resolvedChallanNumber =
        prev.isDraft && !isDraft && prev.challanNumber.startsWith('DRAFT-')
          ? this.nextFormattedDocumentNumber('challan')
          : prev.challanNumber;

      const snapshot =
        !isDraft && (!prev.documentSnapshot || prev.isDraft)
          ? createDocumentSnapshot({
              documentType: 'challan',
              documentNumber: resolvedChallanNumber,
              actorName,
              settings,
              studioConfig: this.getDocumentStudioConfig(),
              templateId: payload.templateId || prev.templateId,
              selectedSignatureId: payload.selectedSignatureId ?? prev.selectedSignatureId,
              selectedStampId: payload.selectedStampId ?? prev.selectedStampId,
              selectedBankId: payload.selectedBankId ?? prev.selectedBankId,
            })
          : prev.documentSnapshot;

      const updated: DeliveryChallan = {
        ...prev,
        ...payload,
        challanNumber: resolvedChallanNumber,
        challanDate: payload.challanDate || prev.challanDate,
        items: validItems,
        totalQuantity,
        isPartialDelivery,
        isDraft,
        status: isDraft ? 'Draft' : prev.status === 'Draft' ? 'Issued' : payload.status || prev.status,
        extraNote: payload.extraNote !== undefined ? String(payload.extraNote) : prev.extraNote,
        templateId: payload.templateId || prev.templateId || snapshot?.template.id,
        pdfReference: snapshot?.pdfReference || prev.pdfReference,
        documentSnapshot: snapshot,
        updatedAt: now,
      };
      this.data.deliveryChallans[existingIdx] = updated;
      if (linkedInvoice) {
        const linkedSet = new Set(linkedInvoice.linkedChallanIds || []);
        linkedSet.add(updated.id);
        linkedInvoice.linkedChallanIds = Array.from(linkedSet);
      }
      await this.addAuditLog(
        actorName,
        actorRole,
        prev.isDraft && !isDraft ? 'CHALLAN_ISSUED' : 'CHALLAN_UPDATED',
        'DeliveryChallan',
        updated.id,
        `Saved Delivery Challan ${updated.challanNumber} (status=${updated.status}, qty=${updated.totalQuantity})`
      );
      await this.persist();
      return updated;
    }

    const challanNumber = isDraft
      ? `DRAFT-DC-${Date.now().toString().slice(-6)}`
      : this.nextFormattedDocumentNumber('challan');

    const snapshot = !isDraft
      ? createDocumentSnapshot({
          documentType: 'challan',
          documentNumber: challanNumber,
          actorName,
          settings,
          studioConfig: this.getDocumentStudioConfig(),
          templateId: payload.templateId,
          selectedSignatureId: payload.selectedSignatureId,
          selectedStampId: payload.selectedStampId,
          selectedBankId: payload.selectedBankId,
        })
      : undefined;

    const created: DeliveryChallan = {
      id: `dc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      challanNumber,
      challanDate: payload.challanDate || today,
      challanTime:
        payload.challanTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      invoiceId: linkedInvoice?.id || payload.invoiceId,
      referenceInvoiceNo: linkedInvoice?.invoiceNumber || payload.referenceInvoiceNo || '',
      referenceInvoiceDate: linkedInvoice?.invoiceDate || payload.referenceInvoiceDate || '',
      orderId: linkedInvoice?.orderId || payload.orderId,
      customerOrderNumber: payload.customerOrderNumber || linkedInvoice?.poNumber || '',
      deliveryDate: payload.deliveryDate || today,
      vehicleNumber: payload.vehicleNumber?.trim().toUpperCase() || linkedInvoice?.vehicleNumber || '',
      transporterName: payload.transporterName?.trim() || '',
      transporterId: payload.transporterId?.trim() || '',
      dispatchFrom:
        payload.dispatchFrom?.trim() ||
        settings.manufacturingUnitAddress ||
        'Harprasad, Jandaha, Vaishali, Bihar-844505',
      deliveryTo:
        payload.deliveryTo?.trim() ||
        payload.shippingAddress?.trim() ||
        linkedInvoice?.shippingAddress ||
        linkedInvoice?.billingAddress ||
        '',
      reasonForTransportation: payload.reasonForTransportation || 'Supply of Goods',
      customerName: String(payload.customerName || linkedInvoice?.customerName || 'Valued Customer').trim(),
      companyName: String(payload.companyName ?? linkedInvoice?.companyName ?? '').trim(),
      phone: String(payload.phone ?? linkedInvoice?.phone ?? '').trim(),
      email: String(payload.email ?? linkedInvoice?.email ?? '').trim(),
      gstin: (payload.gstin ?? linkedInvoice?.gstin ?? '').trim().toUpperCase() || undefined,
      billingAddress: String(payload.billingAddress ?? linkedInvoice?.billingAddress ?? '').trim(),
      shippingAddress: String(
        payload.shippingAddress ?? payload.deliveryTo ?? linkedInvoice?.shippingAddress ?? linkedInvoice?.billingAddress ?? ''
      ).trim(),
      placeOfSupply: payload.placeOfSupply || linkedInvoice?.placeOfSupply || settings.state || 'Bihar',
      stateCode: payload.stateCode || linkedInvoice?.stateCode || resolveStateCode(payload.placeOfSupply || settings.state),
      items: validItems,
      totalQuantity,
      isPartialDelivery,
      status: isDraft ? 'Draft' : 'Issued',
      isDraft,
      receiverName: payload.receiverName?.trim() || '',
      receiverMobile: payload.receiverMobile?.trim() || '',
      receiverSignature:
        typeof payload.receiverSignature === 'string' ? payload.receiverSignature.trim() : '',
      deliveryPlace: payload.deliveryPlace?.trim() || '',
      termsTemplateId: payload.termsTemplateId,
      termsAndConditions: payload.termsAndConditions,
      extraNote: payload.extraNote !== undefined ? String(payload.extraNote) : '',
      selectedBankId: payload.selectedBankId,
      selectedSignatureId: payload.selectedSignatureId,
      selectedStampId: payload.selectedStampId,
      templateId: payload.templateId || snapshot?.template.id,
      pdfReference: snapshot?.pdfReference,
      documentSnapshot: snapshot,
      createdBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    this.data.deliveryChallans.unshift(created);
    if (linkedInvoice) {
      const linkedSet = new Set(linkedInvoice.linkedChallanIds || []);
      linkedSet.add(created.id);
      linkedInvoice.linkedChallanIds = Array.from(linkedSet);
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      isDraft ? 'CHALLAN_DRAFT_CREATED' : 'CHALLAN_ISSUED',
      'DeliveryChallan',
      created.id,
      `Created Delivery Challan ${created.challanNumber} for ${created.companyName || created.customerName}${
        created.referenceInvoiceNo ? ` (Ref Invoice ${created.referenceInvoiceNo})` : ''
      } — Total Qty: ${created.totalQuantity}`
    );
    await this.persist();
    return created;
  }

  public async updateDeliveryChallanStatus(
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
    },
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<DeliveryChallan | null> {
    const ch = this.getDeliveryChallanById(challanId);
    if (!ch) return null;
    const prevStatus = ch.status;
    const now = new Date().toISOString();

    if (updates.status) {
      if (ch.isDraft && updates.status !== 'Draft' && updates.status !== 'Cancelled') {
        ch.isDraft = false;
        if (ch.challanNumber.startsWith('DRAFT-')) {
          ch.challanNumber = this.nextFormattedDocumentNumber('challan');
        }
        if (!ch.documentSnapshot) {
          const snap = createDocumentSnapshot({
            documentType: 'challan',
            documentNumber: ch.challanNumber,
            actorName,
            settings: this.data.settings,
            studioConfig: this.getDocumentStudioConfig(),
            templateId: ch.templateId,
            selectedSignatureId: ch.selectedSignatureId,
            selectedStampId: ch.selectedStampId,
            selectedBankId: ch.selectedBankId,
          });
          ch.documentSnapshot = snap;
          ch.pdfReference = snap.pdfReference;
        }
      }
      ch.status = updates.status;
      if (updates.status === 'Dispatched') ch.dispatchedAt = now;
      if (updates.status === 'Delivered') ch.deliveredAt = now;
    }

    if (updates.vehicleNumber !== undefined) ch.vehicleNumber = updates.vehicleNumber.trim().toUpperCase();
    if (updates.transporterName !== undefined) ch.transporterName = updates.transporterName.trim();
    if (updates.transporterId !== undefined) ch.transporterId = updates.transporterId.trim();
    if (updates.receiverName !== undefined) ch.receiverName = updates.receiverName.trim();
    if (updates.receiverMobile !== undefined) ch.receiverMobile = updates.receiverMobile.trim();
    if (updates.receiverSignature !== undefined) ch.receiverSignature = updates.receiverSignature.trim();
    if (updates.deliveryPlace !== undefined) ch.deliveryPlace = updates.deliveryPlace.trim();
    if (updates.receivedAt !== undefined) ch.receivedAt = updates.receivedAt;
    else if (updates.receiverName && !ch.receivedAt) ch.receivedAt = now;

    ch.updatedAt = now;

    await this.addAuditLog(
      actorName,
      actorRole,
      'CHALLAN_STATUS_UPDATED',
      'DeliveryChallan',
      ch.id,
      `Challan ${ch.challanNumber}: ${prevStatus} → ${ch.status}${
        ch.receiverName ? ` | Receiver: ${ch.receiverName}` : ''
      }${updates.note ? ` | ${updates.note}` : ''}`
    );
    await this.persist();
    return ch;
  }

  // =========================================================================
  // CLIENT TESTIMONIALS MANAGEMENT (VERIFIED HOSPITALITY & INDUSTRIAL CLIENTS)
  // =========================================================================

  public getPublicTestimonials(): {
    testimonials: ClientTestimonial[];
    allPublishedCount: number;
    settings: TestimonialsDisplaySettings;
  } {
    this.ensureTestimonialsHydrated();
    const settings = sanitizeTestimonialsDisplaySettings(this.data.testimonialsSettings);
    const allItems = this.data.testimonials || [];
    const allPublished = allItems.filter((t) => t.status === 'Published');
    const homepageItems = filterPublicHomepageTestimonials(allItems, settings);
    return {
      testimonials: homepageItems,
      allPublishedCount: allPublished.length,
      settings,
    };
  }

  public getAdminTestimonials(): {
    testimonials: ClientTestimonial[];
    settings: TestimonialsDisplaySettings;
    auditLogs: AuditLog[];
  } {
    this.ensureTestimonialsHydrated();
    const settings = sanitizeTestimonialsDisplaySettings(this.data.testimonialsSettings);
    const testimonials = sortTestimonialsForDisplay(this.data.testimonials || []);
    const auditLogs = (this.data.auditLogs || [])
      .filter((log) => log.entityType === 'ClientTestimonial' || log.entityType === 'TestimonialsSettings')
      .slice(0, 100);
    return { testimonials, settings, auditLogs };
  }

  public async createTestimonial(
    input: Partial<ClientTestimonial>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ClientTestimonial> {
    this.ensureTestimonialsHydrated();
    const validation = validateTestimonialInput(input);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    const dupKey = buildTestimonialDuplicateKey(input);
    const existingDuplicate = (this.data.testimonials || []).find(
      (item) => item.status !== 'Archived' && buildTestimonialDuplicateKey(item) === dupKey
    );
    if (existingDuplicate) {
      throw new Error(
        `A matching testimonial from "${existingDuplicate.clientName}" (${existingDuplicate.companyName}) already exists. Edit the existing record instead of creating a duplicate.`
      );
    }

    const now = new Date().toISOString();
    const currentItems = this.data.testimonials || [];
    const maxOrder = currentItems.reduce((acc, item) => Math.max(acc, Number(item.displayOrder) || 0), 0);
    const parsedOrder = Number(input.displayOrder);
    const displayOrder = Number.isFinite(parsedOrder) && parsedOrder > 0 ? Math.round(parsedOrder) : maxOrder + 1;

    const record: ClientTestimonial = {
      id: `tst-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      clientName: String(input.clientName || '').trim(),
      designation: input.designation ? String(input.designation).trim().slice(0, 120) : undefined,
      companyName: String(input.companyName || '').trim(),
      industryCategory: String(input.industryCategory || '').trim().slice(0, 120),
      location: String(input.location || '').trim().slice(0, 120),
      reviewText: String(input.reviewText || '').trim(),
      clientPhotoUrl: sanitizeTestimonialImageUrl(input.clientPhotoUrl),
      companyLogoUrl: sanitizeTestimonialImageUrl(input.companyLogoUrl),
      rating: Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5))),
      reviewDate: String(input.reviewDate || now.slice(0, 10)).trim().slice(0, 40),
      displayOrder,
      status: normalizeTestimonialStatus(input.status || 'Draft'),
      verified: input.verified === true,
      showOnHomepage: input.showOnHomepage !== false,
      createdAt: now,
      updatedAt: now,
      createdBy: actorName,
      updatedBy: actorName,
    };

    this.data.testimonials = sortTestimonialsForDisplay([...currentItems, record]);
    await this.addAuditLog(
      actorName,
      actorRole,
      'TESTIMONIAL_CREATED',
      'ClientTestimonial',
      record.id,
      `Added testimonial for ${record.clientName} (${record.companyName}) — Status: ${record.status}${record.verified ? ' [Verified]' : ''}`
    );
    await this.persist();
    return record;
  }

  public async updateTestimonial(
    id: string,
    input: Partial<ClientTestimonial>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ClientTestimonial> {
    this.ensureTestimonialsHydrated();
    const list = this.data.testimonials || [];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new Error('Testimonial record not found.');
    }

    const existing = list[idx];
    const merged: Partial<ClientTestimonial> = {
      ...existing,
      ...input,
      id: existing.id,
    };

    const validation = validateTestimonialInput(merged);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    const dupKey = buildTestimonialDuplicateKey(merged);
    const conflicting = list.find(
      (item) => item.id !== id && item.status !== 'Archived' && buildTestimonialDuplicateKey(item) === dupKey
    );
    if (conflicting) {
      throw new Error(
        `Another testimonial from "${conflicting.clientName}" (${conflicting.companyName}) has the same content.`
      );
    }

    const now = new Date().toISOString();
    const parsedOrder = Number(merged.displayOrder);
    const updated: ClientTestimonial = {
      ...existing,
      clientName: String(merged.clientName || '').trim(),
      designation: merged.designation ? String(merged.designation).trim().slice(0, 120) : undefined,
      companyName: String(merged.companyName || '').trim(),
      industryCategory: String(merged.industryCategory || '').trim().slice(0, 120),
      location: String(merged.location || '').trim().slice(0, 120),
      reviewText: String(merged.reviewText || '').trim(),
      clientPhotoUrl:
        input.clientPhotoUrl === ''
          ? undefined
          : input.clientPhotoUrl !== undefined
          ? sanitizeTestimonialImageUrl(input.clientPhotoUrl)
          : existing.clientPhotoUrl,
      companyLogoUrl:
        input.companyLogoUrl === ''
          ? undefined
          : input.companyLogoUrl !== undefined
          ? sanitizeTestimonialImageUrl(input.companyLogoUrl)
          : existing.companyLogoUrl,
      rating: Math.min(5, Math.max(1, Math.round(Number(merged.rating) || 5))),
      reviewDate: String(merged.reviewDate || existing.reviewDate).trim().slice(0, 40),
      displayOrder:
        Number.isFinite(parsedOrder) && parsedOrder > 0 ? Math.round(parsedOrder) : existing.displayOrder,
      status: normalizeTestimonialStatus(merged.status || existing.status),
      verified: typeof input.verified === 'boolean' ? input.verified : existing.verified,
      showOnHomepage:
        typeof input.showOnHomepage === 'boolean' ? input.showOnHomepage : existing.showOnHomepage,
      updatedAt: now,
      updatedBy: actorName,
      archivedAt:
        normalizeTestimonialStatus(merged.status || existing.status) === 'Archived'
          ? existing.archivedAt || now
          : undefined,
    };

    const nextList = [...list];
    nextList[idx] = updated;
    this.data.testimonials = sortTestimonialsForDisplay(nextList);

    await this.addAuditLog(
      actorName,
      actorRole,
      'TESTIMONIAL_UPDATED',
      'ClientTestimonial',
      updated.id,
      `Updated testimonial for ${updated.clientName} (${updated.companyName}) — Status: ${updated.status}${updated.verified ? ' [Verified]' : ''}`
    );
    await this.persist();
    return updated;
  }

  public async setTestimonialStatus(
    id: string,
    status?: TestimonialStatus,
    showOnHomepage?: boolean,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ClientTestimonial> {
    this.ensureTestimonialsHydrated();
    const list = this.data.testimonials || [];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new Error('Testimonial record not found.');
    }
    const existing = list[idx];
    const now = new Date().toISOString();
    const nextStatus = status ? normalizeTestimonialStatus(status) : existing.status;
    const nextHomepage =
      typeof showOnHomepage === 'boolean' ? showOnHomepage : existing.showOnHomepage;

    const updated: ClientTestimonial = {
      ...existing,
      status: nextStatus,
      showOnHomepage: nextHomepage,
      archivedAt: nextStatus === 'Archived' ? existing.archivedAt || now : undefined,
      updatedAt: now,
      updatedBy: actorName,
    };

    const nextList = [...list];
    nextList[idx] = updated;
    this.data.testimonials = sortTestimonialsForDisplay(nextList);

    await this.addAuditLog(
      actorName,
      actorRole,
      'TESTIMONIAL_STATUS_CHANGED',
      'ClientTestimonial',
      updated.id,
      `${updated.clientName} (${updated.companyName}): ${existing.status} → ${updated.status} | Homepage: ${updated.showOnHomepage ? 'Shown' : 'Hidden'}`
    );
    await this.persist();
    return updated;
  }

  public async archiveTestimonial(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ClientTestimonial> {
    return this.setTestimonialStatus(id, 'Archived', false, actorName, actorRole);
  }

  public async restoreTestimonial(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ClientTestimonial> {
    return this.setTestimonialStatus(id, 'Draft', true, actorName, actorRole);
  }

  public async deleteTestimonial(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ deletedId: string; clientName: string; companyName: string }> {
    this.ensureTestimonialsHydrated();
    const list = this.data.testimonials || [];
    const existing = list.find((item) => item.id === id);
    if (!existing) {
      throw new Error('Testimonial record not found.');
    }

    this.data.testimonials = list.filter((item) => item.id !== id);
    await this.addAuditLog(
      actorName,
      actorRole,
      'TESTIMONIAL_DELETED',
      'ClientTestimonial',
      existing.id,
      `Permanently deleted testimonial for ${existing.clientName} (${existing.companyName}, ${existing.location})`
    );
    await this.persist();
    return {
      deletedId: existing.id,
      clientName: existing.clientName,
      companyName: existing.companyName,
    };
  }

  public async reorderTestimonials(
    orderedIds: string[],
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ClientTestimonial[]> {
    this.ensureTestimonialsHydrated();
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      throw new Error('orderedIds array is required.');
    }
    const now = new Date().toISOString();
    const rankMap = new Map<string, number>();
    orderedIds.forEach((tid, index) => {
      if (typeof tid === 'string' && !rankMap.has(tid)) {
        rankMap.set(tid, index + 1);
      }
    });
    let nextTail = rankMap.size + 1;
    const updated = (this.data.testimonials || []).map((item) => {
      const assigned = rankMap.get(item.id);
      if (assigned !== undefined) {
        return { ...item, displayOrder: assigned, updatedAt: now, updatedBy: actorName };
      }
      return { ...item, displayOrder: nextTail++, updatedAt: now, updatedBy: actorName };
    });
    this.data.testimonials = sortTestimonialsForDisplay(updated);
    await this.addAuditLog(
      actorName,
      actorRole,
      'TESTIMONIALS_REORDERED',
      'ClientTestimonial',
      'order',
      `Updated testimonial display order (${orderedIds.length} entries)`
    );
    await this.persist();
    return this.data.testimonials;
  }

  public async updateTestimonialsSettings(
    updates: Partial<TestimonialsDisplaySettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<TestimonialsDisplaySettings> {
    this.ensureTestimonialsHydrated();
    const now = new Date().toISOString();
    const next = sanitizeTestimonialsDisplaySettings(
      { ...updates, updatedAt: now, updatedBy: actorName },
      this.data.testimonialsSettings || DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS
    );
    this.data.testimonialsSettings = next;
    await this.addAuditLog(
      actorName,
      actorRole,
      'TESTIMONIALS_SETTINGS_UPDATED',
      'TestimonialsSettings',
      'global',
      `Updated testimonial display settings (Max homepage: ${next.maxHomepageCount}, Autoplay: ${next.autoplayEnabled ? `${next.autoplayIntervalMs}ms` : 'Off'})`
    );
    await this.persist();
    return next;
  }

  // ==========================================
  // TRUSTED BRANDS (Home Page "Trusted by Leading Brands" slider)
  // ==========================================

  private ensureTrustedBrandsHydrated(): void {
    if (!Array.isArray(this.data.trustedBrands)) this.data.trustedBrands = [];
    this.data.trustedBrandsSettings = sanitizeTrustedBrandsDisplaySettings(
      this.data.trustedBrandsSettings,
      DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS
    );
  }

  public getPublicTrustedBrandsBundle(): {
    brands: TrustedBrand[];
    settings: TrustedBrandsDisplaySettings;
  } {
    this.ensureTrustedBrandsHydrated();
    return {
      brands: filterPublicBrands(this.data.trustedBrands || []),
      settings: sanitizeTrustedBrandsDisplaySettings(this.data.trustedBrandsSettings),
    };
  }

  public listAdminTrustedBrands(): {
    brands: TrustedBrand[];
    settings: TrustedBrandsDisplaySettings;
  } {
    this.ensureTrustedBrandsHydrated();
    return {
      brands: sortTrustedBrands(this.data.trustedBrands || []),
      settings: sanitizeTrustedBrandsDisplaySettings(this.data.trustedBrandsSettings),
    };
  }

  public async createTrustedBrand(
    input: Partial<TrustedBrand>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<TrustedBrand> {
    this.ensureTrustedBrandsHydrated();
    const validation = validateBrandInput(input);
    if (!validation.valid) throw new Error(validation.errors[0] || 'Invalid brand input.');
    const now = new Date().toISOString();
    const list = this.data.trustedBrands || [];
    if (hasActiveTrustedBrandName(list, String(input.name))) {
      throw new Error('A brand with this name already exists.');
    }
    const hasRequestedOrder =
      input.displayOrder !== undefined &&
      input.displayOrder !== null &&
      String(input.displayOrder).trim() !== '';
    const requestedOrder = hasRequestedOrder ? Number(input.displayOrder) : list.length + 1;
    const brand: TrustedBrand = {
      id: `brand-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: String(input.name).trim(),
      logoUrl: sanitizeBrandLogoUrl(input.logoUrl) || '',
      websiteUrl: input.websiteUrl ? String(input.websiteUrl).trim().slice(0, 500) : undefined,
      displayOrder: requestedOrder,
      status: input.status === 'Published' ? 'Published' : 'Draft',
      archived: false,
      createdAt: now,
      createdBy: actorName,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.trustedBrands = placeTrustedBrandAtOrder(list, brand, requestedOrder);
    await this.addAuditLog(actorName, actorRole, 'TRUSTED_BRAND_CREATED', 'TrustedBrand', brand.id, `Created brand ${brand.name}`);
    await this.persist();
    return this.data.trustedBrands.find((item) => item.id === brand.id)!;
  }

  public async updateTrustedBrand(
    id: string,
    input: Partial<TrustedBrand>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<TrustedBrand> {
    this.ensureTrustedBrandsHydrated();
    const list = this.data.trustedBrands || [];
    const idx = list.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('Brand not found.');
    const prev = list[idx];
    const merged = { ...prev, ...input };
    const validation = validateBrandInput(merged);
    if (!validation.valid) throw new Error(validation.errors[0] || 'Invalid brand input.');
    if (hasActiveTrustedBrandName(list, String(merged.name || ''), id)) {
      throw new Error('A brand with this name already exists.');
    }
    const hasRequestedOrder =
      input.displayOrder !== undefined &&
      input.displayOrder !== null &&
      String(input.displayOrder).trim() !== '';
    const now = new Date().toISOString();
    const updated: TrustedBrand = {
      ...prev,
      name: String(merged.name || prev.name).trim(),
      logoUrl: sanitizeBrandLogoUrl(merged.logoUrl) || prev.logoUrl,
      websiteUrl: input.websiteUrl !== undefined ? (input.websiteUrl ? String(input.websiteUrl).trim().slice(0, 500) : undefined) : prev.websiteUrl,
      displayOrder: hasRequestedOrder ? Number(input.displayOrder) : prev.displayOrder,
      status: input.status === 'Draft' ? 'Draft' : input.status === 'Published' ? 'Published' : prev.status,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.trustedBrands = placeTrustedBrandAtOrder(list, updated, updated.displayOrder);
    const updatedStatus = updated.status !== prev.status;
    const action = updatedStatus
      ? updated.status === 'Published'
        ? 'TRUSTED_BRAND_PUBLISHED'
        : 'TRUSTED_BRAND_UNPUBLISHED'
      : 'TRUSTED_BRAND_UPDATED';
    const auditDetail = updatedStatus
      ? `${updated.status === 'Published' ? 'Published' : 'Unpublished'} brand ${updated.name}`
      : `Updated brand ${updated.name}`;
    await this.addAuditLog(actorName, actorRole, action, 'TrustedBrand', id, auditDetail);
    await this.persist();
    return this.data.trustedBrands.find((item) => item.id === id)!;
  }

  public async deleteTrustedBrand(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ deletedId: string; name: string }> {
    this.ensureTrustedBrandsHydrated();
    const list = this.data.trustedBrands || [];
    const brand = list.find((b) => b.id === id);
    if (!brand) throw new Error('Brand not found.');
    this.data.trustedBrands = list.filter((b) => b.id !== id);
    await this.addAuditLog(actorName, actorRole, 'TRUSTED_BRAND_DELETED', 'TrustedBrand', id, `Deleted brand ${brand.name}`);
    await this.persist();
    return { deletedId: id, name: brand.name };
  }

  public async reorderTrustedBrands(
    orderedIds: string[],
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<TrustedBrand[]> {
    this.ensureTrustedBrandsHydrated();
    const list = this.data.trustedBrands || [];
    const map = new Map(list.map((b) => [b.id, b]));
    const reordered: TrustedBrand[] = [];
    orderedIds.forEach((id, i) => {
      const b = map.get(id);
      if (b) {
        b.displayOrder = i + 1;
        reordered.push(b);
        map.delete(id);
      }
    });
    const remaining = [...map.values()];
    remaining.sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
    remaining.forEach((b, i) => {
      b.displayOrder = reordered.length + i + 1;
      reordered.push(b);
    });
    this.data.trustedBrands = reordered;
    await this.addAuditLog(actorName, actorRole, 'TRUSTED_BRANDS_REORDERED', 'TrustedBrand', 'order', `Reordered trusted brands`);
    await this.persist();
    return reordered;
  }

  public async updateTrustedBrandsSettings(
    updates: Partial<TrustedBrandsDisplaySettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<TrustedBrandsDisplaySettings> {
    this.ensureTrustedBrandsHydrated();
    const now = new Date().toISOString();
    const next = sanitizeTrustedBrandsDisplaySettings(
      { ...updates, updatedAt: now, updatedBy: actorName },
      this.data.trustedBrandsSettings || DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS
    );
    this.data.trustedBrandsSettings = next;
    await this.addAuditLog(actorName, actorRole, 'TRUSTED_BRANDS_SETTINGS_UPDATED', 'TrustedBrandsSettings', 'global', 'Updated Trusted Brands slider settings');
    await this.persist();
    return next;
  }

  // ==========================================
  // CUSTOMER PRODUCT REVIEWS
  // ==========================================

  private ensureProductReviewsHydrated(): void {
    if (!Array.isArray(this.data.productReviews)) this.data.productReviews = [];
  }

  public getPublicProductReviews(productId: string): {
    reviews: ProductReview[];
    averageRating: number;
    reviewCount: number;
  } {
    this.ensureProductReviewsHydrated();
    const reviews = filterPublicProductReviews(this.data.productReviews || [], productId);
    const summary = computeProductReviewSummary(this.data.productReviews || [], productId);
    return { reviews, averageRating: summary.averageRating, reviewCount: summary.reviewCount };
  }

  public getPublicReviewSummaries(productIds: string[]): Record<string, { averageRating: number; reviewCount: number }> {
    this.ensureProductReviewsHydrated();
    const out: Record<string, { averageRating: number; reviewCount: number }> = {};
    for (const pid of productIds) {
      out[pid] = computeProductReviewSummary(this.data.productReviews || [], pid);
    }
    return out;
  }

  public getCustomerDeliveryEligibility(customerId: string, productId: string): {
    eligible: boolean;
    orderId?: string;
    orderNumber?: string;
    orderItemId?: string;
    deliveryConfirmedAt?: string;
  } {
    const customer = (this.data.customers || []).find((c) => c.id === customerId);
    if (!customer) return { eligible: false };
    const emailLc = String(customer.email || '').trim().toLowerCase();
    for (const order of this.data.orders || []) {
      if (String(order.customer?.email || '').trim().toLowerCase() !== emailLc) continue;
      const deliveredHistory = (order.statusHistory || []).find((h: any) =>
        h.status === 'Delivered' && h.updatedAt
      );
      const deliveredAt = order.deliveredAt || deliveredHistory?.updatedAt;
      const isDelivered =
        !!deliveredAt &&
        (order.orderStatus === 'Delivered' ||
          order.deliveryStatus === 'Delivered' ||
          order.deliveryStatus === 'Delivery Confirmed');
      if (!isDelivered) continue;
      const itemIndex = (order.items || []).findIndex((it: any) => String(it.productId || '') === productId);
      if (itemIndex >= 0) {
        const itemId = `${order.id}:item:${itemIndex + 1}`;
        return {
          eligible: true,
          orderId: order.id,
          orderNumber: order.orderNumber,
          orderItemId: itemId,
          deliveryConfirmedAt: deliveredAt,
        };
      }
    }
    return { eligible: false };
  }

  private isCustomerVerifiedPurchaseForProduct(customerId: string, productId: string): {
    verified: boolean;
    orderId?: string;
    orderItemId?: string;
    deliveryConfirmedAt?: string;
  } {
    const eligibility = this.getCustomerDeliveryEligibility(customerId, productId);
    return eligibility.eligible
      ? {
          verified: true,
          orderId: eligibility.orderId,
          orderItemId: eligibility.orderItemId,
          deliveryConfirmedAt: eligibility.deliveryConfirmedAt,
        }
      : { verified: false };
  }

  public async submitProductReview(
    customerId: string,
    payload: { productId: string; rating: number; title?: string; reviewText: string; images?: Array<{ url: string; fileName?: string; sizeBytes?: number }> }
  ): Promise<{ success: boolean; review?: ProductReview; error?: string }> {
    this.ensureProductReviewsHydrated();
    const customer = (this.data.customers || []).find((c) => c.id === customerId);
    if (!customer) return { success: false, error: 'Customer account not found.' };
    const product = (this.data.products || []).find((p) => p.id === payload.productId);
    if (!product) return { success: false, error: 'Product not found.' };

    const validation = validateProductReviewInput({ rating: payload.rating, title: payload.title, reviewText: payload.reviewText });
    if (!validation.valid) return { success: false, error: validation.errors[0] };

    const list = this.data.productReviews || [];
    const purchase = this.isCustomerVerifiedPurchaseForProduct(customer.id, product.id);
    if (!purchase.verified || !purchase.orderId || !purchase.orderItemId || !purchase.deliveryConfirmedAt) {
      return {
        success: false,
        error: 'A review is available only after this product is confirmed delivered to your account.',
      };
    }

    // Duplicate prevention: one active review per delivered product/order
    const existing = list.find(
      (r) => r.productId === product.id &&
        r.customerId === customer.id &&
        r.orderId === purchase.orderId &&
        r.orderItemId === purchase.orderItemId &&
        !r.deleted
    );
    if (existing) {
      return { success: false, error: 'You have already submitted a review for this product. You can edit your existing review instead.' };
    }

    const images = (Array.isArray(payload.images) ? payload.images : [])
      .slice(0, PRODUCT_REVIEW_MAX_IMAGES)
      .map((img, idx) => ({
        id: `rimg-${Date.now()}-${idx}`,
        url: String(img.url || '').trim(),
        fileName: img.fileName ? String(img.fileName).slice(0, 200) : undefined,
        sizeBytes: Number(img.sizeBytes) || undefined,
      }))
      .filter((img) => /^(\/api\/uploads\/|https?:\/\/)/i.test(img.url));

    const now = new Date().toISOString();
    const review: ProductReview = {
      id: `rev-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      productId: product.id,
      productName: product.name,
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      displayName: buildPublicReviewerDisplayName(customer.name),
      rating: Number(payload.rating),
      title: payload.title ? String(payload.title).trim().slice(0, PRODUCT_REVIEW_TITLE_MAX) : undefined,
      reviewText: String(payload.reviewText).trim().slice(0, PRODUCT_REVIEW_TEXT_MAX),
      images,
      verifiedPurchase: purchase.verified,
      orderId: purchase.orderId,
      orderItemId: purchase.orderItemId,
      deliveryConfirmedAt: purchase.deliveryConfirmedAt,
      deliveryVerificationReference: `${purchase.orderId}:${purchase.orderItemId}:delivered`,
      status: 'Pending Review',
      moderationHistory: [
        {
          action: 'Submitted',
          by: customer.name,
          role: 'customer',
          at: now,
          detail: `Rating ${payload.rating}/5 submitted by customer`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    this.data.productReviews = [review, ...list];
    await this.addAuditLog(
      customer.name,
      'Customer',
      'PRODUCT_REVIEW_SUBMITTED',
      'ProductReview',
      review.id,
      `Submitted review for ${product.name} (${payload.rating}/5)`
    );
    await this.persist();
    return { success: true, review };
  }

  public async updateOwnProductReview(
    customerId: string,
    reviewId: string,
    payload: { rating?: number; title?: string; reviewText?: string; images?: Array<{ url: string; fileName?: string; sizeBytes?: number }> }
  ): Promise<{ success: boolean; review?: ProductReview; error?: string }> {
    this.ensureProductReviewsHydrated();
    const list = this.data.productReviews || [];
    const idx = list.findIndex((r) => r.id === reviewId);
    if (idx < 0) return { success: false, error: 'Review not found.' };
    const prev = list[idx];
    if (prev.customerId !== customerId) return { success: false, error: 'You can only edit your own reviews.' };
    if (prev.deleted) return { success: false, error: 'This review has been removed and cannot be edited.' };
    const validation = validateProductReviewInput({ rating: payload.rating, title: payload.title, reviewText: payload.reviewText });
    if (!validation.valid) return { success: false, error: validation.errors[0] };
    const now = new Date().toISOString();
    const images = Array.isArray(payload.images)
      ? payload.images
          .slice(0, PRODUCT_REVIEW_MAX_IMAGES)
          .map((img, i) => ({ id: `rimg-${Date.now()}-${i}`, url: String(img.url || '').trim(), fileName: img.fileName, sizeBytes: img.sizeBytes }))
          .filter((img) => /^(\/api\/uploads\/|https?:\/\/)/i.test(img.url))
      : prev.images;
    const updated: ProductReview = {
      ...prev,
      rating: Number(payload.rating),
      title: payload.title ? String(payload.title).trim().slice(0, PRODUCT_REVIEW_TITLE_MAX) : prev.title,
      reviewText: String(payload.reviewText).trim().slice(0, PRODUCT_REVIEW_TEXT_MAX),
      images,
      // Edited reviews go back to moderation for re-approval
      status: 'Pending Review',
      moderationHistory: [
        ...(prev.moderationHistory || []),
        { action: 'Edited by Customer', by: prev.customerName, role: 'customer', at: now, detail: 'Customer edited their review' },
      ],
      updatedAt: now,
      updatedBy: prev.customerName,
    };
    list[idx] = updated;
    await this.persist();
    return { success: true, review: updated };
  }

  public listCustomerProductReviews(customerId: string): ProductReview[] {
    this.ensureProductReviewsHydrated();
    return (this.data.productReviews || [])
      .filter((r) => r.customerId === customerId && !r.deleted)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public listAdminProductReviews(filters?: {
    status?: string;
    verified?: string;
    rating?: number;
    search?: string;
  }): {
    reviews: ProductReview[];
    summary: {
      total: number;
      pending: number;
      published: number;
      rejected: number;
      hidden: number;
      reported: number;
      productWise: Array<{ productId: string; productName: string; count: number }>;
    };
  } {
    this.ensureProductReviewsHydrated();
    const all = (this.data.productReviews || []).filter((r) => !r.deleted);
    const summary = {
      total: all.length,
      pending: all.filter((r) => r.status === 'Pending Review').length,
      published: all.filter((r) => r.status === 'Published').length,
      rejected: all.filter((r) => r.status === 'Rejected').length,
      hidden: all.filter((r) => r.status === 'Hidden').length,
      reported: all.filter((r) => r.status === 'Reported / Under Investigation').length,
      productWise: (() => {
        const map = new Map<string, { productId: string; productName: string; count: number }>();
        for (const r of all) {
          const k = r.productId;
          const cur = map.get(k) || { productId: k, productName: r.productName, count: 0 };
          cur.count += 1;
          map.set(k, cur);
        }
        return Array.from(map.values()).sort((a, b) => b.count - a.count);
      })(),
    };
    const q = String(filters?.search || '').trim().toLowerCase();
    let filtered = all;
    if (filters?.status && filters.status !== 'ALL') filtered = filtered.filter((r) => r.status === filters.status);
    if (filters?.verified === 'verified') filtered = filtered.filter((r) => r.verifiedPurchase);
    if (filters?.verified === 'unverified') filtered = filtered.filter((r) => !r.verifiedPurchase);
    if (filters?.rating) filtered = filtered.filter((r) => Number(r.rating) === Number(filters.rating));
    if (q) {
      filtered = filtered.filter((r) =>
        `${r.productName} ${r.productId} ${r.customerName} ${r.customerEmail} ${r.title || ''} ${r.reviewText}`
          .toLowerCase()
          .includes(q)
      );
    }
    filtered = filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return { reviews: filtered, summary };
  }

  private appendReviewHistory(review: ProductReview, entry: { action: string; by: string; role: string; reason?: string; detail?: string }): void {
    const now = new Date().toISOString();
    review.moderationHistory = [...(review.moderationHistory || []), { ...entry, at: now }];
    review.updatedAt = now;
    review.updatedBy = entry.by;
  }

  public async moderateProductReview(
    reviewId: string,
    action: 'publish' | 'reject' | 'hide' | 'unhide' | 'report' | 'delete' | 'restore' | 'respond' | 'edit',
    payload: { reason?: string; responseText?: string; rating?: number; title?: string; reviewText?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ProductReview> {
    this.ensureProductReviewsHydrated();
    const list = this.data.productReviews || [];
    const idx = list.findIndex((r) => r.id === reviewId);
    if (idx < 0) throw new Error('Review not found.');
    const review = list[idx];
    const reason = payload.reason ? String(payload.reason).trim() : undefined;

    if (action === 'delete') {
      review.deleted = true;
      review.deletedAt = new Date().toISOString();
      review.deletedBy = actorName;
      review.deletedReason = reason || 'Removed by admin';
      this.appendReviewHistory(review, { action: 'Deleted (soft)', by: actorName, role: actorRole, reason: review.deletedReason });
    } else if (action === 'restore') {
      review.deleted = false;
      review.deletedAt = undefined;
      review.deletedBy = undefined;
      review.deletedReason = undefined;
      review.status = 'Pending Review';
      this.appendReviewHistory(review, { action: 'Restored', by: actorName, role: actorRole, reason });
    } else if (action === 'edit') {
      const editReason = String(payload.reason || '').trim();
      if (editReason.length < 3) throw new Error('A reason is required for Admin review edits.');
      const nextRating = payload.rating === undefined ? review.rating : Number(payload.rating);
      if (!Number.isInteger(nextRating) || nextRating < 1 || nextRating > 5) {
        throw new Error('Rating must be an integer from 1 to 5.');
      }
      const nextTitle = payload.title === undefined ? (review.title || '') : String(payload.title).trim().slice(0, PRODUCT_REVIEW_TITLE_MAX);
      const nextText = payload.reviewText === undefined ? review.reviewText : String(payload.reviewText).trim();
      const validation = validateProductReviewInput({ rating: nextRating, title: nextTitle, reviewText: nextText });
      if (!validation.valid) throw new Error(validation.errors[0]);
      const fieldsChanged: string[] = [];
      if (nextRating !== review.rating) fieldsChanged.push('rating');
      if (nextTitle !== (review.title || '')) fieldsChanged.push('title');
      if (nextText !== review.reviewText) fieldsChanged.push('reviewText');
      if (fieldsChanged.length === 0) throw new Error('No review fields were changed.');

      const now = new Date().toISOString();
      review.versionHistory = [
        ...(review.versionHistory || []),
        {
          at: now,
          by: actorName,
          role: actorRole,
          reason: editReason,
          fieldsChanged,
          ratingBefore: review.rating,
          ratingAfter: nextRating,
          titleBefore: review.title,
          titleAfter: nextTitle || undefined,
          reviewTextBefore: review.reviewText,
          reviewTextAfter: nextText,
        },
      ];
      review.rating = nextRating;
      review.title = nextTitle || undefined;
      review.reviewText = nextText;
      review.status = 'Pending Review';
      review.moderationReason = `Moderated edit: ${editReason}`;
      this.appendReviewHistory(review, {
        action: 'Edited by Admin',
        by: actorName,
        role: actorRole,
        reason: editReason,
        detail: `Changed fields: ${fieldsChanged.join(', ')}`,
      });
    } else if (action === 'publish') {
      review.status = 'Published';
      review.moderationReason = reason;
      review.publishedAt = review.publishedAt || new Date().toISOString();
      this.appendReviewHistory(review, { action: 'Published', by: actorName, role: actorRole, reason });
    } else if (action === 'reject') {
      review.status = 'Rejected';
      review.moderationReason = reason || 'Rejected for policy violation';
      this.appendReviewHistory(review, { action: 'Rejected', by: actorName, role: actorRole, reason: review.moderationReason });
    } else if (action === 'hide') {
      review.status = 'Hidden';
      review.moderationReason = reason || 'Hidden from public display';
      this.appendReviewHistory(review, { action: 'Hidden', by: actorName, role: actorRole, reason: review.moderationReason });
    } else if (action === 'unhide') {
      review.status = 'Published';
      review.moderationReason = undefined;
      this.appendReviewHistory(review, { action: 'Unhidden / Published', by: actorName, role: actorRole, reason });
    } else if (action === 'report') {
      review.status = 'Reported / Under Investigation';
      this.appendReviewHistory(review, { action: 'Reported / Under Investigation', by: actorName, role: actorRole, reason });
    } else if (action === 'respond') {
      const text = String(payload.responseText || '').trim();
      if (text.length < 2) throw new Error('Admin response text is required.');
      const now = new Date().toISOString();
      review.adminResponse = {
        text: text.slice(0, 1500),
        respondedAt: now,
        respondedBy: actorName,
        respondedByRole: actorRole,
      };
      this.appendReviewHistory(review, { action: 'Admin Responded', by: actorName, role: actorRole, detail: text.slice(0, 200) });
    }
    list[idx] = review;
    await this.addAuditLog(actorName, actorRole, 'PRODUCT_REVIEW_' + action.toUpperCase(), 'ProductReview', review.id, `${action} review for ${review.productName}${reason ? `: ${reason}` : ''}`);
    await this.persist();
    return review;
  }

  public async deleteProductReviewResponse(
    reviewId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ProductReview> {
    this.ensureProductReviewsHydrated();
    const list = this.data.productReviews || [];
    const idx = list.findIndex((r) => r.id === reviewId);
    if (idx < 0) throw new Error('Review not found.');
    const review = list[idx];
    review.adminResponse = undefined;
    this.appendReviewHistory(review, { action: 'Admin Response Deleted', by: actorName, role: actorRole });
    list[idx] = review;
    await this.addAuditLog(actorName, actorRole, 'PRODUCT_REVIEW_RESPONSE_DELETED', 'ProductReview', review.id, `Deleted admin response for ${review.productName}`);
    await this.persist();
    return review;
  }

  // ==========================================
  // ADMINISTRATION MODULE: STAFF REGISTER, ATTENDANCE, PAYROLL, LEAVES, SITES & STAFF SITE LOGIN
  // ==========================================

  private ensureAdministrationHydrated(): void {
    if (!Array.isArray(this.data.staffMembers)) this.data.staffMembers = [];
    if (typeof this.data.staffSequence !== 'number') this.data.staffSequence = 0;
    if (!Array.isArray(this.data.dailyAttendance)) this.data.dailyAttendance = [];
    if (!Array.isArray(this.data.leaveRequests)) this.data.leaveRequests = [];
    if (!Array.isArray(this.data.holidays)) this.data.holidays = [];
    if (!Array.isArray(this.data.salaryAdvances)) this.data.salaryAdvances = [];
    if (!Array.isArray(this.data.monthlySalaries)) this.data.monthlySalaries = [];
    if (!Array.isArray(this.data.projectSites)) this.data.projectSites = [];
    if (!Array.isArray(this.data.staffLoginHistory)) this.data.staffLoginHistory = [];
    if (!Array.isArray(this.data.staffTrash)) this.data.staffTrash = [];
    if (!Array.isArray(this.data.staffCustomFields)) this.data.staffCustomFields = [];
    if (!this.data.administrationSettings) {
      this.data.administrationSettings = { ...DEFAULT_ADMINISTRATION_SETTINGS };
    }
    const nowIso = new Date().toISOString();
    if (!Array.isArray(this.data.staffDepartments)) {
      this.data.staffDepartments = DEFAULT_STAFF_DEPARTMENTS.map((name, idx) => ({
        id: `dept-${idx + 1}`,
        name,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedBy: 'System Seed',
      }));
    }
    if (!Array.isArray(this.data.staffDesignations)) {
      this.data.staffDesignations = DEFAULT_STAFF_DESIGNATIONS.map((name, idx) => ({
        id: `desig-${idx + 1}`,
        name,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedBy: 'System Seed',
      }));
    }
    // Backfill any staff department/designation values not yet present in master lists so they remain editable/assignable.
    const ensureDept = (name: string) => {
      const trimmed = (name || '').trim();
      if (!trimmed) return;
      const exists = (this.data.staffDepartments || []).some((d) => d.name.trim().toLowerCase() === trimmed.toLowerCase());
      if (!exists) {
        const deptRow: DepartmentMasterItem = {
          id: `dept-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: trimmed,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          updatedBy: 'System Migration',
        };
        this.data.staffDepartments!.push(deptRow);
      }
    };
    const ensureDesig = (name: string) => {
      const trimmed = (name || '').trim();
      if (!trimmed) return;
      const exists = (this.data.staffDesignations || []).some((d) => d.name.trim().toLowerCase() === trimmed.toLowerCase());
      if (!exists) {
        const desigRow: DesignationMasterItem = {
          id: `desig-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: trimmed,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          updatedBy: 'System Migration',
        };
        this.data.staffDesignations!.push(desigRow);
      }
    };
    for (const staff of this.data.staffMembers || []) {
      ensureDept(staff.department);
      ensureDesig(staff.designation);
    }
  }

  private toPublicStaffMember(record: StaffMemberRecord): StaffMember {
    const { passwordHash, ...rest } = record;
    return {
      ...rest,
      hasPasswordSet: Boolean(passwordHash),
    };
  }

  private revokeActiveStaffSessions(staffId: string, reason: string): number {
    let revokedCount = 0;
    const now = new Date().toISOString();
    for (const [token, sess] of Object.entries(this.data.sessions || {})) {
      if (sess.role === 'staff' && sess.staffRecordId === staffId) {
        if (sess.staffLoginHistoryId) {
          const hist = (this.data.staffLoginHistory || []).find((h) => h.id === sess.staffLoginHistoryId);
          if (hist && hist.activityStatus === 'Active') {
            hist.logoutAt = now;
            hist.activityStatus = 'Revoked';
            hist.details = `${hist.details} | ${reason}`;
          }
        }
        delete this.data.sessions[token];
        revokedCount += 1;
      }
    }
    return revokedCount;
  }

  public getAdministrationSettings(): AdministrationSettings {
    this.ensureAdministrationHydrated();
    const merged: AdministrationSettings = {
      ...DEFAULT_ADMINISTRATION_SETTINGS,
      ...this.data.administrationSettings,
    };
    merged.defaultShiftPolicy = getNormalizedDefaultShiftPolicy(merged);
    merged.shiftPolicies = Array.isArray(this.data.administrationSettings?.shiftPolicies)
      ? this.data.administrationSettings.shiftPolicies
      : [];
    merged.payrollPeriodStartDay = Number(merged.payrollPeriodStartDay || 1);
    merged.payrollPeriodEndDay = Number(merged.payrollPeriodEndDay || 31);
    merged.otCarryForwardEnabled = merged.otCarryForwardEnabled !== false;
    return merged;
  }

  public async updateAdministrationSettings(
    updates: Partial<AdministrationSettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<AdministrationSettings> {
    this.ensureAdministrationHydrated();
    const prev = this.getAdministrationSettings();
    const incomingDefaultShift = updates.defaultShiftPolicy
      ? { ...getNormalizedDefaultShiftPolicy(prev), ...updates.defaultShiftPolicy }
      : getNormalizedDefaultShiftPolicy(prev);

    const next: AdministrationSettings = {
      ...prev,
      ...updates,
      halfDayDeductionRatio: Math.min(1, Math.max(0, Number(updates.halfDayDeductionRatio ?? prev.halfDayDeductionRatio))),
      standardDailyHours: Math.min(
        16,
        Math.max(4, Number(updates.standardDailyHours ?? incomingDefaultShift.normalWorkingHours ?? prev.standardDailyHours))
      ),
      overtimeHourlyMultiplier: Math.min(
        5,
        Math.max(1, Number(updates.overtimeHourlyMultiplier ?? incomingDefaultShift.otMultiplier ?? prev.overtimeHourlyMultiplier))
      ),
      defaultShiftStart: updates.defaultShiftStart || incomingDefaultShift.shiftStartTime || prev.defaultShiftStart,
      defaultShiftEnd: updates.defaultShiftEnd || incomingDefaultShift.shiftEndTime || prev.defaultShiftEnd,
      defaultShiftPolicy: {
        ...incomingDefaultShift,
        shiftStartTime: updates.defaultShiftPolicy?.shiftStartTime || updates.defaultShiftStart || incomingDefaultShift.shiftStartTime,
        shiftEndTime: updates.defaultShiftPolicy?.shiftEndTime || updates.defaultShiftEnd || incomingDefaultShift.shiftEndTime,
        normalWorkingHours: Math.min(
          16,
          Math.max(1, Number(updates.defaultShiftPolicy?.normalWorkingHours ?? updates.standardDailyHours ?? incomingDefaultShift.normalWorkingHours))
        ),
        otMultiplier: Math.min(
          5,
          Math.max(1, Number(updates.defaultShiftPolicy?.otMultiplier ?? updates.overtimeHourlyMultiplier ?? incomingDefaultShift.otMultiplier))
        ),
        otConversionHours: Math.min(24, Math.max(1, Number(incomingDefaultShift.otConversionHours || 9))),
        breakDurationMinutes: Math.min(240, Math.max(0, Number(incomingDefaultShift.breakDurationMinutes ?? 60))),
      },
      shiftPolicies: Array.isArray(updates.shiftPolicies)
        ? updates.shiftPolicies.map((p) => ({
            ...DEFAULT_SHIFT_POLICY,
            ...p,
            id: p.id || `shift-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            breakDurationMinutes: Math.min(240, Math.max(0, Number(p.breakDurationMinutes ?? 60))),
            normalWorkingHours: Math.min(16, Math.max(1, Number(p.normalWorkingHours || 8))),
            dailyOtThresholdHours: Math.min(16, Math.max(1, Number(p.dailyOtThresholdHours || p.normalWorkingHours || 8))),
            weeklyOtThresholdHours: Math.min(84, Math.max(1, Number(p.weeklyOtThresholdHours || 48))),
            otMultiplier: Math.min(5, Math.max(1, Number(p.otMultiplier || 2))),
            otConversionHours: Math.min(24, Math.max(1, Number(p.otConversionHours || 9))),
          }))
        : prev.shiftPolicies || [],
      payrollPeriodStartDay: Math.min(28, Math.max(1, Math.floor(Number(updates.payrollPeriodStartDay ?? prev.payrollPeriodStartDay ?? 1)))),
      payrollPeriodEndDay: Math.min(31, Math.max(1, Math.floor(Number(updates.payrollPeriodEndDay ?? prev.payrollPeriodEndDay ?? 31)))),
      otCarryForwardEnabled: updates.otCarryForwardEnabled ?? prev.otCarryForwardEnabled ?? true,
      annualPaidLeaveQuota: Math.max(0, Math.floor(Number(updates.annualPaidLeaveQuota ?? prev.annualPaidLeaveQuota))),
      annualCasualLeaveQuota: Math.max(0, Math.floor(Number(updates.annualCasualLeaveQuota ?? prev.annualCasualLeaveQuota))),
      annualSickLeaveQuota: Math.max(0, Math.floor(Number(updates.annualSickLeaveQuota ?? prev.annualSickLeaveQuota))),
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.administrationSettings = next;
    await this.addAuditLog(
      actorName,
      actorRole,
      'ADMINISTRATION_SETTINGS_UPDATED',
      'AdministrationSettings',
      'global',
      `Updated administration & shift settings (Shift: ${next.defaultShiftPolicy?.shiftStartTime}–${next.defaultShiftPolicy?.shiftEndTime}, Break: ${next.defaultShiftPolicy?.breakDurationMinutes}m, OT: ${next.defaultShiftPolicy?.otMultiplier}x, Conversion: ${next.defaultShiftPolicy?.otConversionHours}h/day, Policies: ${(next.shiftPolicies || []).length})`
    );
    await this.persist();
    return next;
  }

  public getStaffMembers(filters?: {
    search?: string;
    status?: string;
    department?: string;
    workLocation?: string;
    staffCategory?: string;
  }): StaffMember[] {
    this.ensureAdministrationHydrated();
    const q = String(filters?.search || '').trim().toLowerCase();
    return (this.data.staffMembers || [])
      .filter((s) => {
        if (filters?.status && filters.status !== 'ALL' && s.status !== filters.status) return false;
        if (filters?.department && filters.department !== 'ALL' && s.department !== filters.department) return false;
        if (filters?.workLocation && filters.workLocation !== 'ALL' && s.workLocation !== filters.workLocation) return false;
        if (filters?.staffCategory && filters.staffCategory !== 'ALL' && s.staffCategory !== filters.staffCategory) return false;
        if (!q) return true;
        return (
          s.employeeCode.toLowerCase().includes(q) ||
          s.fullName.toLowerCase().includes(q) ||
          s.mobile.toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          s.designation.toLowerCase().includes(q)
        );
      })
      .map((r) => this.toPublicStaffMember(r));
  }

  public getStaffMemberById(id: string): StaffMember | null {
    this.ensureAdministrationHydrated();
    const found = (this.data.staffMembers || []).find((s) => s.id === id);
    return found ? this.toPublicStaffMember(found) : null;
  }

  public async createStaffMember(
    input: Partial<StaffMember> & { password?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<StaffMember> {
    this.ensureAdministrationHydrated();
    const validation = validateStaffPayload(input);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    const mobileNorm = normalizePhone(input.mobile || '');
    const usernameNorm = String(input.loginUsername || '').trim().toLowerCase();
    const emailNorm = normalizeEmail(input.email || '');

    const list = this.data.staffMembers || [];
    if (list.some((s) => normalizePhone(s.mobile) === mobileNorm)) {
      throw new Error('An employee with this mobile number already exists in the Staff Register.');
    }
    if (usernameNorm && list.some((s) => (s.loginUsername || '').toLowerCase() === usernameNorm)) {
      throw new Error('This Login Username is already assigned to another staff member.');
    }
    if (emailNorm && list.some((s) => normalizeEmail(s.email || '') === emailNorm)) {
      throw new Error('This Email Address is already registered to another staff member.');
    }

    const settings = this.getAdministrationSettings();
    const employeeCode = generateNextEmployeeId(
      list.map((s) => s.employeeCode),
      this.data.staffSequence || 0
    );
    const seqMatch = employeeCode.match(/(\d+)$/);
    if (seqMatch) {
      this.data.staffSequence = Math.max(this.data.staffSequence || 0, Number(seqMatch[1]));
    }

    const policy = applyWorkLocationChangePolicy(
      {
        workLocation: input.workLocation!,
        loginAccessEnabled: Boolean(input.loginAccessEnabled),
        websiteLoginOverride: Boolean(input.websiteLoginOverride),
      },
      input.workLocation!,
      {
        requestedLoginAccess: Boolean(input.loginAccessEnabled),
        requestedWebsiteOverride: Boolean(input.websiteLoginOverride),
        autoRevokeOnTransfer: settings.autoRevokeWebsiteLoginOnTransfer,
      }
    );

    const rawPassword = String(input.password || '').trim();
    if (policy.loginAccessEnabled && rawPassword.length < 6) {
      throw new Error('Please set an initial login password (minimum 6 characters) when enabling Website Login Access.');
    }

    const now = new Date().toISOString();
    const record: StaffMemberRecord = {
      id: `stf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      employeeCode,
      fullName: String(input.fullName || '').trim(),
      photoUrl: input.photoUrl ? String(input.photoUrl).trim() : undefined,
      fatherName: input.fatherName ? String(input.fatherName).trim() : undefined,
      mobile: String(input.mobile || '').trim(),
      alternateMobile: input.alternateMobile ? String(input.alternateMobile).trim() : undefined,
      email: input.email ? String(input.email).trim() : undefined,
      address: String(input.address || '').trim(),
      joiningDate: String(input.joiningDate || '').trim(),
      department: String(input.department || '').trim(),
      designation: String(input.designation || '').trim(),
      staffCategory: input.staffCategory!,
      workLocation: policy.workLocation,
      monthlySalary: Math.max(0, Number(input.monthlySalary || 0)),
      dailyWage: Math.max(0, Number(input.dailyWage || 0)),
      hourlyRate: Math.max(0, Number(input.hourlyRate || 0)),
      salaryType: input.salaryType!,
      weeklyOff: input.weeklyOff || 'Sunday',
      reportingManager: input.reportingManager ? String(input.reportingManager).trim() : undefined,
      loginUsername: usernameNorm || employeeCode.toLowerCase(),
      loginAccessEnabled: policy.loginAccessEnabled,
      websiteLoginOverride: policy.websiteLoginOverride,
      passwordHash: rawPassword ? hashEmployeePasswordScrypt(rawPassword) : undefined,
      selfPermissions:
        Array.isArray(input.selfPermissions) && input.selfPermissions.length > 0
          ? Array.from(new Set(input.selfPermissions))
          : [...settings.defaultStaffSelfPermissions],
      assignedWorkNotes: input.assignedWorkNotes ? String(input.assignedWorkNotes).trim() : undefined,
      status: input.status || 'Active',
      documents: Array.isArray(input.documents) ? input.documents : [],
      remarks: input.remarks ? String(input.remarks).trim() : undefined,
      // --- Extended Staff Master fields (Personal, Employment, Custom Fields) ---
      dateOfBirth: input.dateOfBirth ? String(input.dateOfBirth).trim() : undefined,
      gender: input.gender || undefined,
      permanentAddress: input.permanentAddress ? String(input.permanentAddress).trim() : undefined,
      emergencyContactName: input.emergencyContactName ? String(input.emergencyContactName).trim() : undefined,
      emergencyContactMobile: input.emergencyContactMobile ? String(input.emergencyContactMobile).trim() : undefined,
      idDocumentType: input.idDocumentType ? String(input.idDocumentType).trim() : undefined,
      idDocumentNumber: input.idDocumentNumber ? String(input.idDocumentNumber).trim() : undefined,
      employeeType: input.employeeType || undefined,
      shift: input.shift ? String(input.shift).trim() : undefined,
      workingHours: input.workingHours ? String(input.workingHours).trim() : undefined,
      allowances: input.allowances !== undefined ? Math.max(0, Number(input.allowances || 0)) : undefined,
      deductions: input.deductions !== undefined ? Math.max(0, Number(input.deductions || 0)) : undefined,
      overtimeRules: input.overtimeRules ? String(input.overtimeRules).trim() : undefined,
      reportingManagerId: input.reportingManagerId ? String(input.reportingManagerId).trim() : undefined,
      customFieldValues: Array.isArray(input.customFieldValues) ? input.customFieldValues : undefined,
      createdAt: now,
      createdBy: actorName,
      updatedAt: now,
      updatedBy: actorName,
    };

    list.unshift(record);
    this.data.staffMembers = list;
    await this.addAuditLog(
      actorName,
      actorRole,
      'STAFF_CREATED',
      'StaffMember',
      record.id,
      `Added staff ${record.employeeCode} — ${record.fullName} (${record.department}, ${record.workLocation}, Login: ${record.loginAccessEnabled ? 'Enabled' : 'Disabled'})`
    );
    await this.persist();
    return this.toPublicStaffMember(record);
  }

  public async updateStaffMember(
    id: string,
    updates: Partial<StaffMember> & { password?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ staff: StaffMember; accessAutoRevoked: boolean }> {
    this.ensureAdministrationHydrated();
    const list = this.data.staffMembers || [];
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new Error('Staff record not found.');
    }
    const existing = list[idx];
    const merged: StaffMemberRecord = {
      ...existing,
      ...updates,
      id: existing.id,
      employeeCode: existing.employeeCode, // Employee ID is immutable
    };

    const validation = validateStaffPayload(merged);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    const mobileNorm = normalizePhone(merged.mobile);
    const usernameNorm = String(merged.loginUsername || '').trim().toLowerCase();
    const emailNorm = normalizeEmail(merged.email || '');

    if (list.some((s) => s.id !== id && normalizePhone(s.mobile) === mobileNorm)) {
      throw new Error('Another staff member already uses this mobile number.');
    }
    if (usernameNorm && list.some((s) => s.id !== id && (s.loginUsername || '').toLowerCase() === usernameNorm)) {
      throw new Error('Another staff member already uses this Login Username.');
    }
    if (emailNorm && list.some((s) => s.id !== id && normalizeEmail(s.email || '') === emailNorm)) {
      throw new Error('Another staff member already uses this Email Address.');
    }

    const settings = this.getAdministrationSettings();
    const policy = applyWorkLocationChangePolicy(existing, merged.workLocation, {
      requestedLoginAccess:
        updates.loginAccessEnabled !== undefined ? Boolean(updates.loginAccessEnabled) : existing.loginAccessEnabled,
      requestedWebsiteOverride:
        updates.websiteLoginOverride !== undefined
          ? Boolean(updates.websiteLoginOverride)
          : existing.websiteLoginOverride,
      autoRevokeOnTransfer: settings.autoRevokeWebsiteLoginOnTransfer,
    });

    const rawPassword = String(updates.password || '').trim();
    const nextPasswordHash = rawPassword ? hashEmployeePasswordScrypt(rawPassword) : existing.passwordHash;
    if (policy.loginAccessEnabled && !nextPasswordHash) {
      throw new Error('Set a login password (minimum 6 characters) before enabling Website Login Access.');
    }
    if (rawPassword && rawPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const now = new Date().toISOString();
    const nextRecord: StaffMemberRecord = {
      ...merged,
      fullName: String(merged.fullName).trim(),
      mobile: String(merged.mobile).trim(),
      address: String(merged.address || '').trim(),
      department: String(merged.department).trim(),
      designation: String(merged.designation).trim(),
      loginUsername: usernameNorm || existing.loginUsername || existing.employeeCode.toLowerCase(),
      workLocation: policy.workLocation,
      loginAccessEnabled: merged.status === 'Active' ? policy.loginAccessEnabled : false,
      websiteLoginOverride: merged.status === 'Active' ? policy.websiteLoginOverride : false,
      passwordHash: nextPasswordHash,
      monthlySalary: Math.max(0, Number(merged.monthlySalary || 0)),
      dailyWage: Math.max(0, Number(merged.dailyWage || 0)),
      hourlyRate: Math.max(0, Number(merged.hourlyRate || 0)),
      documents: Array.isArray(merged.documents) ? merged.documents : existing.documents || [],
      selfPermissions: Array.isArray(merged.selfPermissions)
        ? Array.from(new Set(merged.selfPermissions))
        : existing.selfPermissions || [],
      allowances: merged.allowances !== undefined ? Math.max(0, Number(merged.allowances || 0)) : existing.allowances,
      deductions: merged.deductions !== undefined ? Math.max(0, Number(merged.deductions || 0)) : existing.deductions,
      customFieldValues: Array.isArray(merged.customFieldValues) ? merged.customFieldValues : existing.customFieldValues,
      updatedAt: now,
      updatedBy: actorName,
    };

    list[idx] = nextRecord;
    this.data.staffMembers = list;

    const eligibility = canStaffUseWebsiteLogin(nextRecord);
    if (!eligibility.allowed) {
      this.revokeActiveStaffSessions(
        nextRecord.id,
        policy.accessAutoRevoked
          ? `Website access auto-revoked on work location change to ${nextRecord.workLocation}`
          : eligibility.reason || 'Access revoked by Super Admin'
      );
    }

    const changeNotes: string[] = [];
    if (existing.workLocation !== nextRecord.workLocation) {
      changeNotes.push(`Location: ${existing.workLocation} → ${nextRecord.workLocation}`);
    }
    if (existing.status !== nextRecord.status) {
      changeNotes.push(`Status: ${existing.status} → ${nextRecord.status}`);
    }
    if (existing.loginAccessEnabled !== nextRecord.loginAccessEnabled) {
      changeNotes.push(`Website Login: ${existing.loginAccessEnabled ? 'On' : 'Off'} → ${nextRecord.loginAccessEnabled ? 'On' : 'Off'}`);
    }
    if (rawPassword) changeNotes.push('Password updated');

    await this.addAuditLog(
      actorName,
      actorRole,
      'STAFF_UPDATED',
      'StaffMember',
      nextRecord.id,
      `Updated staff ${nextRecord.employeeCode} (${nextRecord.fullName})${changeNotes.length ? ` — ${changeNotes.join(' | ')}` : ''}`
    );
    await this.persist();
    return {
      staff: this.toPublicStaffMember(nextRecord),
      accessAutoRevoked: policy.accessAutoRevoked,
    };
  }

  public async setStaffStatus(
    id: string,
    status: StaffStatus,
    remarks: string | undefined,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<StaffMember> {
    const res = await this.updateStaffMember(
      id,
      {
        status,
        loginAccessEnabled: status === 'Active' ? undefined : false,
        remarks: remarks !== undefined ? remarks : undefined,
      },
      actorName,
      actorRole
    );
    return res.staff;
  }

  /**
   * Soft-delete (move to Staff Recycle Bin). History is preserved so the record
   * can be restored later; active sessions are revoked immediately.
   */
  public async deleteStaffMemberForCleanup(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ deletedId: string; softDeleted: boolean }> {
    this.ensureAdministrationHydrated();
    const existing = (this.data.staffMembers || []).find((s) => s.id === id);
    if (!existing) throw new Error('Staff record not found.');
    this.revokeActiveStaffSessions(id, 'Staff record moved to recycle bin');
    const now = new Date().toISOString();
    const trashed: StaffMember = {
      ...this.toPublicStaffMember({ ...existing, loginAccessEnabled: false, websiteLoginOverride: false }),
      status: 'Deleted',
      deletedAt: now,
      deletedBy: actorName,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.staffMembers = (this.data.staffMembers || []).filter((s) => s.id !== id);
    // Replace any previous trash entry for the same id (idempotent).
    this.data.staffTrash = (this.data.staffTrash || []).filter((t) => t.staff.id !== id);
    this.data.staffTrash.unshift({ staff: trashed, deletedAt: now, deletedBy: actorName });
    // Attendance / salary / leave / login history are intentionally retained.
    await this.addAuditLog(
      actorName,
      actorRole,
      'STAFF_MOVED_TO_TRASH',
      'StaffMember',
      id,
      `Moved staff ${existing.employeeCode} (${existing.fullName}) to Recycle Bin — history preserved`
    );
    await this.persist();
    return { deletedId: id, softDeleted: true };
  }

  /** Permanently purge a soft-deleted staff record and all of its history. */
  public async permanentlyDeleteStaffMember(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ deletedId: string }> {
    this.ensureAdministrationHydrated();
    const trashIdx = (this.data.staffTrash || []).findIndex((t) => t.staff.id === id);
    if (trashIdx === -1) throw new Error('Staff record not found in Recycle Bin.');
    const trashed = this.data.staffTrash![trashIdx].staff;
    this.data.staffTrash = this.data.staffTrash!.filter((t) => t.staff.id !== id);
    this.data.dailyAttendance = (this.data.dailyAttendance || []).filter((a) => a.staffId !== id);
    this.data.monthlySalaries = (this.data.monthlySalaries || []).filter((m) => m.staffId !== id);
    this.data.salaryAdvances = (this.data.salaryAdvances || []).filter((a) => a.staffId !== id);
    this.data.leaveRequests = (this.data.leaveRequests || []).filter((l) => l.staffId !== id);
    this.data.staffLoginHistory = (this.data.staffLoginHistory || []).filter((h) => h.staffId !== id);
    await this.addAuditLog(
      actorName,
      actorRole,
      'STAFF_PERMANENTLY_DELETED',
      'StaffMember',
      id,
      `Permanently deleted staff ${trashed.employeeCode} (${trashed.fullName}) and all linked history`
    );
    await this.persist();
    return { deletedId: id };
  }

  public getStaffTrash(): StaffMember[] {
    this.ensureAdministrationHydrated();
    return (this.data.staffTrash || []).map((t) => t.staff);
  }

  /** Restore a soft-deleted staff record back into the active Staff Register. */
  public async restoreStaffMember(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<StaffMember> {
    this.ensureAdministrationHydrated();
    const trashIdx = (this.data.staffTrash || []).findIndex((t) => t.staff.id === id);
    if (trashIdx === -1) throw new Error('Staff record not found in Recycle Bin.');
    const trashed = this.data.staffTrash![trashIdx].staff;
    const restored: StaffMember = {
      ...trashed,
      status: trashed.status === 'Deleted' ? 'Inactive' : trashed.status,
      deletedAt: undefined,
      deletedBy: undefined,
      loginAccessEnabled: false,
      websiteLoginOverride: false,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.staffTrash = this.data.staffTrash!.filter((t) => t.staff.id !== id);
    this.data.staffMembers = [restored as StaffMemberRecord, ...(this.data.staffMembers || []).filter((s) => s.id !== id)];
    await this.addAuditLog(
      actorName,
      actorRole,
      'STAFF_RESTORED',
      'StaffMember',
      id,
      `Restored staff ${restored.employeeCode} (${restored.fullName}) from Recycle Bin`
    );
    await this.persist();
    return this.toPublicStaffMember(restored as StaffMemberRecord);
  }

  // --- Department & Designation Master Data ---

  public getStaffDepartments(): DepartmentMasterItem[] {
    this.ensureAdministrationHydrated();
    return this.data.staffDepartments || [];
  }

  public async saveStaffDepartment(
    input: Partial<DepartmentMasterItem> & { id?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DepartmentMasterItem> {
    this.ensureAdministrationHydrated();
    const name = String(input.name || '').trim();
    if (!name) throw new Error('Department name is required.');
    const list = this.data.staffDepartments || [];
    if (list.some((d) => d.id !== input.id && d.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new Error('A department with this name already exists.');
    }
    const now = new Date().toISOString();
    if (input.id) {
      const idx = list.findIndex((d) => d.id === input.id);
      if (idx === -1) throw new Error('Department not found.');
      const prev = list[idx];
      const next: DepartmentMasterItem = {
        ...prev,
        name,
        description: input.description !== undefined ? String(input.description || '').trim() : prev.description,
        active: input.active !== undefined ? Boolean(input.active) : prev.active,
        updatedAt: now,
        updatedBy: actorName,
      };
      list[idx] = next;
      this.data.staffDepartments = list;
      // Propagate rename to existing staff records so historical data stays consistent.
      if (prev.name !== name) {
        this.data.staffMembers = (this.data.staffMembers || []).map((s) =>
          s.department === prev.name ? { ...s, department: name, updatedAt: now, updatedBy: actorName } : s
        );
      }
      await this.addAuditLog(actorName, actorRole, 'STAFF_DEPARTMENT_UPDATED', 'DepartmentMaster', next.id, `Updated department "${prev.name}" → "${next.name}" (${next.active ? 'Active' : 'Inactive'})`);
      await this.persist();
      return next;
    }
    const created: DepartmentMasterItem = {
      id: `dept-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      description: input.description ? String(input.description).trim() : undefined,
      active: input.active !== undefined ? Boolean(input.active) : true,
      createdAt: now,
      updatedAt: now,
      updatedBy: actorName,
    };
    list.push(created);
    this.data.staffDepartments = list;
    await this.addAuditLog(actorName, actorRole, 'STAFF_DEPARTMENT_CREATED', 'DepartmentMaster', created.id, `Added department "${created.name}"`);
    await this.persist();
    return created;
  }

  public async deleteStaffDepartment(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DepartmentMasterItem> {
    this.ensureAdministrationHydrated();
    const list = this.data.staffDepartments || [];
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Department not found.');
    const prev = list[idx];
    const inUse = (this.data.staffMembers || []).some((s) => s.department === prev.name);
    // Department is never hard-deleted when history depends on it — deactivate instead.
    const next: DepartmentMasterItem = { ...prev, active: false, updatedAt: new Date().toISOString(), updatedBy: actorName };
    list[idx] = next;
    this.data.staffDepartments = list;
    await this.addAuditLog(
      actorName,
      actorRole,
      inUse ? 'STAFF_DEPARTMENT_DEACTIVATED' : 'STAFF_DEPARTMENT_ARCHIVED',
      'DepartmentMaster',
      id,
      inUse
        ? `Deactivated department "${prev.name}" (assigned to existing staff — history preserved)`
        : `Archived department "${prev.name}"`
    );
    await this.persist();
    return next;
  }

  public getStaffDesignations(): DesignationMasterItem[] {
    this.ensureAdministrationHydrated();
    return this.data.staffDesignations || [];
  }

  public async saveStaffDesignation(
    input: Partial<DesignationMasterItem> & { id?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DesignationMasterItem> {
    this.ensureAdministrationHydrated();
    const name = String(input.name || '').trim();
    if (!name) throw new Error('Designation name is required.');
    const list = this.data.staffDesignations || [];
    if (list.some((d) => d.id !== input.id && d.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new Error('A designation with this name already exists.');
    }
    const now = new Date().toISOString();
    if (input.id) {
      const idx = list.findIndex((d) => d.id === input.id);
      if (idx === -1) throw new Error('Designation not found.');
      const prev = list[idx];
      const next: DesignationMasterItem = {
        ...prev,
        name,
        department: input.department !== undefined ? String(input.department || '').trim() : prev.department,
        level: input.level !== undefined ? String(input.level || '').trim() : prev.level,
        active: input.active !== undefined ? Boolean(input.active) : prev.active,
        updatedAt: now,
        updatedBy: actorName,
      };
      list[idx] = next;
      this.data.staffDesignations = list;
      if (prev.name !== name) {
        this.data.staffMembers = (this.data.staffMembers || []).map((s) =>
          s.designation === prev.name ? { ...s, designation: name, updatedAt: now, updatedBy: actorName } : s
        );
      }
      await this.addAuditLog(actorName, actorRole, 'STAFF_DESIGNATION_UPDATED', 'DesignationMaster', next.id, `Updated designation "${prev.name}" → "${next.name}" (${next.active ? 'Active' : 'Inactive'})`);
      await this.persist();
      return next;
    }
    const created: DesignationMasterItem = {
      id: `desig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      department: input.department ? String(input.department).trim() : undefined,
      level: input.level ? String(input.level).trim() : undefined,
      active: input.active !== undefined ? Boolean(input.active) : true,
      createdAt: now,
      updatedAt: now,
      updatedBy: actorName,
    };
    list.push(created);
    this.data.staffDesignations = list;
    await this.addAuditLog(actorName, actorRole, 'STAFF_DESIGNATION_CREATED', 'DesignationMaster', created.id, `Added designation "${created.name}"`);
    await this.persist();
    return created;
  }

  public async deleteStaffDesignation(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DesignationMasterItem> {
    this.ensureAdministrationHydrated();
    const list = this.data.staffDesignations || [];
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Designation not found.');
    const prev = list[idx];
    const inUse = (this.data.staffMembers || []).some((s) => s.designation === prev.name);
    const next: DesignationMasterItem = { ...prev, active: false, updatedAt: new Date().toISOString(), updatedBy: actorName };
    list[idx] = next;
    this.data.staffDesignations = list;
    await this.addAuditLog(
      actorName,
      actorRole,
      inUse ? 'STAFF_DESIGNATION_DEACTIVATED' : 'STAFF_DESIGNATION_ARCHIVED',
      'DesignationMaster',
      id,
      inUse
        ? `Deactivated designation "${prev.name}" (assigned to existing staff — history preserved)`
        : `Archived designation "${prev.name}"`
    );
    await this.persist();
    return next;
  }

  // --- Custom Staff Fields ---

  public getStaffCustomFields(): StaffCustomFieldDefinition[] {
    this.ensureAdministrationHydrated();
    return [...(this.data.staffCustomFields || [])].sort((a, b) => a.order - b.order);
  }

  public async saveStaffCustomField(
    input: Partial<StaffCustomFieldDefinition> & { id?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<StaffCustomFieldDefinition> {
    this.ensureAdministrationHydrated();
    const label = String(input.label || '').trim();
    if (!label) throw new Error('Custom field label is required.');
    const validTypes: StaffCustomFieldType[] = ['text', 'number', 'date', 'dropdown', 'checkbox', 'file', 'longtext'];
    const type = (input.type || 'text') as StaffCustomFieldType;
    if (!validTypes.includes(type)) throw new Error('Invalid custom field type.');
    const now = new Date().toISOString();
    const list = this.data.staffCustomFields || [];
    if (input.id) {
      const idx = list.findIndex((f) => f.id === input.id);
      if (idx === -1) throw new Error('Custom field not found.');
      const prev = list[idx];
      const next: StaffCustomFieldDefinition = {
        ...prev,
        label,
        type,
        options: type === 'dropdown' ? (Array.isArray(input.options) ? input.options.map((o) => String(o).trim()).filter(Boolean) : prev.options) : undefined,
        required: input.required !== undefined ? Boolean(input.required) : prev.required,
        active: input.active !== undefined ? Boolean(input.active) : prev.active,
        order: input.order !== undefined ? Number(input.order) : prev.order,
        updatedAt: now,
        updatedBy: actorName,
      };
      list[idx] = next;
      this.data.staffCustomFields = list;
      await this.addAuditLog(actorName, actorRole, 'STAFF_CUSTOM_FIELD_UPDATED', 'StaffCustomField', next.id, `Updated custom field "${next.label}" (${next.type}, ${next.active ? 'Active' : 'Inactive'})`);
      await this.persist();
      return next;
    }
    const nextOrder = list.reduce((max, f) => Math.max(max, f.order), 0) + 1;
    const created: StaffCustomFieldDefinition = {
      id: `scf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      type,
      options: type === 'dropdown' ? (Array.isArray(input.options) ? input.options.map((o) => String(o).trim()).filter(Boolean) : []) : undefined,
      required: Boolean(input.required),
      active: input.active !== undefined ? Boolean(input.active) : true,
      order: input.order !== undefined ? Number(input.order) : nextOrder,
      createdAt: now,
      updatedAt: now,
      updatedBy: actorName,
    };
    list.push(created);
    this.data.staffCustomFields = list;
    await this.addAuditLog(actorName, actorRole, 'STAFF_CUSTOM_FIELD_CREATED', 'StaffCustomField', created.id, `Created custom field "${created.label}" (${created.type})`);
    await this.persist();
    return created;
  }

  public async reorderStaffCustomFields(
    orderedIds: string[],
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<StaffCustomFieldDefinition[]> {
    this.ensureAdministrationHydrated();
    const list = this.data.staffCustomFields || [];
    const idxMap = new Map<string, number>();
    orderedIds.forEach((id, i) => idxMap.set(id, i + 1));
    let tail = orderedIds.length + 1;
    const now = new Date().toISOString();
    this.data.staffCustomFields = list.map((f) => ({
      ...f,
      order: idxMap.get(f.id) ?? tail++,
      updatedAt: now,
      updatedBy: actorName,
    }));
    await this.addAuditLog(actorName, actorRole, 'STAFF_CUSTOM_FIELDS_REORDERED', 'StaffCustomField', 'order', `Reordered ${orderedIds.length} custom fields`);
    await this.persist();
    return this.getStaffCustomFields();
  }

  /**
   * Deactivates a custom field. Existing saved values are retained on staff records
   * so re-activating restores them. Pass `hardDelete: true` only for fields never used.
   */
  public async deleteStaffCustomField(
    id: string,
    hardDelete: boolean,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ id: string; deactivated: boolean; deleted: boolean }> {
    this.ensureAdministrationHydrated();
    const list = this.data.staffCustomFields || [];
    const idx = list.findIndex((f) => f.id === id);
    if (idx === -1) throw new Error('Custom field not found.');
    const inUse = (this.data.staffMembers || []).some((s) => (s.customFieldValues || []).some((v) => v.fieldId === id));
    if (hardDelete && !inUse) {
      const removed = list[idx];
      this.data.staffCustomFields = list.filter((f) => f.id !== id);
      await this.addAuditLog(actorName, actorRole, 'STAFF_CUSTOM_FIELD_DELETED', 'StaffCustomField', id, `Deleted unused custom field "${removed.label}"`);
      await this.persist();
      return { id, deactivated: false, deleted: true };
    }
    list[idx] = { ...list[idx], active: false, updatedAt: new Date().toISOString(), updatedBy: actorName };
    this.data.staffCustomFields = list;
    await this.addAuditLog(actorName, actorRole, 'STAFF_CUSTOM_FIELD_DEACTIVATED', 'StaffCustomField', id, `Deactivated custom field "${list[idx].label}" (existing values preserved)`);
    await this.persist();
    return { id, deactivated: true, deleted: false };
  }

  // --- Staff Site Login Auth (Strictly Isolated from Customer & Admin Logins) ---

  public async authenticateStaffMember(
    identifier: string,
    password: string,
    selectedWorkLocation: StaffWorkLocation,
    meta?: { ipAddress?: string; userAgent?: string }
  ): Promise<{ success: boolean; user?: UserSession; token?: string; error?: string }> {
    this.ensureAdministrationHydrated();
    const rawId = String(identifier || '').trim();
    const lowerId = rawId.toLowerCase();
    const phoneDigits = normalizePhone(rawId);
    const now = new Date().toISOString();

    const record = (this.data.staffMembers || []).find(
      (s) =>
        s.employeeCode.toLowerCase() === lowerId ||
        (s.loginUsername || '').toLowerCase() === lowerId ||
        (s.email && normalizeEmail(s.email) === lowerId) ||
        (phoneDigits.length >= 10 && normalizePhone(s.mobile) === phoneDigits)
    );

    const recordAttempt = async (
      status: StaffLoginHistoryRecord['activityStatus'],
      details: string,
      stf?: StaffMemberRecord
    ) => {
      const entry: StaffLoginHistoryRecord = {
        id: `slh-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        staffId: stf?.id,
        employeeCode: stf?.employeeCode,
        staffName: stf?.fullName,
        identifier: rawId,
        assignedWorkLocation: stf?.workLocation,
        selectedWorkLocation,
        loginAt: now,
        activityStatus: status,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
        details,
      };
      this.data.staffLoginHistory = [entry, ...(this.data.staffLoginHistory || [])].slice(0, 500);
      await this.persist();
      return entry;
    };

    if (!record) {
      await recordAttempt('Failed', 'No registered staff account matched the provided identifier.');
      return { success: false, error: 'Invalid Staff ID, Username, Mobile, or Password.' };
    }

    const eligibility = canStaffUseWebsiteLogin(record);
    if (!eligibility.allowed) {
      await recordAttempt('Blocked', eligibility.reason || 'Website Staff Login not permitted.', record);
      return { success: false, error: eligibility.reason || 'Website Staff Login access is not authorized.' };
    }

    if (!record.passwordHash || !verifyEmployeePasswordScrypt(password, record.passwordHash)) {
      await recordAttempt('Failed', 'Incorrect password provided.', record);
      return { success: false, error: 'Invalid Staff ID, Username, Mobile, or Password.' };
    }

    if (
      selectedWorkLocation !== record.workLocation &&
      selectedWorkLocation !== 'Website / Online Work'
    ) {
      await recordAttempt(
        'Blocked',
        `Selected work location "${selectedWorkLocation}" does not match assigned work location "${record.workLocation}".`,
        record
      );
      return {
        success: false,
        error: `Please select your assigned work location (${record.workLocation}) to sign in.`,
      };
    }

    const historyEntry = await recordAttempt(
      'Active',
      `Staff signed in successfully from work location: ${selectedWorkLocation}`,
      record
    );

    record.lastLoginAt = now;
    const token = `stf_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    const sessionRecord: AuthSessionRecord = {
      token,
      userId: record.id,
      name: record.fullName,
      username: record.loginUsername || record.employeeCode,
      email: record.email || '',
      phone: record.mobile,
      role: 'staff',
      staffRecordId: record.id,
      employeeCode: record.employeeCode,
      department: record.department,
      designation: record.designation,
      workLocation: record.workLocation,
      selectedWorkLocation,
      staffSelfPermissions: [...(record.selfPermissions || [])],
      staffLoginHistoryId: historyEntry.id,
      createdAt: now,
      lastActivityAt: now,
      expiresAt,
    };

    this.data.sessions[token] = sessionRecord;
    await this.persist();

    const user: UserSession = {
      id: record.id,
      name: record.fullName,
      username: record.loginUsername || record.employeeCode,
      email: record.email || '',
      phone: record.mobile,
      role: 'staff',
      staffRecordId: record.id,
      employeeCode: record.employeeCode,
      department: record.department,
      designation: record.designation,
      workLocation: record.workLocation,
      selectedWorkLocation,
      staffSelfPermissions: [...(record.selfPermissions || [])],
      staffLoginHistoryId: historyEntry.id,
      sessionExpiresAt: expiresAt,
    };

    return { success: true, user, token };
  }

  public validateLiveStaffSession(session: AuthSessionRecord): { valid: boolean; staff?: StaffMember; reason?: string } {
    this.ensureAdministrationHydrated();
    if (session.role !== 'staff' || !session.staffRecordId) {
      return { valid: false, reason: 'Not a valid staff session.' };
    }
    const record = (this.data.staffMembers || []).find((s) => s.id === session.staffRecordId);
    if (!record) {
      return { valid: false, reason: 'Staff record no longer exists.' };
    }
    const eligibility = canStaffUseWebsiteLogin(record);
    if (!eligibility.allowed) {
      return { valid: false, reason: eligibility.reason };
    }
    return { valid: true, staff: this.toPublicStaffMember(record) };
  }

  public async recordStaffLogoutByToken(token: string): Promise<void> {
    this.ensureAdministrationHydrated();
    const sess = this.data.sessions?.[token];
    if (sess && sess.role === 'staff' && sess.staffLoginHistoryId) {
      const hist = (this.data.staffLoginHistory || []).find((h) => h.id === sess.staffLoginHistoryId);
      if (hist && hist.activityStatus === 'Active') {
        hist.logoutAt = new Date().toISOString();
        hist.activityStatus = 'Logged Out';
        await this.persist();
      }
    }
  }

  public getStaffLoginHistory(filters?: { staffId?: string; status?: string }): StaffLoginHistoryRecord[] {
    this.ensureAdministrationHydrated();
    return (this.data.staffLoginHistory || []).filter((h) => {
      if (filters?.staffId && h.staffId !== filters.staffId) return false;
      if (filters?.status && filters.status !== 'ALL' && h.activityStatus !== filters.status) return false;
      return true;
    });
  }

  // --- Daily & Monthly Attendance Register ---

  private getPreviousMonthKey(salaryMonth: string): string | null {
    const m = String(salaryMonth || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return null;
    let y = Number(m[1]);
    let mo = Number(m[2]) - 1;
    if (mo <= 0) {
      mo = 12;
      y -= 1;
    }
    return `${y}-${String(mo).padStart(2, '0')}`;
  }

  private getPreviousMonthOtCarryForward(staffId: string, salaryMonth: string): number {
    const settings = this.getAdministrationSettings();
    if (!settings.otCarryForwardEnabled) return 0;
    const prevMonth = this.getPreviousMonthKey(salaryMonth);
    if (!prevMonth) return 0;
    const prevRec = (this.data.monthlySalaries || []).find(
      (s) => s.staffId === staffId && s.salaryMonth === prevMonth
    );
    return round2(Math.max(0, Number(prevRec?.remainingOtHours || 0)));
  }

  private refreshDraftSalaryIfPresent(staffId: string, salaryMonth: string, actorName: string): void {
    const list = this.data.monthlySalaries || [];
    const idx = list.findIndex((m) => m.staffId === staffId && m.salaryMonth === salaryMonth);
    if (idx === -1) return;
    const prev = list[idx];
    // Never silently mutate Approved or Locked finalized payroll
    if (prev.payrollStatus !== 'Draft') return;
    const staff = this.getStaffMemberById(staffId);
    if (!staff) return;
    const [y, m] = salaryMonth.split('-').map(Number);
    if (!y || !m) return;
    const settings = this.getAdministrationSettings();
    const carryFwd = this.getPreviousMonthOtCarryForward(staffId, salaryMonth);
    const attendance = computeMonthlyAttendanceWithOtOd(
      staff,
      this.data.dailyAttendance || [],
      this.data.holidays || [],
      y,
      m,
      settings,
      carryFwd
    );
    const calc = calculatePayrollWithOtOd(
      staff,
      attendance,
      {
        allowances: prev.allowances,
        incentives: prev.incentives,
        bonus: prev.bonus,
        otherEarnings: prev.otherEarnings,
        advanceSalaryDeduction: prev.advanceSalaryDeduction,
        otherDeductions: prev.otherDeductions,
        amountPaid: prev.amountPaid,
        previousCarryForwardOtHours: carryFwd,
      },
      settings
    );
    list[idx] = {
      ...prev,
      daysInMonth: attendance.daysInMonth,
      presentDays: attendance.presentDays,
      absentDays: attendance.absentDays,
      halfDays: attendance.halfDays,
      paidLeaves: attendance.paidLeaves,
      unpaidLeaves: attendance.unpaidLeaves,
      weeklyOffs: attendance.weeklyOffs,
      holidays: attendance.holidays,
      totalPayableDays: attendance.totalPayableDays,
      ...calc,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.data.monthlySalaries = list;
  }

  public getDailyAttendance(filters?: {
    date?: string;
    month?: string;
    fromDate?: string;
    toDate?: string;
    staffId?: string;
    department?: string;
  }): DailyAttendanceRecord[] {
    this.ensureAdministrationHydrated();
    const settings = this.getAdministrationSettings();
    const holidays = this.data.holidays || [];
    const staffMap = new Map<string, StaffMember>();
    for (const s of this.data.staffMembers || []) {
      staffMap.set(s.id, this.toPublicStaffMember(s));
    }
    return (this.data.dailyAttendance || [])
      .filter((a) => {
        if (filters?.date && a.date !== filters.date) return false;
        if (filters?.month && !a.date.startsWith(filters.month)) return false;
        if (filters?.fromDate && a.date < filters.fromDate) return false;
        if (filters?.toDate && a.date > filters.toDate) return false;
        if (filters?.staffId && a.staffId !== filters.staffId) return false;
        if (filters?.department && filters.department !== 'ALL' && a.department !== filters.department) return false;
        return true;
      })
      .map((rec) => {
        const staff = staffMap.get(rec.staffId);
        if (!staff) return rec;
        return evaluateDailyAttendanceRecord(rec, staff, holidays, settings);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.employeeCode.localeCompare(b.employeeCode));
  }

  public async saveDailyAttendanceBatch(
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
    }>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DailyAttendanceRecord[]> {
    this.ensureAdministrationHydrated();
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error('At least one attendance entry is required.');
    }
    const now = new Date().toISOString();
    const settings = this.getAdministrationSettings();
    const holidays = this.data.holidays || [];
    const list = this.data.dailyAttendance || [];
    const saved: DailyAttendanceRecord[] = [];
    const touchedMonths = new Set<string>();

    for (const item of entries) {
      const staffRec = (this.data.staffMembers || []).find((s) => s.id === item.staffId);
      if (!staffRec) continue;
      const staff = this.toPublicStaffMember(staffRec);
      const dateStr = String(item.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        throw new Error(`Invalid attendance date: ${item.date}`);
      }

      const existingIdx = list.findIndex((a) => a.staffId === staff.id && a.date === dateStr);

      if (existingIdx >= 0) {
        const prev = list[existingIdx];
        const prevIn = prev.editedInTime || prev.checkInTime || prev.registerInTime;
        const prevOut = prev.editedOutTime || prev.checkOutTime || prev.registerOutTime;
        const timeChanged =
          (item.checkInTime || undefined) !== (prevIn || undefined) ||
          (item.checkOutTime || undefined) !== (prevOut || undefined);

        const nextBase: DailyAttendanceRecord = {
          ...prev,
          employeeCode: staff.employeeCode,
          employeeName: staff.fullName,
          department: staff.department,
          designation: staff.designation,
          status: item.status,
          // Preserve original register time immutably
          registerInTime: prev.registerInTime || prev.checkInTime || item.checkInTime || undefined,
          registerOutTime: prev.registerOutTime || prev.checkOutTime || item.checkOutTime || undefined,
          editedInTime: timeChanged ? item.checkInTime || undefined : prev.editedInTime,
          editedOutTime: timeChanged ? item.checkOutTime || undefined : prev.editedOutTime,
          checkInTime: item.checkInTime || undefined,
          checkOutTime: item.checkOutTime || undefined,
          workLocation: item.workLocation || prev.workLocation || staff.workLocation,
          remarks: item.remarks !== undefined ? String(item.remarks).trim() : prev.remarks,
          otConsentConfirmed: item.otConsentConfirmed ?? prev.otConsentConfirmed,
          otApprovalStatus: timeChanged ? 'Pending' : prev.otApprovalStatus,
          odStatus: timeChanged ? 'Pending' : prev.odStatus,
          updatedAt: now,
          updatedBy: actorName,
          editedBy: timeChanged ? actorName : prev.editedBy,
          editedAt: timeChanged ? now : prev.editedAt,
          editReason: timeChanged ? String(item.editReason || item.remarks || 'Register time updated').trim() : prev.editReason,
        };

        const evaluated = evaluateDailyAttendanceRecord(nextBase, staff, holidays, settings);
        if (timeChanged) {
          const auditEntry: AttendanceEditAuditEntry = {
            editedAt: now,
            editedBy: actorName,
            editedByRole: actorRole,
            reason: nextBase.editReason || 'Register time updated',
            previousInTime: prevIn,
            previousOutTime: prevOut,
            newInTime: evaluated.checkInTime,
            newOutTime: evaluated.checkOutTime,
            recalculatedActualHours: evaluated.actualWorkingHours || 0,
            recalculatedOtHours: evaluated.calculatedOtHours || 0,
            recalculatedOdCredit: evaluated.odCredit || 0,
          };
          evaluated.editHistory = [auditEntry, ...(prev.editHistory || [])];
        }

        list[existingIdx] = evaluated;
        saved.push(evaluated);
        touchedMonths.add(`${staff.id}::${dateStr.slice(0, 7)}`);

        if (prev.status !== evaluated.status || timeChanged) {
          await this.addAuditLog(
            actorName,
            actorRole,
            'ATTENDANCE_CORRECTED',
            'DailyAttendance',
            evaluated.id,
            `${staff.employeeCode} (${dateStr}): ${prev.status} → ${evaluated.status} | Actual: ${evaluated.actualWorkingHours}h | Calc OT: ${evaluated.calculatedOtHours}h | OD: ${evaluated.odCredit || 0}`
          );
        }
      } else {
        const createdBase: DailyAttendanceRecord = {
          id: `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          staffId: staff.id,
          employeeCode: staff.employeeCode,
          employeeName: staff.fullName,
          department: staff.department,
          designation: staff.designation,
          date: dateStr,
          checkInTime: item.checkInTime || undefined,
          checkOutTime: item.checkOutTime || undefined,
          registerInTime: item.checkInTime || undefined,
          registerOutTime: item.checkOutTime || undefined,
          totalWorkingHours: 0,
          status: item.status,
          workLocation: item.workLocation || staff.workLocation,
          remarks: item.remarks ? String(item.remarks).trim() : undefined,
          otConsentConfirmed: Boolean(item.otConsentConfirmed),
          enteredBy: actorName,
          enteredByRole: actorRole,
          entryTimestamp: now,
          editHistory: [],
        };
        const evaluated = evaluateDailyAttendanceRecord(createdBase, staff, holidays, settings);
        list.push(evaluated);
        saved.push(evaluated);
        touchedMonths.add(`${staff.id}::${dateStr.slice(0, 7)}`);
      }
    }

    this.data.dailyAttendance = list;
    for (const pair of touchedMonths) {
      const [sId, ym] = pair.split('::');
      this.refreshDraftSalaryIfPresent(sId, ym, actorName);
    }
    await this.addAuditLog(
      actorName,
      actorRole,
      'ATTENDANCE_SAVED',
      'DailyAttendance',
      entries[0]?.date || 'batch',
      `Saved ${saved.length} daily attendance record(s) with automatic OT/OD evaluation.`
    );
    await this.persist();
    return saved;
  }

  public async editAttendanceTimeWithAudit(
    attendanceId: string,
    payload: {
      editedInTime?: string;
      editedOutTime?: string;
      editReason: string;
      status?: AttendanceStatus;
      remarks?: string;
      otConsentConfirmed?: boolean;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DailyAttendanceRecord> {
    this.ensureAdministrationHydrated();
    const reason = String(payload.editReason || '').trim();
    if (!reason) {
      throw new Error('Edit Reason is mandatory when modifying attendance register times.');
    }
    const list = this.data.dailyAttendance || [];
    const idx = list.findIndex((a) => a.id === attendanceId);
    if (idx === -1) throw new Error('Attendance record not found.');

    const prev = list[idx];
    const staffRec = (this.data.staffMembers || []).find((s) => s.id === prev.staffId);
    if (!staffRec) throw new Error('Associated staff record not found.');
    const staff = this.toPublicStaffMember(staffRec);
    const settings = this.getAdministrationSettings();
    const holidays = this.data.holidays || [];

    const prevIn = prev.editedInTime || prev.checkInTime || prev.registerInTime;
    const prevOut = prev.editedOutTime || prev.checkOutTime || prev.registerOutTime;
    const newIn = payload.editedInTime !== undefined ? String(payload.editedInTime).trim() || undefined : prevIn;
    const newOut = payload.editedOutTime !== undefined ? String(payload.editedOutTime).trim() || undefined : prevOut;
    const now = new Date().toISOString();

    const updatedBase: DailyAttendanceRecord = {
      ...prev,
      status: payload.status || prev.status,
      // Immutable preservation of original register punches
      registerInTime: prev.registerInTime || prev.checkInTime,
      registerOutTime: prev.registerOutTime || prev.checkOutTime,
      editedInTime: newIn,
      editedOutTime: newOut,
      checkInTime: newIn,
      checkOutTime: newOut,
      remarks: payload.remarks !== undefined ? String(payload.remarks).trim() : prev.remarks,
      otConsentConfirmed: payload.otConsentConfirmed ?? prev.otConsentConfirmed,
      // Reset OT/OD approval to Pending when time is edited so unapproved extra time never slips into payroll
      otApprovalStatus: 'Pending',
      approvedOtHours: 0,
      odStatus: 'Pending',
      editedBy: actorName,
      editedAt: now,
      editReason: reason,
      updatedAt: now,
      updatedBy: actorName,
    };

    const evaluated = evaluateDailyAttendanceRecord(updatedBase, staff, holidays, settings);
    const auditEntry: AttendanceEditAuditEntry = {
      editedAt: now,
      editedBy: actorName,
      editedByRole: actorRole,
      reason,
      previousInTime: prevIn,
      previousOutTime: prevOut,
      newInTime: evaluated.checkInTime,
      newOutTime: evaluated.checkOutTime,
      recalculatedActualHours: evaluated.actualWorkingHours || 0,
      recalculatedOtHours: evaluated.calculatedOtHours || 0,
      recalculatedOdCredit: evaluated.odCredit || 0,
    };
    evaluated.editHistory = [auditEntry, ...(prev.editHistory || [])];

    list[idx] = evaluated;
    this.data.dailyAttendance = list;
    this.refreshDraftSalaryIfPresent(staff.id, evaluated.date.slice(0, 7), actorName);

    await this.addAuditLog(
      actorName,
      actorRole,
      'ATTENDANCE_TIME_EDITED',
      'DailyAttendance',
      evaluated.id,
      `${staff.employeeCode} (${evaluated.date}) edited time ${prevIn || '--'}–${prevOut || '--'} → ${evaluated.checkInTime || '--'}–${evaluated.checkOutTime || '--'} (Register preserved: ${evaluated.registerInTime || '--'}–${evaluated.registerOutTime || '--'}). Reason: ${reason}`
    );
    await this.persist();
    return evaluated;
  }

  public async reviewAttendanceOtOd(
    attendanceId: string,
    payload: {
      target: 'ot' | 'od';
      decision: 'Approved' | 'Rejected';
      approvedOtHours?: number;
      odCredit?: number;
      remarks?: string;
      otConsentConfirmed?: boolean;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<DailyAttendanceRecord> {
    this.ensureAdministrationHydrated();
    const list = this.data.dailyAttendance || [];
    const idx = list.findIndex((a) => a.id === attendanceId);
    if (idx === -1) throw new Error('Attendance record not found.');

    const prev = list[idx];
    const staffRec = (this.data.staffMembers || []).find((s) => s.id === prev.staffId);
    if (!staffRec) throw new Error('Associated staff record not found.');
    const staff = this.toPublicStaffMember(staffRec);
    const settings = this.getAdministrationSettings();
    const holidays = this.data.holidays || [];
    const evaluatedBefore = evaluateDailyAttendanceRecord(prev, staff, holidays, settings);
    const now = new Date().toISOString();

    const nextBase: DailyAttendanceRecord = { ...evaluatedBefore, updatedAt: now, updatedBy: actorName };

    if (payload.target === 'ot') {
      if ((evaluatedBefore.calculatedOtHours || 0) <= 0 && payload.decision === 'Approved') {
        throw new Error('No eligible Overtime (OT) hours calculated for this attendance record.');
      }
      nextBase.otApprovalStatus = payload.decision;
      if (payload.otConsentConfirmed !== undefined) {
        nextBase.otConsentConfirmed = Boolean(payload.otConsentConfirmed);
      }
      if (payload.decision === 'Approved') {
        const requested =
          payload.approvedOtHours !== undefined
            ? Number(payload.approvedOtHours)
            : Number(evaluatedBefore.calculatedOtHours || 0);
        nextBase.approvedOtHours = round2(
          Math.min(Number(evaluatedBefore.calculatedOtHours || 0), Math.max(0, requested))
        );
        nextBase.otApprovedBy = actorName;
        nextBase.otApprovedAt = now;
        nextBase.otRejectionReason = undefined;
      } else {
        nextBase.approvedOtHours = 0;
        nextBase.otApprovedBy = actorName;
        nextBase.otApprovedAt = now;
        nextBase.otRejectionReason = String(payload.remarks || 'Rejected by reviewer').trim();
      }
    } else {
      if (!evaluatedBefore.odEligible && payload.decision === 'Approved') {
        throw new Error('This attendance date is not an eligible Weekly Off or Declared Holiday for Over Day (OD).');
      }
      nextBase.odStatus = payload.decision;
      if (payload.decision === 'Approved') {
        nextBase.odCredit =
          payload.odCredit !== undefined
            ? round2(Math.min(1, Math.max(0, Number(payload.odCredit))))
            : evaluatedBefore.odCredit || 1;
        nextBase.odApprovedBy = actorName;
        nextBase.odApprovedAt = now;
        nextBase.odRejectionReason = undefined;
      } else {
        nextBase.odCredit = 0;
        nextBase.odApprovedBy = actorName;
        nextBase.odApprovedAt = now;
        nextBase.odRejectionReason = String(payload.remarks || 'Rejected by reviewer').trim();
      }
    }

    if (payload.remarks && payload.decision === 'Approved') {
      nextBase.remarks = [prev.remarks, String(payload.remarks).trim()].filter(Boolean).join(' | ');
    }

    const finalRec = evaluateDailyAttendanceRecord(nextBase, staff, holidays, settings);
    list[idx] = finalRec;
    this.data.dailyAttendance = list;
    this.refreshDraftSalaryIfPresent(staff.id, finalRec.date.slice(0, 7), actorName);

    await this.addAuditLog(
      actorName,
      actorRole,
      `${payload.target.toUpperCase()}_${payload.decision.toUpperCase()}`,
      'DailyAttendance',
      finalRec.id,
      `${staff.employeeCode} (${finalRec.date}): ${payload.target.toUpperCase()} ${payload.decision} (${
        payload.target === 'ot' ? `${finalRec.approvedOtHours}h` : `${finalRec.odCredit} OD`
      })`
    );
    await this.persist();
    return finalRec;
  }

  public async markStaffSelfAttendance(
    staffId: string,
    action: 'check_in' | 'check_out',
    workLocation?: StaffWorkLocation,
    remarks?: string
  ): Promise<DailyAttendanceRecord> {
    this.ensureAdministrationHydrated();
    const settings = this.getAdministrationSettings();
    const staffRec = (this.data.staffMembers || []).find((s) => s.id === staffId);
    if (!staffRec) throw new Error('Staff profile not found.');
    const staff = this.toPublicStaffMember(staffRec);
    if (!settings.allowStaffSelfAttendanceGlobally && !staff.selfPermissions.includes('self_attendance_checkin')) {
      throw new Error('Self attendance check-in/check-out is disabled for your account.');
    }

    const nowDate = new Date();
    const todayIso = nowDate.toISOString().slice(0, 10);
    const timeHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
    const list = this.data.dailyAttendance || [];
    const existingIdx = list.findIndex((a) => a.staffId === staffId && a.date === todayIso);
    const holidays = this.data.holidays || [];

    if (action === 'check_in') {
      if (existingIdx >= 0 && list[existingIdx].checkInTime) {
        throw new Error(`You have already checked in today at ${list[existingIdx].checkInTime}.`);
      }
      const statusForLocation: AttendanceStatus =
        workLocation === 'Customer Site / Project Site'
          ? 'Work From Site'
          : workLocation === 'Manufacturing Unit (Mfg Unit)'
          ? 'Work From Manufacturing Unit'
          : workLocation === 'Market'
          ? 'Work From Market'
          : 'Present';
      const createdBase: DailyAttendanceRecord = {
        id: existingIdx >= 0 ? list[existingIdx].id : `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        date: todayIso,
        checkInTime: timeHHMM,
        registerInTime: timeHHMM,
        checkOutTime: existingIdx >= 0 ? list[existingIdx].checkOutTime : undefined,
        registerOutTime: existingIdx >= 0 ? list[existingIdx].registerOutTime : undefined,
        totalWorkingHours: 0,
        status: statusForLocation,
        workLocation: workLocation || staff.workLocation,
        remarks: remarks ? String(remarks).trim() : undefined,
        enteredBy: staff.fullName,
        enteredByRole: 'staff',
        entryTimestamp: nowDate.toISOString(),
        isSelfMarked: true,
        editHistory: [],
      };
      const evaluated = evaluateDailyAttendanceRecord(createdBase, staff, holidays, settings);
      if (existingIdx >= 0) list[existingIdx] = evaluated;
      else list.push(evaluated);
      this.data.dailyAttendance = list;
      await this.persist();
      return evaluated;
    }

    // check_out
    if (existingIdx === -1 || !list[existingIdx].checkInTime) {
      throw new Error('Please check in first before marking check-out.');
    }
    const prev = list[existingIdx];
    const updatedBase: DailyAttendanceRecord = {
      ...prev,
      checkOutTime: timeHHMM,
      registerOutTime: prev.registerOutTime || timeHHMM,
      remarks: remarks ? String(remarks).trim() : prev.remarks,
      updatedAt: nowDate.toISOString(),
      updatedBy: staff.fullName,
    };
    const evaluated = evaluateDailyAttendanceRecord(updatedBase, staff, holidays, settings);
    list[existingIdx] = evaluated;
    this.data.dailyAttendance = list;
    await this.persist();
    return evaluated;
  }

  public getMonthlyAttendanceRegister(
    year: number,
    month: number,
    filters?: { department?: string; workLocation?: string; staffId?: string; status?: string }
  ): MonthlyAttendanceSummaryRow[] {
    this.ensureAdministrationHydrated();
    const settings = this.getAdministrationSettings();
    const salaryMonth = `${year}-${String(month).padStart(2, '0')}`;
    const staffList = this.getStaffMembers({
      department: filters?.department,
      workLocation: filters?.workLocation,
      status: filters?.status,
    }).filter((s) => (!filters?.staffId ? true : s.id === filters.staffId));

    return staffList.map((staff) =>
      computeMonthlyAttendanceWithOtOd(
        staff,
        this.data.dailyAttendance || [],
        this.data.holidays || [],
        year,
        month,
        settings,
        this.getPreviousMonthOtCarryForward(staff.id, salaryMonth)
      )
    );
  }

  public getAdminOtOdDashboard(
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
  ) {
    this.ensureAdministrationHydrated();
    const settings = this.getAdministrationSettings();
    const holidays = this.data.holidays || [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const activeMonth = filters?.month || todayIso.slice(0, 7);
    const [yr, mo] = activeMonth.split('-').map(Number);

    const staffList = this.getStaffMembers({
      department: filters?.department,
    }).filter((s) => (!filters?.staffId || filters.staffId === 'ALL' ? true : s.id === filters.staffId));
    const staffById = new Map(staffList.map((s) => [s.id, s]));

    const salariesForMonth = this.getMonthlySalaries({ salaryMonth: activeMonth });
    const salaryByStaffId = new Map(salariesForMonth.map((s) => [s.staffId, s]));

    const rawRecords = this.getDailyAttendance({
      month: !filters?.fromDate && !filters?.toDate ? activeMonth : undefined,
      fromDate: filters?.fromDate,
      toDate: filters?.toDate,
      staffId: filters?.staffId && filters.staffId !== 'ALL' ? filters.staffId : undefined,
      department: filters?.department && filters.department !== 'ALL' ? filters.department : undefined,
    });

    const filteredRecords = rawRecords.filter((rec) => {
      if (kind === 'ot') {
        const hasOt = (rec.calculatedOtHours || 0) > 0 || (rec.approvedOtHours || 0) > 0 || rec.otApprovalStatus === 'Pending' || rec.otApprovalStatus === 'Approved' || rec.otApprovalStatus === 'Rejected';
        if (!hasOt) return false;
        if (filters?.approvalStatus && filters.approvalStatus !== 'ALL' && rec.otApprovalStatus !== filters.approvalStatus) return false;
      } else {
        const hasOd = Boolean(rec.odEligible) || (rec.odCredit || 0) > 0 || rec.odStatus === 'Pending' || rec.odStatus === 'Approved' || rec.odStatus === 'Rejected';
        if (!hasOd) return false;
        if (filters?.approvalStatus && filters.approvalStatus !== 'ALL' && rec.odStatus !== filters.approvalStatus) return false;
      }
      if (filters?.attendanceStatus && filters.attendanceStatus !== 'ALL' && rec.status !== filters.attendanceStatus) return false;
      if (filters?.paymentStatus && filters.paymentStatus !== 'ALL') {
        const sal = salaryByStaffId.get(rec.staffId);
        const paySt = sal?.paymentStatus || 'Pending';
        if (paySt !== filters.paymentStatus) return false;
      }
      return true;
    });

    // Employee-wise & department-wise aggregation
    const employeeSummaries = staffList
      .map((staff) => {
        const carryFwd = this.getPreviousMonthOtCarryForward(staff.id, activeMonth);
        const monthly = computeMonthlyAttendanceWithOtOd(
          staff,
          this.data.dailyAttendance || [],
          holidays,
          yr || new Date().getFullYear(),
          mo || new Date().getMonth() + 1,
          settings,
          carryFwd
        );
        const payrollPreview = calculatePayrollWithOtOd(staff, monthly, { previousCarryForwardOtHours: carryFwd }, settings);
        const sal = salaryByStaffId.get(staff.id);
        const policy = resolveShiftPolicyForStaff(staff, settings);
        const paymentStatus = sal?.paymentStatus || 'Pending';
        return {
          staffId: staff.id,
          employeeCode: staff.employeeCode,
          employeeName: staff.fullName,
          department: staff.department,
          designation: staff.designation,
          policyName: policy.name,
          calculatedOtHours: monthly.calculatedOtHours || 0,
          approvedOtHours: monthly.approvedOtHours || 0,
          pendingOtHours: monthly.pendingOtHours || 0,
          weeklyThresholdOtHours: monthly.weeklyThresholdOtHours || 0,
          otConversionHours: monthly.otConversionHours || policy.otConversionHours,
          otDayEquivalent: monthly.otDayEquivalent || 0,
          remainingOtHours: monthly.remainingOtHours || 0,
          otPayableAmount: sal ? sal.overtimeAmount : payrollPreview.overtimeAmount,
          approvedOdDays: monthly.approvedOdDays || 0,
          pendingOdDays: monthly.pendingOdDays || 0,
          weeklyOffOdDays: monthly.weeklyOffOdDays || 0,
          holidayOdDays: monthly.holidayOdDays || 0,
          odPayableAmount: sal ? (sal.odAmount || 0) : payrollPreview.odAmount,
          paymentStatus,
          payrollStatus: sal?.payrollStatus || 'Not Generated',
          complianceFlags: monthly.complianceFlags || [],
        };
      })
      .filter((row) => {
        if (filters?.paymentStatus && filters.paymentStatus !== 'ALL' && row.paymentStatus !== filters.paymentStatus) {
          return false;
        }
        return kind === 'ot'
          ? row.calculatedOtHours > 0 || row.approvedOtHours > 0 || row.pendingOtHours > 0
          : row.approvedOdDays > 0 || row.pendingOdDays > 0;
      });

    const deptMap = new Map<
      string,
      {
        department: string;
        employeesCount: number;
        approvedOtHours: number;
        pendingOtHours: number;
        otDayEquivalent: number;
        otPayableAmount: number;
        approvedOdDays: number;
        pendingOdDays: number;
        odPayableAmount: number;
      }
    >();

    for (const emp of employeeSummaries) {
      const cur = deptMap.get(emp.department) || {
        department: emp.department,
        employeesCount: 0,
        approvedOtHours: 0,
        pendingOtHours: 0,
        otDayEquivalent: 0,
        otPayableAmount: 0,
        approvedOdDays: 0,
        pendingOdDays: 0,
        odPayableAmount: 0,
      };
      cur.employeesCount += 1;
      cur.approvedOtHours = round2(cur.approvedOtHours + emp.approvedOtHours);
      cur.pendingOtHours = round2(cur.pendingOtHours + emp.pendingOtHours);
      cur.otDayEquivalent += emp.otDayEquivalent;
      cur.otPayableAmount = round2(cur.otPayableAmount + emp.otPayableAmount);
      cur.approvedOdDays = round2(cur.approvedOdDays + emp.approvedOdDays);
      cur.pendingOdDays = round2(cur.pendingOdDays + emp.pendingOdDays);
      cur.odPayableAmount = round2(cur.odPayableAmount + emp.odPayableAmount);
      deptMap.set(emp.department, cur);
    }

    // Holiday-wise OD breakdown
    const holidayMap = new Map<string, { date: string; label: string; dayType: string; totalOdDays: number; approvedOdDays: number; pendingOdDays: number }>();
    if (kind === 'od') {
      for (const rec of filteredRecords) {
        const hol = holidays.find((h) => h.date === rec.date);
        const label = hol ? hol.name : rec.odDayType === 'Weekly Off' ? 'Weekly Off Duty' : 'Non-Working Day Duty';
        const cur = holidayMap.get(rec.date) || {
          date: rec.date,
          label,
          dayType: rec.odDayType || 'Weekly Off',
          totalOdDays: 0,
          approvedOdDays: 0,
          pendingOdDays: 0,
        };
        const cr = Number(rec.odCredit || 0);
        cur.totalOdDays = round2(cur.totalOdDays + cr);
        if (rec.odStatus === 'Approved') cur.approvedOdDays = round2(cur.approvedOdDays + cr);
        if (rec.odStatus === 'Pending') cur.pendingOdDays = round2(cur.pendingOdDays + cr);
        holidayMap.set(rec.date, cur);
      }
    }

    const todayRecords = rawRecords.filter((r) => r.date === todayIso);
    const todayOtHours = round2(todayRecords.reduce((s, r) => s + Number(r.calculatedOtHours || 0), 0));
    const todayOdDays = round2(todayRecords.reduce((s, r) => s + Number(r.odCredit || 0), 0));

    const kpis = {
      month: activeMonth,
      todayOtHours,
      todayOdDays,
      totalCalculatedOtHours: round2(employeeSummaries.reduce((s, e) => s + e.calculatedOtHours, 0)),
      totalApprovedOtHours: round2(employeeSummaries.reduce((s, e) => s + e.approvedOtHours, 0)),
      totalPendingOtHours: round2(employeeSummaries.reduce((s, e) => s + e.pendingOtHours, 0)),
      rejectedOtCount: filteredRecords.filter((r) => r.otApprovalStatus === 'Rejected').length,
      totalOtDayEquivalent: employeeSummaries.reduce((s, e) => s + e.otDayEquivalent, 0),
      totalOtPayable: round2(employeeSummaries.reduce((s, e) => s + e.otPayableAmount, 0)),
      totalApprovedOdDays: round2(employeeSummaries.reduce((s, e) => s + e.approvedOdDays, 0)),
      totalPendingOdDays: round2(employeeSummaries.reduce((s, e) => s + e.pendingOdDays, 0)),
      weeklyOffOdDays: round2(employeeSummaries.reduce((s, e) => s + e.weeklyOffOdDays, 0)),
      holidayOdDays: round2(employeeSummaries.reduce((s, e) => s + e.holidayOdDays, 0)),
      totalOdPayable: round2(employeeSummaries.reduce((s, e) => s + e.odPayableAmount, 0)),
      pendingApprovalsCount: filteredRecords.filter((r) => (kind === 'ot' ? r.otApprovalStatus === 'Pending' : r.odStatus === 'Pending')).length,
      complianceAlertsCount: employeeSummaries.reduce((s, e) => s + e.complianceFlags.length, 0),
      paidCount: employeeSummaries.filter((e) => e.paymentStatus === 'Fully Paid').length,
      pendingPaymentCount: employeeSummaries.filter((e) => e.paymentStatus !== 'Fully Paid').length,
    };

    return {
      kind,
      month: activeMonth,
      kpis,
      records: filteredRecords.map((r) => ({
        ...r,
        paymentStatus: salaryByStaffId.get(r.staffId)?.paymentStatus || 'Pending',
        policyName: staffById.get(r.staffId) ? resolveShiftPolicyForStaff(staffById.get(r.staffId)!, settings).name : '',
      })),
      employeeSummaries,
      departmentSummaries: Array.from(deptMap.values()),
      holidaySummaries: Array.from(holidayMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  public getStaffSelfOtOdSummary(staffId: string, month?: string): StaffOtOdSelfSummary | null {
    this.ensureAdministrationHydrated();
    const staff = this.getStaffMemberById(staffId);
    if (!staff) return null;
    const now = new Date();
    const activeMonth = month && /^\d{4}-\d{2}$/.test(month)
      ? month
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [yr, mo] = activeMonth.split('-').map(Number);
    const settings = this.getAdministrationSettings();
    const policy = resolveShiftPolicyForStaff(staff, settings);
    const carryFwd = this.getPreviousMonthOtCarryForward(staff.id, activeMonth);

    const monthly = computeMonthlyAttendanceWithOtOd(
      staff,
      this.data.dailyAttendance || [],
      this.data.holidays || [],
      yr,
      mo,
      settings,
      carryFwd
    );
    const payrollPreview = calculatePayrollWithOtOd(
      staff,
      monthly,
      { previousCarryForwardOtHours: carryFwd },
      settings
    );
    const sal = this.getMonthlySalaries({ staffId, salaryMonth: activeMonth })[0];
    const records = this.getDailyAttendance({ staffId, month: activeMonth });

    const otEarnings = sal ? sal.overtimeAmount : payrollPreview.overtimeAmount;
    const odEarnings = sal ? (sal.odAmount || 0) : payrollPreview.odAmount;

    return {
      month: activeMonth,
      presentDays: monthly.presentDays,
      totalPayableDays: monthly.totalPayableDays,
      totalWorkingHours: monthly.totalHoursWorked,
      totalApprovedOtHours: monthly.approvedOtHours || 0,
      pendingOtHours: monthly.pendingOtHours || 0,
      otConversionHours: monthly.otConversionHours || policy.otConversionHours,
      otDayEquivalent: monthly.otDayEquivalent || 0,
      remainingOtHours: monthly.remainingOtHours || 0,
      otCarryForwardFromPrevious: carryFwd,
      totalApprovedOdDays: monthly.approvedOdDays || 0,
      pendingOdDays: monthly.pendingOdDays || 0,
      pendingOtRequestsCount: records.filter((r) => r.otApprovalStatus === 'Pending').length,
      pendingOdRequestsCount: records.filter((r) => r.odStatus === 'Pending').length,
      otEarnings: round2(otEarnings),
      odEarnings: round2(odEarnings),
      totalExtraEarnings: round2(otEarnings + odEarnings),
      paymentStatus: sal ? sal.paymentStatus : 'Not Generated',
      policySummary: {
        shiftLabel: `${policy.shiftStartTime}–${policy.shiftEndTime}`,
        breakDurationMinutes: policy.breakDurationMinutes,
        normalWorkingHours: policy.normalWorkingHours,
        otMultiplier: policy.otMultiplier,
        otConversionHours: policy.otConversionHours,
        otDayEquivalentPolicy: policy.otDayEquivalentPolicy,
      },
      records,
    };
  }

  public async submitStaffSelfOtOdRequest(
    staffId: string,
    payload: {
      date: string;
      requestType: 'ot' | 'od';
      checkInTime?: string;
      checkOutTime?: string;
      reason: string;
      otConsentConfirmed?: boolean;
    }
  ): Promise<DailyAttendanceRecord> {
    this.ensureAdministrationHydrated();
    const staffRec = (this.data.staffMembers || []).find((s) => s.id === staffId);
    if (!staffRec) throw new Error('Staff profile not found.');
    const staff = this.toPublicStaffMember(staffRec);
    const dateStr = String(payload.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new Error('Valid date (YYYY-MM-DD) is required.');
    const reason = String(payload.reason || '').trim();
    if (!reason) throw new Error('A clear reason is required for your OT/OD request.');
    if (payload.requestType === 'ot' && !payload.otConsentConfirmed) {
      throw new Error('Please confirm voluntary Overtime (OT) consent before submitting.');
    }

    const settings = this.getAdministrationSettings();
    const holidays = this.data.holidays || [];
    const list = this.data.dailyAttendance || [];
    const existingIdx = list.findIndex((a) => a.staffId === staff.id && a.date === dateStr);
    const now = new Date().toISOString();

    const base: DailyAttendanceRecord =
      existingIdx >= 0
        ? {
            ...list[existingIdx],
            checkInTime: payload.checkInTime || list[existingIdx].checkInTime,
            checkOutTime: payload.checkOutTime || list[existingIdx].checkOutTime,
            registerInTime: list[existingIdx].registerInTime || list[existingIdx].checkInTime || payload.checkInTime,
            registerOutTime: list[existingIdx].registerOutTime || list[existingIdx].checkOutTime || payload.checkOutTime,
            status: list[existingIdx].status === 'Absent' ? 'Present' : list[existingIdx].status,
            updatedAt: now,
            updatedBy: staff.fullName,
          }
        : {
            id: `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            staffId: staff.id,
            employeeCode: staff.employeeCode,
            employeeName: staff.fullName,
            department: staff.department,
            designation: staff.designation,
            date: dateStr,
            checkInTime: payload.checkInTime || '09:00',
            checkOutTime: payload.checkOutTime || '18:00',
            registerInTime: payload.checkInTime || '09:00',
            registerOutTime: payload.checkOutTime || '18:00',
            totalWorkingHours: 0,
            status: 'Present',
            workLocation: staff.workLocation,
            enteredBy: staff.fullName,
            enteredByRole: 'staff',
            entryTimestamp: now,
            isSelfMarked: true,
            editHistory: [],
          };

    if (payload.requestType === 'ot') {
      base.otApprovalStatus = 'Pending';
      base.otRequestReason = reason;
      base.otConsentConfirmed = Boolean(payload.otConsentConfirmed);
      base.otRequestedAt = now;
      base.otRequestedBy = staff.fullName;
    } else {
      base.odStatus = 'Pending';
      base.odReason = reason;
      base.odRequestedAt = now;
      base.odRequestedBy = staff.fullName;
    }

    const evaluated = evaluateDailyAttendanceRecord(base, staff, holidays, settings);
    if (payload.requestType === 'ot' && (evaluated.calculatedOtHours || 0) <= 0) {
      throw new Error(
        `No eligible OT hours detected for ${dateStr} (${evaluated.checkInTime || '--'}–${evaluated.checkOutTime || '--'}). Ensure actual working time after break exceeds normal shift hours.`
      );
    }
    if (payload.requestType === 'od' && !evaluated.odEligible) {
      throw new Error(
        `${dateStr} is a regular working day. Over Day (OD) applies only on Weekly Off days or Declared Holidays.`
      );
    }

    if (existingIdx >= 0) list[existingIdx] = evaluated;
    else list.push(evaluated);
    this.data.dailyAttendance = list;

    await this.addAuditLog(
      staff.fullName,
      'staff',
      `${payload.requestType.toUpperCase()}_REQUEST_SUBMITTED`,
      'DailyAttendance',
      evaluated.id,
      `${staff.employeeCode} submitted ${payload.requestType.toUpperCase()} request for ${dateStr}: ${reason}`
    );
    await this.persist();
    return evaluated;
  }

  // --- Leave & Holiday Management ---

  public getHolidays(year?: number): HolidayRecord[] {
    this.ensureAdministrationHydrated();
    return (this.data.holidays || [])
      .filter((h) => (!year ? true : h.date.startsWith(`${year}-`)))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  public async saveHoliday(
    input: { id?: string; date: string; name: string; type?: HolidayRecord['type']; isPaid?: boolean; remarks?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<HolidayRecord> {
    this.ensureAdministrationHydrated();
    const dateStr = String(input.date || '').slice(0, 10);
    const name = String(input.name || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new Error('Valid holiday date (YYYY-MM-DD) is required.');
    if (!name) throw new Error('Holiday name is required.');

    const list = this.data.holidays || [];
    const existingIdx = input.id
      ? list.findIndex((h) => h.id === input.id)
      : list.findIndex((h) => h.date === dateStr);

    const record: HolidayRecord = {
      id: existingIdx >= 0 ? list[existingIdx].id : `hol-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      date: dateStr,
      name,
      type: input.type || 'Festival',
      isPaid: input.isPaid !== false,
      remarks: input.remarks ? String(input.remarks).trim() : undefined,
      createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : new Date().toISOString(),
      createdBy: actorName,
    };

    if (existingIdx >= 0) list[existingIdx] = record;
    else list.push(record);
    this.data.holidays = list;

    await this.addAuditLog(actorName, actorRole, 'HOLIDAY_SAVED', 'Holiday', record.id, `${record.date} — ${record.name}`);
    await this.persist();
    return record;
  }

  public async deleteHoliday(id: string, actorName = 'Super Admin', actorRole = 'super_admin'): Promise<void> {
    this.ensureAdministrationHydrated();
    this.data.holidays = (this.data.holidays || []).filter((h) => h.id !== id);
    await this.addAuditLog(actorName, actorRole, 'HOLIDAY_DELETED', 'Holiday', id, 'Deleted holiday entry');
    await this.persist();
  }

  public getLeaveRequests(filters?: { staffId?: string; status?: string }): LeaveRequestRecord[] {
    this.ensureAdministrationHydrated();
    return (this.data.leaveRequests || [])
      .filter((l) => {
        if (filters?.staffId && l.staffId !== filters.staffId) return false;
        if (filters?.status && filters.status !== 'ALL' && l.status !== filters.status) return false;
        return true;
      })
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }

  public async createLeaveRequest(
    input: { staffId: string; leaveType: LeaveType; fromDate: string; toDate: string; reason: string; autoApprove?: boolean },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<LeaveRequestRecord> {
    this.ensureAdministrationHydrated();
    const staff = (this.data.staffMembers || []).find((s) => s.id === input.staffId);
    if (!staff) throw new Error('Staff member not found.');
    const dates = listDatesInRange(input.fromDate, input.toDate);
    if (dates.length === 0) throw new Error('Valid From Date and To Date range is required.');
    const reason = String(input.reason || '').trim();
    if (!reason) throw new Error('Leave reason is required.');

    const now = new Date().toISOString();
    const record: LeaveRequestRecord = {
      id: `lv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      staffId: staff.id,
      employeeCode: staff.employeeCode,
      employeeName: staff.fullName,
      department: staff.department,
      designation: staff.designation,
      leaveType: input.leaveType,
      fromDate: input.fromDate,
      toDate: input.toDate,
      totalDays: dates.length,
      reason,
      status: 'Pending',
      requestedBy: actorName,
      requestedAt: now,
    };

    this.data.leaveRequests = [record, ...(this.data.leaveRequests || [])];
    await this.addAuditLog(
      actorName,
      actorRole,
      'LEAVE_REQUEST_CREATED',
      'LeaveRequest',
      record.id,
      `${staff.employeeCode} requested ${record.leaveType} (${record.fromDate} to ${record.toDate}, ${record.totalDays} day(s))`
    );
    await this.persist();

    if (input.autoApprove && actorRole !== 'staff') {
      return this.decideLeaveRequest(record.id, 'Approved', 'Recorded and approved by Administration', actorName, actorRole);
    }
    return record;
  }

  public async decideLeaveRequest(
    id: string,
    decision: 'Approved' | 'Rejected',
    remarks: string | undefined,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<LeaveRequestRecord> {
    this.ensureAdministrationHydrated();
    const list = this.data.leaveRequests || [];
    const req = list.find((l) => l.id === id);
    if (!req) throw new Error('Leave request not found.');

    req.status = decision;
    req.decidedBy = actorName;
    req.decidedAt = new Date().toISOString();
    req.decisionRemarks = remarks ? String(remarks).trim() : undefined;

    if (decision === 'Approved') {
      const dates = listDatesInRange(req.fromDate, req.toDate);
      const attendanceStatus: AttendanceStatus = req.leaveType === 'Unpaid Leave' ? 'Unpaid Leave' : 'Paid Leave';
      const staff = (this.data.staffMembers || []).find((s) => s.id === req.staffId);
      if (staff && dates.length > 0) {
        const attList = this.data.dailyAttendance || [];
        const now = new Date().toISOString();
        for (const d of dates) {
          const existingIdx = attList.findIndex((a) => a.staffId === staff.id && a.date === d);
          const entry: DailyAttendanceRecord = {
            id: existingIdx >= 0 ? attList[existingIdx].id : `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            staffId: staff.id,
            employeeCode: staff.employeeCode,
            employeeName: staff.fullName,
            department: staff.department,
            designation: staff.designation,
            date: d,
            totalWorkingHours: 0,
            status: attendanceStatus,
            workLocation: staff.workLocation,
            remarks: `Approved ${req.leaveType}: ${req.reason}`,
            enteredBy: actorName,
            enteredByRole: actorRole,
            entryTimestamp: now,
            linkedLeaveId: req.id,
          };
          if (existingIdx >= 0) attList[existingIdx] = entry;
          else attList.push(entry);
        }
        this.data.dailyAttendance = attList;
      }
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      `LEAVE_${decision.toUpperCase()}`,
      'LeaveRequest',
      req.id,
      `${decision} ${req.leaveType} for ${req.employeeCode} (${req.fromDate} to ${req.toDate})`
    );
    await this.persist();
    return req;
  }

  // --- Project / Customer Site Assignments ---

  public getProjectSites(): ProjectSiteAssignment[] {
    this.ensureAdministrationHydrated();
    return [...(this.data.projectSites || [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async saveProjectSite(
    input: Partial<ProjectSiteAssignment>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<ProjectSiteAssignment> {
    this.ensureAdministrationHydrated();
    const projectName = String(input.projectName || '').trim();
    const customerName = String(input.customerName || '').trim();
    const siteAddress = String(input.siteAddress || '').trim();
    if (!projectName || !customerName || !siteAddress) {
      throw new Error('Project Name, Customer Name, and Site Address are required.');
    }
    const list = this.data.projectSites || [];
    const now = new Date().toISOString();
    const idx = input.id ? list.findIndex((p) => p.id === input.id) : -1;

    const record: ProjectSiteAssignment = {
      id: idx >= 0 ? list[idx].id : `site-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      projectName,
      customerName,
      siteAddress,
      assignedStaffIds: Array.isArray(input.assignedStaffIds) ? Array.from(new Set(input.assignedStaffIds)) : [],
      siteIncharge: input.siteIncharge ? String(input.siteIncharge).trim() : undefined,
      startDate: input.startDate || now.slice(0, 10),
      expectedEndDate: input.expectedEndDate || undefined,
      status: input.status || 'Active',
      workDetails: input.workDetails ? String(input.workDetails).trim() : undefined,
      createdAt: idx >= 0 ? list[idx].createdAt : now,
      createdBy: idx >= 0 ? list[idx].createdBy : actorName,
      updatedAt: now,
      updatedBy: actorName,
    };

    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    this.data.projectSites = list;

    await this.addAuditLog(
      actorName,
      actorRole,
      idx >= 0 ? 'PROJECT_SITE_UPDATED' : 'PROJECT_SITE_CREATED',
      'ProjectSite',
      record.id,
      `${record.projectName} (${record.customerName}) — ${record.assignedStaffIds.length} assigned staff`
    );
    await this.persist();
    return record;
  }

  public async deleteProjectSite(id: string, actorName = 'Super Admin', actorRole = 'super_admin'): Promise<void> {
    this.ensureAdministrationHydrated();
    this.data.projectSites = (this.data.projectSites || []).filter((p) => p.id !== id);
    await this.addAuditLog(actorName, actorRole, 'PROJECT_SITE_DELETED', 'ProjectSite', id, 'Deleted project site assignment');
    await this.persist();
  }

  // --- Salary Advances & Monthly Salary Register (Payroll) ---

  public getSalaryAdvances(filters?: { staffId?: string; status?: string }): SalaryAdvanceRecord[] {
    this.ensureAdministrationHydrated();
    return (this.data.salaryAdvances || [])
      .filter((a) => {
        if (filters?.staffId && a.staffId !== filters.staffId) return false;
        if (filters?.status && filters.status !== 'ALL' && a.status !== filters.status) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  public async createSalaryAdvance(
    input: {
      staffId: string;
      date: string;
      amount: number;
      paymentMode: PayrollPaymentMode;
      reference?: string;
      reason: string;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<SalaryAdvanceRecord> {
    this.ensureAdministrationHydrated();
    const staff = (this.data.staffMembers || []).find((s) => s.id === input.staffId);
    if (!staff) throw new Error('Staff member not found.');
    const amount = Number(input.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Advance amount must be greater than zero.');

    const record: SalaryAdvanceRecord = {
      id: `adv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      staffId: staff.id,
      employeeCode: staff.employeeCode,
      employeeName: staff.fullName,
      date: input.date || new Date().toISOString().slice(0, 10),
      amount: Number(amount.toFixed(2)),
      paymentMode: input.paymentMode || 'Bank Transfer',
      reference: input.reference ? String(input.reference).trim() : undefined,
      reason: String(input.reason || 'Salary Advance').trim(),
      status: 'Open',
      recordedBy: actorName,
      createdAt: new Date().toISOString(),
    };

    this.data.salaryAdvances = [record, ...(this.data.salaryAdvances || [])];
    await this.addAuditLog(
      actorName,
      actorRole,
      'SALARY_ADVANCE_RECORDED',
      'SalaryAdvance',
      record.id,
      `Recorded advance of ₹${record.amount} for ${staff.employeeCode} (${staff.fullName})`
    );
    await this.persist();
    return record;
  }

  public getMonthlySalaries(filters?: { salaryMonth?: string; staffId?: string; paymentStatus?: string }): MonthlySalaryRecord[] {
    this.ensureAdministrationHydrated();
    return (this.data.monthlySalaries || [])
      .filter((s) => {
        if (filters?.salaryMonth && s.salaryMonth !== filters.salaryMonth) return false;
        if (filters?.staffId && s.staffId !== filters.staffId) return false;
        if (filters?.paymentStatus && filters.paymentStatus !== 'ALL' && s.paymentStatus !== filters.paymentStatus) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.salaryMonth.localeCompare(a.salaryMonth) || a.employeeCode.localeCompare(b.employeeCode));
  }

  public async generateMonthlySalaries(
    salaryMonth: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ salaries: MonthlySalaryRecord[]; generatedCount: number; skippedLockedCount: number }> {
    this.ensureAdministrationHydrated();
    const match = String(salaryMonth || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) throw new Error('Valid Salary Month (YYYY-MM) is required.');
    const year = Number(match[1]);
    const month = Number(match[2]);

    const settings = this.getAdministrationSettings();
    const eligibleStaff = this.getStaffMembers().filter((s) => s.status === 'Active' || s.status === 'On Leave');
    const now = new Date().toISOString();
    const list = this.data.monthlySalaries || [];
    let generatedCount = 0;
    let skippedLockedCount = 0;

    for (const staff of eligibleStaff) {
      const existingIdx = list.findIndex((m) => m.staffId === staff.id && m.salaryMonth === salaryMonth);
      if (existingIdx >= 0 && list[existingIdx].payrollStatus === 'Locked') {
        skippedLockedCount += 1;
        continue;
      }

      const carryFwd = this.getPreviousMonthOtCarryForward(staff.id, salaryMonth);
      const attendance = computeMonthlyAttendanceWithOtOd(
        staff,
        this.data.dailyAttendance || [],
        this.data.holidays || [],
        year,
        month,
        settings,
        carryFwd
      );

      // Collect open advances for this employee that haven't been deducted in another month
      const openAdvances = (this.data.salaryAdvances || []).filter(
        (adv) =>
          adv.staffId === staff.id &&
          (adv.status === 'Open' || (adv.status === 'Deducted' && adv.deductedInMonth === salaryMonth))
      );
      const advanceTotal = openAdvances.reduce((sum, a) => sum + Number(a.amount || 0), 0);

      const prev = existingIdx >= 0 ? list[existingIdx] : undefined;
      const calc = calculatePayrollWithOtOd(
        staff,
        attendance,
        {
          allowances: prev?.allowances ?? 0,
          incentives: prev?.incentives ?? 0,
          bonus: prev?.bonus ?? 0,
          otherEarnings: prev?.otherEarnings ?? 0,
          otherDeductions: prev?.otherDeductions ?? 0,
          advanceSalaryDeduction: advanceTotal,
          amountPaid: prev?.amountPaid ?? 0,
          previousCarryForwardOtHours: carryFwd,
        },
        settings
      );

      const record: MonthlySalaryRecord = {
        id: prev?.id || `sal-${salaryMonth}-${staff.id}`,
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        workLocation: staff.workLocation,
        salaryType: staff.salaryType,
        salaryMonth,
        daysInMonth: attendance.daysInMonth,
        presentDays: attendance.presentDays,
        absentDays: attendance.absentDays,
        halfDays: attendance.halfDays,
        paidLeaves: attendance.paidLeaves,
        unpaidLeaves: attendance.unpaidLeaves,
        weeklyOffs: attendance.weeklyOffs,
        holidays: attendance.holidays,
        totalPayableDays: attendance.totalPayableDays,
        ...calc,
        paymentDate: prev?.paymentDate,
        paymentMode: prev?.paymentMode,
        transactionReference: prev?.transactionReference,
        payrollStatus: prev?.payrollStatus || 'Draft',
        deductedAdvanceIds: openAdvances.map((a) => a.id),
        payments: prev?.payments || [],
        remarks: prev?.remarks,
        generatedAt: prev?.generatedAt || now,
        generatedBy: prev?.generatedBy || actorName,
        approvedAt: prev?.approvedAt,
        approvedBy: prev?.approvedBy,
        lockedAt: prev?.lockedAt,
        lockedBy: prev?.lockedBy,
        updatedAt: now,
        updatedBy: actorName,
        correctionHistory: prev?.correctionHistory || [],
      };

      if (existingIdx >= 0) list[existingIdx] = record;
      else list.unshift(record);
      generatedCount += 1;
    }

    this.data.monthlySalaries = list;
    await this.addAuditLog(
      actorName,
      actorRole,
      'PAYROLL_GENERATED',
      'MonthlySalary',
      salaryMonth,
      `Generated/refreshed payroll with approved OT & OD for ${salaryMonth}: ${generatedCount} staff (${skippedLockedCount} locked skipped)`
    );
    await this.persist();
    return {
      salaries: this.getMonthlySalaries({ salaryMonth }),
      generatedCount,
      skippedLockedCount,
    };
  }

  public async updateMonthlySalaryAdjustments(
    salaryId: string,
    updates: {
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
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<MonthlySalaryRecord> {
    this.ensureAdministrationHydrated();
    const list = this.data.monthlySalaries || [];
    const idx = list.findIndex((m) => m.id === salaryId);
    if (idx === -1) throw new Error('Monthly salary record not found.');
    const existing = list[idx];

    if (existing.payrollStatus === 'Locked' && !String(updates.correctionReason || '').trim()) {
      throw new Error('This salary record is Locked. Provide a clear Correction Reason to make an audited adjustment.');
    }

    const staff = this.getStaffMemberById(existing.staffId);
    if (!staff) throw new Error('Associated staff record not found.');
    const [y, m] = existing.salaryMonth.split('-').map(Number);
    const settings = this.getAdministrationSettings();
    const carryFwd = this.getPreviousMonthOtCarryForward(staff.id, existing.salaryMonth);
    const attendance = computeMonthlyAttendanceWithOtOd(
      staff,
      this.data.dailyAttendance || [],
      this.data.holidays || [],
      y,
      m,
      settings,
      carryFwd
    );

    const calc = calculatePayrollWithOtOd(
      staff,
      attendance,
      {
        allowances: updates.allowances ?? existing.allowances,
        incentives: updates.incentives ?? existing.incentives,
        overtimeHours: updates.overtimeHours ?? existing.overtimeHours,
        overtimeAmount: updates.overtimeAmount,
        bonus: updates.bonus ?? existing.bonus,
        otherEarnings: updates.otherEarnings ?? existing.otherEarnings,
        advanceSalaryDeduction: updates.advanceSalaryDeduction ?? existing.advanceSalaryDeduction,
        otherDeductions: updates.otherDeductions ?? existing.otherDeductions,
        amountPaid: existing.amountPaid,
        previousCarryForwardOtHours: carryFwd,
      },
      settings
    );

    const now = new Date().toISOString();
    const correctionHistory = [...(existing.correctionHistory || [])];
    if (existing.payrollStatus === 'Locked' || existing.payrollStatus === 'Approved') {
      correctionHistory.push({
        timestamp: now,
        actorName,
        reason: String(updates.correctionReason || updates.remarks || 'Authorized payroll adjustment').trim(),
        previousNetPayable: existing.netPayableSalary,
        newNetPayable: calc.netPayableSalary,
      });
    }

    const updated: MonthlySalaryRecord = {
      ...existing,
      ...calc,
      remarks: updates.remarks !== undefined ? String(updates.remarks).trim() : existing.remarks,
      updatedAt: now,
      updatedBy: actorName,
      correctionHistory,
    };
    list[idx] = updated;
    this.data.monthlySalaries = list;

    await this.addAuditLog(
      actorName,
      actorRole,
      'PAYROLL_ADJUSTED',
      'MonthlySalary',
      updated.id,
      `Adjusted ${updated.employeeCode} (${updated.salaryMonth}) net payable ₹${existing.netPayableSalary} → ₹${updated.netPayableSalary}`
    );
    await this.persist();
    return updated;
  }

  public async approveOrLockMonthlySalary(
    salaryId: string,
    targetStatus: 'Reviewed' | 'Approved' | 'Locked',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<MonthlySalaryRecord> {
    this.ensureAdministrationHydrated();
    const rec = (this.data.monthlySalaries || []).find((m) => m.id === salaryId);
    if (!rec) throw new Error('Monthly salary record not found.');
    const now = new Date().toISOString();
    rec.payrollStatus = targetStatus;
    if (targetStatus === 'Approved' || targetStatus === 'Locked') {
      rec.approvedAt = rec.approvedAt || now;
      rec.approvedBy = rec.approvedBy || actorName;
      for (const advId of rec.deductedAdvanceIds || []) {
        const adv = (this.data.salaryAdvances || []).find((a) => a.id === advId);
        if (adv && adv.status === 'Open') {
          adv.status = 'Deducted';
          adv.deductedInMonth = rec.salaryMonth;
          adv.deductedSalaryId = rec.id;
        }
      }
    }
    if (targetStatus === 'Locked') {
      rec.lockedAt = now;
      rec.lockedBy = actorName;
      if (rec.calculationSnapshot) {
        rec.calculationSnapshot = {
          ...rec.calculationSnapshot,
          finalizedAt: now,
          finalizedBy: actorName,
          locked: true,
        };
      }
    }
    rec.updatedAt = now;
    rec.updatedBy = actorName;

    await this.addAuditLog(
      actorName,
      actorRole,
      `PAYROLL_${targetStatus.toUpperCase()}`,
      'MonthlySalary',
      rec.id,
      `Marked salary for ${rec.employeeCode} (${rec.salaryMonth}) as ${targetStatus} [OT: ${rec.overtimeHours}h / ₹${rec.overtimeAmount}, OD: ${rec.approvedOdDays || 0}d / ₹${rec.odAmount || 0}]`
    );
    await this.persist();
    return rec;
  }

  public async recordSalaryPayment(
    salaryId: string,
    payment: {
      paymentDate: string;
      amount: number;
      paymentMode: PayrollPaymentMode;
      transactionReference: string;
      remarks?: string;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<MonthlySalaryRecord> {
    this.ensureAdministrationHydrated();
    const rec = (this.data.monthlySalaries || []).find((m) => m.id === salaryId);
    if (!rec) throw new Error('Monthly salary record not found.');
    const amt = Number(payment.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) throw new Error('Payment amount must be greater than zero.');
    if (amt > rec.balanceAmount + 0.01) {
      throw new Error(`Payment amount ₹${amt} exceeds remaining balance ₹${rec.balanceAmount}.`);
    }

    const now = new Date().toISOString();
    const entry = {
      id: `spay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      paymentDate: payment.paymentDate || now.slice(0, 10),
      amount: Number(amt.toFixed(2)),
      paymentMode: payment.paymentMode || 'Bank Transfer',
      transactionReference: String(payment.transactionReference || '').trim() || `SAL-${Date.now().toString().slice(-6)}`,
      remarks: payment.remarks ? String(payment.remarks).trim() : undefined,
      recordedBy: actorName,
      recordedAt: now,
    };

    rec.payments = [entry, ...(rec.payments || [])];
    rec.amountPaid = Number(rec.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2));
    rec.balanceAmount = Number(Math.max(0, rec.netPayableSalary - rec.amountPaid).toFixed(2));
    rec.paymentStatus = resolvePayrollPaymentStatus(rec.netPayableSalary, rec.amountPaid);
    rec.paymentDate = entry.paymentDate;
    rec.paymentMode = entry.paymentMode;
    rec.transactionReference = entry.transactionReference;
    rec.updatedAt = now;
    rec.updatedBy = actorName;

    // Ensure deducted advances are marked Deducted upon actual payment too
    for (const advId of rec.deductedAdvanceIds || []) {
      const adv = (this.data.salaryAdvances || []).find((a) => a.id === advId);
      if (adv && adv.status === 'Open') {
        adv.status = 'Deducted';
        adv.deductedInMonth = rec.salaryMonth;
        adv.deductedSalaryId = rec.id;
      }
    }

    await this.addAuditLog(
      actorName,
      actorRole,
      'SALARY_PAYMENT_RECORDED',
      'MonthlySalary',
      rec.id,
      `Paid ₹${entry.amount} to ${rec.employeeCode} (${rec.salaryMonth}) via ${entry.paymentMode} [Ref: ${entry.transactionReference}]. Status: ${rec.paymentStatus}`
    );
    await this.persist();
    return rec;
  }

  public getStaffAuditLogs(staffId?: string): AuditLog[] {
    const adminEntities = new Set([
      'StaffMember',
      'DailyAttendance',
      'LeaveRequest',
      'Holiday',
      'ProjectSite',
      'SalaryAdvance',
      'MonthlySalary',
      'AdministrationSettings',
    ]);
    return (this.data.auditLogs || []).filter((log) => {
      if (!adminEntities.has(log.entityType)) return false;
      if (staffId) {
        const staff = (this.data.staffMembers || []).find((s) => s.id === staffId);
        return log.entityId === staffId || (staff ? log.details.includes(staff.employeeCode) : false);
      }
      return true;
    });
  }

  public getStaffSelfDashboardData(staffId: string) {
    this.ensureAdministrationHydrated();
    const staff = this.getStaffMemberById(staffId);
    if (!staff) return null;
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const perms = new Set(staff.selfPermissions || []);
    const settings = this.getAdministrationSettings();

    const dailyAttendance = perms.has('my_attendance') || perms.has('self_attendance_checkin')
      ? this.getDailyAttendance({ staffId })
      : [];
    const monthlyAttendance = perms.has('my_monthly_attendance')
      ? computeMonthlyAttendanceWithOtOd(
          staff,
          this.data.dailyAttendance || [],
          this.data.holidays || [],
          year,
          month,
          settings,
          this.getPreviousMonthOtCarryForward(staffId, `${year}-${String(month).padStart(2, '0')}`)
        )
      : null;
    const salaries = perms.has('my_salary') || perms.has('my_salary_slips')
      ? this.getMonthlySalaries({ staffId })
      : [];
    const leaveRequests = perms.has('leave_request')
      ? this.getLeaveRequests({ staffId })
      : [];
    const assignedSites = perms.has('my_project_site')
      ? this.getProjectSites().filter((site) => site.assignedStaffIds.includes(staffId))
      : [];
    const holidays = this.getHolidays(year);
    const canSelfCheckIn = settings.allowStaffSelfAttendanceGlobally || perms.has('self_attendance_checkin');
    const otOdSummary = this.getStaffSelfOtOdSummary(staffId, `${year}-${String(month).padStart(2, '0')}`);

    return {
      profile: perms.has('my_profile')
        ? staff
        : {
            id: staff.id,
            employeeCode: staff.employeeCode,
            fullName: staff.fullName,
            department: staff.department,
            designation: staff.designation,
            workLocation: staff.workLocation,
            status: staff.status,
            selfPermissions: staff.selfPermissions,
          },
      selfPermissions: staff.selfPermissions,
      canSelfCheckIn,
      dailyAttendance,
      monthlyAttendance,
      otOdSummary,
      salaries,
      leaveRequests,
      assignedSites,
      holidays,
      assignedWorkNotes: perms.has('my_assigned_work') ? staff.assignedWorkNotes || '' : '',
      companySettings: {
        companyName: this.data.settings.companyName,
        address: this.data.settings.manufacturingUnitAddress || this.data.settings.address,
        phone: this.data.settings.phone,
        email: this.data.settings.email,
        gstin: this.data.settings.gstin,
      },
    };
  }

  // =========================================================================
  // WEBSITE MEDIA LIBRARY, COMPLETE AUDIT, VERSIONING & SIZE GUIDE METHODS
  // =========================================================================

  public getMediaSizeGuide(): MediaSizeGuideItem[] {
    if (!Array.isArray(this.data.mediaSizeGuide) || this.data.mediaSizeGuide.length === 0) {
      this.data.mediaSizeGuide = DEFAULT_MEDIA_SIZE_GUIDE.map((g) => ({ ...g }));
    }
    return this.data.mediaSizeGuide;
  }

  public async updateMediaSizeGuide(
    items: MediaSizeGuideItem[],
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<MediaSizeGuideItem[]> {
    const next = sanitizeSizeGuideInput(items, actorName);
    this.data.mediaSizeGuide = next;
    await this.addAuditLog(
      actorName,
      actorRole,
      'MEDIA_SIZE_GUIDE_UPDATED',
      'MediaSizeGuide',
      'default',
      `Updated recommended media size guide (${next.length} media types).`
    );
    await this.persist();
    return next;
  }

  public async resetMediaSizeGuide(
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<MediaSizeGuideItem[]> {
    this.data.mediaSizeGuide = DEFAULT_MEDIA_SIZE_GUIDE.map((g) => ({ ...g }));
    await this.addAuditLog(
      actorName,
      actorRole,
      'MEDIA_SIZE_GUIDE_RESET',
      'MediaSizeGuide',
      'default',
      'Reset Media Size Guide to default recommended pixel dimensions.'
    );
    await this.persist();
    return this.data.mediaSizeGuide;
  }

  public async ensureMediaAuditInitialized(forceRescan = false, actorName?: string, actorRole?: string): Promise<{
    assets: MediaAssetRecord[];
    summary: MediaAuditSummary;
    sizeGuide: MediaSizeGuideItem[];
  }> {
    const sizeGuide = this.getMediaSizeGuide();
    if (forceRescan || !Array.isArray(this.data.mediaAssets) || this.data.mediaAssets.length === 0) {
      const result = runWebsiteMediaAudit(this.data, this.data.mediaAssets || []);
      this.data.mediaAssets = result.assets;
      this.data.mediaAuditLastRunAt = result.lastAuditAt;
      if (forceRescan && actorName) {
        await this.addAuditLog(
          actorName,
          actorRole || 'super_admin',
          'MEDIA_AUDIT_RESCANNED',
          'MediaLibrary',
          'audit',
          `Completed full website media audit: ${result.assets.length} media assets indexed.`
        );
      }
      await this.persist();
    }
    const assets = this.data.mediaAssets || [];
    const summary = computeMediaAuditSummary(
      assets,
      sizeGuide,
      this.data.mediaAuditLastRunAt || new Date().toISOString()
    );
    return { assets, summary, sizeGuide };
  }

  public getPublicMediaConfig() {
    return buildPublicMediaOverrides(this.data.mediaAssets || []);
  }

  public async recordMeasuredMediaDimensions(
    id: string,
    payload: {
      actualWidth?: number | null;
      actualHeight?: number | null;
      durationSeconds?: number | null;
      fileSizeBytes?: number | null;
    }
  ): Promise<MediaAssetRecord | null> {
    const assets = this.data.mediaAssets || [];
    const idx = assets.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const existing = assets[idx];
    const w =
      typeof payload.actualWidth === 'number' && Number.isFinite(payload.actualWidth) && payload.actualWidth > 0
        ? Math.round(payload.actualWidth)
        : existing.actualWidth;
    const h =
      typeof payload.actualHeight === 'number' && Number.isFinite(payload.actualHeight) && payload.actualHeight > 0
        ? Math.round(payload.actualHeight)
        : existing.actualHeight;
    const updated: MediaAssetRecord = {
      ...existing,
      actualWidth: w,
      actualHeight: h,
      aspectRatio: computeAspectRatioLabel(w, h),
      dimensionSource: w && h ? (existing.dimensionSource === 'binary_header' ? 'binary_header' : 'browser_measured') : existing.dimensionSource,
      fileSizeBytes:
        existing.fileSizeBytes ??
        (typeof payload.fileSizeBytes === 'number' && payload.fileSizeBytes > 0
          ? Math.round(payload.fileSizeBytes)
          : null),
      videoConfig:
        existing.assetType === 'video' && payload.durationSeconds !== undefined
          ? {
              autoplay: existing.videoConfig?.autoplay ?? true,
              muted: existing.videoConfig?.muted ?? true,
              loop: existing.videoConfig?.loop ?? true,
              showDesktop: existing.videoConfig?.showDesktop ?? true,
              showMobile: existing.videoConfig?.showMobile ?? true,
              ...(existing.videoConfig || {}),
              durationSeconds: payload.durationSeconds,
            }
          : existing.videoConfig,
    };
    assets[idx] = updated;
    await this.persist();
    return updated;
  }

  public async createMediaAsset(
    input: {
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
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<MediaAssetRecord> {
    const cleanUrl = sanitizeMediaUrl(input.url);
    if (!cleanUrl) throw new Error('A valid image or video file/URL is required.');

    const now = new Date().toISOString();
    const probed = probeMediaMetadata(cleanUrl, input.mimeType);
    const actualWidth = probed.actualWidth ?? (input.actualWidth && input.actualWidth > 0 ? Math.round(input.actualWidth) : null);
    const actualHeight = probed.actualHeight ?? (input.actualHeight && input.actualHeight > 0 ? Math.round(input.actualHeight) : null);
    const fileSizeBytes = probed.fileSizeBytes ?? (input.fileSizeBytes && input.fileSizeBytes > 0 ? Math.round(input.fileSizeBytes) : null);
    const assetType = input.assetType || inferAssetTypeFromUrl(cleanUrl, input.mimeType);
    const fileType = input.fileType || probed.fileType || inferFileTypeFromUrl(cleanUrl, input.mimeType);
    const pageBucket: MediaPageBucket = input.pageBucket || 'other';
    const pageLabelMap: Record<MediaPageBucket, string> = {
      home: 'Home Page',
      about: 'About Us',
      products: 'Products',
      'ice-cream-machine': 'Ice Cream Machine',
      'industrial-machinery': 'Industrial Machinery',
      '3d-showroom': '3D Showroom',
      contact: 'Contact Us',
      testimonials: 'Testimonials',
      'header-footer': 'Header & Footer',
      gallery: 'Gallery',
      other: 'Media Library',
    };

    const id = `med-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const record: MediaAssetRecord = {
      id,
      name: String(input.name || 'New Media Asset').trim(),
      assetType,
      categoryKey: input.categoryKey || (assetType === 'video' ? 'promotional_video' : 'gallery_image'),
      url: cleanUrl,
      originalUrl: sanitizeMediaUrl(input.originalUrl) || cleanUrl,
      optimizedUrl: sanitizeMediaUrl(input.optimizedUrl) || undefined,
      thumbnailUrl: sanitizeMediaUrl(input.thumbnailUrl) || undefined,
      fileType,
      mimeType: input.mimeType,
      actualWidth,
      actualHeight,
      aspectRatio: computeAspectRatioLabel(actualWidth, actualHeight),
      fileSizeBytes,
      dimensionSource:
        probed.dimensionSource === 'binary_header'
          ? 'binary_header'
          : actualWidth && actualHeight
          ? 'browser_measured'
          : 'pending_measurement',
      fitMode: input.fitMode || 'cover',
      objectPosition: input.objectPosition || '50% 50%',
      altText: String(input.altText || input.name || '').trim(),
      deviceTarget: input.deviceTarget || 'all',
      pageBucket,
      pageLabel: pageLabelMap[pageBucket] || 'Media Library',
      locationSummary: `${pageLabelMap[pageBucket] || 'Media Library'} · Uploaded Asset`,
      status: input.saveAsDraft ? 'Draft' : 'Active',
      overrideDimensionWarning: Boolean(input.overrideDimensionWarning),
      isOptimized: Boolean(input.isOptimized),
      videoConfig:
        assetType === 'video'
          ? {
              autoplay: true,
              muted: true,
              loop: true,
              showDesktop: true,
              showMobile: true,
              displayPosition: 'section',
              ...(input.videoConfig || {}),
            }
          : undefined,
      usages: [],
      versions: [
        {
          id: `ver-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          versionNumber: 1,
          url: cleanUrl,
          originalUrl: sanitizeMediaUrl(input.originalUrl) || cleanUrl,
          optimizedUrl: sanitizeMediaUrl(input.optimizedUrl) || undefined,
          thumbnailUrl: sanitizeMediaUrl(input.thumbnailUrl) || undefined,
          fileType,
          actualWidth,
          actualHeight,
          aspectRatio: computeAspectRatioLabel(actualWidth, actualHeight),
          fileSizeBytes,
          fitMode: input.fitMode || 'cover',
          objectPosition: input.objectPosition || '50% 50%',
          changedAt: now,
          changedBy: actorName,
          changedByRole: actorRole,
          note: input.saveAsDraft ? 'Uploaded and saved as Draft.' : 'Uploaded and published to Media Library.',
          pageOrLocation: pageLabelMap[pageBucket] || 'Media Library',
        },
      ],
      draft: null,
      hasUnpublishedDraft: false,
      uploadedAt: now,
      uploadedBy: actorName,
      updatedAt: now,
      updatedBy: actorName,
    };

    this.data.mediaAssets = [record, ...(this.data.mediaAssets || [])];
    await this.addAuditLog(
      actorName,
      actorRole,
      'MEDIA_ASSET_UPLOADED',
      'MediaAsset',
      record.id,
      `Uploaded ${record.assetType} "${record.name}" (${record.actualWidth || '?'}x${record.actualHeight || '?'}, status: ${record.status}).`
    );
    await this.persist();
    return record;
  }

  public async updateOrReplaceMediaAsset(
    id: string,
    updates: {
      name?: string;
      url?: string;
      originalUrl?: string;
      optimizedUrl?: string;
      thumbnailUrl?: string;
      categoryKey?: MediaCategoryKey;
      pageBucket?: MediaPageBucket;
      deviceTarget?: MediaDeviceTarget;
      fitMode?: MediaFitMode;
      objectPosition?: string;
      altText?: string;
      status?: 'Active' | 'Inactive' | 'Draft' | 'Archived';
      actualWidth?: number | null;
      actualHeight?: number | null;
      fileSizeBytes?: number | null;
      fileType?: string;
      mimeType?: string;
      isOptimized?: boolean;
      overrideDimensionWarning?: boolean;
      videoConfig?: MediaVideoConfig;
      saveAsDraft?: boolean;
      publishNow?: boolean;
      changeNote?: string;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ asset: MediaAssetRecord; propagatedCount: number }> {
    const assets = this.data.mediaAssets || [];
    const idx = assets.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Media asset not found.');
    const existing = assets[idx];
    const now = new Date().toISOString();

    const nextUrl = updates.url !== undefined ? sanitizeMediaUrl(updates.url) : existing.url;
    if (!nextUrl) throw new Error('Invalid media URL.');

    const probed = nextUrl !== existing.url ? probeMediaMetadata(nextUrl, updates.mimeType) : null;
    const nextWidth =
      updates.actualWidth !== undefined && updates.actualWidth !== null && updates.actualWidth > 0
        ? Math.round(updates.actualWidth)
        : probed?.actualWidth ?? existing.actualWidth;
    const nextHeight =
      updates.actualHeight !== undefined && updates.actualHeight !== null && updates.actualHeight > 0
        ? Math.round(updates.actualHeight)
        : probed?.actualHeight ?? existing.actualHeight;
    const nextBytes =
      updates.fileSizeBytes !== undefined && updates.fileSizeBytes !== null && updates.fileSizeBytes > 0
        ? Math.round(updates.fileSizeBytes)
        : probed?.fileSizeBytes ?? existing.fileSizeBytes;
    const nextFileType =
      updates.fileType || probed?.fileType || existing.fileType || inferFileTypeFromUrl(nextUrl, updates.mimeType);

    const nextFitMode = updates.fitMode || existing.fitMode;
    const nextObjectPos = updates.objectPosition ?? existing.objectPosition ?? '50% 50%';

    // Save as Draft mode: do NOT modify live website URLs yet; store inside `draft`
    if (updates.saveAsDraft && !updates.publishNow) {
      const updatedAsset: MediaAssetRecord = {
        ...existing,
        hasUnpublishedDraft: true,
        draft: {
          name: updates.name !== undefined ? String(updates.name).trim() || existing.name : existing.name,
          url: nextUrl,
          originalUrl: sanitizeMediaUrl(updates.originalUrl) || existing.originalUrl || nextUrl,
          optimizedUrl: sanitizeMediaUrl(updates.optimizedUrl) || existing.optimizedUrl,
          thumbnailUrl: sanitizeMediaUrl(updates.thumbnailUrl) || existing.thumbnailUrl,
          fileType: nextFileType,
          mimeType: updates.mimeType || existing.mimeType,
          actualWidth: nextWidth,
          actualHeight: nextHeight,
          aspectRatio: computeAspectRatioLabel(nextWidth, nextHeight),
          fileSizeBytes: nextBytes,
          fitMode: nextFitMode,
          objectPosition: nextObjectPos,
          altText: updates.altText !== undefined ? updates.altText : existing.altText,
          categoryKey: updates.categoryKey || existing.categoryKey,
          deviceTarget: updates.deviceTarget || existing.deviceTarget,
          videoConfig: updates.videoConfig ?? existing.videoConfig,
          overrideDimensionWarning:
            updates.overrideDimensionWarning !== undefined
              ? updates.overrideDimensionWarning
              : existing.overrideDimensionWarning,
          isOptimized: updates.isOptimized !== undefined ? updates.isOptimized : existing.isOptimized,
          savedAt: now,
          savedBy: actorName,
        },
        updatedAt: now,
        updatedBy: actorName,
      };
      assets[idx] = updatedAsset;
      await this.addAuditLog(
        actorName,
        actorRole,
        'MEDIA_DRAFT_SAVED',
        'MediaAsset',
        existing.id,
        `Saved draft changes for "${existing.name}" (pending publish).`
      );
      await this.persist();
      return { asset: updatedAsset, propagatedCount: 0 };
    }

    // Immediate Save / Publish: propagate URL replacement to every linked entity & record version
    const oldUrl = existing.url;
    const urlChanged = nextUrl !== oldUrl;
    const propagatedCount = urlChanged
      ? propagateMediaUrlReplacement(this.data, oldUrl, nextUrl, {
          fitMode: nextFitMode,
          objectPosition: nextObjectPos,
        })
      : 0;

    const versions = Array.isArray(existing.versions) ? [...existing.versions] : [];
    if (versions.length === 0) {
      versions.push(
        createNextVersionEntry(existing, existing.updatedBy || 'System', 'system', 'Baseline version before edit.')
      );
    }
    if (urlChanged || updates.publishNow || updates.fitMode !== existing.fitMode) {
      versions.unshift(
        createNextVersionEntry(
          existing,
          actorName,
          actorRole,
          updates.changeNote ||
            (urlChanged
              ? `Replaced media file (${propagatedCount} live website placement(s) updated).`
              : 'Published media settings & fit configuration.'),
          {
            url: nextUrl,
            originalUrl: sanitizeMediaUrl(updates.originalUrl) || existing.originalUrl || nextUrl,
            optimizedUrl: sanitizeMediaUrl(updates.optimizedUrl) || existing.optimizedUrl,
            thumbnailUrl: sanitizeMediaUrl(updates.thumbnailUrl) || existing.thumbnailUrl,
            fileType: nextFileType,
            actualWidth: nextWidth,
            actualHeight: nextHeight,
            fileSizeBytes: nextBytes,
            fitMode: nextFitMode,
            objectPosition: nextObjectPos,
          }
        )
      );
    }

    const pageBucket = updates.pageBucket || existing.pageBucket;
    const pageLabelMap: Record<MediaPageBucket, string> = {
      home: 'Home Page',
      about: 'About Us',
      products: 'Products',
      'ice-cream-machine': 'Ice Cream Machine',
      'industrial-machinery': 'Industrial Machinery',
      '3d-showroom': '3D Showroom',
      contact: 'Contact Us',
      testimonials: 'Testimonials',
      'header-footer': 'Header & Footer',
      gallery: 'Gallery',
      other: 'Media Library',
    };

    const updatedAsset: MediaAssetRecord = {
      ...existing,
      name: updates.name !== undefined ? String(updates.name).trim() || existing.name : existing.name,
      url: nextUrl,
      originalUrl: sanitizeMediaUrl(updates.originalUrl) || existing.originalUrl || nextUrl,
      optimizedUrl: sanitizeMediaUrl(updates.optimizedUrl) || existing.optimizedUrl,
      thumbnailUrl: sanitizeMediaUrl(updates.thumbnailUrl) || existing.thumbnailUrl,
      fileType: nextFileType,
      mimeType: updates.mimeType || existing.mimeType,
      actualWidth: nextWidth,
      actualHeight: nextHeight,
      aspectRatio: computeAspectRatioLabel(nextWidth, nextHeight),
      fileSizeBytes: nextBytes,
      dimensionSource:
        probed?.dimensionSource === 'binary_header'
          ? 'binary_header'
          : nextWidth && nextHeight
          ? 'browser_measured'
          : existing.dimensionSource,
      categoryKey: updates.categoryKey || existing.categoryKey,
      pageBucket,
      pageLabel: pageLabelMap[pageBucket] || existing.pageLabel,
      deviceTarget: updates.deviceTarget || existing.deviceTarget,
      fitMode: nextFitMode,
      objectPosition: nextObjectPos,
      altText: updates.altText !== undefined ? updates.altText : existing.altText,
      status: updates.status || (existing.status === 'Draft' ? 'Active' : existing.status),
      overrideDimensionWarning:
        updates.overrideDimensionWarning !== undefined
          ? updates.overrideDimensionWarning
          : existing.overrideDimensionWarning,
      isOptimized: updates.isOptimized !== undefined ? updates.isOptimized : existing.isOptimized,
      videoConfig: updates.videoConfig !== undefined ? updates.videoConfig : existing.videoConfig,
      versions: versions.slice(0, 30),
      draft: null,
      hasUnpublishedDraft: false,
      updatedAt: now,
      updatedBy: actorName,
    };

    assets[idx] = updatedAsset;
    // Refresh usages audit silently so references remain 100% accurate
    const rescanned = runWebsiteMediaAudit(this.data, assets);
    this.data.mediaAssets = rescanned.assets;
    const finalAsset = this.data.mediaAssets.find((a) => a.id === updatedAsset.id) || updatedAsset;

    await this.addAuditLog(
      actorName,
      actorRole,
      urlChanged ? 'MEDIA_ASSET_REPLACED' : 'MEDIA_ASSET_UPDATED',
      'MediaAsset',
      finalAsset.id,
      urlChanged
        ? `Replaced "${finalAsset.name}" and propagated across ${propagatedCount} live reference(s).`
        : `Updated media "${finalAsset.name}" (status: ${finalAsset.status}).`
    );
    await this.persist();
    return { asset: finalAsset, propagatedCount };
  }

  public async publishMediaAssetDraft(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ asset: MediaAssetRecord; propagatedCount: number }> {
    const asset = (this.data.mediaAssets || []).find((a) => a.id === id);
    if (!asset) throw new Error('Media asset not found.');
    if (!asset.draft) {
      return this.updateOrReplaceMediaAsset(
        id,
        { status: 'Active', publishNow: true, changeNote: 'Published asset to live website.' },
        actorName,
        actorRole
      );
    }
    const d = asset.draft;
    return this.updateOrReplaceMediaAsset(
      id,
      {
        name: d.name,
        url: d.url,
        originalUrl: d.originalUrl,
        optimizedUrl: d.optimizedUrl,
        thumbnailUrl: d.thumbnailUrl,
        fileType: d.fileType,
        mimeType: d.mimeType,
        actualWidth: d.actualWidth,
        actualHeight: d.actualHeight,
        fileSizeBytes: d.fileSizeBytes,
        fitMode: d.fitMode,
        objectPosition: d.objectPosition,
        altText: d.altText,
        categoryKey: d.categoryKey,
        deviceTarget: d.deviceTarget,
        videoConfig: d.videoConfig,
        overrideDimensionWarning: d.overrideDimensionWarning,
        isOptimized: d.isOptimized,
        status: 'Active',
        publishNow: true,
        changeNote: 'Published staged draft to live website.',
      },
      actorName,
      actorRole
    );
  }

  public async restoreMediaAssetVersion(
    id: string,
    versionId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ asset: MediaAssetRecord; propagatedCount: number }> {
    const asset = (this.data.mediaAssets || []).find((a) => a.id === id);
    if (!asset) throw new Error('Media asset not found.');
    const targetVer = (asset.versions || []).find((v) => v.id === versionId);
    if (!targetVer) throw new Error('Selected version not found in history.');

    return this.updateOrReplaceMediaAsset(
      id,
      {
        url: targetVer.url,
        originalUrl: targetVer.originalUrl,
        optimizedUrl: targetVer.optimizedUrl,
        thumbnailUrl: targetVer.thumbnailUrl,
        fileType: targetVer.fileType,
        actualWidth: targetVer.actualWidth,
        actualHeight: targetVer.actualHeight,
        fileSizeBytes: targetVer.fileSizeBytes,
        fitMode: targetVer.fitMode,
        objectPosition: targetVer.objectPosition,
        status: 'Active',
        publishNow: true,
        changeNote: `Restored Version #${targetVer.versionNumber} (${new Date(targetVer.changedAt).toLocaleString('en-IN')}).`,
      },
      actorName,
      actorRole
    );
  }

  public getMediaDeletionSafety(id: string) {
    const asset = (this.data.mediaAssets || []).find((a) => a.id === id);
    if (!asset) throw new Error('Media asset not found.');
    return evaluateMediaDeletionSafety(this.data, asset);
  }

  public async archiveOrDeleteMediaAsset(
    id: string,
    mode: 'archive' | 'delete',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ mode: 'archive' | 'delete'; asset?: MediaAssetRecord; deletedId?: string }> {
    const assets = this.data.mediaAssets || [];
    const idx = assets.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Media asset not found.');
    const existing = assets[idx];
    const now = new Date().toISOString();

    if (mode === 'archive') {
      const archived: MediaAssetRecord = {
        ...existing,
        status: 'Archived',
        archivedAt: now,
        archivedBy: actorName,
        updatedAt: now,
        updatedBy: actorName,
      };
      assets[idx] = archived;
      await this.addAuditLog(
        actorName,
        actorRole,
        'MEDIA_ASSET_ARCHIVED',
        'MediaAsset',
        existing.id,
        `Archived media asset "${existing.name}" safely.`
      );
      await this.persist();
      return { mode: 'archive', asset: archived };
    }

    const safety = evaluateMediaDeletionSafety(this.data, existing);
    if (!safety.canHardDelete) {
      const err: any = new Error(
        safety.warningMessage ||
          'This media asset is actively referenced and cannot be permanently deleted. Archive or replace it instead.'
      );
      err.statusCode = 409;
      err.dependencies = safety.dependencies;
      throw err;
    }

    assets.splice(idx, 1);
    await this.addAuditLog(
      actorName,
      actorRole,
      'MEDIA_ASSET_DELETED',
      'MediaAsset',
      existing.id,
      `Permanently deleted unreferenced media asset "${existing.name}".`
    );
    await this.persist();
    return { mode: 'delete', deletedId: id };
  }

  // =====================================================================
  // PREMIUM 3D CINEMATIC WELCOME POPUP, OFFERS & ANNOUNCEMENTS MODULE
  // =====================================================================

  private sanitizePopupImageAsset(
    input: Partial<WelcomePopupImageAsset> | null | undefined,
    fallback?: WelcomePopupImageAsset
  ): WelcomePopupImageAsset {
    const url = String(input?.url ?? fallback?.url ?? '').trim();
    const check = validateAnnouncementImageUrl(url);
    if (!check.valid) {
      throw new Error(check.error || 'Invalid popup poster image URL.');
    }
    const actualWidth =
      input?.actualWidth !== undefined && input?.actualWidth !== null && Number.isFinite(Number(input.actualWidth))
        ? Math.max(1, Math.round(Number(input.actualWidth)))
        : fallback?.actualWidth ?? null;
    const actualHeight =
      input?.actualHeight !== undefined && input?.actualHeight !== null && Number.isFinite(Number(input.actualHeight))
        ? Math.max(1, Math.round(Number(input.actualHeight)))
        : fallback?.actualHeight ?? null;
    const fileSizeBytes =
      input?.fileSizeBytes !== undefined && input?.fileSizeBytes !== null && Number.isFinite(Number(input.fileSizeBytes))
        ? Math.max(0, Math.round(Number(input.fileSizeBytes)))
        : fallback?.fileSizeBytes ?? null;
    const aspectRatio =
      String(input?.aspectRatio || '').trim() ||
      computeAspectRatioLabel(actualWidth, actualHeight) ||
      fallback?.aspectRatio ||
      '4:3';
    const fileType =
      String(input?.fileType || '').trim() ||
      inferFileTypeFromUrl(url) ||
      fallback?.fileType ||
      'JPG';
    const objectPosition = String(input?.objectPosition || fallback?.objectPosition || '50% 50%').trim().slice(0, 40);
    const fitMode: 'cover' | 'contain' = input?.fitMode === 'contain' ? 'contain' : 'cover';

    return {
      url,
      actualWidth,
      actualHeight,
      aspectRatio,
      fileSizeBytes,
      fileType,
      objectPosition: objectPosition || '50% 50%',
      fitMode,
    };
  }

  public async ensureWelcomePopupInitialized(): Promise<{
    settings: WelcomePopupSettings;
    announcements: WelcomePopupAnnouncement[];
  }> {
    let changed = false;
    if (!this.data.welcomePopupSettings) {
      this.data.welcomePopupSettings = { ...DEFAULT_WELCOME_POPUP_SETTINGS };
      changed = true;
    } else {
      this.data.welcomePopupSettings = {
        ...DEFAULT_WELCOME_POPUP_SETTINGS,
        ...this.data.welcomePopupSettings,
      };
    }

    if (!Array.isArray(this.data.welcomePopupAnnouncements)) {
      this.data.welcomePopupAnnouncements = buildDefaultWelcomePopupAnnouncements();
      changed = true;
    }

    if (changed) {
      await this.persist();
    }

    return {
      settings: this.data.welcomePopupSettings,
      announcements: this.data.welcomePopupAnnouncements,
    };
  }

  public async getWelcomePopupAdminBundle(): Promise<WelcomePopupAdminBundle> {
    const { settings, announcements } = await this.ensureWelcomePopupInitialized();
    const sorted = [...announcements].sort((a, b) => a.sortOrder - b.sortOrder);
    return { settings, announcements: sorted };
  }

  public async getWelcomePopupPublicBundle(): Promise<WelcomePopupPublicBundle> {
    const { settings, announcements } = await this.ensureWelcomePopupInitialized();
    const slides = getActivePublicPopupSlides(announcements, settings, Date.now());
    return { settings, slides };
  }

  public async updateWelcomePopupSettings(
    updates: Partial<WelcomePopupSettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupSettings> {
    const { settings: current } = await this.ensureWelcomePopupInitialized();
    const now = new Date().toISOString();

    const clamp = (val: any, fallback: number, min: number, max: number): number => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.round(n)));
    };

    const allowedWidths = new Set(['compact', 'medium', 'wide', 'custom']);
    const allowedPositions = new Set(['center', 'top-center', 'bottom-center']);
    const allowedEntrances = new Set(['cinematic-zoom', 'slide-up', 'fade-scale', 'flip-3d']);
    const allowedFrequencies = new Set(['first_visit', 'once_per_session', 'every_visit', 'interval_hours']);

    const next: WelcomePopupSettings = {
      ...current,
      enabled: typeof updates.enabled === 'boolean' ? updates.enabled : current.enabled,
      autoplay: typeof updates.autoplay === 'boolean' ? updates.autoplay : current.autoplay,
      imageAnimationEnabled:
        typeof updates.imageAnimationEnabled === 'boolean'
          ? updates.imageAnimationEnabled
          : current.imageAnimationEnabled,
      cinematic3dEnabled:
        typeof updates.cinematic3dEnabled === 'boolean'
          ? updates.cinematic3dEnabled
          : current.cinematic3dEnabled,
      colorLightingEnabled:
        typeof updates.colorLightingEnabled === 'boolean'
          ? updates.colorLightingEnabled
          : current.colorLightingEnabled,
      backgroundBlurEnabled:
        typeof updates.backgroundBlurEnabled === 'boolean'
          ? updates.backgroundBlurEnabled
          : current.backgroundBlurEnabled,
      backgroundOverlayEnabled:
        typeof updates.backgroundOverlayEnabled === 'boolean'
          ? updates.backgroundOverlayEnabled
          : current.backgroundOverlayEnabled,
      widthPreset:
        updates.widthPreset && allowedWidths.has(updates.widthPreset)
          ? updates.widthPreset
          : current.widthPreset,
      customWidthPx: clamp(updates.customWidthPx, current.customWidthPx, 540, 1060),
      customHeightPx: clamp(updates.customHeightPx, current.customHeightPx, 360, 720),
      position:
        updates.position && allowedPositions.has(updates.position)
          ? updates.position
          : current.position,
      entranceAnimation:
        updates.entranceAnimation && allowedEntrances.has(updates.entranceAnimation)
          ? updates.entranceAnimation
          : current.entranceAnimation,
      slideTransitionSpeedMs: clamp(updates.slideTransitionSpeedMs, current.slideTransitionSpeedMs, 250, 1500),
      frequency:
        updates.frequency && allowedFrequencies.has(updates.frequency)
          ? updates.frequency
          : current.frequency,
      repeatIntervalHours: clamp(updates.repeatIntervalHours, current.repeatIntervalHours, 1, 720),
      displayDelayMs: clamp(updates.displayDelayMs, current.displayDelayMs, 0, 15000),
      autoCloseSeconds: clamp(updates.autoCloseSeconds, current.autoCloseSeconds, 0, 120),
      slideDurationMs: clamp(updates.slideDurationMs, current.slideDurationMs, 2000, 20000),
      campaignStartDate:
        updates.campaignStartDate !== undefined
          ? String(updates.campaignStartDate || '').trim()
          : current.campaignStartDate,
      campaignEndDate:
        updates.campaignEndDate !== undefined
          ? String(updates.campaignEndDate || '').trim()
          : current.campaignEndDate,
      targetScope:
        updates.targetScope === 'selected_pages' || updates.targetScope === 'all_pages'
          ? updates.targetScope
          : current.targetScope,
      targetPages: Array.isArray(updates.targetPages)
        ? updates.targetPages.map((p) => String(p || '').trim()).filter(Boolean)
        : current.targetPages,
      showOnDesktop:
        typeof updates.showOnDesktop === 'boolean' ? updates.showOnDesktop : current.showOnDesktop,
      showOnMobile:
        typeof updates.showOnMobile === 'boolean' ? updates.showOnMobile : current.showOnMobile,
      updatedAt: now,
      updatedBy: actorName,
    };

    if (next.campaignStartDate && next.campaignEndDate && next.campaignStartDate > next.campaignEndDate) {
      throw new Error('Popup Campaign End Date cannot be earlier than Campaign Start Date.');
    }

    this.data.welcomePopupSettings = next;
    await this.addAuditLog(
      actorName,
      actorRole,
      'WELCOME_POPUP_SETTINGS_UPDATED',
      'WelcomePopupSettings',
      'welcome-popup-settings',
      `Updated Welcome Popup display & animation settings (enabled: ${next.enabled}, frequency: ${next.frequency}).`
    );
    await this.persist();
    return next;
  }

  public async createWelcomePopupAnnouncement(
    payload: Partial<WelcomePopupAnnouncement> & { saveAsDraft?: boolean; changeNote?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupAnnouncement> {
    const { announcements } = await this.ensureWelcomePopupInitialized();
    const now = new Date().toISOString();

    const mainHeading = String(payload.mainHeading || '').trim();
    const detailedMessage = String(payload.detailedMessage || '').trim();
    const ctaText = String(payload.ctaText || '').trim();
    const ctaActionType: WelcomePopupCtaActionType = payload.ctaActionType || 'view';
    const ctaDestinationRaw = String(payload.ctaDestination || '').trim();
    const desktopImage = this.sanitizePopupImageAsset(payload.desktopImage);

    const validation = validateAnnouncementPayload({
      title: payload.title,
      mainHeading,
      detailedMessage,
      offerStartDate: payload.offerStartDate,
      offerExpiryDate: payload.offerExpiryDate,
      ctaText,
      ctaActionType,
      ctaDestination: ctaDestinationRaw,
      desktopImageUrl: desktopImage.url,
    });
    if (!validation.valid) {
      throw new Error(validation.errors[0] || 'Invalid announcement data.');
    }

    const linkCheck = ctaText
      ? validateAnnouncementCtaLink(ctaActionType, ctaDestinationRaw)
      : { valid: true, normalizedDestination: ctaDestinationRaw };
    if (!linkCheck.valid) {
      throw new Error(linkCheck.error || 'Invalid CTA destination.');
    }

    const useSingleImage = payload.useSingleImage !== false;
    const mobileImage =
      !useSingleImage && payload.mobileImage?.url
        ? this.sanitizePopupImageAsset(payload.mobileImage)
        : null;

    const categoryTag: WelcomePopupCategoryTag = ANNOUNCEMENT_CATEGORY_OPTIONS.includes(
      payload.categoryTag as WelcomePopupCategoryTag
    )
      ? (payload.categoryTag as WelcomePopupCategoryTag)
      : 'Latest Offers';

    const status: WelcomePopupAnnouncementStatus = payload.saveAsDraft
      ? 'Draft'
      : payload.status === 'Unpublished' || payload.status === 'Draft' || payload.status === 'Published'
        ? payload.status
        : 'Published';

    const maxOrder = announcements.reduce((max, item) => Math.max(max, item.sortOrder || 0), 0);
    const id = `wpop-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    const baseRecord: Omit<WelcomePopupAnnouncement, 'versions'> = {
      id,
      title: String(payload.title || mainHeading).trim(),
      categoryTag,
      mainHeading,
      subheading: String(payload.subheading || '').trim(),
      detailedMessage,
      offerTitle: String(payload.offerTitle || '').trim(),
      discountDetails: String(payload.discountDetails || '').trim(),
      offerStartDate: String(payload.offerStartDate || '').trim(),
      offerExpiryDate: String(payload.offerExpiryDate || '').trim(),
      ctaText,
      ctaActionType,
      ctaDestination: linkCheck.normalizedDestination,
      whatsappCtaEnabled: Boolean(payload.whatsappCtaEnabled),
      whatsappCtaText: String(payload.whatsappCtaText || 'Chat on WhatsApp').trim(),
      whatsappMessage: String(payload.whatsappMessage || '').trim(),
      useSingleImage,
      desktopImage,
      mobileImage,
      status,
      sortOrder: maxOrder + 1,
      createdAt: now,
      createdBy: actorName,
      updatedAt: now,
      updatedBy: actorName,
      publishedAt: status === 'Published' ? now : undefined,
    };

    const record: WelcomePopupAnnouncement = {
      ...baseRecord,
      versions: [
        createAnnouncementSnapshot(
          baseRecord,
          1,
          actorName,
          payload.changeNote || (status === 'Draft' ? 'Created draft announcement' : 'Created & published announcement')
        ),
      ],
    };

    announcements.push(record);
    this.data.welcomePopupAnnouncements = announcements;

    await this.addAuditLog(
      actorName,
      actorRole,
      'WELCOME_POPUP_CREATED',
      'WelcomePopupAnnouncement',
      record.id,
      `Created welcome popup announcement "${record.title}" (${record.status}).`
    );
    await this.persist();
    return record;
  }

  public async updateWelcomePopupAnnouncement(
    id: string,
    updates: Partial<WelcomePopupAnnouncement> & { saveAsDraft?: boolean; changeNote?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupAnnouncement> {
    const { announcements } = await this.ensureWelcomePopupInitialized();
    const idx = announcements.findIndex((a) => a.id === id);
    if (idx === -1) {
      throw new Error('Welcome popup announcement not found.');
    }

    const existing = announcements[idx];
    const now = new Date().toISOString();

    const mainHeading =
      updates.mainHeading !== undefined ? String(updates.mainHeading).trim() : existing.mainHeading;
    const detailedMessage =
      updates.detailedMessage !== undefined
        ? String(updates.detailedMessage).trim()
        : existing.detailedMessage;
    const ctaText = updates.ctaText !== undefined ? String(updates.ctaText).trim() : existing.ctaText;
    const ctaActionType: WelcomePopupCtaActionType = updates.ctaActionType || existing.ctaActionType;
    const ctaDestinationRaw =
      updates.ctaDestination !== undefined
        ? String(updates.ctaDestination).trim()
        : existing.ctaDestination;

    const desktopImage = updates.desktopImage
      ? this.sanitizePopupImageAsset(updates.desktopImage, existing.desktopImage)
      : existing.desktopImage;

    const offerStartDate =
      updates.offerStartDate !== undefined
        ? String(updates.offerStartDate || '').trim()
        : existing.offerStartDate;
    const offerExpiryDate =
      updates.offerExpiryDate !== undefined
        ? String(updates.offerExpiryDate || '').trim()
        : existing.offerExpiryDate;

    const validation = validateAnnouncementPayload({
      title: updates.title ?? existing.title,
      mainHeading,
      detailedMessage,
      offerStartDate,
      offerExpiryDate,
      ctaText,
      ctaActionType,
      ctaDestination: ctaDestinationRaw,
      desktopImageUrl: desktopImage.url,
    });
    if (!validation.valid) {
      throw new Error(validation.errors[0] || 'Invalid announcement update.');
    }

    const linkCheck = ctaText
      ? validateAnnouncementCtaLink(ctaActionType, ctaDestinationRaw)
      : { valid: true, normalizedDestination: ctaDestinationRaw };
    if (!linkCheck.valid) {
      throw new Error(linkCheck.error || 'Invalid CTA link.');
    }

    const useSingleImage =
      updates.useSingleImage !== undefined ? Boolean(updates.useSingleImage) : existing.useSingleImage;
    let mobileImage: WelcomePopupImageAsset | null = existing.mobileImage || null;
    if (useSingleImage) {
      mobileImage = null;
    } else if (updates.mobileImage && updates.mobileImage.url) {
      mobileImage = this.sanitizePopupImageAsset(updates.mobileImage, existing.mobileImage || undefined);
    } else if (updates.mobileImage === null) {
      mobileImage = null;
    }

    const categoryTag: WelcomePopupCategoryTag =
      updates.categoryTag &&
      ANNOUNCEMENT_CATEGORY_OPTIONS.includes(updates.categoryTag as WelcomePopupCategoryTag)
        ? (updates.categoryTag as WelcomePopupCategoryTag)
        : existing.categoryTag;

    const nextStatus: WelcomePopupAnnouncementStatus = updates.saveAsDraft
      ? 'Draft'
      : updates.status || existing.status;

    const nextBase: Omit<WelcomePopupAnnouncement, 'versions'> = {
      ...existing,
      id: existing.id, // strictly preserve same ID — never duplicate on edit
      title: String(updates.title ?? existing.title ?? mainHeading).trim() || mainHeading,
      categoryTag,
      mainHeading,
      subheading:
        updates.subheading !== undefined ? String(updates.subheading).trim() : existing.subheading,
      detailedMessage,
      offerTitle:
        updates.offerTitle !== undefined ? String(updates.offerTitle).trim() : existing.offerTitle,
      discountDetails:
        updates.discountDetails !== undefined
          ? String(updates.discountDetails).trim()
          : existing.discountDetails,
      offerStartDate,
      offerExpiryDate,
      ctaText,
      ctaActionType,
      ctaDestination: linkCheck.normalizedDestination,
      whatsappCtaEnabled:
        updates.whatsappCtaEnabled !== undefined
          ? Boolean(updates.whatsappCtaEnabled)
          : existing.whatsappCtaEnabled,
      whatsappCtaText:
        updates.whatsappCtaText !== undefined
          ? String(updates.whatsappCtaText).trim()
          : existing.whatsappCtaText,
      whatsappMessage:
        updates.whatsappMessage !== undefined
          ? String(updates.whatsappMessage).trim()
          : existing.whatsappMessage,
      useSingleImage,
      desktopImage,
      mobileImage,
      status: nextStatus,
      updatedAt: now,
      updatedBy: actorName,
      publishedAt: nextStatus === 'Published' ? now : existing.publishedAt,
      archivedAt: nextStatus === 'Archived' ? now : undefined,
    };

    const prevVersions = Array.isArray(existing.versions) ? existing.versions : [];
    const nextVersionNumber =
      prevVersions.reduce((max, v) => Math.max(max, v.versionNumber || 0), 0) + 1;
    const newSnapshot = createAnnouncementSnapshot(
      nextBase,
      nextVersionNumber,
      actorName,
      updates.changeNote || 'Updated announcement'
    );

    const updatedRecord: WelcomePopupAnnouncement = {
      ...nextBase,
      versions: [newSnapshot, ...prevVersions].slice(0, 25),
    };

    announcements[idx] = updatedRecord;
    this.data.welcomePopupAnnouncements = announcements;

    await this.addAuditLog(
      actorName,
      actorRole,
      'WELCOME_POPUP_UPDATED',
      'WelcomePopupAnnouncement',
      updatedRecord.id,
      `Updated welcome popup announcement "${updatedRecord.title}" (v${nextVersionNumber}, status: ${updatedRecord.status}).`
    );
    await this.persist();
    return updatedRecord;
  }

  public async setWelcomePopupAnnouncementStatus(
    id: string,
    status: WelcomePopupAnnouncementStatus,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupAnnouncement> {
    const allowed: WelcomePopupAnnouncementStatus[] = ['Published', 'Draft', 'Unpublished', 'Archived'];
    if (!allowed.includes(status)) {
      throw new Error('Invalid announcement status.');
    }
    return this.updateWelcomePopupAnnouncement(
      id,
      {
        status,
        changeNote: `Changed status to ${status}`,
      },
      actorName,
      actorRole
    );
  }

  public async duplicateWelcomePopupAnnouncement(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupAnnouncement> {
    const { announcements } = await this.ensureWelcomePopupInitialized();
    const source = announcements.find((a) => a.id === id);
    if (!source) throw new Error('Source announcement not found.');

    return this.createWelcomePopupAnnouncement(
      {
        title: `${source.title} (Copy)`,
        categoryTag: source.categoryTag,
        mainHeading: source.mainHeading,
        subheading: source.subheading,
        detailedMessage: source.detailedMessage,
        offerTitle: source.offerTitle,
        discountDetails: source.discountDetails,
        offerStartDate: source.offerStartDate,
        offerExpiryDate: source.offerExpiryDate,
        ctaText: source.ctaText,
        ctaActionType: source.ctaActionType,
        ctaDestination: source.ctaDestination,
        whatsappCtaEnabled: source.whatsappCtaEnabled,
        whatsappCtaText: source.whatsappCtaText,
        whatsappMessage: source.whatsappMessage,
        useSingleImage: source.useSingleImage,
        desktopImage: { ...source.desktopImage },
        mobileImage: source.mobileImage ? { ...source.mobileImage } : null,
        saveAsDraft: true,
        changeNote: `Duplicated from "${source.title}"`,
      },
      actorName,
      actorRole
    );
  }

  public async reorderWelcomePopupAnnouncements(
    orderedIds: string[],
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupAnnouncement[]> {
    const { announcements } = await this.ensureWelcomePopupInitialized();
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => {
      if (!orderMap.has(id)) {
        orderMap.set(id, idx + 1);
      }
    });

    let nextIndex = orderedIds.length + 1;
    const updated = announcements
      .map((item) => {
        const assigned = orderMap.get(item.id);
        return {
          ...item,
          sortOrder: assigned !== undefined ? assigned : nextIndex++,
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

    this.data.welcomePopupAnnouncements = updated;
    await this.addAuditLog(
      actorName,
      actorRole,
      'WELCOME_POPUP_REORDERED',
      'WelcomePopupAnnouncement',
      'welcome-popup-order',
      `Reordered ${updated.length} welcome popup slide(s).`
    );
    await this.persist();
    return updated;
  }

  public async restoreWelcomePopupAnnouncementVersion(
    id: string,
    versionNumber: number,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<WelcomePopupAnnouncement> {
    const { announcements } = await this.ensureWelcomePopupInitialized();
    const existing = announcements.find((a) => a.id === id);
    if (!existing) throw new Error('Announcement not found.');
    const target = (existing.versions || []).find((v) => v.versionNumber === Number(versionNumber));
    if (!target) throw new Error(`Version #${versionNumber} not found in history.`);

    return this.updateWelcomePopupAnnouncement(
      id,
      {
        title: target.title,
        categoryTag: target.categoryTag,
        mainHeading: target.mainHeading,
        subheading: target.subheading,
        detailedMessage: target.detailedMessage,
        offerTitle: target.offerTitle,
        discountDetails: target.discountDetails,
        offerStartDate: target.offerStartDate,
        offerExpiryDate: target.offerExpiryDate,
        ctaText: target.ctaText,
        ctaActionType: target.ctaActionType,
        ctaDestination: target.ctaDestination,
        whatsappCtaEnabled: target.whatsappCtaEnabled,
        whatsappCtaText: target.whatsappCtaText,
        whatsappMessage: target.whatsappMessage,
        useSingleImage: target.useSingleImage,
        desktopImage: { ...target.desktopImage },
        mobileImage: target.mobileImage ? { ...target.mobileImage } : null,
        status: target.status,
        changeNote: `Restored Version #${target.versionNumber}`,
      },
      actorName,
      actorRole
    );
  }

  public async deleteWelcomePopupAnnouncement(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ deletedId: string }> {
    const { announcements } = await this.ensureWelcomePopupInitialized();
    const idx = announcements.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Announcement not found.');

    const [removed] = announcements.splice(idx, 1);
    this.data.welcomePopupAnnouncements = announcements
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item, index) => ({ ...item, sortOrder: index + 1 }));

    await this.addAuditLog(
      actorName,
      actorRole,
      'WELCOME_POPUP_DELETED',
      'WelcomePopupAnnouncement',
      removed.id,
      `Permanently deleted welcome popup announcement "${removed.title}".`
    );
    await this.persist();
    return { deletedId: id };
  }

  // --- Global Cinematic Heading Animation Settings ---

  public getHeadingAnimationSettings(): HeadingAnimationSettings {
    this.ensureWebsitePagesInitialized();
    const current = normalizeHeadingAnimationSettings(this.data.websiteGlobalSettings?.headingAnimation);
    if (this.data.websiteGlobalSettings && !this.data.websiteGlobalSettings.headingAnimation) {
      this.data.websiteGlobalSettings.headingAnimation = current;
    }
    return current;
  }

  public async saveHeadingAnimationSettings(
    updates: Partial<HeadingAnimationSettings>,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{
    headingAnimation: HeadingAnimationSettings;
    globalSettings: WebsiteGlobalSettings;
    publishedBundle: PublishedWebsiteBundle;
  }> {
    this.ensureWebsitePagesInitialized();
    const prev = this.getHeadingAnimationSettings();
    const now = new Date().toISOString();
    const merged: HeadingAnimationSettings = normalizeHeadingAnimationSettings({
      ...prev,
      ...updates,
      logoAnimation:
        updates.logoAnimation !== undefined
          ? { ...prev.logoAnimation, ...updates.logoAnimation }
          : prev.logoAnimation,
      pageOverrides:
        updates.pageOverrides !== undefined
          ? updates.pageOverrides
          : prev.pageOverrides,
      sectionOverrides:
        updates.sectionOverrides !== undefined
          ? updates.sectionOverrides
          : prev.sectionOverrides,
      updatedAt: now,
      updatedBy: actorName,
    });

    const saved = await this.saveWebsiteGlobalSettings(
      { headingAnimation: merged },
      actorName,
      actorRole
    );

    await this.addAuditLog(
      actorName,
      actorRole,
      'HEADING_ANIMATION_UPDATED',
      'WebsiteGlobalSettings',
      'headingAnimation',
      `Updated global heading animation settings (effect=${merged.effect}, enabled=${merged.enabled}, speed=${merged.speedMs}ms).`
    );

    return {
      headingAnimation: merged,
      globalSettings: saved.globalSettings,
      publishedBundle: this.getPublishedWebsiteBundle(),
    };
  }

  // --- Industrial Machinery Categories & Server-Side Search ---

  public getIndustrialMachineryCategories(includeInactive = false): IndustrialMachineryCategoryRecord[] {
    const managed = buildManagedMachineryCategories(
      this.data.industrialMachineryCategories,
      this.data.products
    );
    return includeInactive ? managed : managed.filter((c) => c.active);
  }

  public async saveIndustrialMachineryCategory(
    payload: {
      id?: string;
      name: string;
      description?: string;
      active?: boolean;
      displayOrder?: number;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{
    category: IndustrialMachineryCategoryRecord;
    categories: IndustrialMachineryCategoryRecord[];
    reassignedProductsCount: number;
  }> {
    const cleanName = String(payload.name || '').trim();
    if (!cleanName) {
      throw new Error('Category name is required.');
    }

    const managed = buildManagedMachineryCategories(
      this.data.industrialMachineryCategories,
      this.data.products
    );
    const now = new Date().toISOString();
    let reassignedProductsCount = 0;

    const existingIdx = payload.id
      ? managed.findIndex((c) => c.id === payload.id)
      : managed.findIndex((c) => c.name.toLowerCase() === cleanName.toLowerCase());

    let savedCat: IndustrialMachineryCategoryRecord;

    if (existingIdx >= 0) {
      const existing = managed[existingIdx];
      const duplicateOther = managed.find(
        (c, idx) => idx !== existingIdx && c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicateOther) {
        throw new Error(`Another machinery category named "${cleanName}" already exists.`);
      }

      const oldName = existing.name;
      if (oldName.toLowerCase() !== cleanName.toLowerCase()) {
        for (const product of this.data.products) {
          if (
            product.categoryId === 'industrial-machinery' &&
            String(product.subcategory || '').trim().toLowerCase() === oldName.toLowerCase()
          ) {
            product.subcategory = cleanName;
            product.updatedAt = now;
            product.updatedBy = actorName;
            reassignedProductsCount += 1;
          }
        }
      }

      savedCat = {
        ...existing,
        name: cleanName,
        slug: slugifyMachineryCategory(cleanName),
        description: payload.description !== undefined ? String(payload.description).trim() : existing.description,
        active: payload.active !== undefined ? Boolean(payload.active) : existing.active,
        displayOrder:
          payload.displayOrder !== undefined && Number.isFinite(Number(payload.displayOrder))
            ? Number(payload.displayOrder)
            : existing.displayOrder,
        updatedAt: now,
        updatedBy: actorName,
      };
      managed[existingIdx] = savedCat;
    } else {
      const maxOrder = managed.reduce((max, c) => Math.max(max, c.displayOrder || 0), 0);
      const slug = slugifyMachineryCategory(cleanName);
      savedCat = {
        id: `im-cat-${slug}-${Date.now().toString(36)}`,
        name: cleanName,
        slug,
        description: payload.description ? String(payload.description).trim() : undefined,
        active: payload.active !== undefined ? Boolean(payload.active) : true,
        displayOrder:
          payload.displayOrder !== undefined && Number.isFinite(Number(payload.displayOrder))
            ? Number(payload.displayOrder)
            : maxOrder + 1,
        productCount: 0,
        updatedAt: now,
        updatedBy: actorName,
      };
      managed.push(savedCat);
    }

    this.data.industrialMachineryCategories = managed
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
      .map((c, idx) => ({ ...c, displayOrder: idx + 1 }));

    await this.addAuditLog(
      actorName,
      actorRole,
      existingIdx >= 0 ? 'INDUSTRIAL_CATEGORY_UPDATED' : 'INDUSTRIAL_CATEGORY_CREATED',
      'IndustrialMachineryCategory',
      savedCat.id,
      `${existingIdx >= 0 ? 'Updated' : 'Created'} Industrial Machinery category "${savedCat.name}" (active=${savedCat.active}, reassigned=${reassignedProductsCount}).`
    );
    await this.persist();

    const refreshed = this.getIndustrialMachineryCategories(true);
    const refreshedSaved = refreshed.find((c) => c.id === savedCat.id) || savedCat;
    return {
      category: refreshedSaved,
      categories: refreshed,
      reassignedProductsCount,
    };
  }

  public async reorderIndustrialMachineryCategories(
    orderedIds: string[],
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<IndustrialMachineryCategoryRecord[]> {
    const managed = buildManagedMachineryCategories(
      this.data.industrialMachineryCategories,
      this.data.products
    );
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));

    const now = new Date().toISOString();
    let tail = orderedIds.length + 1;
    const updated = managed
      .map((c) => {
        const nextOrder = orderMap.get(c.id) ?? tail++;
        return { ...c, displayOrder: nextOrder, updatedAt: now, updatedBy: actorName };
      })
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
      .map((c, idx) => ({ ...c, displayOrder: idx + 1 }));

    this.data.industrialMachineryCategories = updated;
    await this.addAuditLog(
      actorName,
      actorRole,
      'INDUSTRIAL_CATEGORIES_REORDERED',
      'IndustrialMachineryCategory',
      'reorder',
      `Reordered ${updated.length} Industrial Machinery categories.`
    );
    await this.persist();
    return this.getIndustrialMachineryCategories(true);
  }

  public async deleteIndustrialMachineryCategory(
    id: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ deletedId: string; categories: IndustrialMachineryCategoryRecord[] }> {
    const managed = buildManagedMachineryCategories(
      this.data.industrialMachineryCategories,
      this.data.products
    );
    const target = managed.find((c) => c.id === id);
    if (!target) {
      throw new Error('Machinery category not found.');
    }
    const assignedCount = this.data.products.filter(
      (p) =>
        p.categoryId === 'industrial-machinery' &&
        !p.archived &&
        String(p.subcategory || '').trim().toLowerCase() === target.name.toLowerCase()
    ).length;
    if (assignedCount > 0) {
      throw new Error(
        `Cannot delete "${target.name}" while ${assignedCount} product(s) are assigned to it. Reassign or deactivate instead.`
      );
    }

    this.data.industrialMachineryCategories = managed
      .filter((c) => c.id !== id)
      .map((c, idx) => ({ ...c, displayOrder: idx + 1 }));

    await this.addAuditLog(
      actorName,
      actorRole,
      'INDUSTRIAL_CATEGORY_DELETED',
      'IndustrialMachineryCategory',
      id,
      `Deleted empty Industrial Machinery category "${target.name}".`
    );
    await this.persist();
    return { deletedId: id, categories: this.getIndustrialMachineryCategories(true) };
  }

  public searchIndustrialMachinery(
    params: IndustrialMachinerySearchParams
  ): IndustrialMachinerySearchResponse {
    return queryIndustrialMachinery(
      this.data.products,
      this.data.industrialMachineryCategories,
      params
    );
  }

  // =========================================================================
  // COMPLETE ADMIN RECORD MANAGEMENT: HISTORY, LINKS, ARCHIVE/RESTORE & CRUD
  // =========================================================================

  public recordEntityHistory(entry: {
    entityType: RecordEntityType;
    entityId: string;
    recordLabel: string;
    action: RecordHistoryAction;
    actorId?: string;
    actorName: string;
    actorRole: string;
    reason?: string;
    summary: string;
    changes: RecordFieldDiff[];
  }): RecordHistoryEntry {
    if (!Array.isArray(this.data.recordHistory)) {
      this.data.recordHistory = [];
    }
    const created: RecordHistoryEntry = {
      id: `rh-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.recordHistory.unshift(created);
    if (this.data.recordHistory.length > 2500) {
      this.data.recordHistory = this.data.recordHistory.slice(0, 2500);
    }
    return created;
  }

  public getRecordHistory(filters?: {
    entityType?: RecordEntityType;
    entityId?: string;
    limit?: number;
  }): RecordHistoryEntry[] {
    const list = Array.isArray(this.data.recordHistory) ? this.data.recordHistory : [];
    const filtered = list.filter((item) => {
      if (filters?.entityType && item.entityType !== filters.entityType) return false;
      if (filters?.entityId && item.entityId !== filters.entityId) return false;
      return true;
    });
    const limit = Math.max(1, Math.min(500, Number(filters?.limit) || 100));
    return filtered.slice(0, limit);
  }

  public getRecordLinkSummary(entityType: RecordEntityType, entityId: string): RecordLinkSummary | null {
    const links: RecordLinkItem[] = [];
    let record: any = null;

    if (entityType === 'invoice') {
      record = this.data.invoices.find((i) => i.id === entityId);
      if (!record) return null;
      const linkedChallans = (this.data.deliveryChallans || []).filter(
        (c) => c.invoiceId === entityId || c.referenceInvoiceNo === record.invoiceNumber
      );
      if (linkedChallans.length > 0) {
        links.push({
          entityType: 'Delivery Challan',
          count: linkedChallans.length,
          references: linkedChallans.map((c) => c.challanNumber),
          blocksHardDelete: true,
          message: `Linked to ${linkedChallans.length} Delivery Challan(s).`,
        });
      }
      const linkedPayments = (this.data.paymentEntries || []).filter(
        (p) => p.referenceType === 'Invoice' && (p.referenceId === entityId || p.referenceNumber === record.invoiceNumber)
      );
      if (linkedPayments.length > 0) {
        links.push({
          entityType: 'Payment Ledger',
          count: linkedPayments.length,
          references: linkedPayments.map((p) => `${p.utrOrRef} (₹${p.amount})`),
          blocksHardDelete: true,
          message: `Linked to ${linkedPayments.length} confirmed payment entry(s).`,
        });
      }
      const linkedNotes = (this.data.creditDebitNotes || []).filter(
        (n) => n.referenceInvoiceNumber === record.invoiceNumber
      );
      if (linkedNotes.length > 0) {
        links.push({
          entityType: 'Credit / Debit Note',
          count: linkedNotes.length,
          references: linkedNotes.map((n) => n.noteNumber),
          blocksHardDelete: true,
          message: `Linked to ${linkedNotes.length} GST Credit/Debit Note(s).`,
        });
      }
    } else if (entityType === 'quotation') {
      record = this.data.quotations.find((q) => q.id === entityId);
      if (!record) return null;
      const linkedInvoices = this.data.invoices.filter(
        (i) => i.quotationId === entityId || i.id === record.convertedInvoiceId
      );
      if (linkedInvoices.length > 0) {
        links.push({
          entityType: 'GST Invoice',
          count: linkedInvoices.length,
          references: linkedInvoices.map((i) => i.invoiceNumber),
          blocksHardDelete: true,
          message: `Converted to ${linkedInvoices.length} GST Invoice(s).`,
        });
      }
      const linkedOrders = this.data.orders.filter(
        (o) => o.id === record.convertedOrderId || (o.notes || '').includes(record.quotationNumber)
      );
      if (linkedOrders.length > 0) {
        links.push({
          entityType: 'Sales Order',
          count: linkedOrders.length,
          references: linkedOrders.map((o) => o.orderNumber),
          blocksHardDelete: true,
          message: `Converted to ${linkedOrders.length} Sales Order(s).`,
        });
      }
    } else if (entityType === 'challan') {
      record = (this.data.deliveryChallans || []).find((c) => c.id === entityId);
      if (!record) return null;
      if (record.invoiceId || record.referenceInvoiceNo) {
        links.push({
          entityType: 'GST Invoice',
          count: 1,
          references: [record.referenceInvoiceNo || record.invoiceId],
          blocksHardDelete: true,
          message: `Dispatched against GST Invoice ${record.referenceInvoiceNo || record.invoiceId}.`,
        });
      }
    } else if (entityType === 'supplier') {
      record = this.data.suppliers.find((s) => s.id === entityId);
      if (!record) return null;
      const linkedPOs = this.data.purchaseOrders.filter((p) => p.supplierId === entityId);
      if (linkedPOs.length > 0) {
        links.push({
          entityType: 'Purchase Order',
          count: linkedPOs.length,
          references: linkedPOs.map((p) => p.poNumber),
          blocksHardDelete: true,
          message: `Linked to ${linkedPOs.length} Purchase Order(s).`,
        });
      }
    } else if (entityType === 'purchase_order') {
      record = this.data.purchaseOrders.find((p) => p.id === entityId);
      if (!record) return null;
      const linkedPays = (this.data.paymentEntries || []).filter(
        (pe) => pe.referenceType === 'PurchaseOrder' && (pe.referenceId === entityId || pe.referenceNumber === record.poNumber)
      );
      if (linkedPays.length > 0) {
        links.push({
          entityType: 'Payment Ledger',
          count: linkedPays.length,
          references: linkedPays.map((p) => `${p.utrOrRef} (₹${p.amount})`),
          blocksHardDelete: true,
          message: `Linked to ${linkedPays.length} supplier payment entry(s).`,
        });
      }
    } else if (entityType === 'expense') {
      record = (this.data.expenses || []).find((e) => e.id === entityId);
      if (!record) return null;
    } else if (entityType === 'payment_entry') {
      record = (this.data.paymentEntries || []).find((p) => p.id === entityId);
      if (!record) return null;
      if (record.referenceNumber) {
        links.push({
          entityType: record.referenceType,
          count: 1,
          references: [record.referenceNumber],
          blocksHardDelete: true,
          message: `Linked to ${record.referenceType} ${record.referenceNumber}.`,
        });
      }
    } else if (entityType === 'credit_debit_note') {
      record = (this.data.creditDebitNotes || []).find((n) => n.id === entityId);
      if (!record) return null;
    } else if (entityType === 'stock_movement') {
      record = (this.data.stockMovements || []).find((m) => m.id === entityId);
      if (!record) return null;
    } else if (entityType === 'crm_lead') {
      record = this.data.crmLeads.find((l) => l.id === entityId);
      if (!record) return null;
      const matchingQuotes = this.data.quotations.filter(
        (q) =>
          (q.email && record.email && q.email.toLowerCase() === record.email.toLowerCase()) ||
          (q.phone && record.phone && q.phone === record.phone)
      );
      if (matchingQuotes.length > 0) {
        links.push({
          entityType: 'Quotation',
          count: matchingQuotes.length,
          references: matchingQuotes.map((q) => q.quotationNumber),
          blocksHardDelete: false,
          message: `${matchingQuotes.length} quotation(s) share this customer's contact details.`,
        });
      }
    } else if (entityType === 'customer') {
      record = (this.data.customers || []).find((c) => c.id === entityId);
      if (!record) return null;
      const emailLc = String(record.email || '').toLowerCase();
      const linkedOrders = this.data.orders.filter(
        (o) => String(o.customer?.email || '').toLowerCase() === emailLc
      );
      if (linkedOrders.length > 0) {
        links.push({
          entityType: 'Sales Order',
          count: linkedOrders.length,
          references: linkedOrders.map((o) => o.orderNumber),
          blocksHardDelete: true,
          message: `Customer has ${linkedOrders.length} linked Sales Order(s).`,
        });
      }
      const linkedInvoices = this.data.invoices.filter(
        (i) => i.customerId === entityId || String(i.email || '').toLowerCase() === emailLc
      );
      if (linkedInvoices.length > 0) {
        links.push({
          entityType: 'GST Invoice',
          count: linkedInvoices.length,
          references: linkedInvoices.map((i) => i.invoiceNumber),
          blocksHardDelete: true,
          message: `Customer has ${linkedInvoices.length} linked GST Invoice(s).`,
        });
      }
      const linkedQuotes = this.data.quotations.filter(
        (q) => q.customerId === entityId || String(q.email || '').toLowerCase() === emailLc
      );
      if (linkedQuotes.length > 0) {
        links.push({
          entityType: 'Quotation',
          count: linkedQuotes.length,
          references: linkedQuotes.map((q) => q.quotationNumber),
          blocksHardDelete: true,
          message: `Customer has ${linkedQuotes.length} linked Quotation(s).`,
        });
      }
    } else if (entityType === 'order') {
      record = this.data.orders.find((o) => o.id === entityId);
      if (!record) return null;
      if (record.invoiceNumber) {
        links.push({
          entityType: 'GST Invoice',
          count: 1,
          references: [record.invoiceNumber],
          blocksHardDelete: true,
          message: `Linked to GST Invoice ${record.invoiceNumber}.`,
        });
      }
    } else {
      return null;
    }

    return evaluateDeletePolicy(entityType, record, links);
  }

  // --- Draft Invoice Delete (Finalized invoices STRICTLY blocked) ---
  public async deleteDraftInvoice(
    invoiceId: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{ deletedId: string; invoiceNumber: string }> {
    const idx = this.data.invoices.findIndex((i) => i.id === invoiceId);
    if (idx < 0) {
      throw new Error('Invoice not found.');
    }
    const inv = this.data.invoices[idx];
    if (!inv.isDraft && inv.status !== 'Draft') {
      throw new Error(
        'Finalized or issued GST invoices cannot be permanently deleted. Use Controlled Cancellation or issue a Credit Note instead.'
      );
    }
    this.data.invoices.splice(idx, 1);
    this.recordEntityHistory({
      entityType: 'invoice',
      entityId: inv.id,
      recordLabel: inv.invoiceNumber,
      action: 'deleted',
      actorName,
      actorRole,
      summary: `Deleted unissued draft invoice ${inv.invoiceNumber} (${inv.customerName})`,
      changes: [],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'INVOICE_DRAFT_DELETED',
      'Invoice',
      inv.id,
      `Deleted draft invoice ${inv.invoiceNumber}`
    );
    await this.persist();
    return { deletedId: inv.id, invoiceNumber: inv.invoiceNumber };
  }

  // --- Quotation Archive / Restore / Safe Delete ---
  public async archiveQuotation(
    quotationId: string,
    reason = '',
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<Quotation> {
    const qt = this.getQuotationById(quotationId);
    if (!qt) throw new Error('Quotation not found.');
    const now = new Date().toISOString();
    qt.archived = true;
    qt.archivedAt = now;
    qt.archivedBy = actorName;
    qt.archiveReason = reason.trim() || 'Archived by staff';
    qt.updatedAt = now;
    qt.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'quotation',
      entityId: qt.id,
      recordLabel: qt.quotationNumber,
      action: 'archived',
      actorName,
      actorRole,
      reason: qt.archiveReason,
      summary: `Archived quotation ${qt.quotationNumber}. Reason: ${qt.archiveReason}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'No', after: 'Yes' }],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'QUOTATION_ARCHIVED',
      'Quotation',
      qt.id,
      `Archived quotation ${qt.quotationNumber}. Reason: ${qt.archiveReason}`
    );
    await this.persist();
    return qt;
  }

  public async restoreQuotation(
    quotationId: string,
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<Quotation> {
    const qt = this.getQuotationById(quotationId);
    if (!qt) throw new Error('Quotation not found.');
    const now = new Date().toISOString();
    qt.archived = false;
    qt.archivedAt = undefined;
    qt.archivedBy = undefined;
    qt.archiveReason = undefined;
    qt.updatedAt = now;
    qt.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'quotation',
      entityId: qt.id,
      recordLabel: qt.quotationNumber,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored archived quotation ${qt.quotationNumber}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'Yes', after: 'No' }],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'QUOTATION_RESTORED',
      'Quotation',
      qt.id,
      `Restored quotation ${qt.quotationNumber}`
    );
    await this.persist();
    return qt;
  }

  public async deleteQuotation(
    quotationId: string,
    reason = '',
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<{ deletedId: string; quotationNumber: string }> {
    const idx = this.data.quotations.findIndex((q) => q.id === quotationId);
    if (idx < 0) throw new Error('Quotation not found.');
    const qt = this.data.quotations[idx];
    const linkSummary = this.getRecordLinkSummary('quotation', quotationId);
    if (linkSummary && !linkSummary.allowPermanentDelete) {
      throw new Error(
        `Quotation ${qt.quotationNumber} has been converted into an Order or GST Invoice and cannot be permanently deleted. Archive it instead to preserve linked history.`
      );
    }
    this.data.quotations.splice(idx, 1);
    this.recordEntityHistory({
      entityType: 'quotation',
      entityId: qt.id,
      recordLabel: qt.quotationNumber,
      action: 'deleted',
      actorName,
      actorRole,
      reason: reason.trim() || undefined,
      summary: `Permanently deleted unconverted quotation ${qt.quotationNumber} (${qt.customerName})`,
      changes: [],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'QUOTATION_DELETED',
      'Quotation',
      qt.id,
      `Deleted quotation ${qt.quotationNumber}${reason.trim() ? ` — Reason: ${reason.trim()}` : ''}`
    );
    await this.persist();
    return { deletedId: qt.id, quotationNumber: qt.quotationNumber };
  }

  // --- Delivery Challan Cancel / Archive / Restore ---
  public async cancelDeliveryChallan(
    challanId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<DeliveryChallan> {
    const dc = this.getDeliveryChallanById(challanId);
    if (!dc) throw new Error('Delivery Challan not found.');
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid reason (min 4 characters) is required to cancel a Delivery Challan.');
    }
    const prevStatus = dc.status;
    const now = new Date().toISOString();
    dc.status = 'Cancelled';
    dc.cancelledReason = reason.trim();
    dc.cancelledAt = now;
    dc.cancelledBy = actorName;
    dc.updatedAt = now;
    dc.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'challan',
      entityId: dc.id,
      recordLabel: dc.challanNumber,
      action: 'cancelled',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Cancelled Delivery Challan ${dc.challanNumber}. Reason: ${reason.trim()}`,
      changes: [{ field: 'status', label: 'Status', before: prevStatus, after: 'Cancelled' }],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'CHALLAN_CANCELLED',
      'DeliveryChallan',
      dc.id,
      `Cancelled Delivery Challan ${dc.challanNumber}. Reason: ${reason.trim()}`
    );
    await this.persist();
    return dc;
  }

  public async archiveDeliveryChallan(
    challanId: string,
    reason = '',
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<DeliveryChallan> {
    const dc = this.getDeliveryChallanById(challanId);
    if (!dc) throw new Error('Delivery Challan not found.');
    const now = new Date().toISOString();
    dc.archived = true;
    dc.archivedAt = now;
    dc.archivedBy = actorName;
    dc.archiveReason = reason.trim() || 'Archived by staff';
    dc.updatedAt = now;
    dc.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'challan',
      entityId: dc.id,
      recordLabel: dc.challanNumber,
      action: 'archived',
      actorName,
      actorRole,
      reason: dc.archiveReason,
      summary: `Archived Delivery Challan ${dc.challanNumber}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'No', after: 'Yes' }],
    });
    await this.addAuditLog(actorName, actorRole, 'CHALLAN_ARCHIVED', 'DeliveryChallan', dc.id, `Archived Delivery Challan ${dc.challanNumber}`);
    await this.persist();
    return dc;
  }

  public async restoreDeliveryChallan(
    challanId: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<DeliveryChallan> {
    const dc = this.getDeliveryChallanById(challanId);
    if (!dc) throw new Error('Delivery Challan not found.');
    const now = new Date().toISOString();
    dc.archived = false;
    dc.archivedAt = undefined;
    dc.archivedBy = undefined;
    dc.archiveReason = undefined;
    dc.updatedAt = now;
    dc.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'challan',
      entityId: dc.id,
      recordLabel: dc.challanNumber,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored Delivery Challan ${dc.challanNumber}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'Yes', after: 'No' }],
    });
    await this.addAuditLog(actorName, actorRole, 'CHALLAN_RESTORED', 'DeliveryChallan', dc.id, `Restored Delivery Challan ${dc.challanNumber}`);
    await this.persist();
    return dc;
  }

  // --- CRM Lead Archive / Restore / Delete + Audited Update ---
  public async updateCRMLeadAudited(
    leadId: string,
    leadData: Partial<CRMLead>,
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<CRMLead> {
    const idx = this.data.crmLeads.findIndex((l) => l.id === leadId);
    if (idx < 0) throw new Error('CRM Lead not found.');
    const prev = this.data.crmLeads[idx];
    const now = new Date().toISOString();
    const sanitized: any = { ...leadData };
    delete sanitized.actorName;
    delete sanitized.id;
    const updated: CRMLead = {
      ...prev,
      ...sanitized,
      id: prev.id,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.crmLeads[idx] = updated;
    const diffs = computeFieldDiffs(prev as any, updated as any, {
      title: 'Enquiry Title',
      contactPerson: 'Contact Person',
      companyName: 'Company Name',
      phone: 'Phone',
      email: 'Email',
      city: 'City',
      stage: 'Pipeline Stage',
      estimatedBudget: 'Estimated Budget (₹)',
      followUpDate: 'Next Follow-up',
      requirements: 'Requirements',
    });
    this.recordEntityHistory({
      entityType: 'crm_lead',
      entityId: updated.id,
      recordLabel: updated.title || updated.contactPerson,
      action: 'updated',
      actorName,
      actorRole,
      summary: `Updated CRM lead "${updated.title}" (${updated.contactPerson}, stage=${updated.stage})`,
      changes: diffs,
    });
    await this.addAuditLog(actorName, actorRole, 'CRM_LEAD_UPDATED', 'CRMLead', updated.id, `Updated lead ${updated.title}`);
    await this.persist();
    return updated;
  }

  public async archiveCRMLead(
    leadId: string,
    reason = '',
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<CRMLead> {
    const lead = this.data.crmLeads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM Lead not found.');
    const now = new Date().toISOString();
    lead.archived = true;
    lead.archivedAt = now;
    lead.archivedBy = actorName;
    lead.archiveReason = reason.trim() || 'Archived by sales team';
    lead.updatedAt = now;
    lead.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'crm_lead',
      entityId: lead.id,
      recordLabel: lead.title || lead.contactPerson,
      action: 'archived',
      actorName,
      actorRole,
      reason: lead.archiveReason,
      summary: `Archived CRM lead "${lead.title}"`,
      changes: [{ field: 'archived', label: 'Archived', before: 'No', after: 'Yes' }],
    });
    await this.addAuditLog(actorName, actorRole, 'CRM_LEAD_ARCHIVED', 'CRMLead', lead.id, `Archived CRM lead ${lead.title}`);
    await this.persist();
    return lead;
  }

  public async restoreCRMLead(
    leadId: string,
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<CRMLead> {
    const lead = this.data.crmLeads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM Lead not found.');
    const now = new Date().toISOString();
    lead.archived = false;
    lead.archivedAt = undefined;
    lead.archivedBy = undefined;
    lead.archiveReason = undefined;
    lead.updatedAt = now;
    lead.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'crm_lead',
      entityId: lead.id,
      recordLabel: lead.title || lead.contactPerson,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored CRM lead "${lead.title}"`,
      changes: [{ field: 'archived', label: 'Archived', before: 'Yes', after: 'No' }],
    });
    await this.addAuditLog(actorName, actorRole, 'CRM_LEAD_RESTORED', 'CRMLead', lead.id, `Restored CRM lead ${lead.title}`);
    await this.persist();
    return lead;
  }

  public async deleteCRMLead(
    leadId: string,
    reason = '',
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<{ deletedId: string; title: string }> {
    const idx = this.data.crmLeads.findIndex((l) => l.id === leadId);
    if (idx < 0) throw new Error('CRM Lead not found.');
    const lead = this.data.crmLeads[idx];
    this.data.crmLeads.splice(idx, 1);
    this.recordEntityHistory({
      entityType: 'crm_lead',
      entityId: lead.id,
      recordLabel: lead.title || lead.contactPerson,
      action: 'deleted',
      actorName,
      actorRole,
      reason: reason.trim() || undefined,
      summary: `Deleted CRM lead "${lead.title}" (${lead.contactPerson})`,
      changes: [],
    });
    await this.addAuditLog(actorName, actorRole, 'CRM_LEAD_DELETED', 'CRMLead', lead.id, `Deleted CRM lead ${lead.title}`);
    await this.persist();
    return { deletedId: lead.id, title: lead.title };
  }

  // --- Supplier Archive / Restore / Safe Delete ---
  public async archiveSupplier(
    supplierId: string,
    reason = '',
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<Supplier> {
    const sup = this.data.suppliers.find((s) => s.id === supplierId);
    if (!sup) throw new Error('Supplier not found.');
    const now = new Date().toISOString();
    sup.archived = true;
    sup.archivedAt = now;
    sup.archivedBy = actorName;
    sup.archiveReason = reason.trim() || 'Archived by admin';
    sup.updatedAt = now;
    sup.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'supplier',
      entityId: sup.id,
      recordLabel: sup.name,
      action: 'archived',
      actorName,
      actorRole,
      reason: sup.archiveReason,
      summary: `Archived supplier ${sup.name}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'No', after: 'Yes' }],
    });
    await this.addAuditLog(actorName, actorRole, 'SUPPLIER_ARCHIVED', 'Supplier', sup.id, `Archived supplier ${sup.name}`);
    await this.persist();
    return sup;
  }

  public async restoreSupplier(
    supplierId: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<Supplier> {
    const sup = this.data.suppliers.find((s) => s.id === supplierId);
    if (!sup) throw new Error('Supplier not found.');
    const now = new Date().toISOString();
    sup.archived = false;
    sup.archivedAt = undefined;
    sup.archivedBy = undefined;
    sup.archiveReason = undefined;
    sup.updatedAt = now;
    sup.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'supplier',
      entityId: sup.id,
      recordLabel: sup.name,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored supplier ${sup.name}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'Yes', after: 'No' }],
    });
    await this.addAuditLog(actorName, actorRole, 'SUPPLIER_RESTORED', 'Supplier', sup.id, `Restored supplier ${sup.name}`);
    await this.persist();
    return sup;
  }

  public async deleteSupplier(
    supplierId: string,
    reason = '',
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{ deletedId: string; name: string }> {
    const idx = this.data.suppliers.findIndex((s) => s.id === supplierId);
    if (idx < 0) throw new Error('Supplier not found.');
    const sup = this.data.suppliers[idx];
    const linkedPOs = this.data.purchaseOrders.filter((p) => p.supplierId === supplierId);
    if (linkedPOs.length > 0) {
      throw new Error(
        `Cannot permanently delete supplier "${sup.name}" because ${linkedPOs.length} Purchase Order(s) reference this vendor. Archive the supplier instead.`
      );
    }
    this.data.suppliers.splice(idx, 1);
    this.recordEntityHistory({
      entityType: 'supplier',
      entityId: sup.id,
      recordLabel: sup.name,
      action: 'deleted',
      actorName,
      actorRole,
      reason: reason.trim() || undefined,
      summary: `Permanently deleted supplier "${sup.name}" (no linked purchase orders)`,
      changes: [],
    });
    await this.addAuditLog(actorName, actorRole, 'SUPPLIER_DELETED', 'Supplier', sup.id, `Deleted supplier ${sup.name}`);
    await this.persist();
    return { deletedId: sup.id, name: sup.name };
  }

  // --- Purchase Order Cancel / Archive / Restore ---
  public async cancelPurchaseOrder(
    poId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<PurchaseOrder> {
    const po = this.data.purchaseOrders.find((p) => p.id === poId);
    if (!po) throw new Error('Purchase Order not found.');
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid accounting reason (min 4 characters) is required to cancel a Purchase Order.');
    }
    const prevStatus = po.status;
    if (prevStatus === 'Cancelled') return po;

    // Reverse stock update if stock had already been posted on this PO
    if (po.stockUpdated) {
      for (const item of po.items) {
        if (!item.productId || item.quantity <= 0) continue;
        const prod = this.data.products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const prevStock = prod.stockQuantity;
        const delta = po.isReturn ? item.quantity : -item.quantity;
        prod.stockQuantity = Math.max(0, prevStock + delta);
        this.appendStockMovement({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          movementType: 'Manual Adjustment',
          quantityChange: prod.stockQuantity - prevStock,
          previousStock: prevStock,
          newStock: prod.stockQuantity,
          referenceNumber: po.poNumber,
          reason: `Stock reversal for cancelled PO ${po.poNumber}: ${reason.trim()}`,
          actorName,
        });
      }
      po.stockUpdated = false;
    }

    const now = new Date().toISOString();
    po.status = 'Cancelled';
    po.cancelledReason = reason.trim();
    po.cancelledAt = now;
    po.cancelledBy = actorName;
    po.updatedAt = now;
    po.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'purchase_order',
      entityId: po.id,
      recordLabel: po.poNumber,
      action: 'cancelled',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Cancelled Purchase Order ${po.poNumber}. Reason: ${reason.trim()}`,
      changes: [{ field: 'status', label: 'Status', before: prevStatus, after: 'Cancelled' }],
    });
    await this.addAuditLog(actorName, actorRole, 'PURCHASE_CANCELLED', 'PurchaseOrder', po.id, `Cancelled PO ${po.poNumber}: ${reason.trim()}`);
    await this.persist();
    return po;
  }

  public async archivePurchaseOrder(
    poId: string,
    reason = '',
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<PurchaseOrder> {
    const po = this.data.purchaseOrders.find((p) => p.id === poId);
    if (!po) throw new Error('Purchase Order not found.');
    const now = new Date().toISOString();
    po.archived = true;
    po.archivedAt = now;
    po.archivedBy = actorName;
    po.archiveReason = reason.trim() || 'Archived by accounting';
    po.updatedAt = now;
    po.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'purchase_order',
      entityId: po.id,
      recordLabel: po.poNumber,
      action: 'archived',
      actorName,
      actorRole,
      reason: po.archiveReason,
      summary: `Archived Purchase Order ${po.poNumber}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'No', after: 'Yes' }],
    });
    await this.addAuditLog(actorName, actorRole, 'PURCHASE_ARCHIVED', 'PurchaseOrder', po.id, `Archived PO ${po.poNumber}`);
    await this.persist();
    return po;
  }

  public async restorePurchaseOrder(
    poId: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<PurchaseOrder> {
    const po = this.data.purchaseOrders.find((p) => p.id === poId);
    if (!po) throw new Error('Purchase Order not found.');
    const now = new Date().toISOString();
    po.archived = false;
    po.archivedAt = undefined;
    po.archivedBy = undefined;
    po.archiveReason = undefined;
    po.updatedAt = now;
    po.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'purchase_order',
      entityId: po.id,
      recordLabel: po.poNumber,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored Purchase Order ${po.poNumber}`,
      changes: [{ field: 'archived', label: 'Archived', before: 'Yes', after: 'No' }],
    });
    await this.addAuditLog(actorName, actorRole, 'PURCHASE_RESTORED', 'PurchaseOrder', po.id, `Restored PO ${po.poNumber}`);
    await this.persist();
    return po;
  }

  // --- Expense Edit / Void / Restore (Syncs Linked Payment Ledger) ---
  public async updateExpense(
    expenseId: string,
    payload: Partial<ExpenseRecord>,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<ExpenseRecord> {
    if (!Array.isArray(this.data.expenses)) this.data.expenses = [];
    const idx = this.data.expenses.findIndex((e) => e.id === expenseId);
    if (idx < 0) throw new Error('Expense voucher not found.');
    const prev = this.data.expenses[idx];
    if (prev.voided) {
      throw new Error('Voided expenses cannot be edited. Restore the expense first.');
    }
    const nextAmount = payload.amount !== undefined ? Number(payload.amount) : prev.amount;
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      throw new Error('Expense amount must be greater than zero.');
    }
    const now = new Date().toISOString();
    const updated: ExpenseRecord = {
      ...prev,
      date: payload.date || prev.date,
      category: payload.category || prev.category,
      description: payload.description !== undefined ? String(payload.description).trim() || prev.description : prev.description,
      amount: Number(nextAmount.toFixed(2)),
      paidTo: payload.paidTo !== undefined ? String(payload.paidTo).trim() || prev.paidTo : prev.paidTo,
      paymentMode: payload.paymentMode || prev.paymentMode,
      receiptReference: payload.receiptReference !== undefined ? String(payload.receiptReference).trim() : prev.receiptReference,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.expenses[idx] = updated;

    // Sync linked payment ledger entry so Cash/Expense books stay consistent
    const linkedPay = (this.data.paymentEntries || []).find(
      (p) => p.referenceType === 'Expense' && p.referenceId === expenseId && !p.isReversed
    );
    if (linkedPay) {
      linkedPay.date = updated.date;
      linkedPay.partyName = updated.paidTo;
      linkedPay.amount = updated.amount;
      linkedPay.paymentMode = updated.paymentMode;
      linkedPay.utrOrRef = updated.receiptReference || linkedPay.utrOrRef;
      linkedPay.notes = `${updated.category}: ${updated.description}`;
      linkedPay.updatedAt = now;
      linkedPay.updatedBy = actorName;
    }

    const diffs = computeFieldDiffs(prev as any, updated as any, {
      date: 'Date',
      category: 'Category',
      description: 'Description',
      amount: 'Amount (₹)',
      paidTo: 'Paid To',
      paymentMode: 'Payment Mode',
      receiptReference: 'Voucher / Receipt Ref',
    });
    this.recordEntityHistory({
      entityType: 'expense',
      entityId: updated.id,
      recordLabel: `${updated.category} — ${updated.paidTo}`,
      action: 'updated',
      actorName,
      actorRole,
      summary: `Updated expense "${updated.description}" (₹${updated.amount})`,
      changes: diffs,
    });
    await this.addAuditLog(actorName, actorRole, 'EXPENSE_UPDATED', 'Expense', updated.id, `Updated expense ${updated.description} (₹${updated.amount})`);
    await this.persist();
    return updated;
  }

  public async voidExpense(
    expenseId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<ExpenseRecord> {
    const exp = (this.data.expenses || []).find((e) => e.id === expenseId);
    if (!exp) throw new Error('Expense voucher not found.');
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid accounting reason (min 4 characters) is required to void an expense.');
    }
    const now = new Date().toISOString();
    exp.voided = true;
    exp.archived = true;
    exp.voidedAt = now;
    exp.voidedBy = actorName;
    exp.voidReason = reason.trim();
    exp.updatedAt = now;
    exp.updatedBy = actorName;

    // Mark linked payment entry as reversed so payment book also excludes voided voucher
    const linkedPay = (this.data.paymentEntries || []).find(
      (p) => p.referenceType === 'Expense' && p.referenceId === expenseId && !p.isReversed
    );
    if (linkedPay) {
      linkedPay.isReversed = true;
      linkedPay.reversedAt = now;
      linkedPay.reversedBy = actorName;
      linkedPay.reversalReason = `Expense voided: ${reason.trim()}`;
    }

    this.recordEntityHistory({
      entityType: 'expense',
      entityId: exp.id,
      recordLabel: `${exp.category} — ${exp.paidTo}`,
      action: 'voided',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Voided expense "${exp.description}" (₹${exp.amount}). Reason: ${reason.trim()}`,
      changes: [{ field: 'voided', label: 'Voided', before: 'No', after: 'Yes' }],
    });
    await this.addAuditLog(actorName, actorRole, 'EXPENSE_VOIDED', 'Expense', exp.id, `Voided expense ${exp.description} (₹${exp.amount}): ${reason.trim()}`);
    await this.persist();
    return exp;
  }

  public async restoreExpense(
    expenseId: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<ExpenseRecord> {
    const exp = (this.data.expenses || []).find((e) => e.id === expenseId);
    if (!exp) throw new Error('Expense voucher not found.');
    const now = new Date().toISOString();
    exp.voided = false;
    exp.archived = false;
    exp.voidedAt = undefined;
    exp.voidedBy = undefined;
    exp.voidReason = undefined;
    exp.updatedAt = now;
    exp.updatedBy = actorName;

    const linkedPay = (this.data.paymentEntries || []).find(
      (p) => p.referenceType === 'Expense' && p.referenceId === expenseId && p.isReversed
    );
    if (linkedPay) {
      linkedPay.isReversed = false;
      linkedPay.reversedAt = undefined;
      linkedPay.reversedBy = undefined;
      linkedPay.reversalReason = undefined;
    }

    this.recordEntityHistory({
      entityType: 'expense',
      entityId: exp.id,
      recordLabel: `${exp.category} — ${exp.paidTo}`,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored voided expense "${exp.description}" (₹${exp.amount})`,
      changes: [{ field: 'voided', label: 'Voided', before: 'Yes', after: 'No' }],
    });
    await this.addAuditLog(actorName, actorRole, 'EXPENSE_RESTORED', 'Expense', exp.id, `Restored expense ${exp.description}`);
    await this.persist();
    return exp;
  }

  // --- Payment Ledger Entry Edit (Metadata) & Controlled Reversal ---
  public async updatePaymentEntry(
    entryId: string,
    payload: Partial<Pick<PaymentLedgerEntry, 'date' | 'paymentMode' | 'utrOrRef' | 'notes' | 'partyName'>>,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<PaymentLedgerEntry> {
    const list = this.data.paymentEntries || [];
    const idx = list.findIndex((p) => p.id === entryId);
    if (idx < 0) throw new Error('Payment ledger entry not found.');
    const prev = list[idx];
    if (prev.isReversed) {
      throw new Error('Reversed payment entries cannot be edited.');
    }
    const now = new Date().toISOString();
    const updated: PaymentLedgerEntry = {
      ...prev,
      date: payload.date || prev.date,
      paymentMode: payload.paymentMode || prev.paymentMode,
      utrOrRef: payload.utrOrRef !== undefined ? String(payload.utrOrRef).trim() || prev.utrOrRef : prev.utrOrRef,
      notes: payload.notes !== undefined ? String(payload.notes).trim() : prev.notes,
      partyName: payload.partyName !== undefined ? String(payload.partyName).trim() || prev.partyName : prev.partyName,
      updatedAt: now,
      updatedBy: actorName,
    };
    list[idx] = updated;
    const diffs = computeFieldDiffs(prev as any, updated as any, {
      date: 'Payment Date',
      partyName: 'Party Name',
      paymentMode: 'Payment Mode',
      utrOrRef: 'UTR / Reference',
      notes: 'Notes',
    });
    this.recordEntityHistory({
      entityType: 'payment_entry',
      entityId: updated.id,
      recordLabel: `${updated.utrOrRef} (${updated.partyName})`,
      action: 'updated',
      actorName,
      actorRole,
      summary: `Updated payment reference metadata for ${updated.partyName} (₹${updated.amount})`,
      changes: diffs,
    });
    await this.addAuditLog(actorName, actorRole, 'PAYMENT_ENTRY_UPDATED', 'PaymentLedger', updated.id, `Updated payment entry ${updated.id}`);
    await this.persist();
    return updated;
  }

  public async reversePaymentEntry(
    entryId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{ original: PaymentLedgerEntry; reversalEntry: PaymentLedgerEntry }> {
    const list = this.data.paymentEntries || [];
    const orig = list.find((p) => p.id === entryId);
    if (!orig) throw new Error('Payment ledger entry not found.');
    if (orig.isReversed) {
      throw new Error('This payment entry has already been reversed.');
    }
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid accounting reason (min 4 characters) is required to reverse a payment entry.');
    }

    const now = new Date().toISOString();
    const contraType: 'Received' | 'Made' = orig.type === 'Received' ? 'Made' : 'Received';
    const reversalEntry: PaymentLedgerEntry = {
      id: `pay-rev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: now.split('T')[0],
      type: contraType,
      partyType: orig.partyType,
      partyName: orig.partyName,
      referenceType: orig.referenceType,
      referenceId: orig.referenceId,
      referenceNumber: orig.referenceNumber,
      amount: orig.amount,
      paymentMode: orig.paymentMode,
      utrOrRef: `REV-${orig.utrOrRef || orig.id}`,
      notes: `Reversal of ${orig.id}: ${reason.trim()}`,
      recordedBy: actorName,
      createdAt: now,
      reversalOfEntryId: orig.id,
    };

    orig.isReversed = true;
    orig.reversedAt = now;
    orig.reversedBy = actorName;
    orig.reversalReason = reason.trim();
    orig.reversedByEntryId = reversalEntry.id;

    list.unshift(reversalEntry);

    // Recalculate linked Invoice or Purchase Order paid balances
    if (orig.referenceType === 'Invoice' && (orig.referenceId || orig.referenceNumber)) {
      const inv = this.data.invoices.find(
        (i) => i.id === orig.referenceId || i.invoiceNumber === orig.referenceNumber
      );
      if (inv && inv.status !== 'Cancelled' && inv.status !== 'Draft') {
        const nextPaid = Math.max(0, Number((Number(inv.paidAmount || 0) - orig.amount).toFixed(2)));
        inv.paidAmount = nextPaid;
        inv.status = nextPaid <= 0 ? 'Unpaid' : nextPaid >= inv.grandTotal - 0.005 ? 'Paid' : 'Partially Paid';
        inv.updatedAt = now;
        inv.updatedBy = actorName;
      }
    } else if (orig.referenceType === 'PurchaseOrder' && (orig.referenceId || orig.referenceNumber)) {
      const po = this.data.purchaseOrders.find(
        (p) => p.id === orig.referenceId || p.poNumber === orig.referenceNumber
      );
      if (po) {
        const nextPaid = Math.max(0, Number((Number(po.paidAmount || 0) - orig.amount).toFixed(2)));
        po.paidAmount = nextPaid;
        po.paymentStatus = nextPaid <= 0 ? 'Unpaid' : nextPaid >= po.totalAmount - 0.005 ? 'Paid' : 'Partially Paid';
        po.updatedAt = now;
        po.updatedBy = actorName;
      }
    }

    this.recordEntityHistory({
      entityType: 'payment_entry',
      entityId: orig.id,
      recordLabel: `${orig.utrOrRef} (${orig.partyName})`,
      action: 'reversed',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Reversed payment entry ₹${orig.amount} (${orig.partyName}) via contra entry ${reversalEntry.id}`,
      changes: [{ field: 'isReversed', label: 'Reversed', before: 'No', after: `Yes (${reversalEntry.id})` }],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_ENTRY_REVERSED',
      'PaymentLedger',
      orig.id,
      `Reversed payment ₹${orig.amount} for ${orig.partyName}. Reason: ${reason.trim()}`
    );
    await this.persist();
    return { original: orig, reversalEntry };
  }

  // --- Credit / Debit Note Edit & Controlled Cancel ---
  public async updateCreditDebitNote(
    noteId: string,
    payload: Partial<CreditDebitNote>,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<CreditDebitNote> {
    const list = this.data.creditDebitNotes || [];
    const idx = list.findIndex((n) => n.id === noteId);
    if (idx < 0) throw new Error('Credit/Debit Note not found.');
    const prev = list[idx];
    if (prev.status === 'Cancelled') {
      throw new Error('Cancelled notes cannot be edited.');
    }
    const taxable = payload.taxableAmount !== undefined ? Number(payload.taxableAmount) : prev.taxableAmount;
    if (!Number.isFinite(taxable) || taxable <= 0) {
      throw new Error('Taxable amount must be greater than zero.');
    }
    const gstRate = payload.gstRate !== undefined ? Number(payload.gstRate) : prev.gstRate;
    const gstAmount = Number(((taxable * gstRate) / 100).toFixed(2));
    const totalAmount = Number((taxable + gstAmount).toFixed(2));
    const now = new Date().toISOString();

    const updated: CreditDebitNote = {
      ...prev,
      date: payload.date || prev.date,
      partyName: payload.partyName !== undefined ? String(payload.partyName).trim() || prev.partyName : prev.partyName,
      partyGstin: payload.partyGstin !== undefined ? String(payload.partyGstin).trim().toUpperCase() : prev.partyGstin,
      referenceInvoiceNumber:
        payload.referenceInvoiceNumber !== undefined ? String(payload.referenceInvoiceNumber).trim() : prev.referenceInvoiceNumber,
      reason: payload.reason !== undefined ? String(payload.reason).trim() || prev.reason : prev.reason,
      taxableAmount: Number(taxable.toFixed(2)),
      gstRate,
      gstAmount,
      totalAmount,
      status: payload.status && payload.status !== 'Cancelled' ? payload.status : prev.status,
      updatedAt: now,
      updatedBy: actorName,
    };
    list[idx] = updated;
    const diffs = computeFieldDiffs(prev as any, updated as any, {
      date: 'Date',
      partyName: 'Party Name',
      partyGstin: 'Party GSTIN',
      referenceInvoiceNumber: 'Ref Invoice #',
      reason: 'Reason',
      taxableAmount: 'Taxable Amount (₹)',
      gstRate: 'GST %',
      totalAmount: 'Total Amount (₹)',
      status: 'Status',
    });
    this.recordEntityHistory({
      entityType: 'credit_debit_note',
      entityId: updated.id,
      recordLabel: updated.noteNumber,
      action: 'updated',
      actorName,
      actorRole,
      summary: `Updated ${updated.noteType} ${updated.noteNumber} (₹${updated.totalAmount})`,
      changes: diffs,
    });
    await this.addAuditLog(actorName, actorRole, 'CREDIT_DEBIT_NOTE_UPDATED', 'CreditDebitNote', updated.id, `Updated ${updated.noteNumber}`);
    await this.persist();
    return updated;
  }

  public async cancelCreditDebitNote(
    noteId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<CreditDebitNote> {
    const note = (this.data.creditDebitNotes || []).find((n) => n.id === noteId);
    if (!note) throw new Error('Credit/Debit Note not found.');
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid accounting reason (min 4 characters) is required to cancel a GST Note.');
    }
    const prevStatus = note.status;
    const now = new Date().toISOString();
    note.status = 'Cancelled';
    note.cancelledReason = reason.trim();
    note.cancelledAt = now;
    note.cancelledBy = actorName;
    note.updatedAt = now;
    note.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'credit_debit_note',
      entityId: note.id,
      recordLabel: note.noteNumber,
      action: 'cancelled',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Cancelled ${note.noteType} ${note.noteNumber}. Reason: ${reason.trim()}`,
      changes: [{ field: 'status', label: 'Status', before: prevStatus, after: 'Cancelled' }],
    });
    await this.addAuditLog(actorName, actorRole, 'CREDIT_DEBIT_NOTE_CANCELLED', 'CreditDebitNote', note.id, `Cancelled ${note.noteNumber}: ${reason.trim()}`);
    await this.persist();
    return note;
  }

  // --- Stock Movement Controlled Reversal ---
  public async reverseStockMovement(
    movementId: string,
    reason: string,
    actorName = 'Accountant',
    actorRole = 'accountant'
  ): Promise<{ product: Product; original: StockMovementRecord; reversal: StockMovementRecord }> {
    const list = this.data.stockMovements || [];
    const orig = list.find((m) => m.id === movementId);
    if (!orig) throw new Error('Stock movement entry not found.');
    if (orig.isReversed) {
      throw new Error('This stock movement entry has already been reversed.');
    }
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid inventory reason (min 4 characters) is required to reverse a stock entry.');
    }
    const prod = this.data.products.find((p) => p.id === orig.productId);
    if (!prod) throw new Error('Linked product not found.');

    const prevStock = prod.stockQuantity;
    const compensatingDelta = -orig.quantityChange;
    const newStock = Math.max(0, prevStock + compensatingDelta);
    prod.stockQuantity = newStock;
    prod.availability = newStock <= 0 ? 'Out of Stock' : 'In Stock';
    prod.updatedAt = new Date().toISOString();
    prod.updatedBy = actorName;

    const reversal = this.appendStockMovement({
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      movementType: 'Manual Adjustment',
      quantityChange: newStock - prevStock,
      previousStock: prevStock,
      newStock,
      referenceNumber: orig.referenceNumber || orig.id,
      warehouseLocation: orig.warehouseLocation,
      reason: `Reversal of ${orig.id}: ${reason.trim()}`,
      actorName,
      reversalOfMovementId: orig.id,
    });
    orig.isReversed = true;
    orig.reversedByMovementId = reversal.id;

    this.recordEntityHistory({
      entityType: 'stock_movement',
      entityId: orig.id,
      recordLabel: `${orig.sku} (${orig.movementType})`,
      action: 'reversed',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Reversed stock movement ${orig.id} for ${orig.sku} (${prevStock} → ${newStock})`,
      changes: [{ field: 'stockQuantity', label: 'Product Stock', before: String(prevStock), after: String(newStock) }],
    });
    await this.addAuditLog(actorName, actorRole, 'STOCK_MOVEMENT_REVERSED', 'Inventory', prod.id, `Reversed stock entry ${orig.id} on ${prod.sku}`);
    await this.persist();
    return { product: prod, original: orig, reversal };
  }

  // --- Admin Customer Master Management ---
  private resolveCustomerStatus(c: CustomerAccount): CustomerAccountStatus {
    if (c.accountStatus) return c.accountStatus;
    if (c.archived) return 'Deleted / Archived';
    return c.isActive === false ? 'Inactive' : 'Active';
  }

  private getCustomerLastActivity(c: CustomerAccount): string | undefined {
    const candidates = [
      c.lastActivityAt,
      c.lastLoginAt,
      c.updatedAt,
      c.createdAt,
    ].filter(Boolean) as string[];
    for (const o of this.data.orders || []) {
      if (String(o.customer?.email || '').toLowerCase() === String(c.email || '').toLowerCase()) {
        candidates.push(o.createdAt, o.updatedAt || '');
      }
    }
    const valid = candidates.filter(Boolean).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return valid[0];
  }

  public listAdminCustomers(): Array<
    Omit<CustomerAccount, 'passwordHash'> & {
      ordersCount: number;
      invoicesCount: number;
      quotationsCount: number;
      totalOrderValue: number;
      effectiveStatus: CustomerAccountStatus;
      lastActivityAt?: string;
    }
  > {
    return (this.data.customers || []).map((c) => {
      const emailLc = String(c.email || '').toLowerCase();
      const custOrders = this.data.orders.filter(
        (o) => String(o.customer?.email || '').toLowerCase() === emailLc
      );
      const custInvoices = this.data.invoices.filter(
        (i) => i.customerId === c.id || String(i.email || '').toLowerCase() === emailLc
      );
      const custQuotes = this.data.quotations.filter(
        (q) => q.customerId === c.id || String(q.email || '').toLowerCase() === emailLc
      );
      const { passwordHash: _omit, ...safeCustomer } = c;
      return {
        ...safeCustomer,
        ordersCount: custOrders.length,
        invoicesCount: custInvoices.length,
        quotationsCount: custQuotes.length,
        totalOrderValue: custOrders.reduce((s, o) => s + Number(o.netPayable || 0), 0),
        effectiveStatus: this.resolveCustomerStatus(c),
        lastActivityAt: this.getCustomerLastActivity(c),
      };
    });
  }

  public async updateAdminCustomer(
    customerId: string,
    payload: Partial<CustomerAccount> & { reason?: string },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<Omit<CustomerAccount, 'passwordHash'>> {
    const idx = (this.data.customers || []).findIndex((c) => c.id === customerId);
    if (idx < 0) throw new Error('Customer account not found.');
    const prev = this.data.customers[idx];
    const now = new Date().toISOString();

    // --- Validation & duplicate prevention (email / phone) ---
    const nextEmail = payload.email !== undefined ? String(payload.email).trim().toLowerCase() : prev.email;
    if (payload.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (nextEmail && nextEmail !== prev.email) {
      const dupEmail = (this.data.customers || []).find(
        (c) => c.id !== customerId && String(c.email || '').toLowerCase() === nextEmail
      );
      if (dupEmail) throw new Error('Another customer already uses this email address.');
    }

    const nextPhone = payload.phone !== undefined ? String(payload.phone).trim() : prev.phone;
    if (payload.phone !== undefined && nextPhone) {
      const digits = nextPhone.replace(/[^0-9]/g, '');
      if (digits.length > 0 && (digits.length < 7 || digits.length > 15)) {
        throw new Error('Please enter a valid mobile number (7–15 digits).');
      }
      if (digits.length >= 7 && nextPhone !== prev.phone) {
        const dupPhone = (this.data.customers || []).find(
          (c) => c.id !== customerId && String(c.phone || '').replace(/[^0-9]/g, '') === digits
        );
        if (dupPhone) throw new Error('Another customer already uses this mobile number.');
      }
    }

    const nextGstin = payload.gstin !== undefined ? String(payload.gstin).trim().toUpperCase() : prev.gstin;
    if (payload.gstin !== undefined && nextGstin) {
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(nextGstin)) {
        throw new Error('Enter a valid 15-character GSTIN (e.g. 10ABCDE1234F1Z5).');
      }
      if (nextGstin !== (prev.gstin || '').toUpperCase()) {
        const dupGst = (this.data.customers || []).find(
          (c) => c.id !== customerId && String(c.gstin || '').toUpperCase() === nextGstin
        );
        if (dupGst) throw new Error('Another customer already uses this GSTIN.');
      }
    }

    const nextPan = payload.panNumber !== undefined ? String(payload.panNumber).trim().toUpperCase() : prev.panNumber;
    if (payload.panNumber !== undefined && nextPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(nextPan)) {
      throw new Error('Enter a valid PAN number (e.g. ABCDE1234F).');
    }

    const pickStr = (key: keyof CustomerAccount, prevVal: string | undefined): string | undefined =>
      payload[key] !== undefined ? String(payload[key] ?? '').trim() : prevVal;

    // Never allow password via this path — Super Admin must use the secure reset flow.
    const updated: CustomerAccount = {
      ...prev,
      name: payload.name !== undefined ? (String(payload.name).trim() || prev.name) : prev.name,
      email: nextEmail || prev.email,
      phone: nextPhone || prev.phone,
      altPhone: pickStr('altPhone', prev.altPhone),
      dateOfBirth: pickStr('dateOfBirth', prev.dateOfBirth),
      companyName: pickStr('companyName', prev.companyName),
      businessType: pickStr('businessType', prev.businessType),
      gstin: nextGstin,
      panNumber: nextPan,
      businessAddress: pickStr('businessAddress', prev.businessAddress),
      billingAddress: pickStr('billingAddress', prev.billingAddress),
      shippingAddress: pickStr('shippingAddress', prev.shippingAddress),
      state: pickStr('state', prev.state),
      district: pickStr('district', prev.district),
      city: pickStr('city', prev.city),
      pinCode: pickStr('pinCode', prev.pinCode),
      customerCategory: (payload.customerCategory ?? prev.customerCategory) as CustomerAccount['customerCategory'],
      designation: pickStr('designation', prev.designation),
      department: pickStr('department', prev.department),
      notes: payload.notes !== undefined ? String(payload.notes).trim() : prev.notes,
      updatedAt: now,
      updatedBy: actorName,
    };
    // Do not copy across passwordHash changes; preserve prev hash explicitly.
    updated.passwordHash = prev.passwordHash;
    this.data.customers[idx] = updated;

    const diffs = computeFieldDiffs(prev as any, updated as any, {
      name: 'Full Name',
      email: 'Email Address',
      phone: 'Mobile Number',
      altPhone: 'Alternate Mobile Number',
      dateOfBirth: 'Date of Birth',
      companyName: 'Company / Firm Name',
      businessType: 'Business Type',
      gstin: 'GST Number',
      panNumber: 'PAN Number',
      businessAddress: 'Business Address',
      billingAddress: 'Billing Address',
      shippingAddress: 'Shipping Address',
      state: 'State',
      district: 'District',
      city: 'City',
      pinCode: 'PIN Code',
      customerCategory: 'Customer Category',
      designation: 'Designation',
      department: 'Department',
      notes: 'Administrative Notes',
      profilePhotoUrl: 'Profile Photo',
    });
    if (diffs.length === 0) {
      const { passwordHash: _omitNoDiff, ...safeNoDiff } = updated;
      void _omitNoDiff;
      return safeNoDiff;
    }
    this.recordEntityHistory({
      entityType: 'customer',
      entityId: updated.id,
      recordLabel: updated.name,
      action: 'updated',
      actorId: undefined,
      actorName,
      actorRole,
      reason: payload.reason ? String(payload.reason).trim() : undefined,
      summary: `Updated customer profile ${updated.name} (${updated.email})`,
      changes: diffs,
    });
    await this.addAuditLog(actorName, actorRole, 'CUSTOMER_UPDATED', 'Customer', updated.id, `Updated customer ${updated.name}: ${diffs.map((d) => d.label).join(', ')}`);
    await this.persist();
    const { passwordHash: _omit, ...safeCustomer } = updated;
    return safeCustomer;
  }

  /** Sets the account status (Active/Inactive/Suspended/Pending Verification) and enforces access. */
  public async setAdminCustomerStatus(
    customerId: string,
    status: CustomerAccountStatus,
    reason = '',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<Omit<CustomerAccount, 'passwordHash'>> {
    const cust = (this.data.customers || []).find((c) => c.id === customerId);
    if (!cust) throw new Error('Customer account not found.');
    const prevStatus = this.resolveCustomerStatus(cust);
    const now = new Date().toISOString();

    if (status === 'Deleted / Archived') {
      cust.archived = true;
      cust.archivedAt = now;
      cust.archivedBy = actorName;
      cust.archiveReason = reason.trim() || 'Archived by admin';
      cust.isActive = false;
    } else {
      cust.archived = false;
      cust.accountStatus = status;
      cust.isActive = status === 'Active';
    }
    cust.statusReason = reason.trim() || undefined;
    cust.statusUpdatedAt = now;
    cust.statusUpdatedBy = actorName;
    cust.updatedAt = now;
    cust.updatedBy = actorName;

    // Suspended / Inactive / Archived accounts must not keep active sessions.
    if (status !== 'Active') {
      for (const [token, sess] of Object.entries(this.data.sessions || {})) {
        if (sess && sess.userId === cust.id) delete (this.data.sessions as any)[token];
      }
    }

    this.recordEntityHistory({
      entityType: 'customer',
      entityId: cust.id,
      recordLabel: cust.name,
      action: status === 'Deleted / Archived' ? 'archived' : 'status_changed',
      actorName,
      actorRole,
      reason: reason.trim() || undefined,
      summary: `Account status changed from ${prevStatus} to ${status}`,
      changes: [
        { field: 'accountStatus', label: 'Account Status', before: prevStatus, after: status },
      ],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'CUSTOMER_STATUS_UPDATED',
      'Customer',
      cust.id,
      `Customer ${cust.name} status set to ${status}${reason ? ` (${reason})` : ''}`
    );
    await this.persist();
    const { passwordHash: _omit, ...safeCustomer } = cust;
    return safeCustomer;
  }

  public async archiveAdminCustomer(
    customerId: string,
    reason = '',
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<Omit<CustomerAccount, 'passwordHash'>> {
    return this.setAdminCustomerStatus(customerId, 'Deleted / Archived', reason, actorName, actorRole);
  }

  public async restoreAdminCustomer(
    customerId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<Omit<CustomerAccount, 'passwordHash'>> {
    const cust = (this.data.customers || []).find((c) => c.id === customerId);
    if (!cust) throw new Error('Customer account not found.');
    const now = new Date().toISOString();
    const prevStatus = this.resolveCustomerStatus(cust);
    cust.archived = false;
    cust.accountStatus = 'Active';
    cust.isActive = true;
    cust.archivedAt = undefined;
    cust.archivedBy = undefined;
    cust.archiveReason = undefined;
    cust.statusReason = undefined;
    cust.statusUpdatedAt = now;
    cust.statusUpdatedBy = actorName;
    cust.updatedAt = now;
    cust.updatedBy = actorName;

    this.recordEntityHistory({
      entityType: 'customer',
      entityId: cust.id,
      recordLabel: cust.name,
      action: 'restored',
      actorName,
      actorRole,
      summary: `Restored customer account ${cust.name}`,
      changes: [
        { field: 'archived', label: 'Archived', before: 'Yes', after: 'No' },
        { field: 'accountStatus', label: 'Account Status', before: prevStatus, after: 'Active' },
      ],
    });
    await this.addAuditLog(actorName, actorRole, 'CUSTOMER_RESTORED', 'Customer', cust.id, `Restored customer ${cust.name}`);
    await this.persist();
    const { passwordHash: _omit, ...safeCustomer } = cust;
    return safeCustomer;
  }

  // --- Admin Sales Order Permitted Details Update & Controlled Cancel ---
  public async updateAdminOrderDetails(
    orderId: string,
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
    },
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<Order> {
    const idx = this.data.orders.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new Error('Order not found.');
    const prev = this.data.orders[idx];
    if (prev.orderStatus === 'Delivered' || prev.deliveryStatus === 'Delivered' || prev.deliveredAt) {
      throw new Error(
        `Order ${prev.orderNumber} is Delivered and locked. Normal processing details cannot be modified; manage issues through the Complaint workflow.`
      );
    }
    const now = new Date().toISOString();
    const prevSnapshot = {
      fullName: prev.customer.fullName,
      companyName: prev.customer.companyName,
      phone: prev.customer.phone,
      street: prev.customer.street,
      city: prev.customer.city,
      state: prev.customer.state,
      pincode: prev.customer.pinCode,
      gstin: prev.customer.gstin,
      trackingCourier: prev.trackingCourier,
      trackingNumber: prev.trackingNumber,
      estimatedDeliveryDate: prev.estimatedDeliveryDate,
      notes: prev.notes,
    };

    const updated: Order = {
      ...prev,
      customer: {
        ...prev.customer,
        fullName: payload.fullName !== undefined ? String(payload.fullName).trim() || prev.customer.fullName : prev.customer.fullName,
        companyName: payload.companyName !== undefined ? String(payload.companyName).trim() : prev.customer.companyName,
        phone: payload.phone !== undefined ? String(payload.phone).trim() || prev.customer.phone : prev.customer.phone,
        street: payload.street !== undefined ? String(payload.street).trim() : prev.customer.street,
        city: payload.city !== undefined ? String(payload.city).trim() : prev.customer.city,
        state: payload.state !== undefined ? String(payload.state).trim() : prev.customer.state,
        pinCode: payload.pincode !== undefined ? String(payload.pincode).trim() : prev.customer.pinCode,
        gstin: payload.gstin !== undefined ? String(payload.gstin).trim().toUpperCase() : prev.customer.gstin,
      },
      trackingCourier: payload.trackingCourier !== undefined ? String(payload.trackingCourier).trim() : prev.trackingCourier,
      trackingNumber: payload.trackingNumber !== undefined ? String(payload.trackingNumber).trim() : prev.trackingNumber,
      estimatedDeliveryDate:
        payload.estimatedDeliveryDate !== undefined ? String(payload.estimatedDeliveryDate).trim() : prev.estimatedDeliveryDate,
      notes: payload.notes !== undefined ? String(payload.notes).trim() : prev.notes,
      updatedAt: now,
      updatedBy: actorName,
    };
    this.data.orders[idx] = updated;

    const afterSnapshot = {
      fullName: updated.customer.fullName,
      companyName: updated.customer.companyName,
      phone: updated.customer.phone,
      street: updated.customer.street,
      city: updated.customer.city,
      state: updated.customer.state,
      pincode: updated.customer.pinCode,
      gstin: updated.customer.gstin,
      trackingCourier: updated.trackingCourier,
      trackingNumber: updated.trackingNumber,
      estimatedDeliveryDate: updated.estimatedDeliveryDate,
      notes: updated.notes,
    };
    const diffs = computeFieldDiffs(prevSnapshot, afterSnapshot, {
      fullName: 'Customer Name',
      companyName: 'Company',
      phone: 'Phone',
      street: 'Shipping Street',
      city: 'City',
      state: 'State',
      pincode: 'PIN Code',
      gstin: 'GSTIN',
      trackingCourier: 'Courier Partner',
      trackingNumber: 'Tracking / LR #',
      estimatedDeliveryDate: 'Estimated Delivery',
      notes: 'Order Notes',
    });
    this.recordEntityHistory({
      entityType: 'order',
      entityId: updated.id,
      recordLabel: updated.orderNumber,
      action: 'updated',
      actorName,
      actorRole,
      summary: `Updated details on Order ${updated.orderNumber}`,
      changes: diffs,
    });
    await this.addAuditLog(actorName, actorRole, 'ORDER_DETAILS_UPDATED', 'Order', updated.id, `Updated details on Order ${updated.orderNumber}`);
    await this.persist();
    return updated;
  }

  public async cancelAdminOrder(
    orderId: string,
    reason: string,
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<Order> {
    const order = this.data.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found.');
    if (order.orderStatus === 'Delivered' || order.deliveryStatus === 'Delivered' || order.deliveredAt) {
      throw new Error(
        `Order ${order.orderNumber} is Delivered and locked. It cannot be cancelled; register a complaint or use a permitted archive/delete action instead.`
      );
    }
    if (!reason || reason.trim().length < 4) {
      throw new Error('A valid cancellation reason (min 4 characters) is required to cancel an order.');
    }
    const prevStatus = order.orderStatus;
    const now = new Date().toISOString();
    order.orderStatus = 'Cancelled';
    order.cancelledReason = reason.trim();
    order.cancelledAt = now;
    order.cancelledBy = actorName;
    order.updatedAt = now;
    order.updatedBy = actorName;
    order.statusHistory = [
      ...(order.statusHistory || []),
      {
        id: `sh-${Date.now()}`,
        status: 'Cancelled',
        previousStatus: prevStatus,
        updatedBy: actorName,
        updatedAt: now,
        note: `Order cancelled: ${reason.trim()}`,
      },
    ];

    this.recordEntityHistory({
      entityType: 'order',
      entityId: order.id,
      recordLabel: order.orderNumber,
      action: 'cancelled',
      actorName,
      actorRole,
      reason: reason.trim(),
      summary: `Cancelled Sales Order ${order.orderNumber}. Reason: ${reason.trim()}`,
      changes: [{ field: 'orderStatus', label: 'Order Status', before: prevStatus, after: 'Cancelled' }],
    });
    await this.addAuditLog(actorName, actorRole, 'ORDER_CANCELLED', 'Order', order.id, `Cancelled Order ${order.orderNumber}: ${reason.trim()}`);
    await this.persist();
    return order;
  }

  /**
   * Permanently (hard) delete a sales order.
   *
   * SUPER_ADMIN: may delete ANY order regardless of fulfillment/payment status
   * (Pending Payment, Payment Submitted, Confirmed, Processing, Dispatched, Delivered,
   * Cancelled, Failed…). All dependent/child records tied to that order are removed or
   * detached in the same atomic mutation of the database so nothing throws a constraint
   * error and the order never reappears after a restart:
   *   • order items / embedded statusHistory / emailNotifications (inside the order row)
   *   • GST invoice(s) linked to this order (`invoice.orderId`) + their payment-ledger
   *     entries (paymentEntries with referenceType 'Invoice' & that invoice id/number)
   *   • central payment transactions linked to this order (`tx.orderId` / `tx.orderNumber`)
   *     and their refunds
   *   • delivery challans linked to this order
   *   • order-specific realtime/record history rows for this order id
   * Customer accounts, products, stock and other orders are NEVER touched.
   *
   * Non-super-admin roles keep the existing invoice-linked guard (cancel instead).
   */
  /**
   * Customer "Delete order" — soft hide from the customer's own Order History only.
   * The order + its finance/invoice/payment records are preserved for staff & audit.
   */
  public async hideOrderForCustomer(
    orderId: string,
    customerEmail: string,
    actorName = 'Customer'
  ): Promise<{ orderId: string; orderNumber: string; hiddenForCustomerAt: string }> {
    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) throw new Error('Order not found.');
    if (!isCustomerOrderOwner(order, customerEmail)) {
      throw new Error('Access denied for this order.');
    }
    const now = new Date().toISOString();
    order.hiddenForCustomerAt = now;
    order.updatedAt = now;
    order.updatedBy = actorName;
    await this.addAuditLog(
      actorName,
      'customer',
      'ORDER_HIDDEN_FOR_CUSTOMER',
      'Order',
      order.id,
      `Customer removed order ${order.orderNumber} from their Order History (record kept for staff).`
    );
    await this.persist();
    return { orderId: order.id, orderNumber: order.orderNumber, hiddenForCustomerAt: now };
  }

  /**
   * Customer "Delete Order" — soft deletion of the customer's OWN order record.
   *
   * The order, its invoice, payment ledger entries and audit trail are NEVER hard-deleted:
   *   • `customerDeletedAt` stamps the order as deleted by the customer;
   *   • `hiddenForCustomerAt` hides it from the customer's own order list immediately;
   *   • the record stays available to staff (Admin Orders list / reports / audit).
   *
   * Business rules (enforced here AND in the route):
   *   • only the customer who owns the order can delete it (email match, case-insensitive);
   *   • orders already shipped/dispatched, in transit, delivered or otherwise completed
   *     (confirmed/processing/invoice generated) can NOT be deleted;
   *   • an order with an active complaint can NOT be deleted until the complaint is closed.
   */
  public async deleteOrderForCustomer(
    orderId: string,
    customerEmail: string,
    actorName = 'Customer'
  ): Promise<{
    orderId: string;
    orderNumber: string;
    deletedAt: string;
    deletedBy: string;
    method: 'soft_delete';
  }> {
    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) throw new Error('Order not found.');
    if (!isCustomerOrderOwner(order, customerEmail)) {
      throw new Error('Access denied for this order.');
    }
    const blockReason = this.getCustomerOrderDeleteBlockReason(order);
    if (blockReason) throw new Error(blockReason);

    const now = new Date().toISOString();
    order.customerDeletedAt = now;
    order.customerDeletedBy = actorName;
    order.hiddenForCustomerAt = order.hiddenForCustomerAt || now;
    order.updatedAt = now;
    order.updatedBy = actorName;
    order.statusHistory = [
      ...(order.statusHistory || []),
      {
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        status: order.orderStatus,
        previousStatus: order.orderStatus,
        updatedAt: now,
        updatedBy: actorName,
        note: 'Order deleted by customer (soft delete — record retained for finance & audit).',
      },
    ];
    this.recordEntityHistory({
      entityType: 'order',
      entityId: order.id,
      recordLabel: order.orderNumber,
      action: 'deleted',
      actorName,
      actorRole: 'customer',
      summary: `Customer deleted their order ${order.orderNumber} (soft delete — record preserved for staff).`,
      changes: [{ field: 'customerDeletedAt', label: 'Deleted By Customer', before: '', after: now }],
    });
    await this.complaints.logDeletion({
      entityType: 'order',
      entityId: order.id,
      recordLabel: order.orderNumber,
      action: 'soft_delete',
      actorId: '',
      actorName,
      actorRole: 'customer',
      reason: 'Customer deleted order from Order History (soft delete — record preserved)',
    });
    await this.addAuditLog(
      actorName,
      'customer',
      'ORDER_DELETED_BY_CUSTOMER',
      'Order',
      order.id,
      `Customer deleted order ${order.orderNumber} (soft delete — record kept for staff, invoices and payments remain intact).`
    );
    await this.persist();
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      deletedAt: now,
      deletedBy: actorName,
      method: 'soft_delete',
    };
  }

  /**
   * Returns a customer-facing reason when this order can NOT be deleted by its owner,
   * or null when deletion is allowed. Shared by the DB mutation and the API route.
   */
  public getCustomerOrderDeleteBlockReason(order: Order): string | null {
    return getCustomerOrderDeleteBlockReasonPolicy(order);
  }

  public async restoreHiddenOrderForCustomer(
    orderId: string,
    customerEmail: string,
    actorName = 'Customer'
  ): Promise<{ orderId: string; orderNumber: string }> {
    const order = this.data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) throw new Error('Order not found.');
    if (!isCustomerOrderOwner(order, customerEmail)) {
      throw new Error('Access denied for this order.');
    }
    delete order.hiddenForCustomerAt;
    delete order.customerDeletedAt;
    delete order.customerDeletedBy;
    order.updatedAt = new Date().toISOString();
    await this.addAuditLog(
      actorName,
      'customer',
      'ORDER_RESTORED_FOR_CUSTOMER',
      'Order',
      order.id,
      `Customer restored order ${order.orderNumber} to their Order History.`
    );
    await this.persist();
    return { orderId: order.id, orderNumber: order.orderNumber };
  }

  public async deleteAdminOrder(
    orderId: string,
    reason = '',
    actorName = 'Sales Manager',
    actorRole = 'sales_manager'
  ): Promise<{
    deletedId: string;
    orderNumber: string;
    removedInvoices: number;
    removedPaymentTransactions: number;
    removedChallans: number;
    removedPaymentEntries: number;
  }> {
    const idx = this.data.orders.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new Error('Order not found.');
    const order = this.data.orders[idx];
    const isSuperAdmin = actorRole === 'super_admin' || actorRole === 'admin';

    // ---- Financial & legal record protection (Module 7.2) ----
    // A routine Delete must never erase GST invoices, payments, refunds or tax
    // records. When the order has linked financial records, it must be archived /
    // cancelled with an audit reason instead of silently hard-deleted. A deliberate
    // `reason` is required to bypass this guard.
    const hasLinkedComplaints = (this.data.complaints || []).some((c) => c.orderId === order.id && !c.archived);
    const hasLinkedRefunds = (this.data.refundRequests || []).some((r) => r.orderId === order.id);
    const hasLinkedPaymentHistory = Boolean(
      order.invoiceId ||
        order.invoiceNumber ||
        (this.data.invoices || []).some((inv) => inv.orderId === order.id || ((inv as any).orderNumber && (inv as any).orderNumber === order.orderNumber)) ||
        (this.data.centralPaymentTransactions || []).some((t) => t.orderId === order.id || (t.orderNumber && t.orderNumber === order.orderNumber)) ||
        (this.data.paymentEntries || []).some(
          (pe) =>
            (pe.referenceType === 'Order' && (String(pe.referenceId || '') === order.id || String(pe.referenceNumber || '') === order.orderNumber)) ||
            (pe.referenceType === 'Invoice' && (String(pe.referenceNumber || '') === String(order.invoiceNumber || '')))
        )
    );
    if (hasLinkedPaymentHistory || hasLinkedRefunds || hasLinkedComplaints) {
      if (!isSuperAdmin) {
        throw new Error(
          `Order ${order.orderNumber} is linked to protected financial or complaint records and cannot be deleted by your role. Use Archive / Cancel with a documented reason, or contact Super Admin.`
        );
      }
      // Super Admin hard delete of financially-linked order requires explicit reason + audit log
      if (!reason || reason.trim().length < 4) {
        throw new Error(
          `Order ${order.orderNumber} has linked invoice/payment/refund/complaint records. Enter a documented reason (min 4 characters) to proceed; original values and audit trails are preserved in Record History.`
        );
      }
    }

    if (!isSuperAdmin) {
      const linkSummary = this.getRecordLinkSummary('order', orderId);
      if (linkSummary && !linkSummary.allowPermanentDelete) {
        throw new Error(
          `Order ${order.orderNumber} is linked to GST Invoice ${order.invoiceNumber || ''} and cannot be permanently deleted. Cancel the order instead to preserve statutory billing records.`
        );
      }
    }

    // --- Dependent-record cleanup (ordered: children → parent) ---
    const linkedInvoiceKeys = new Set<string>();
    if (order.invoiceId) linkedInvoiceKeys.add(String(order.invoiceId));
    if (order.invoiceNumber) linkedInvoiceKeys.add(String(order.invoiceNumber));

    const invoices = this.data.invoices || [];
    const matchingInvoices = invoices.filter((inv) => {
      const byOrderId = inv.orderId && inv.orderId === order.id;
      const byOrderNumber = (inv as any).orderNumber && (inv as any).orderNumber === order.orderNumber;
      const byKey =
        (order.invoiceId && inv.id === order.invoiceId) ||
        (order.invoiceNumber && inv.invoiceNumber === order.invoiceNumber);
      return Boolean(byOrderId || byOrderNumber || byKey);
    });
    matchingInvoices.forEach((inv) => {
      linkedInvoiceKeys.add(String(inv.id));
      linkedInvoiceKeys.add(String(inv.invoiceNumber));
    });

    // Payment-ledger entries pointing at a deleted invoice
    const paymentEntries = this.data.paymentEntries || [];
    const removedPaymentEntries = paymentEntries.filter(
      (pe) =>
        (pe.referenceType === 'Invoice' &&
          (linkedInvoiceKeys.has(String(pe.referenceId || '')) || linkedInvoiceKeys.has(String(pe.referenceNumber || '')))) ||
        (pe.referenceType === 'Order' &&
          (String(pe.referenceId || '') === order.id || String(pe.referenceNumber || '') === order.orderNumber))
    );
    if (removedPaymentEntries.length > 0) {
      const ids = new Set(removedPaymentEntries.map((pe) => pe.id));
      this.data.paymentEntries = paymentEntries.filter((pe) => !ids.has(pe.id));
    }

    // Central payment transactions (and their refunds) for this order
    const txs = this.data.centralPaymentTransactions || [];
    const matchingTxs = txs.filter((tx) => {
      const byOrder = (tx.orderId && tx.orderId === order.id) || (tx.orderNumber && tx.orderNumber === order.orderNumber);
      const byInvoice = tx.invoiceId && linkedInvoiceKeys.has(String(tx.invoiceId));
      return Boolean(byOrder || byInvoice);
    });
    if (matchingTxs.length > 0) {
      const txIds = new Set(matchingTxs.map((tx) => tx.id));
      const txNumbers = new Set(matchingTxs.map((tx) => tx.transactionId));
      this.data.centralPaymentTransactions = txs.filter((tx) => !txIds.has(tx.id));
      const refunds = this.data.centralPaymentRefunds || [];
      this.data.centralPaymentRefunds = refunds.filter(
        (r) => !txIds.has(r.internalTransactionId) && !txNumbers.has(r.transactionId)
      );
    }

    // Delivery challans linked to this order
    const challans = this.data.deliveryChallans || [];
    const matchingChallans = challans.filter(
      (c) =>
        (c.orderId && c.orderId === order.id) ||
        ((c as any).referenceOrderNo && (c as any).referenceOrderNo === order.orderNumber)
    );

    // Remove the order row (items/statusHistory/emailNotifications are embedded in it)
    this.data.orders.splice(idx, 1);

    if (matchingInvoices.length > 0) {
      const invIds = new Set(matchingInvoices.map((i) => i.id));
      this.data.invoices = (this.data.invoices || []).filter((i) => !invIds.has(i.id));
    }
    if (matchingChallans.length > 0) {
      const chIds = new Set(matchingChallans.map((c) => c.id));
      this.data.deliveryChallans = (this.data.deliveryChallans || []).filter((c) => !chIds.has(c.id));
    }

    // Order-scoped record history entries (keep the deletion summary we add below)
    if (Array.isArray(this.data.recordHistory)) {
      this.data.recordHistory = this.data.recordHistory.filter(
        (h: any) => !(h.entityId === order.id && (h.entityType === 'order' || h.entityType === 'invoice'))
      );
    }

    this.recordEntityHistory({
      entityType: 'order',
      entityId: order.id,
      recordLabel: order.orderNumber,
      action: 'deleted',
      actorName,
      actorRole,
      reason: reason.trim() || undefined,
      summary: isSuperAdmin
        ? `SUPER_ADMIN permanently deleted sales order ${order.orderNumber} (${order.customer?.fullName || 'customer'}). Removed ${matchingInvoices.length} invoice(s), ${matchingTxs.length} payment transaction(s), ${matchingChallans.length} challan(s), ${removedPaymentEntries.length} ledger entr${removedPaymentEntries.length === 1 ? 'y' : 'ies'}.`
        : `Permanently deleted sales order ${order.orderNumber} (${order.customer?.fullName || 'customer'})`,
      changes: [],
    });
    await this.addAuditLog(
      actorName,
      actorRole,
      'ORDER_DELETED',
      'Order',
      order.id,
      `Deleted sales order ${order.orderNumber} [status: ${order.orderStatus}, payment: ${order.paymentStatus}]${reason.trim() ? ` — Reason: ${reason.trim()}` : ''}`
    );
    await this.persist();
    return {
      deletedId: order.id,
      orderNumber: order.orderNumber,
      removedInvoices: matchingInvoices.length,
      removedPaymentTransactions: matchingTxs.length,
      removedChallans: matchingChallans.length,
      removedPaymentEntries: removedPaymentEntries.length,
    };
  }
}

export const db = new PersistentDatabase();



