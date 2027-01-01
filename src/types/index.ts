export type CategoryId =
  | 'food-truck'
  | 'train-themes-resto'
  | 'cooking-range'
  | 'refrigerator-range'
  | 'display-range'
  | 'table-trolly-range'
  | 'washing-range'
  | 'dining-range'
  | 'bakery-range'
  | 'storage-range'
  | 'bar-range'
  | 'food-serving-range'
  | 'site-work'
  | 'fastfood-chat-counter'
  | 'miscellaneous'
  | 'ice-cream-machine'
  | 'industrial-machinery'
  | 'custom-fabrication';

export interface Category {
  id: CategoryId | string;
  name: string;
  slug: string;
  description: string;
  itemCount: number;
  iconName?: string;
  bannerImage: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductDocumentAsset {
  id: string;
  title: string;
  category: 'Specification Sheet' | 'Brochure' | 'CAD Drawing' | 'User Manual' | 'Certificate' | 'Other';
  url: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt: string;
  uploadedBy: string;
}

export type ProductStatusValue = 'Active' | 'Inactive' | 'Draft';

export type ProductHistoryEventType =
  | 'Product Created'
  | 'Product Updated'
  | 'Price Changed'
  | 'Image Replaced'
  | 'Dimensions Changed'
  | 'Stock Adjusted'
  | 'Product Archived'
  | 'Product Restored'
  | '3D Model Updated'
  | 'Status Changed';

export interface ProductHistoryEntry {
  id: string;
  timestamp: string;
  productId: string;
  productName: string;
  sku: string;
  eventType: ProductHistoryEventType;
  actorName: string;
  actorRole: string;
  summary: string;
  changes?: Array<{
    field: string;
    from: string;
    to: string;
  }>;
}

export interface ProductReferenceSummary {
  productId: string;
  invoicesCount: number;
  quotationsCount: number;
  ordersCount: number;
  purchaseOrdersCount: number;
  challansCount: number;
  totalReferences: number;
  canHardDelete: boolean;
  sampleDocuments: string[];
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  modelNumber: string;
  categoryId: CategoryId | string;
  categoryName: string;
  subcategory?: string;
  brand?: string;
  hsnCode: string;
  price: number; // in INR (0 if Price on Request)
  discountPrice?: number;
  gstRate: number; // e.g. 18
  discountPercent?: number;
  isQuotationOnly?: boolean;
  purchaseMode?: 'add_to_cart' | 'price_on_request' | 'request_quote';
  priceDisplaySetting?: 'show_price' | 'price_on_request' | 'enquiry_only';
  materialGrade: string; // e.g. 'SS 304 (Food Grade)'
  dimensions: string; // Size/dimensions e.g. "48 x 30 x 34 inches"
  size?: string;
  lengthValue?: number;
  breadthValue?: number;
  heightValue?: number;
  dimensionUnit?: 'mm' | 'cm' | 'inch' | 'ft' | 'm';
  capacity?: string;
  powerFuelType: string;
  motorPower?: string;
  powerSupply?: string;
  weight?: string;
  sheetThickness: string; // e.g. "16 SWG (1.5mm)"
  warrantyMonths: number;
  warranty?: string;
  openingStock?: number;
  stockQuantity: number;
  reservedStock?: number;
  availableStock?: number;
  lowStockThreshold: number;
  warehouseLocation?: string;
  availability?: 'In Stock' | 'Made to Order' | 'Available in 7-10 Days' | 'Out of Stock';
  shippingInfo?: string;
  installation?: string;
  seoTitle?: string;
  seoDescription?: string;
  searchableKeywords?: string[];
  visibility?: 'Published' | 'Unpublished' | 'Draft';
  productStatus?: ProductStatusValue;
  unit?: string; // Nos, Set, Unit
  purchaseCost?: number;
  featured?: boolean;
  newArrival?: boolean;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
  // Ice cream plant specific fields
  plantType?: 'small' | 'medium' | 'both' | 'vending';
  plantSection?: 'mix_prep' | 'freezing' | 'filling' | 'hardening' | 'utilities' | 'vending';
  classification?: 'essential' | 'optional' | 'utility';
  supportedCapacities?: string[];
  sortOrder?: number;
  shortDescription?: string;
  otherDetails?: string;
  models?: ProductModelOption[];
  description: string;
  specifications: Record<string, string>;
  images: string[];
  thumbnailUrl?: string;
  galleryImages?: string[];
  demoVideoUrl?: string;
  demoVideoPosterUrl?: string;
  mediaFitMode?: MediaFitMode;
  mediaFocalPoint?: string;
  documents?: ProductDocumentAsset[];
  // 3D Showroom & 3D Setup Planner metadata (admin-editable)
  showroomEnabled?: boolean;
  showroomOrder?: number;
  finish?: string;
  model3dUrl?: string;
  model3dName?: string;
  model3dSizeBytes?: number;
  model3dArchetype?: Equipment3DArchetype;
  proceduralModelId?: 'range' | 'pulverizer' | 'softy';
  plannerEnabled?: boolean;
  plannerCategory?: string;
  plannerDimensions?: {
    lengthM?: number;
    widthM?: number;
    heightM?: number;
    minLengthM?: number;
    maxLengthM?: number;
    minWidthM?: number;
    maxWidthM?: number;
    minHeightM?: number;
    maxHeightM?: number;
    allowResize?: boolean;
    allowRotate?: boolean;
    allowDuplicate?: boolean;
    dimensionsVerified?: boolean;
    operatingClearanceM?: number;
  };
  createdBy?: string;
  updatedBy?: string;
  updatedAt?: string;
  createdAt?: string;
}

export type Equipment3DArchetype =
  | 'cooking_range'
  | 'chinese_wok'
  | 'tandoor'
  | 'deep_fryer'
  | 'griddle_plate'
  | 'tilting_pan'
  | 'bain_marie'
  | 'refrigerator_single'
  | 'refrigerator_double'
  | 'deep_freezer'
  | 'undercounter_fridge'
  | 'display_chiller'
  | 'work_table'
  | 'prep_machine'
  | 'sink_unit'
  | 'dishwasher'
  | 'exhaust_hood'
  | 'storage_rack'
  | 'wall_shelf'
  | 'cabinet'
  | 'trolley'
  | 'display_counter'
  | 'bakery_oven'
  | 'proofer'
  | 'ice_cream_machine'
  | 'food_truck'
  | 'train_resto'
  | 'dining_table'
  | 'industrial_machine';

export interface ProductModelOption {
  id: string;
  name: string;
  capacity?: string;
  price?: number;
  priceOnRequest?: boolean;
  paymentConfig?: QuotationPaymentConfig;
  advancePaidAmount?: number;
  advancePaymentStatus?: CentralDocumentPaymentStatus;
  notes?: string;
}

export interface IceCreamProcessStage {
  id: string;
  stageNumber: number;
  name: string;
  title?: string;
  description: string;
  iconName?: string;
  imageUrl?: string;
  equipmentExamples?: string;
  temperature?: string;
  pressure?: string;
  duration?: string;
  equipmentUsed?: string;
}

export interface ComparisonRow {
  id: string;
  feature: string;
  smallPlant: string;
  mediumPlant: string;
}

export interface IceCreamComparisonData {
  title: string;
  rows: ComparisonRow[];
  note: string;
}

export interface IceCreamPlantInquiry {
  fullName: string;
  companyName?: string;
  email: string;
  phone: string;
  city: string;
  state?: string;
  plantScale: 'small' | 'medium' | 'custom';
  plannedCapacity?: string;
  selectedProductIds?: string[];
  timeline?: string;
  notes?: string;
  customerName?: string;
  plantType?: 'small' | 'medium' | 'custom';
  expectedCapacity?: string;
  productTypes?: string[];
  automationLevel?: string;
  availableSpace?: string;
  budgetRange?: string;
  requiredMachinery?: string[];
  additionalRequirements?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Address {
  fullName: string;
  companyName?: string;
  gstin?: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string; // Indian state e.g. Gujarat, Maharashtra, Delhi
  stateCode?: string;
  pinCode: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  modelNumber: string;
  hsnCode: string;
  size?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  gstRate: number;
  totalTaxable: number;
  totalGst: number;
  totalAmount: number;
}

export type OrderStatus =
  | 'Pending Payment'
  | 'Payment Submitted'
  | 'Payment Under Review'
  | 'Payment Approved'
  | 'Payment Rejected'
  | 'Confirmed'
  | 'Processing'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus =
  | 'Unpaid'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Refunded';

/**
 * Separate, independent delivery lifecycle derived from order status + timeline.
 * Delivery status NEVER implies payment status and vice-versa.
 */
export type DeliveryLifecycleStatus =
  | 'Not Ready'
  | 'Processing'
  | 'Ready for Dispatch'
  | 'Dispatched'
  | 'In Transit'
  | 'Delivered'
  | 'Delivery Confirmed';

export interface OrderStatusHistoryEntry {
  id: string;
  status: OrderStatus;
  previousStatus?: OrderStatus;
  updatedAt: string;
  updatedBy: string;
  note?: string;
  trackingCourier?: string;
  trackingNumber?: string;
  estimatedDeliveryDate?: string;
  emailNotificationId?: string;
}

export type EmailDeliveryStatus = 'Sent' | 'Logged (SMTP Not Configured)' | 'Failed';

export interface OrderEmailNotification {
  id: string;
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  bodyText: string;
  sentAt: string;
  triggeredBy: string;
  deliveryStatus: EmailDeliveryStatus;
  providerMessageId?: string;
  errorMessage?: string;
}

export interface OrderRealtimeEvent {
  type:
    | 'order:created'
    | 'order:status_changed'
    | 'order:updated'
    | 'order:email_sent'
    | 'payment:verified'
    | 'payment:rejected'
    | 'payment:submitted'
    | 'invoice:updated'
    | 'delivery:updated'
    // Administration, staff, inventory & catalogue change events (staff-scoped)
    | 'staff:updated'
    | 'administration:updated'
    | 'product:updated'
    | 'stock:updated'
    | 'catalogue:updated'
    // Complaint & refund workflow events
    | 'complaint:updated'
    | 'complaint:notification'
    | 'refund:updated';
  order?: Order;
  invoice?: Invoice;
  statusEntry?: OrderStatusHistoryEntry;
  emailNotification?: OrderEmailNotification;
  complaint?: ComplaintRecord;
  actorName?: string;
  /** Owner email used by the realtime hub to route customer-scoped events. */
  customerEmail?: string;
  timestamp: string;
}

export interface PaymentProof {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  amount: number;
  utrNumber: string;
  paymentMethod: 'UPI' | 'NEFT' | 'RTGS' | 'IMPS' | 'Razorpay' | 'Direct Bank Transfer';
  screenshotUrl?: string;
  submittedAt: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  adminNotes?: string;
}

export interface Order {
  id: string;
  orderNumber: string; // e.g. KK-ORD-2026-001
  createdAt: string;
  updatedAt?: string;
  customer: Address;
  deliveryDetails?: {
    customerName: string;
    deliveryAddress: string;
    gstin?: string;
    stateName: string;
    stateCode: string;
    vehicleNumber?: string;
    mobileNumber: string;
  };
  items: OrderItem[];
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalGst: number;
  shippingCharge: number;
  grossAmount: number;
  netPayable: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProof?: PaymentProof;
  trackingCourier?: string;
  trackingNumber?: string;
  estimatedDeliveryDate?: string;
  confirmedAt?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  deliveryStatus?: DeliveryLifecycleStatus;
  deliveredBy?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  emailNotifications?: OrderEmailNotification[];
  lastNotificationSentAt?: string;
  lastNotificationStatus?: EmailDeliveryStatus;
  invoiceId?: string;
  invoiceNumber?: string;
  challanId?: string;
  challanNumber?: string;
  notes?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  updatedBy?: string;
  /** ISO timestamp when the customer chose "Remove from My Orders" (hides from the
   *  customer's list only — staff still see the full record for finance/audit). */
  hiddenForCustomerAt?: string;
  /** ISO timestamp when the customer deleted this order (soft delete). The record,
   *  invoice and payment rows are preserved for staff/audit; only the customer's
   *  own order list hides it. */
  customerDeletedAt?: string;
  /** Name of the customer who deleted the order. */
  customerDeletedBy?: string;
  /** Delivered orders are locked for normal processing. Admin permission can unlock only the complaint window. */
  deliveryLocked?: boolean;
}

export interface QuotationItem {
  productId?: string;
  description: string;
  size?: string;
  sku?: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent?: number;
  gstRate: number;
  taxableAmount: number;
  totalAmount: number;
}

export type DocumentKind = 'invoice' | 'quotation' | 'challan';

export type DocumentTaxMode = 'auto' | 'cgst_sgst' | 'igst' | 'exempt';

export interface DocumentSignatureAsset {
  id: string;
  label: string;
  role:
    | 'Authorized Signatory'
    | 'Accountant'
    | 'Managing Director'
    | 'Company Stamp / Seal'
    | 'Additional Approved';
  signerName?: string;
  imageUrl: string;
  isStamp?: boolean;
  isEnabled: boolean;
  isApproved: boolean;
  isDefaultFor?: {
    invoice?: boolean;
    quotation?: boolean;
    challan?: boolean;
  };
  position: 'left' | 'center' | 'right';
  widthPx: number;
  heightPx: number;
  uploadedBy: string;
  uploadedAt: string;
  updatedAt: string;
}

export interface DocumentTermsClause {
  id: string;
  text: string;
  enabled: boolean;
  order: number;
}

export interface DocumentTermsTemplate {
  id: string;
  name: string;
  category:
    | 'Standard Invoice'
    | 'Standard Quotation'
    | 'Delivery Challan'
    | 'Project-Based'
    | 'Machinery Supply'
    | 'Installation'
    | 'Custom';
  appliesTo: DocumentKind[];
  items: DocumentTermsClause[];
  isDefaultFor?: {
    invoice?: boolean;
    quotation?: boolean;
    challan?: boolean;
  };
  archived?: boolean;
  isArchived?: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface BankAccountProfile {
  id: string;
  label: string;
  bankName: string;
  branch: string;
  accountHolder: string;
  accountNumber: string;
  ifscCode: string;
  upiId?: string;
  qrCodeUrl?: string;
  isDefaultForInvoice?: boolean;
  isDefaultForQuotation?: boolean;
  showOnChallanByDefault?: boolean;
  isActive: boolean;
  updatedAt: string;
}

export interface DocumentNumberingSeries {
  prefix: string;
  separator: string;
  includeFinancialYear: boolean;
  financialYearFormat: 'YYYY-YY' | 'YY-YY';
  paddingDigits: number;
  nextSequence: number;
}

export interface DocumentNumberingConfig {
  invoice: DocumentNumberingSeries;
  quotation: DocumentNumberingSeries;
  challan: DocumentNumberingSeries;
}

export interface DocumentTemplateFieldVisibility {
  showLogo: boolean;
  showGstin: boolean;
  showManufacturingAddress: boolean;
  showAllOffices: boolean;
  showWebsite: boolean;
  showEmail: boolean;
  showPhone: boolean;
  showTime: boolean;
  showPoNumber: boolean;
  showVehicleNumber: boolean;
  showStateCode: boolean;
  showDeliveryAddress: boolean;
  showSizeColumn: boolean;
  showHsnColumn: boolean;
  showUnitColumn: boolean;
  showDiscountColumn: boolean;
  showTaxRateColumn: boolean;
  showTaxBreakdown: boolean;
  showOtherCharges: boolean;
  showRoundOff: boolean;
  showAmountInWords: boolean;
  showTerms: boolean;
  showExtraNote: boolean;
  showBankDetails: boolean;
  showUpiQr: boolean;
  showSignature: boolean;
  showStamp: boolean;
  showSalesperson: boolean;
  showReferenceNumber: boolean;
}

export interface DocumentTemplateConfig {
  id: string;
  name: string;
  documentType: DocumentKind;
  isDefault: boolean;
  isPublished: boolean;
  version: number;
  title: string;
  subtitle?: string;
  logoUrlOverride?: string;
  titleBarColor: string;
  titleBarTextColor: string;
  sectionHeaderColor: string;
  sectionHeaderTextColor: string;
  tableHeaderColor: string;
  tableHeaderTextColor: string;
  totalHighlightColor: string;
  totalHighlightTextColor: string;
  borderColor: string;
  fontFamily: string;
  fontSizePx: number;
  headerHeightPx: number;
  headerAlignment: 'left' | 'center' | 'split';
  textAlignment: 'left' | 'center';
  borderWidthPx: number;
  pageSize: 'A4' | 'Letter';
  pageMarginMm: number;
  sectionSpacingPx: number;
  columnWidths: {
    sNo: number;
    description: number;
    size: number;
    hsn: number;
    qty: number;
    price: number;
    amount: number;
  };
  signaturePosition: 'left' | 'center' | 'right';
  signatureWidthPx: number;
  signatureHeightPx: number;
  stampWidthPx: number;
  termsPosition: 'above-bank' | 'side-by-side' | 'below-bank';
  extraNotePosition: 'below-terms' | 'above-terms' | 'bottom';
  bankDetailsPosition: 'bottom' | 'left-of-totals' | 'hidden';
  fields: DocumentTemplateFieldVisibility;
  defaultSignatureId?: string;
  defaultStampId?: string;
  defaultTermsTemplateId?: string;
  defaultBankAccountId?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface DocumentRenderSnapshot {
  capturedAt: string;
  capturedBy: string;
  pdfReference: string;
  companyProfile: {
    companyName: string;
    tagline?: string;
    logoUrl?: string;
    gstin: string;
    panNumber?: string;
    manufacturingUnitAddress: string;
    corporateOfficeAddress?: string;
    branchOfficeAddress?: string;
    email: string;
    phone: string;
    altPhone?: string;
    website?: string;
    state?: string;
  };
  template: DocumentTemplateConfig;
  signature?: {
    id: string;
    label: string;
    role: string;
    signerName?: string;
    imageUrl: string;
    position: 'left' | 'center' | 'right';
    widthPx: number;
    heightPx: number;
  };
  stamp?: {
    id: string;
    label: string;
    imageUrl: string;
    widthPx: number;
    heightPx: number;
  };
  bankAccount?: {
    id?: string;
    bankName: string;
    branch: string;
    accountHolder: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
    qrCodeUrl?: string;
  };
  qrCode?: {
    verificationToken: string;
    verificationUrl: string;
    qrCodeDataUrl: string;
    generatedAt: string;
  };
}

export interface DocumentStudioConfig {
  templates: DocumentTemplateConfig[];
  signatures: DocumentSignatureAsset[];
  termsTemplates: DocumentTermsTemplate[];
  bankAccounts: BankAccountProfile[];
  numbering: DocumentNumberingConfig;
}

export interface Quotation {
  id: string;
  quotationNumber: string; // e.g. KK/QT/2026-27/0042
  createdAt: string;
  quotationDate?: string;
  validUntil: string;
  referenceNumber?: string;
  poNumber?: string;
  customerId?: string;
  customerName: string;
  companyName: string;
  email: string;
  phone: string;
  billingAddress: string;
  shippingAddress: string;
  gstin?: string;
  placeOfSupply: string;
  stateName?: string;
  stateCode?: string;
  isInterState: boolean;
  taxMode?: DocumentTaxMode;
  items: QuotationItem[];
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  freightInstallationCharges: number;
  otherCharges?: number;
  otherChargesLabel?: string;
  roundOff?: number;
  grandTotal: number;
  amountInWords?: string;
  status: 'Draft' | 'Sent' | 'Viewed' | 'Accepted' | 'Rejected' | 'Expired' | 'Converted';
  convertedOrderId?: string;
  convertedInvoiceId?: string;
  paymentTerms: string;
  deliveryTerms: string;
  warrantyTerms: string;
  installationTerms?: string;
  otherConditions?: string;
  termsAndConditions?: string[];
  termsTemplateId?: string;
  extraNote?: string;
  selectedBankId?: string;
  selectedSignatureId?: string;
  selectedStampId?: string;
  templateId?: string;
  bankDetails?: {
    bankName: string;
    accountHolder: string;
    accountNumber: string;
    ifscCode: string;
    branch: string;
    upiId?: string;
    qrCodeUrl?: string;
  };
  authorizedSignatory?: string;
  assignedSalesperson?: string;
  approvalStatus?: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  approvedAt?: string;
  createdBy?: string;
  updatedBy?: string;
  updatedAt?: string;
  pdfReference?: string;
  documentSnapshot?: DocumentRenderSnapshot;
  version?: number;
  versionHistory?: Array<{
    version: number;
    savedAt: string;
    savedBy: string;
    reason?: string;
    grandTotal: number;
    status: string;
    itemsCount: number;
  }>;
  notes?: string;
  archived?: boolean;
  paymentConfig?: QuotationPaymentConfig;
  advancePaidAmount?: number;
  advancePaymentStatus?: CentralDocumentPaymentStatus;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
}

export interface InvoiceItem {
  sNo?: number;
  productId?: string;
  description: string;
  size?: string;
  sku?: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  rate: number;
  discountAmount?: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalAmount: number;
}

export type InvoicePaymentStatus = 'Payment Pending' | 'Partially Paid' | 'Fully Paid';

export interface InvoiceDepositAuditEntry {
  changedAt: string;
  changedBy: string;
  actorRole?: string;
  previousDeposit: number;
  newDeposit: number;
  grandTotal: number;
  remainingBalance: number;
  paymentStatus: InvoicePaymentStatus;
  reason?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // e.g. KK/2026-27/0105
  invoiceDate: string;
  invoiceTime?: string;
  dueDate: string;
  poNumber?: string;
  referenceNumber?: string;
  customerId?: string;
  orderId?: string;
  quotationId?: string;
  linkedChallanIds?: string[];
  customerName: string;
  companyName: string;
  email: string;
  phone: string;
  billingAddress: string;
  shippingAddress: string;
  gstin?: string;
  placeOfSupply: string;
  stateName?: string;
  stateCode?: string;
  vehicleNumber?: string;
  isInterState: boolean;
  taxMode?: DocumentTaxMode;
  items: InvoiceItem[];
  taxableTotal: number;
  subtotal?: number;
  discountTotal?: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalGst: number;
  freightCharges: number;
  otherCharges?: number;
  otherChargesLabel?: string;
  roundOff: number;
  grandTotal: number;
  depositAmount?: number;
  remainingBalance?: number;
  paymentStatus?: InvoicePaymentStatus;
  deposit_amount?: number;
  remaining_balance?: number;
  payment_status?: InvoicePaymentStatus;
  depositAuditHistory?: InvoiceDepositAuditEntry[];
  amountInWords: string;
  status: 'Draft' | 'Finalized' | 'Unpaid' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Cancelled';
  isDraft?: boolean;
  paidAmount: number;
  pendingVerificationAmount?: number;
  centralPaymentStatus?: CentralDocumentPaymentStatus;
  paymentDate?: string;
  paymentReference?: string;
  version?: number;
  versionHistory?: Array<{
    version: number;
    savedAt: string;
    savedBy: string;
    reason?: string;
    grandTotal: number;
    depositAmount?: number;
    remainingBalance?: number;
    status: string;
  }>;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  ewayBillId?: string;
  ewayBillNumber?: string;
  createdAt?: string;
  createdBy?: string;
  updatedBy?: string;
  updatedAt?: string;
  notes?: string;
  extraNote?: string;
  termsTemplateId?: string;
  selectedBankId?: string;
  selectedSignatureId?: string;
  selectedStampId?: string;
  templateId?: string;
  pdfReference?: string;
  verificationToken?: string;
  verificationUrl?: string;
  qrCodeDataUrl?: string;
  qrGeneratedAt?: string;
  documentSnapshot?: DocumentRenderSnapshot;
  bankDetails: {
    bankName: string;
    accountHolder: string;
    accountNumber: string;
    ifscCode: string;
    branch: string;
    upiId?: string;
    qrCodeUrl?: string;
  };
  termsAndConditions?: string[];
}

export interface PublicInvoiceVerification {
  verified: boolean;
  companyName: string;
  gstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceTime?: string;
  customerName: string;
  grandTotal: number;
  status: string;
  isCancelled: boolean;
  verifiedAt: string;
}

export type ChallanTransportationReason =
  | 'Supply of Goods'
  | 'Supply / Delivery Against Invoice'
  | 'Partial Delivery'
  | 'Job Work'
  | 'Approval / Demo'
  | 'Exhibition / Demo'
  | 'Stock Transfer'
  | 'Warranty Replacement'
  | 'Replacement / Warranty'
  | 'Sales Return'
  | 'Other';

export interface DeliveryChallanItem {
  sNo: number;
  productId?: string;
  description: string;
  size?: string;
  sku?: string;
  hsnCode: string;
  quantity: number;
  invoicedQuantity?: number;
  previouslyDeliveredQuantity?: number;
  remainingQuantity?: number;
  unit: string;
  remarks?: string;
}

export interface DeliveryChallan {
  id: string;
  challanNumber: string; // e.g. KK/DC/2026-27/0018
  date?: string;
  challanDate?: string;
  time?: string;
  challanTime?: string;
  invoiceId?: string;
  referenceInvoiceNo?: string;
  invoiceDate?: string;
  referenceInvoiceDate?: string;
  orderId?: string;
  referenceOrderNo?: string;
  referenceQuotationNo?: string;
  customerId?: string;
  customerOrderNumber?: string;
  deliveryDate?: string;
  customerName: string;
  companyName?: string;
  billingAddress: string;
  deliveryAddress?: string;
  shippingAddress?: string;
  gstin?: string;
  mobileNumber?: string;
  phone?: string;
  email?: string;
  vehicleNumber?: string;
  transporterName?: string;
  transporterId?: string;
  transportDetails?: string; // Transporter name, docket / LR number
  dispatchFrom?: string;
  deliveryTo?: string;
  reasonForTransportation?: ChallanTransportationReason;
  placeOfSupply?: string;
  stateName?: string;
  stateCode?: string;
  items: DeliveryChallanItem[];
  totalQuantity: number;
  isPartialDelivery?: boolean;
  dispatchDetails?: string;
  specialInstructions?: string;
  extraNote?: string;
  terms?: string[];
  termsAndConditions?: string[];
  termsTemplateId?: string;
  receiverName?: string;
  receiverMobile?: string;
  receiverSignature?: string | boolean;
  receivedAt?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  deliveryPlace?: string;
  selectedSignatureId?: string;
  selectedStampId?: string;
  selectedBankId?: string;
  templateId?: string;
  isDraft?: boolean;
  status: 'Draft' | 'Issued' | 'Dispatched' | 'Delivered' | 'Acknowledged' | 'Cancelled';
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
  versionHistory?: Array<{
    version: number;
    savedAt: string;
    savedBy: string;
    reason?: string;
    status: string;
    totalQuantity: number;
  }>;
  pdfReference?: string;
  documentSnapshot?: DocumentRenderSnapshot;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
}

export interface CRMLead {
  id: string;
  title: string;
  contactPerson: string;
  companyName: string;
  phone: string;
  email: string;
  city: string;
  source:
    | 'Website Inquiry'
    | 'Custom Fabrication Enquiry'
    | '3D Showroom Enquiry'
    | '3D Setup Planner Quotation'
    | 'Direct Call'
    | 'WhatsApp'
    | 'Trade Exhibition'
    | 'Architect/Consultant Referral';
  productId?: string;
  productName?: string;
  assignedTo: string;
  stage: 'New' | 'Contacted' | 'Qualified' | 'Quotation Sent' | 'Negotiation' | 'Won' | 'Lost';
  estimatedBudget: number;
  requirements: string;
  companyAddress?: string;
  createdAt: string;
  followUpDate?: string;
  followUpReminder?: string;
  assignedEmployeeId?: string;
  notes: Array<{
    id: string;
    author: string;
    date: string;
    channel?: 'Call' | 'Email' | 'WhatsApp' | 'Meeting' | 'Internal Note';
    text: string;
  }>;
  updatedAt?: string;
  updatedBy?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  city: string;
  state?: string;
  address?: string;
  supplies: string; // e.g. "SS 304 Coils, Laser cut components, Gas Burners"
  rating: number;
  openingBalance?: number;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string; // e.g. KK-PO-2026-004
  supplierInvoiceNumber?: string;
  date: string;
  supplierId: string;
  supplierName: string;
  supplierGstin?: string;
  items: Array<{
    productId?: string;
    description: string;
    hsnCode?: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
    gstRate?: number;
    gstAmount?: number;
    total: number;
  }>;
  taxableAmount?: number;
  gstAmount?: number;
  totalAmount: number;
  paidAmount?: number;
  paymentStatus?: 'Unpaid' | 'Partially Paid' | 'Paid';
  isReturn?: boolean;
  stockUpdated?: boolean;
  status: 'Draft' | 'Sent' | 'Partially Received' | 'Completed' | 'Returned' | 'Cancelled';
  expectedDelivery: string;
  notes?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
}

export interface ExpenseRecord {
  id: string;
  date: string;
  category: 'Raw Materials' | 'Factory Electricity & Power' | 'Foundry Consumables' | 'Freight & Logistics' | 'Staff Wages' | 'Maintenance' | 'Miscellaneous';
  description: string;
  amount: number;
  paidTo: string;
  paymentMode: 'Bank Transfer' | 'UPI' | 'Cheque' | 'Cash';
  receiptReference?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  voided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  archived?: boolean;
}

export type WhatsAppButtonPosition = 'bottom-right' | 'bottom-left';

export interface WhatsAppChatSettings {
  enabled: boolean;
  phoneNumber: string;
  defaultMessage: string;
  chatTalkAnimationEnabled: boolean;
  pulseEffectEnabled: boolean;
  animationSpeedSeconds: number;
  position: WhatsAppButtonPosition;
  includePageContext?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type DigitalHeaderElementKey = 'email' | 'themeToggle' | 'clock' | 'date';
export type DigitalHeaderAlignment = 'right' | 'center' | 'space-between';
export type DigitalHeaderSpacing = 'compact' | 'normal' | 'relaxed';
export type DigitalClockFormat = '24h' | '12h';
export type DigitalTimezoneMode = 'visitor_local' | 'company_timezone';
export type DigitalDateFormat = 'DD/MM/YYYY' | 'DD-MM-YYYY' | 'YYYY-MM-DD' | 'MMM DD, YYYY';
export type WebsiteThemeMode = 'light' | 'dark';

export interface DigitalHeaderSettings {
  // A. Header Elements
  showEmail: boolean;
  showThemeToggle: boolean;
  showClock: boolean;
  showDate: boolean;
  elementOrder: DigitalHeaderElementKey[];
  spacing: DigitalHeaderSpacing;
  alignment: DigitalHeaderAlignment;

  // B. Clock Settings
  clockShowSeconds: boolean;
  clockFormat: DigitalClockFormat;
  timezoneMode: DigitalTimezoneMode;
  companyTimezone: string;
  clockFontSizePx: number;
  clockColor: string;
  clockGlowIntensity: number;
  clockAnimationSpeedSec: number;
  clockBlinkingColon: boolean;

  // C. Date Settings
  dateFormat: DigitalDateFormat;
  dateShowWeekday: boolean;
  dateFontSizePx: number;
  dateColor: string;
  dateGlowIntensity: number;
  dateAnimationSpeedSec: number;

  // D. Theme Settings
  defaultTheme: WebsiteThemeMode;
  allowUserThemeSwitch: boolean;
  darkBackgroundColor: string;
  darkSurfaceColor: string;
  darkTextColor: string;
  darkBorderColor: string;
  darkAccentColor: string;
  themeTransitionMs: number;

  // E. Cinematic Effects
  enable3DEffect: boolean;
  enableNeonGlow: boolean;
  enableMetallicSweep: boolean;
  enableSoftPulse: boolean;
  cinematicDurationSec: number;
  cinematicIntensity: number;

  // Metadata
  updatedAt?: string;
  updatedBy?: string;
}

export type DashboardCardSize = 'compact' | 'normal' | 'large';
export type DashboardCardSpacing = 'tight' | 'normal' | 'relaxed';
export type DashboardCardLayout = 'auto' | '3' | '4';

export interface DashboardDesignSettings {
  enabled: boolean;
  primaryGreen: string;
  secondaryGreen: string;
  cardSize: DashboardCardSize;
  cardSpacing: DashboardCardSpacing;
  layoutColumns: DashboardCardLayout;
  hover3DEffect: boolean;
  showIcons: boolean;
  showLiveSummaries: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface WebsiteSettings {
  companyName: string;
  tagline: string;
  logoUrl?: string;
  gstin: string;
  panNumber: string;
  website: string;
  email: string;
  phone: string;
  altPhone: string;
  address: string;
  manufacturingUnitAddress: string;
  corporateOfficeAddress: string;
  branchOfficeAddress: string;
  registeredAddress?: string;
  city: string;
  state: string;
  pincode: string;
  factoryAddress: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
  upiId: string;
  qrCodeUrl?: string;
  freeShippingThreshold: number;
  standardShippingFee: number;
  displayPriceWithTax: boolean;
  warrantyPolicy: string;
  shippingPolicy: string;
  defaultTerms: string[];
  whatsappChat?: WhatsAppChatSettings;
  digitalHeader?: DigitalHeaderSettings;
  dashboardDesign?: DashboardDesignSettings;
  inquiryEmailSettings?: InquiryEmailSettings;
}

export interface InquiryEmailSettings {
  enabled: boolean;
  recipientEmail: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface InquiryEmailPayloadSnapshot {
  inquiryId: string;
  customerName: string;
  phone: string;
  email: string;
  companyName?: string;
  city?: string;
  subject?: string;
  productOrService?: string;
  message: string;
  submittedAt: string;
  source?: string;
  /** Optional order quantity requested by the customer (e.g. "2", "5 units"). */
  quantity?: string;
}

export type InquiryEmailDeliveryStatus = 'sent' | 'failed' | 'disabled';

export interface InquiryEmailDeliveryLog {
  id: string;
  inquiryId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  recipientEmail: string;
  subject: string;
  status: InquiryEmailDeliveryStatus;
  provider: string;
  messageId?: string;
  errorCode?: string;
  error?: string;
  attempts: number;
  isTest?: boolean;
  createdAt: string;
  lastAttemptAt: string;
  sentAt?: string;
  triggeredBy?: string;
  payloadSnapshot?: InquiryEmailPayloadSnapshot;
  /** Outcome of the courtesy confirmation copy sent to the customer after the sales-desk email is accepted. */
  customerConfirmationStatus?: 'pending' | 'sent' | 'failed' | 'skipped';
  customerConfirmationErrorCode?: string;
  customerConfirmationMessageId?: string;
  customerConfirmationAttempts?: number;
  customerConfirmationLastAttemptAt?: string;
}

export interface EmailConnectionStatus {
  configured: boolean;
  provider: string;
  host?: string;
  port?: number;
  fromAddress?: string;
  statusLabel: string;
  detail: string;
  /** Names of missing environment variables only (never values/credentials). */
  missingEnv?: string[];
}

export type IceCreamSectionKey = 'small_scale' | 'medium_scale' | 'vending_mobile';
export type IceCreamVideoSourceType = 'uploaded' | 'embed' | 'none';
export type IceCreamVideoAspectRatio = '16:9' | '4:3' | '21:9';
export type IceCreamVideoPosition = 'right' | 'left';
export type IceCreamAnimationIntensity = 'none' | 'subtle' | 'cinematic';

export interface IceCreamSectionVideoConfig {
  slotKey: IceCreamSectionKey;
  enabled: boolean;
  sourceType: IceCreamVideoSourceType;
  videoUrl: string;
  fileName?: string;
  format?: 'MP4' | 'WEBM';
  fileSizeBytes?: number | null;
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  embedUrl?: string;
  embedProvider?: 'youtube' | 'vimeo' | null;
  desktopPosterUrl: string;
  mobilePosterUrl: string;
  title: string;
  shortDescription: string;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  controls: boolean;
  aspectRatio: IceCreamVideoAspectRatio;
  position: IceCreamVideoPosition;
  animationIntensity: IceCreamAnimationIntensity;
}

export type IceCreamNavButtonId =
  | 'small_scale'
  | 'medium_scale'
  | 'vending_cart'
  | 'mobile_freezer'
  | 'complete_plant';

export interface IceCreamCategoryNavButton {
  id: IceCreamNavButtonId;
  label: string;
  actionType: 'anchor' | 'quotation' | 'url';
  destination: string;
  prominent?: boolean;
  enabled: boolean;
}

export interface IceCreamSectionContentConfig {
  key: IceCreamSectionKey;
  enabled: boolean;
  kicker: string;
  heading: string;
  description: string;
  highlights: string[];
  ctaLabel: string;
  ctaDestination: string;
  featuredImageUrl: string;
  video: IceCreamSectionVideoConfig;
}

export interface IceCreamPageLayoutConfig {
  introBadge: string;
  introHeading: string;
  introSubheadline: string;
  introDescription: string;
  navButtons: IceCreamCategoryNavButton[];
  sectionOrder: IceCreamSectionKey[];
  sections: Record<IceCreamSectionKey, IceCreamSectionContentConfig>;
}

export interface IceCreamPageManagerState {
  draft: IceCreamPageLayoutConfig;
  published: IceCreamPageLayoutConfig;
  hasUnpublishedChanges: boolean;
  updatedAt: string;
  updatedBy: string;
  publishedAt: string;
  publishedBy: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}

export type EmployeeRole = 'super_admin' | 'sales_manager' | 'accountant';

export type EmployeePermission =
  | 'dashboard.super_admin'
  | 'dashboard.sales'
  | 'dashboard.accountant'
  | 'cms.manage'
  | 'cms.home'
  | 'cms.about'
  | 'cms.products_page'
  | 'cms.ice_cream_page'
  | 'cms.industrial_page'
  | 'cms.showroom_page'
  | 'cms.contact_page'
  | 'cms.global_settings'
  | 'cms.chef_welcome'
  | 'media.view'
  | 'media.manage'
  | 'media.publish'
  | 'media.delete'
  | 'announcements.view'
  | 'announcements.manage'
  | 'announcements.publish'
  | 'announcements.delete'
  | 'cinematic_videos.view'
  | 'cinematic_videos.manage'
  | 'testimonials.manage'
  | 'settings.manage'
  | 'products.manage'
  | 'products.view'
  | 'products.create'
  | 'products.edit'
  | 'products.pricing'
  | 'products.purchase_price'
  | 'products.gst_hsn'
  | 'products.delete'
  | 'products.restore'
  | 'products.categories'
  | 'products.export'
  | 'showroom3d.manage'
  | 'employees.manage'
  | 'audit.view'
  | 'backup.manage'
  | 'crm.manage'
  | 'customers.view'
  | 'customers.manage'
  | 'quotations.manage'
  | 'quotations.approve'
  | 'orders.view'
  | 'orders.manage'
  | 'invoices.manage'
  | 'invoices.cancel'
  | 'payments.config'
  | 'payments.view'
  | 'payments.verify'
  | 'payments.refund'
  | 'payments.links'
  | 'purchases.manage'
  | 'suppliers.manage'
  | 'inventory.manage'
  | 'inventory.adjust'
  | 'accounting.manage'
  | 'expenses.manage'
  | 'reports.sales'
  | 'reports.financial'
  | 'ewaybill.manage'
  | 'ewaybill.config'
  | 'admin_staff.view'
  | 'admin_staff.manage'
  | 'admin_attendance.manage'
  | 'admin_payroll.manage'
  | 'admin_payroll.approve'
  | 'admin_payroll.pay'
  | 'admin_site_login.manage'
  | 'admin_leave.manage'
  | 'admin_reports.export'
  | 'admin_settings.manage'
  | 'admin_ot_od.view'
  | 'admin_ot_od.approve'
  | 'admin_shifts.manage'
  | 'user_profiles.view'
  | 'user_profiles.manage'
  | 'user_profiles.status'
  // Customer complaints, resolutions & refund governance
  | 'complaints.view'
  | 'complaints.verify'
  | 'complaints.approve'
  | 'complaints.settings'
  | 'refunds.approve'
  | 'refunds.execute';

export type UnifiedUserAccountType = 'employee' | 'staff' | 'customer';

export type UserActivityEventType =
  | 'account_created'
  | 'login_success'
  | 'logout'
  | 'photo_uploaded'
  | 'photo_removed'
  | 'profile_updated'
  | 'password_reset'
  | 'account_activated'
  | 'account_deactivated';

export interface UserActivityLogEntry {
  id: string;
  userId: string;
  accountType: UnifiedUserAccountType;
  eventType: UserActivityEventType;
  timestamp: string;
  actorName: string;
  actorRole: string;
  summary: string;
}

export interface UnifiedUserProfile {
  id: string;
  userId?: string;
  accountType: UnifiedUserAccountType;
  fullName: string;
  loginDisplayName: string;
  username?: string;
  employeeCode?: string;
  role: UserSession['role'];
  roleLabel: string;
  designation: string;
  department: string;
  email: string;
  mobile: string;
  phone?: string;
  companyName?: string;
  gstin?: string;
  profilePhotoUrl?: string;
  profilePhotoUpdatedAt?: string;
  isActive: boolean;
  accountStatus: 'Active' | 'Inactive';
  createdAt: string;
  lastLoginAt?: string;
  lastLogoutAt?: string;
  updatedAt?: string;
  profileUpdatedAt?: string;
  canResetPassword?: boolean;
  isCoreAdminRole?: boolean;
}

export interface UserSession {
  id: string;
  name: string;
  fullName?: string;
  loginDisplayName?: string;
  username?: string;
  email: string;
  phone?: string;
  role: 'super_admin' | 'admin' | 'sales_manager' | 'accountant' | 'customer' | 'staff';
  companyName?: string;
  gstin?: string;
  profilePhotoUrl?: string;
  lastLoginAt?: string;
  profileUpdatedAt?: string;
  permissions?: EmployeePermission[];
  restrictedModules?: string[];
  staffRecordId?: string;
  employeeCode?: string;
  department?: string;
  designation?: string;
  workLocation?: StaffWorkLocation;
  selectedWorkLocation?: StaffWorkLocation;
  staffSelfPermissions?: StaffSelfPermission[];
  staffLoginHistoryId?: string;
  sessionExpiresAt?: string;
}

export interface WorkProcessStep {
  id: string;
  stepNumber: string;
  title: string;
  description: string;
  iconName: string;
  enabled: boolean;
  order: number;
}

export interface CertificateItem {
  id: string;
  title: string;
  authority: string;
  registrationNumber?: string;
  imageUrl: string;
  downloadUrl?: string;
  altText: string;
  issueYear?: string;
  enabled: boolean;
  order: number;
}

export interface ApproachCard {
  id: string;
  title: string;
  description: string;
  iconName: string;
  enabled: boolean;
  order: number;
}

export interface ClientReview {
  id: string;
  customerName: string;
  companyName: string;
  designation?: string;
  city: string;
  rating: number;
  reviewText: string;
  date: string;
  projectRef?: string;
  avatarUrl?: string;
  verified: boolean;
  featured: boolean;
  status: 'Published' | 'Pending' | 'Hidden';
  order: number;
}

export type TestimonialStatus = 'Published' | 'Draft' | 'Unpublished' | 'Archived';

export interface ClientTestimonial {
  id: string;
  clientName: string;
  designation?: string;
  companyName: string;
  industryCategory: string;
  location: string;
  reviewText: string;
  clientPhotoUrl?: string;
  companyLogoUrl?: string;
  rating: number;
  reviewDate: string;
  displayOrder: number;
  status: TestimonialStatus;
  verified: boolean;
  showOnHomepage: boolean;
  archivedAt?: string;
  archivedBy?: string;
  createdAt: string;
  createdBy?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface TestimonialsDisplaySettings {
  sectionHeading: string;
  sectionSubtitle: string;
  maxHomepageCount: number;
  autoplayEnabled: boolean;
  autoplayIntervalMs: number;
  updatedAt?: string;
  updatedBy?: string;
}

// --- Trusted Brands (Home Page "Trusted by Leading Brands" slider) ---
export interface TrustedBrand {
  id: string;
  name: string;
  logoUrl: string;
  /** Optional external link to brand site */
  websiteUrl?: string;
  displayOrder: number;
  status: 'Published' | 'Draft';
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  createdAt: string;
  createdBy?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface TrustedBrandsDisplaySettings {
  sectionHeading: string;
  sectionSubtitle: string;
  autoplayEnabled: boolean;
  autoplayIntervalMs: number;
  updatedAt?: string;
  updatedBy?: string;
}

// --- Customer Product Reviews ---
export type ProductReviewStatus =
  | 'Pending Review'
  | 'Published'
  | 'Rejected'
  | 'Hidden'
  | 'Reported / Under Investigation';

export interface ProductReviewImage {
  id: string;
  url: string;
  fileName?: string;
  sizeBytes?: number;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  /** Display name shown publicly (privacy-respecting) */
  displayName: string;
  rating: number; // 1-5
  title?: string;
  reviewText: string;
  images: ProductReviewImage[];
  /** Verified Purchase is ONLY set server-side after order verification */
  verifiedPurchase: boolean;
  orderId?: string;
  orderItemId?: string;
  deliveryConfirmedAt?: string;
  deliveryVerificationReference?: string;
  publishedAt?: string;
  versionHistory?: Array<{
    at: string;
    by: string;
    role: string;
    reason: string;
    fieldsChanged: string[];
    ratingBefore?: number;
    ratingAfter?: number;
    titleBefore?: string;
    titleAfter?: string;
    reviewTextBefore?: string;
    reviewTextAfter?: string;
  }>;
  status: ProductReviewStatus;
  moderationReason?: string;
  adminResponse?: {
    text: string;
    respondedAt: string;
    respondedBy: string;
    respondedByRole: string;
  };
  /** Soft-deleted flag (restorable) */
  deleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deletedReason?: string;
  /** Moderation/action history (append-only) */
  moderationHistory?: Array<{
    action: string;
    by: string;
    role: string;
    at: string;
    reason?: string;
    detail?: string;
  }>;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface AboutUsData {
  hero: {
    badge: string;
    heading: string;
    tagline: string;
    paragraphs: string[];
    primaryCtaText: string;
    primaryCtaLink: string;
    imageUrl: string;
    imageCaption?: string;
  };
  sectionVisibility: {
    hero: boolean;
    workProcess: boolean;
    certificates: boolean;
    vision: boolean;
    mission: boolean;
    approach: boolean;
    reviews: boolean;
  };
  workProcess: {
    sectionHeading: string;
    sectionSubtitle: string;
    steps: WorkProcessStep[];
  };
  certificates: {
    sectionHeading: string;
    sectionSubtitle: string;
    description: string;
    items: CertificateItem[];
  };
  vision: {
    heading: string;
    content: string;
    imageUrl: string;
    imageAlt: string;
  };
  mission: {
    heading: string;
    content: string;
    imageUrl: string;
    imageAlt: string;
  };
  approach: {
    heading: string;
    content: string;
    cards: ApproachCard[];
  };
  reviews: {
    heading: string;
    subtitle: string;
    autoplaySpeed: number;
    autoplayEnabled: boolean;
    items: ClientReview[];
  };
}

export interface CustomerAddress {
  id: string;
  label: string; // e.g., 'Factory / Kitchen Site', 'Head Office', 'Billing'
  fullName: string;
  companyName?: string;
  gstin?: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string;
  pinCode: string;
  isDefault?: boolean;
}

export type CustomerAccountStatus =
  | 'Active'
  | 'Inactive'
  | 'Suspended'
  | 'Pending Verification'
  | 'Deleted / Archived';

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  companyName?: string;
  gstin?: string;
  department?: string;
  designation?: string;
  profilePhotoUrl?: string;
  profilePhotoUpdatedAt?: string;
  isActive?: boolean;
  /** Full administrative account status (Super Admin managed). */
  accountStatus?: CustomerAccountStatus;
  statusReason?: string;
  statusUpdatedAt?: string;
  statusUpdatedBy?: string;
  /** Personal information */
  altPhone?: string;
  dateOfBirth?: string;
  /** Business information */
  businessType?: string;
  panNumber?: string;
  businessAddress?: string;
  billingAddress?: string;
  shippingAddress?: string;
  state?: string;
  district?: string;
  city?: string;
  pinCode?: string;
  /** Customer category / type */
  customerCategory?: 'Retail' | 'B2B' | 'Wholesale' | 'Hotel / Restaurant' | 'Dealer' | 'Other';
  lastActivityAt?: string;
  lastLoginAt?: string;
  lastLogoutAt?: string;
  addresses: CustomerAddress[];
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
  notes?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
}

export interface AuthSessionRecord {
  token: string;
  userId: string;
  name: string;
  fullName?: string;
  loginDisplayName?: string;
  username?: string;
  email: string;
  phone?: string;
  companyName?: string;
  gstin?: string;
  profilePhotoUrl?: string;
  lastLoginAt?: string;
  profileUpdatedAt?: string;
  role: UserSession['role'];
  permissions?: EmployeePermission[];
  restrictedModules?: string[];
  staffRecordId?: string;
  employeeCode?: string;
  department?: string;
  designation?: string;
  workLocation?: StaffWorkLocation;
  selectedWorkLocation?: StaffWorkLocation;
  staffSelfPermissions?: StaffSelfPermission[];
  staffLoginHistoryId?: string;
  createdAt: string;
  lastActivityAt?: string;
  expiresAt?: string;
}

export interface WishlistEntry {
  id: string;
  customerId: string;
  productId: string;
  addedAt: string;
}

export interface CompareEntry {
  id: string;
  customerId: string;
  productIds: string[];
  addedAt: string;
  updatedAt: string;
}

export interface CompareSettings {
  maxCompareItems: number; // default 4, configurable 2-6
  allowCrossCategory: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface ProductPopularityRow {
  productId: string;
  productName: string;
  sku: string;
  categoryName: string;
  price: number;
  availability: string;
  wishlistCount: number;
  compareCount: number;
  totalInterestScore: number;
}

export interface CustomerActivityRow {
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  companyName: string;
  wishlistCount: number;
  compareCount: number;
  wishlistProductNames: string[];
  compareProductNames: string[];
  lastActivityAt: string;
}

export interface WishlistCompareAnalytics {
  summary: {
    totalWishlistAdditions: number;
    uniqueWishlistedProducts: number;
    activeWishlistCustomers: number;
    totalCompareEntries: number;
    activeCompareCustomers: number;
    maxCompareItems: number;
  };
  popularityReport: ProductPopularityRow[];
  customerActivities: CustomerActivityRow[];
  settings: CompareSettings;
}

export type PlannerUnit = 'mm' | 'cm' | 'ft' | 'in' | 'm';

export type KitchenType =
  | 'Restaurant Kitchen'
  | 'Hotel Kitchen'
  | 'Industrial Canteen'
  | 'Commercial Kitchen'
  | 'Bakery Setup'
  | 'Fast Food Kitchen'
  | 'Custom Kitchen';

export type WallSide = 'north' | 'south' | 'east' | 'west';

export type PlannerLayerId =
  | 'walls_structure'
  | 'doors_windows'
  | 'pillars_beams'
  | 'kitchen_equipment'
  | 'custom_shapes'
  | 'water_supply'
  | 'gas_pipeline'
  | 'drainage'
  | 'exhaust_fresh_air'
  | 'electrical'
  | 'fire_safety'
  | 'dimensions_annotations';

export type RoomOpeningSubType =
  | 'single_door'
  | 'double_door'
  | 'sliding_door'
  | 'sliding_window'
  | 'fixed_window'
  | 'ventilator'
  | 'exhaust_opening'
  | 'wall_opening'
  | 'service_opening';

export interface RoomOpening {
  id: string;
  type: 'door' | 'window' | 'opening';
  subType?: RoomOpeningSubType;
  wall: WallSide;
  offsetM: number; // Distance along the wall from its start corner (left for north/south, top for east/west)
  widthM: number;
  heightM: number;
  sillHeightM?: number;
  swingDirection?: 'inward' | 'outward';
  label?: string;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
}

export type RoomPillarKind = 'pillar' | 'obstruction' | 'beam' | 'partition_wall' | 'staircase';
export type RoomPillarShape = 'square' | 'rectangular' | 'round';

export interface RoomPillar {
  id: string;
  kind?: RoomPillarKind;
  shape?: RoomPillarShape;
  xM: number; // Center X in metres from west wall
  zM: number; // Center Z in metres from north wall
  widthM: number; // Size along X axis
  depthM: number; // Size along Z axis
  heightM?: number; // Optional custom height (defaults to room.heightM for pillars)
  elevationM?: number; // Elevation from floor (e.g., ceiling beams)
  rotationDeg?: number;
  colorHex?: string;
  label?: string;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
}

export interface RoomCustomWall {
  id: string;
  label?: string;
  wallType: 'straight' | 'partition' | 'custom';
  x1M: number;
  z1M: number;
  x2M: number;
  z2M: number;
  thicknessM: number;
  heightM: number;
  elevationM?: number;
  colorHex?: string;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
}

export type UtilityPointType =
  | 'exhaust'
  | 'drainage'
  | 'water'
  | 'gas'
  | 'power'
  | 'water_inlet'
  | 'hot_water'
  | 'cold_water'
  | 'floor_drain'
  | 'grease_trap'
  | 'gas_inlet'
  | 'exhaust_outlet'
  | 'electrical_point'
  | 'power_socket'
  | 'three_phase'
  | 'fresh_air_inlet'
  | 'fire_suppression';

export interface RoomUtilityPoint {
  id: string;
  type: UtilityPointType;
  xM: number; // X position in metres from west wall
  zM: number; // Z position in metres from north wall
  elevationM?: number; // Height from floor in metres
  rotationDeg?: number;
  diameterMm?: number;
  wall?: WallSide | 'floor' | 'ceiling';
  label?: string;
  notes?: string;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
}

export type CustomShapeKind =
  | 'rectangle'
  | 'square'
  | 'circle'
  | 'oval'
  | 'l_shape'
  | 'u_shape'
  | 'polygon'
  | 'freeform'
  | 'counter'
  | 'partition'
  | 'storage_block'
  | 'fabrication_table'
  | 'island_counter'
  | 'equipment_base'
  | 'service_block';

export type CustomShapeMaterial =
  | 'stainless_steel'
  | 'concrete'
  | 'granite'
  | 'tile'
  | 'wood'
  | 'glass'
  | 'custom';

export interface PlannerCustomShape {
  id: string;
  name: string;
  description?: string;
  shapeType: CustomShapeKind;
  xM: number; // Center X in metres
  zM: number; // Center Z in metres
  elevationM: number; // Height off floor in metres
  lengthM: number; // Size along local X (diameter for circle)
  widthM: number; // Size along local Z (diameter for circle)
  heightM: number; // Vertical height along Y
  rotationDeg: number;
  armThicknessM?: number; // Arm width for L-shape & U-shape
  points?: Array<{ xM: number; zM: number }>; // Local vertex offsets for polygon / freeform
  material: CustomShapeMaterial;
  fillColor: string;
  strokeColor: string;
  opacity?: number;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
  convertedProductId?: string;
}

export type UtilityRouteType =
  | 'water_supply'
  | 'hot_water'
  | 'drainage'
  | 'gas_line'
  | 'exhaust_duct'
  | 'electrical'
  | 'fresh_air'
  | 'fire_suppression';

export interface PlannerUtilityRoute {
  id: string;
  name: string;
  routeType: UtilityRouteType;
  points: Array<{ xM: number; zM: number }>;
  diameterMm: number; // Pipe diameter or equivalent size in mm
  ductWidthMm?: number; // Rectangular duct width (for exhaust / fresh air)
  ductHeightMm?: number; // Rectangular duct height (for exhaust / fresh air)
  elevationM: number; // Height from floor in metres
  slopePercent?: number; // Pipe slope % (primarily drainage)
  colorHex?: string;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  showArrows?: boolean;
  showLabel?: boolean;
  connectedEquipmentIds?: string[];
  notes?: string;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
}

export interface PlannerLayerConfig {
  id: PlannerLayerId;
  name: string;
  visible: boolean;
  locked: boolean;
  selectable: boolean;
  colorHex: string;
  opacity: number; // 0.1 to 1.0
  printable: boolean;
}

export interface PlannerSnapSettings {
  enabled: boolean;
  gridVisible: boolean;
  gridSizeM: number;
  snapToGrid: boolean;
  snapToWall: boolean;
  snapToCorner: boolean;
  snapToEdge: boolean;
  snapToCenter: boolean;
  snapToUtility: boolean;
  angleSnapDeg: 0 | 15 | 30 | 45 | 90;
}

export interface PlannerUtilityStyleConfig {
  routeType: UtilityRouteType;
  label: string;
  colorHex: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  defaultDiameterMm: number;
  defaultDuctWidthMm?: number;
  defaultDuctHeightMm?: number;
  defaultElevationM: number;
  layerId: PlannerLayerId;
}

export interface PlannerShapePreset {
  id: string;
  name: string;
  shapeType: CustomShapeKind;
  lengthM: number;
  widthM: number;
  heightM: number;
  elevationM: number;
  material: CustomShapeMaterial;
  fillColor: string;
  strokeColor: string;
  description?: string;
}

export interface PlannerValidationRules {
  minAisleWidthM: number;
  doorClearanceM: number;
  beamMinHeadroomM: number;
  maintenanceClearanceM: number;
  checkUtilityHidden: boolean;
  checkPipelineObstructions: boolean;
  checkCustomShapeOverlaps: boolean;
}

export interface PlannerCadAdminSettings {
  enabledToolCategories: {
    architectural: boolean;
    utilities: boolean;
    customShapes: boolean;
    utilityRouting: boolean;
    equipment: boolean;
    dimensions: boolean;
    clashValidation: boolean;
  };
  utilityStyles: PlannerUtilityStyleConfig[];
  customShapePresets: PlannerShapePreset[];
  defaultGridSizeM: number;
  defaultUnit: PlannerUnit;
  defaultSnapSettings: PlannerSnapSettings;
  validationRules: PlannerValidationRules;
  layerDefaults: PlannerLayerConfig[];
  rolePermissions: {
    sales_manager: {
      canEditProjects: boolean;
      canSaveProjects: boolean;
      canManageSettings: boolean;
    };
    accountant: {
      canEditProjects: boolean;
      canSaveProjects: boolean;
      canManageSettings: boolean;
    };
  };
  updatedAt?: string;
  updatedBy?: string;
}

export interface PlannerDesignVersionSnapshot {
  versionNumber: number;
  savedAt: string;
  savedBy: string;
  note?: string;
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  customShapes: PlannerCustomShape[];
  utilityRoutes: PlannerUtilityRoute[];
  /** Free-form CAD drawing pen objects (vector 2D/3D). */
  drawings?: PlannerDrawing[];
  layers: PlannerLayerConfig[];
  wallFinishId: string;
  floorFinishId: string;
}

// ==========================================
// PROFESSIONAL CAD DRAWING PEN SYSTEM
// ==========================================

export type PlannerDrawToolId =
  | 'pen_freehand'
  | 'pen_line'
  | 'pen_polyline'
  | 'pen_rectangle'
  | 'pen_square'
  | 'pen_circle'
  | 'pen_ellipse'
  | 'pen_arc'
  | 'pen_curve'
  | 'pen_polygon'
  | 'pen_wall'
  | 'pen_partition'
  | 'pen_dimension'
  | 'pen_parallel'
  | 'pen_offset'
  | 'pen_centerline'
  | 'pen_guideline'
  | 'pen_doorswing'
  | 'pen_customshape';

export type PlannerDrawingKind =
  | 'line'
  | 'polyline'
  | 'freehand'
  | 'rectangle'
  | 'circle'
  | 'ellipse'
  | 'arc'
  | 'curve'
  | 'polygon'
  | 'wall'
  | 'dimension'
  | 'centerline'
  | 'guideline'
  | 'doorswing';

export type PlannerDrawPresetId =
  | 'wall'
  | 'partition'
  | 'measurement'
  | 'electrical'
  | 'water'
  | 'gas'
  | 'exhaust'
  | 'annotation'
  | 'custom';

export type PlannerStrokeStyle = 'solid' | 'dashed' | 'dotted';
export type PlannerLineCap = 'butt' | 'round' | 'square';

export interface PlannerDrawingStyle {
  strokeColor: string;
  strokeWidthMm: number; // line thickness in millimetres (real-world)
  strokeStyle: PlannerStrokeStyle;
  opacity: number; // 0..1
  fillColor?: string;
  fillTransparent?: boolean;
  lineCap?: PlannerLineCap;
  presetId?: PlannerDrawPresetId;
}

export interface PlannerDrawing {
  id: string;
  kind: PlannerDrawingKind;
  name?: string;
  /** World-space geometry in metres (room coordinate system: x = length, z = width). */
  points: Array<{ xM: number; zM: number }>;
  /** For circle / ellipse / arc: centre + radii + sweep. */
  centerXM?: number;
  centerZM?: number;
  radiusM?: number;
  radiusXM?: number;
  radiusZM?: number;
  startAngleDeg?: number;
  endAngleDeg?: number;
  rotationDeg?: number;
  /** Wall/partition drawings can be converted to real 3D wall geometry. */
  thicknessM?: number;
  heightM?: number;
  /** Whether this drawing should be extruded as physical 3D geometry. */
  extruded3D?: boolean;
  style: PlannerDrawingStyle;
  locked?: boolean;
  hidden?: boolean;
  groupId?: string;
  createdAt?: string;
}

export interface RoomConfig {
  lengthM: number; // X axis (west -> east)
  widthM: number; // Z axis (north -> south)
  heightM: number; // Y axis (floor -> ceiling)
  openings: RoomOpening[];
  pillars: RoomPillar[];
  utilities?: RoomUtilityPoint[];
  customWalls?: RoomCustomWall[];
}

export interface PlacedEquipmentItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  categoryId: CategoryId | string;
  categoryName: string;
  plannerCategory: string;
  xM: number; // Center X in metres from west wall
  zM: number; // Center Z in metres from north wall
  elevationM?: number; // Optional Y elevation from floor
  lengthM: number; // Unrotated footprint along X
  widthM: number; // Unrotated footprint along Z
  heightM: number; // Height along Y
  originalLengthM?: number;
  originalWidthM?: number;
  originalHeightM?: number;
  minLengthM?: number;
  maxLengthM?: number;
  minWidthM?: number;
  maxWidthM?: number;
  minHeightM?: number;
  maxHeightM?: number;
  rotationDeg: number; // Supports 0/90/180/270 plus 15°/30°/45°/custom CAD angles
  allowResize: boolean;
  allowRotate?: boolean;
  allowDuplicate?: boolean;
  dimensionsVerified?: boolean;
  operatingClearanceM?: number;
  dimensionSource: 'admin' | 'parsed' | 'representative' | 'user';
  imageUrl?: string;
  model3dUrl?: string;
  model3dArchetype?: Equipment3DArchetype;
  price: number;
  isQuotationOnly?: boolean;
  notes?: string;
  locked?: boolean;
  hidden?: boolean;
  layerId?: PlannerLayerId;
  utilityConnections?: UtilityRouteType[];
}

export interface PlannerFinishOption {
  id: string;
  name: string;
  colorHex: string;
  roughness: number;
  metalness: number;
  pattern?: 'solid' | 'tile' | 'epoxy' | 'steel' | 'antiskid_tile';
}

export interface PlannerMaterialsConfig {
  wallFinishes: PlannerFinishOption[];
  floorFinishes: PlannerFinishOption[];
  defaultWallFinishId: string;
  defaultFloorFinishId: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface WallVisibilityState {
  north: boolean;
  south: boolean;
  east: boolean;
  west: boolean;
  autoCutaway: boolean;
}

export interface KitchenPlannerDesign {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  name: string;
  version: number;
  kitchenType: KitchenType;
  unit: PlannerUnit;
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  customShapes?: PlannerCustomShape[];
  utilityRoutes?: PlannerUtilityRoute[];
  drawings?: PlannerDrawing[];
  layers?: PlannerLayerConfig[];
  snapSettings?: PlannerSnapSettings;
  versionHistory?: PlannerDesignVersionSnapshot[];
  wallFinishId: string;
  floorFinishId: string;
  layout2dImage?: string;
  preview3dImage?: string;
  shareToken?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlannerQuotationRequest {
  id: string;
  enquiryNumber: string; // e.g., KK-PLAN-2026-0001
  designId?: string;
  customerId?: string;
  customerName: string;
  companyName: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  kitchenType: KitchenType;
  unit: PlannerUnit;
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  wallFinishId: string;
  floorFinishId: string;
  layout2dImage?: string;
  preview3dImage?: string;
  additionalRequirements?: string;
  crmLeadId?: string;
  quotationId?: string;
  status: 'New' | 'Reviewed' | 'Quotation Sent' | 'Converted' | 'Closed';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// CUSTOMER-SCOPED CART, COUPONS & ADMIN CART MANAGEMENT
// ==========================================

export interface StoredCartLine {
  productId: string;
  quantity: number;
  addedAt: string;
  updatedAt: string;
}

export interface CustomerCartRecord {
  customerId: string;
  items: StoredCartLine[];
  couponCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartCoupon {
  code: string;
  description: string;
  discountType: 'percentage' | 'flat';
  value: number; // percentage (1-50) or flat INR amount
  minOrderAmount: number;
  maxDiscountAmount?: number;
  active: boolean;
  expiresAt?: string;
  createdAt: string;
}

export interface CartCheckoutSettings {
  abandonedCartHours: number; // default 24h
  maxQuantityPerItem: number; // default 25
  minOrderAmount: number; // default 0
  couponsEnabled: boolean;
  requireStockValidation: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface UnavailableCartNotice {
  productId: string;
  quantity: number;
  reason: 'deleted' | 'unpublished' | 'out_of_stock' | 'price_on_request';
  message: string;
  productName?: string;
}

export interface HydratedCartSummary {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  estimatedGst: number;
  shippingCharge: number;
  freeShippingThreshold: number;
  totalPayable: number;
  totalUnits: number;
  appliedCoupon: {
    code: string;
    description: string;
    discountType: 'percentage' | 'flat';
    value: number;
    discountAmount: number;
  } | null;
  couponError?: string;
}

export interface HydratedCustomerCart {
  customerId: string;
  items: CartItem[];
  unavailableItems: UnavailableCartNotice[];
  couponCode?: string;
  summary: HydratedCartSummary;
  availableCoupons: Array<Pick<CartCoupon, 'code' | 'description' | 'discountType' | 'value' | 'minOrderAmount' | 'maxDiscountAmount'>>;
  settings: CartCheckoutSettings;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCustomerCartRow {
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  companyName?: string;
  itemCount: number;
  totalUnits: number;
  estimatedSubtotal: number;
  estimatedPayable: number;
  couponCode?: string;
  isAbandoned: boolean;
  idleHours: number;
  createdAt: string;
  updatedAt: string;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    categoryName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    available: boolean;
  }>;
}

export interface AdminCartAnalytics {
  summary: {
    activeCartsCount: number;
    abandonedCartsCount: number;
    totalUnitsInCarts: number;
    totalPotentialRevenue: number;
    abandonedPotentialRevenue: number;
    averageCartValue: number;
  };
  carts: AdminCustomerCartRow[];
  abandonedCarts: AdminCustomerCartRow[];
  settings: CartCheckoutSettings;
  coupons: CartCoupon[];
  shippingSettings: {
    freeShippingThreshold: number;
    standardShippingFee: number;
  };
}

// --- Role-Based Employee Accounts, Security & Login History ---

export interface EmployeeAccount {
  id: string;
  name: string;
  fullName?: string;
  username: string;
  email: string;
  mobile: string;
  role: EmployeeRole;
  designation: string;
  department: string;
  profilePhotoUrl?: string;
  profilePhotoUpdatedAt?: string;
  passwordHash: string;
  isActive: boolean;
  customPermissions: EmployeePermission[];
  revokedPermissions?: EmployeePermission[];
  restrictedModules: string[];
  lastLoginAt?: string;
  lastLogoutAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicEmployeeAccount extends Omit<EmployeeAccount, 'passwordHash'> {
  effectivePermissions: EmployeePermission[];
}

export interface LoginHistoryEntry {
  id: string;
  timestamp: string;
  employeeId?: string;
  identifier: string;
  employeeName?: string;
  requestedRole: string;
  actualRole?: string;
  status: 'Success' | 'Failed' | 'Role Mismatch Blocked' | 'Account Inactive' | 'Logout' | 'Password Reset';
  ipAddress?: string;
  userAgent?: string;
  details: string;
}

// --- Super Admin Complete Website Content CMS ---

export interface WebsiteCmsBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaText: string;
  ctaTarget: string;
  enabled: boolean;
}

export interface WebsiteCmsSectionContent {
  announcementEnabled: boolean;
  announcementText: string;
  announcementLinkText: string;
  announcementTarget: string;
  heroBadge: string;
  heroHeadline: string;
  heroHighlightText: string;
  heroSubheadline: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroImageUrl: string;
  heroImageCropPosition: string;
  heroCardBadge: string;
  heroCardSubtitle: string;
  heroCardCaption: string;
  heroStats: Array<{ value: string; label: string }>;
  categoriesHeading: string;
  categoriesSubheading: string;
  featuredHeading: string;
  featuredSubheading: string;
  customFabHeading: string;
  customFabSubheading: string;
  customFabDescription: string;
  customFabImageUrl: string;
  footerAboutText: string;
  footerCopyright: string;
  seoTitle: string;
  seoMetaDescription: string;
  seoKeywords: string;
  socialLinks: {
    facebook: string;
    instagram: string;
    linkedin: string;
    youtube: string;
    whatsapp: string;
  };
  banners: WebsiteCmsBanner[];
  customSections: Array<{
    id: string;
    title: string;
    body: string;
    imageUrl?: string;
    enabled: boolean;
  }>;
}

export interface WebsiteCmsState {
  published: WebsiteCmsSectionContent;
  draft: WebsiteCmsSectionContent;
  hasUnpublishedChanges: boolean;
  lastPublishedAt: string;
  lastPublishedBy: string;
  lastSavedDraftAt?: string;
  lastSavedDraftBy?: string;
}

// --- Super Admin Page-Wise Website Management System (All 7 Pages + Global Settings) ---

export type WebsitePageKey =
  | 'home'
  | 'about'
  | 'products'
  | 'ice-cream-machine'
  | 'industrial-machinery'
  | '3d-showroom'
  | 'contact';

export interface WebsitePageSectionItem {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  meta?: string;
  link?: string;
}

export interface WebsitePageSection {
  id: string;
  sectionType?:
    | 'content'
    | 'banner'
    | 'services'
    | 'commercial_kitchen'
    | 'industrial_setup'
    | 'restaurant_interior'
    | 'testimonials'
    | 'work_process'
    | 'gallery'
    | 'plant_setup'
    | 'custom';
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string;
  videoUrl?: string;
  buttonText?: string;
  buttonLink?: string;
  enabled: boolean;
  order: number;
  items?: WebsitePageSectionItem[];
}

export interface WebsiteContactFormFieldConfig {
  id: string;
  label: string;
  placeholder?: string;
  required: boolean;
  enabled: boolean;
}

export interface WebsitePageContent {
  pageKey: WebsitePageKey;
  pageTitle: string;
  badge?: string;
  headline: string;
  highlightText?: string;
  subheadline: string;
  description: string;
  heroImageUrl?: string;
  heroVideoUrl?: string;
  primaryCtaText?: string;
  primaryCtaLink?: string;
  secondaryCtaText?: string;
  secondaryCtaLink?: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords?: string;
  isPublished?: boolean;
  // Home-specific structured highlights
  featuredProductIds?: string[];
  featuredCategoryIds?: string[];
  heroStats?: Array<{ value: string; label: string }>;
  // About-specific structured fields
  companyIntro?: string;
  companyHistory?: string;
  visionTitle?: string;
  visionBody?: string;
  missionTitle?: string;
  missionBody?: string;
  workProcessSteps?: Array<{ id: string; title: string; subtitle?: string; description: string }>;
  galleryImages?: Array<{ id: string; category: 'company' | 'factory' | 'team'; caption: string; imageUrl: string }>;
  testimonials?: Array<{ id: string; clientName: string; roleOrCompany: string; city?: string; rating: number; quote: string }>;
  // Ice Cream & Industrial page-specific fields
  plantSetupIntro?: string;
  processIntro?: string;
  enquiryHeadline?: string;
  enquiryButtonText?: string;
  showPricesPublicly?: boolean;
  // 3D Showroom display settings
  showroomIntroNote?: string;
  showroomDefaultUnit?: 'mm' | 'cm' | 'inch' | 'ft' | 'm';
  showroomShowUnverifiedBadge?: boolean;
  showroomEnablePlannerTab?: boolean;
  // Contact-specific fields
  contactCompanyName?: string;
  manufacturingAddress?: string;
  corporateAddress?: string;
  branchAddress?: string;
  contactPhone?: string;
  contactAltPhone?: string;
  contactEmail?: string;
  contactSupportEmail?: string;
  googleMapsLink?: string;
  businessHours?: string;
  whatsappLink?: string;
  socialLinks?: {
    facebook: string;
    instagram: string;
    linkedin: string;
    youtube: string;
    whatsapp: string;
  };
  contactFormFields?: WebsiteContactFormFieldConfig[];
  // Universal reorderable page sections
  sections: WebsitePageSection[];
}

export interface WebsitePageRevision {
  id: string;
  savedAt: string;
  savedBy: string;
  actorRole: string;
  action: 'Published' | 'Draft Saved' | 'Restored';
  summary: string;
  snapshot: WebsitePageContent;
}

export interface WebsitePageRecord {
  pageKey: WebsitePageKey;
  published: WebsitePageContent;
  draft: WebsitePageContent;
  hasUnpublishedChanges: boolean;
  isPublished: boolean;
  lastSavedDraftAt?: string;
  lastSavedDraftBy?: string;
  lastPublishedAt: string;
  lastPublishedBy: string;
  revisions: WebsitePageRevision[];
}

export interface WebsiteNavMenuItem {
  key: WebsitePageKey;
  label: string;
  view: string;
  visible: boolean;
  order: number;
}

export interface WebsiteGlobalSettings {
  logoUrl: string;
  companyName: string;
  tagline: string;
  headerAnnouncementEnabled: boolean;
  headerAnnouncementText: string;
  navItems: WebsiteNavMenuItem[];
  footerAboutText: string;
  footerCopyright: string;
  footerContactNote?: string;
  /** Dedicated, fully admin-manageable Footer Management settings (Super Admin). Optional for backwards compatibility. */
  footerSettings?: FooterSettings;
  primaryColor: string;
  accentColor: string;
  fontFamily: string;
  contactPhone: string;
  contactAltPhone?: string;
  contactEmail: string;
  whatsappLink?: string;
  socialLinks: {
    facebook: string;
    instagram: string;
    linkedin: string;
    youtube: string;
    whatsapp: string;
  };
  seoDefaultTitle: string;
  seoDefaultDescription: string;
  seoDefaultKeywords: string;
  commonBannerEnabled: boolean;
  commonBannerText: string;
  commonBannerCtaText: string;
  commonBannerCtaLink: string;
  headingAnimation?: HeadingAnimationSettings;
  updatedAt: string;
  updatedBy: string;
}

// --- Super Admin Footer Management (all footer sections fully editable) ---
export type FooterLinkItem = {
  id: string;
  label: string;
  /** Target: internal view slug (e.g. 'catalog'), '/' route, or full https URL. */
  href: string;
  visible: boolean;
  order: number;
  /** Optional icon key: 'instagram' | 'facebook' | 'youtube' | 'linkedin' | 'whatsapp' | '' */
  icon?: string;
  openInNewTab?: boolean;
};

export type FooterSectionKey =
  | 'brand'
  | 'quickLinks'
  | 'products'
  | 'contact'
  | 'banking'
  | 'serviceAreas'
  | 'policies'
  | 'bottom';

export interface FooterSectionConfig {
  key: FooterSectionKey;
  enabled: boolean;
  order: number;
}

export interface FooterBottomBarItem {
  id: string;
  kind: 'text' | 'link' | 'action';
  label: string;
  /** Link/route href for link kind. */
  href?: string;
  /** Action keys are rendered as buttons (staffLogin, adminLogin, replayWelcome, announcement). */
  actionKey?: string;
  visible: boolean;
  order: number;
  /** Optional icon key. */
  icon?: string;
}

export interface FooterSettings {
  /** Copyright line (supports {year} and {company} placeholders) */
  copyrightText: string;
  /** 'auto' = current year, or explicit year */
  copyrightYear: 'auto' | string;
  companyName: string;
  aboutText: string;
  /** Bottom-most single-line footer items (copyright + links + actions) */
  bottomBarItems: FooterBottomBarItem[];
  /** Navigation-style footer link columns */
  quickLinks: FooterLinkItem[];
  productLinks: FooterLinkItem[];
  /** Contact block */
  contact: {
    enabled: boolean;
    showAddress: boolean;
    showPhone: boolean;
    showEmail: boolean;
    showWebsite: boolean;
    showHours: boolean;
    showGstin: boolean;
    showPan: boolean;
    address?: string;
    phone?: string;
    altPhone?: string;
    email?: string;
    website?: string;
    businessHours?: string;
    gstin?: string;
    panNumber?: string;
  };
  /** Policy documents: link + content (stored for admin editing + view rendering) */
  policies: Array<{
    id: string;
    label: string;
    view: string;
    visible: boolean;
    order: number;
    content?: string;
  }>;
  socialLinks: Array<{
    id: string;
    label: string;
    url: string;
    icon: string;
    visible: boolean;
    order: number;
  }>;
  /** Banking + service areas blocks */
  bankingEnabled: boolean;
  serviceAreasEnabled: boolean;
  serviceAreasTitle?: string;
  serviceAreasDescription?: string;
  /** Section visibility and ordering */
  sections: FooterSectionConfig[];
  /** Appearance */
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  borderColor: string;
  fontSizePx: number;
  fontWeight: number;
  sectionSpacingPx: number;
  alignment: 'left' | 'center' | 'between';
  /** Bottom strip appearance */
  bottomFontSizePx: number;
  bottomTextColor: string;
  bottomBackgroundColor: string;
  bottomSeparator: string;
  /** Publish state + timestamp */
  updatedAt: string;
  updatedBy: string;
  publishedAt?: string;
  publishedBy?: string;
}

export type HeadingAnimationEffect =
  | '3d_slide_left'
  | '3d_slide_right'
  | '3d_upward_reveal'
  | 'letter_writing'
  | 'word_reveal'
  | 'metallic_light_sweep'
  | 'depth_zoom_reveal'
  | 'perspective_flip_in'
  | 'soft_glow_reveal'
  | 'elegant_fade_slide'
  // Legacy values preserved for seamless backwards compatibility with existing DB records
  | 'cinematic_writing'
  | 'writing'
  | 'sliding'
  | 'fade'
  | 'light_sweep';

export type HeadingAnimationDirection = 'ltr' | 'rtl' | 'up' | 'center';

export type HeadingAnimationPageKey =
  | 'home'
  | 'about'
  | 'products'
  | 'ice-cream-machine'
  | 'industrial-machinery'
  | '3d-showroom'
  | 'custom-fabrication'
  | 'projects'
  | 'contact'
  | 'footer';

export type LogoAnimationStyle =
  | '3d_rotation'
  | 'perspective_tilt'
  | 'metallic_glow'
  | 'subtle_float';

export interface LogoAnimationSettings {
  enabled: boolean;
  style: LogoAnimationStyle;
  durationMs: number;
  repeatIntervalMs: number;
  depthIntensity: number;
  glowIntensity: number;
}

export interface HeadingAnimationPageOverride {
  useGlobal?: boolean;
  enabled?: boolean;
  subtitleEnabled?: boolean;
  repeatingEnabled?: boolean;
  effect?: HeadingAnimationEffect;
  speedMs?: number;
  secondarySpeedMs?: number;
  repeatIntervalMs?: number;
  subtitleDelayMs?: number;
  direction?: HeadingAnimationDirection;
  highlightColor?: string;
  metallicSweep?: boolean;
  depthIntensity?: number;
  lightSweepIntensity?: number;
  glowIntensity?: number;
}

export interface HeadingAnimationSectionOverride {
  enabled?: boolean;
  effect?: HeadingAnimationEffect;
  durationMs?: number;
  repeatIntervalMs?: number;
  direction?: HeadingAnimationDirection;
}

export interface HeadingAnimationSettings {
  enabled: boolean;
  subtitleEnabled: boolean;
  repeatingEnabled?: boolean;
  pauseOffscreen?: boolean;
  effect: HeadingAnimationEffect;
  speedMs: number;
  secondarySpeedMs?: number;
  repeatIntervalMs?: number;
  subtitleDelayMs: number;
  staggerOffsetMs?: number;
  direction: HeadingAnimationDirection;
  highlightColor: string;
  metallicSweep: boolean;
  depthIntensity?: number;
  lightSweepIntensity?: number;
  glowIntensity?: number;
  logoAnimation?: LogoAnimationSettings;
  pageOverrides: Partial<Record<HeadingAnimationPageKey, HeadingAnimationPageOverride>>;
  sectionOverrides?: Record<string, HeadingAnimationSectionOverride>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface IndustrialMachineryCategoryRecord {
  id: string;
  name: string;
  slug: string;
  displayOrder: number;
  active: boolean;
  description?: string;
  productCount?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type IndustrialMachinerySortOption =
  | 'featured'
  | 'newest'
  | 'name-asc'
  | 'name-desc'
  | 'price-asc'
  | 'price-desc';

export interface IndustrialMachinerySearchParams {
  category?: string; // 'all' or category name / slug
  q?: string;
  sort?: IndustrialMachinerySortOption;
  page?: number;
  pageSize?: number;
  priceRanges?: string[];
  powerTypes?: string[];
  materials?: string[];
  capacities?: string[];
  availabilities?: string[];
  featuredOnly?: boolean;
}

export interface IndustrialMachineryFacetOption {
  value: string;
  label: string;
  count: number;
}

export interface IndustrialMachineryFacets {
  priceRanges: IndustrialMachineryFacetOption[];
  powerTypes: IndustrialMachineryFacetOption[];
  materials: IndustrialMachineryFacetOption[];
  capacities: IndustrialMachineryFacetOption[];
  availabilities: IndustrialMachineryFacetOption[];
  featuredCount: number;
}

export interface IndustrialMachinerySuggestion {
  id: string;
  name: string;
  modelNumber?: string;
  category: string;
  price?: number;
  image?: string;
}

export interface IndustrialMachinerySearchResponse {
  items: Product[];
  totalCount: number;
  allPublishedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  activeCategory: string;
  categories: IndustrialMachineryCategoryRecord[];
  facets: IndustrialMachineryFacets;
  suggestions: IndustrialMachinerySuggestion[];
}

export interface WebsiteChangeHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  targetType: 'page' | 'global_settings' | 'footer_settings' | 'product';
  targetKey: string;
  targetLabel: string;
  action: string;
  summary: string;
  previousSummary?: string;
  updatedSummary?: string;
  revisionId?: string;
}

export interface PublishedWebsiteBundle {
  pages: Record<WebsitePageKey, WebsitePageContent>;
  globalSettings: WebsiteGlobalSettings;
}

export interface AdminWebsiteBundle {
  pages: Record<WebsitePageKey, WebsitePageRecord>;
  globalSettings: WebsiteGlobalSettings;
  history: WebsiteChangeHistoryEntry[];
}

// --- Accountant ERP: Payments, Credit/Debit Notes, Stock Movements ---

export interface PaymentLedgerEntry {
  id: string;
  date: string;
  type: 'Received' | 'Made';
  partyType: 'Customer' | 'Supplier' | 'Expense';
  partyName: string;
  referenceType: 'Invoice' | 'Order' | 'PurchaseOrder' | 'Expense' | 'Advance';
  referenceId?: string;
  referenceNumber?: string;
  amount: number;
  paymentMode: 'Bank Transfer' | 'UPI' | 'NEFT' | 'RTGS' | 'Cheque' | 'Cash';
  utrOrRef: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
  reversedByEntryId?: string;
  reversalOfEntryId?: string;
}

export interface CreditDebitNote {
  id: string;
  noteNumber: string;
  noteType: 'Credit Note' | 'Debit Note';
  date: string;
  partyName: string;
  partyGstin?: string;
  referenceInvoiceNumber?: string;
  reason: string;
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  status: 'Issued' | 'Adjusted' | 'Cancelled';
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
}

export interface StockMovementRecord {
  id: string;
  timestamp: string;
  productId: string;
  productName: string;
  sku: string;
  movementType:
    | 'Opening Stock'
    | 'Stock In'
    | 'Stock Out'
    | 'Purchase Receipt'
    | 'Sales Dispatch'
    | 'Purchase Return'
    | 'Manual Adjustment';
  quantityChange: number;
  previousStock: number;
  newStock: number;
  referenceNumber?: string;
  warehouseLocation?: string;
  reason: string;
  actorName: string;
  isReversed?: boolean;
  reversedByMovementId?: string;
  reversalOfMovementId?: string;
}

// --- E-Way Bill & E-Invoice Management ---

export interface EWayBillValidationRules {
  gstConsignmentThresholdInr: number;
  requireVehicleForRoad: boolean;
  enforceSixDigitPin: boolean;
  allowManualPortalFallback: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface EWayBillPayload {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  documentType: 'Tax Invoice' | 'Delivery Challan' | 'Bill of Supply';
  supplyType: 'Outward' | 'Inward';
  subSupplyType?: string;
  supplierGstin: string;
  supplierName?: string;
  supplierLegalName?: string;
  recipientGstin: string;
  recipientName: string;
  goodsDescription?: string;
  hsnCode?: string;
  quantity?: number;
  unit?: string;
  taxableValue: number;
  cgstRate?: number;
  sgstRate?: number;
  igstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalInvoiceValue: number;
  fromAddress: string;
  fromState?: string;
  fromStateCode: string;
  fromPinCode: string;
  toAddress: string;
  toState?: string;
  toStateCode: string;
  toPinCode: string;
  approxDistanceKm: number;
  transportMode: 'Road' | 'Rail' | 'Air' | 'Ship';
  transporterId?: string;
  transporterName?: string;
  transporterDocNo?: string;
  transporterDocNumber?: string;
  transporterDocDate?: string;
  vehicleNumber?: string;
  vehicleType?: 'Regular' | 'ODC';
  items?: Array<{
    productName: string;
    hsnCode: string;
    quantity: number;
    unit: string;
    taxableAmount: number;
    gstRate: number;
  }>;
}

export interface EWayBillRecord {
  id: string;
  ewayBillNumber?: string;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  payload: EWayBillPayload;
  status: 'Generated' | 'Pending' | 'Failed' | 'Cancelled' | 'Expired';
  generationDate?: string;
  validityDate?: string;
  apiEnvironment: 'unconfigured' | 'sandbox' | 'production';
  apiResponseCode?: string;
  apiResponseMessage: string;
  pdfUrl?: string;
  generatedBy: string;
  createdAt: string;
  updatedAt: string;
  partBHistory?: Array<{
    updatedAt: string;
    updatedBy: string;
    vehicleNumber: string;
    transportMode: string;
    reason: string;
  }>;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
}

export interface EWayBillConfigStatus {
  configured: boolean;
  environment: 'unconfigured' | 'sandbox' | 'production';
  providerConfigured: boolean;
  baseUrlConfigured: boolean;
  message: string;
  officialPortalUrl: string;
  officialEInvoiceUrl: string;
  rules: EWayBillValidationRules;
}

// ==========================================
// ADMINISTRATION MODULE: STAFF REGISTER, ATTENDANCE, PAYROLL & SITE LOGIN
// ==========================================

export type StaffCategory =
  | 'Website / IT Staff'
  | 'Manufacturing Unit Staff'
  | 'Office Staff'
  | 'Sales & Marketing Staff'
  | 'Accounts Staff'
  | 'Site Installation Staff'
  | 'Fabrication Staff'
  | 'Production Staff'
  | 'Store & Inventory Staff'
  | 'Other Staff';

export type StaffWorkLocation =
  | 'Website / Online Work'
  | 'Manufacturing Unit (Mfg Unit)'
  | 'Market'
  | 'Customer Site / Project Site'
  | 'Corporate Office'
  | 'Branch Office';

export type StaffSalaryType = 'Monthly' | 'Daily' | 'Hourly';

export type StaffStatus = 'Active' | 'Inactive' | 'On Leave' | 'Resigned' | 'Deleted';

export type StaffGender = 'Male' | 'Female' | 'Other' | 'Prefer not to say';

export type StaffEmployeeType = 'Permanent' | 'Contract' | 'Probation' | 'Intern' | 'Part-Time' | 'Consultant';

export type StaffCustomFieldType = 'text' | 'number' | 'date' | 'dropdown' | 'checkbox' | 'file' | 'longtext';

export interface StaffCustomFieldDefinition {
  id: string;
  label: string;
  type: StaffCustomFieldType;
  options?: string[]; // for dropdown
  required?: boolean;
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface StaffCustomFieldValue {
  fieldId: string;
  value: string | number | boolean | null;
  fileName?: string;
  url?: string;
}

export interface DepartmentMasterItem {
  id: string;
  name: string;
  description?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface DesignationMasterItem {
  id: string;
  name: string;
  department?: string;
  level?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface StaffTrashRecord {
  staff: StaffMember;
  deletedAt: string;
  deletedBy: string;
}

export type WeeklyOffDay =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'None';

export type StaffSelfPermission =
  | 'my_profile'
  | 'my_attendance'
  | 'my_monthly_attendance'
  | 'my_salary'
  | 'my_salary_slips'
  | 'my_assigned_work'
  | 'my_project_site'
  | 'self_attendance_checkin'
  | 'leave_request';

export interface StaffDocument {
  id: string;
  title: string;
  docType:
    | 'ID Proof'
    | 'Address Proof'
    | 'Offer Letter'
    | 'Qualification'
    | 'Experience'
    | 'Appointment Letter'
    | 'Resume'
    | 'Photograph'
    | 'Other';
  fileName: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface StaffMember {
  id: string;
  employeeCode: string; // e.g. KK-EMP-0001
  fullName: string;
  photoUrl?: string;
  fatherName?: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  address: string;
  joiningDate: string; // YYYY-MM-DD
  department: string;
  designation: string;
  staffCategory: StaffCategory;
  workLocation: StaffWorkLocation;
  monthlySalary: number;
  dailyWage: number;
  hourlyRate?: number;
  salaryType: StaffSalaryType;
  weeklyOff: WeeklyOffDay;
  reportingManager?: string;
  loginUsername?: string;
  loginAccessEnabled: boolean;
  websiteLoginOverride?: boolean;
  hasPasswordSet?: boolean;
  selfPermissions: StaffSelfPermission[];
  assignedWorkNotes?: string;
  status: StaffStatus;
  documents: StaffDocument[];
  remarks?: string;
  // --- Extended Staff Master fields (all optional for backward compatibility) ---
  dateOfBirth?: string; // YYYY-MM-DD
  gender?: StaffGender;
  permanentAddress?: string;
  emergencyContactName?: string;
  emergencyContactMobile?: string;
  idDocumentType?: string;
  idDocumentNumber?: string;
  employeeType?: StaffEmployeeType;
  shift?: string;
  workingHours?: string;
  allowances?: number;
  deductions?: number;
  overtimeRules?: string;
  reportingManagerId?: string;
  /** Values for Super-Admin-defined custom fields (keyed by fieldId). */
  customFieldValues?: StaffCustomFieldValue[];
  /** Soft-delete metadata — preserves history, record can be restored. */
  deletedAt?: string;
  deletedBy?: string;
  lastLoginAt?: string;
  createdAt: string;
  createdBy?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface StaffMemberRecord extends StaffMember {
  passwordHash?: string;
}

export type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Half Day'
  | 'Paid Leave'
  | 'Unpaid Leave'
  | 'Weekly Off'
  | 'Holiday'
  | 'Work From Site'
  | 'Work From Office'
  | 'Work From Manufacturing Unit'
  | 'Work From Market';

export type OtApprovalStatus = 'None' | 'Pending' | 'Approved' | 'Rejected';
export type OdDayType = 'None' | 'Weekly Off' | 'Declared Holiday' | 'Non-Working Day';
export type OdApprovalStatus = 'None' | 'Pending' | 'Approved' | 'Rejected';
export type OtDayEquivalentPolicy = 'informational' | 'additional_paid_day';
export type OdPaymentMode = 'one_additional_day' | 'holiday_double_wage' | 'custom_multiplier' | 'fixed_daily_rate';
export type EstablishmentType = 'factory' | 'shop_commercial' | 'custom';

export interface AttendanceEditAuditEntry {
  editedAt: string;
  editedBy: string;
  editedByRole?: string;
  reason: string;
  previousInTime?: string;
  previousOutTime?: string;
  newInTime?: string;
  newOutTime?: string;
  recalculatedActualHours: number;
  recalculatedOtHours: number;
  recalculatedOdCredit: number;
}

export type OtOdComplianceCode =
  | 'DAILY_LIMIT_EXCEEDED'
  | 'WEEKLY_LIMIT_EXCEEDED'
  | 'OT_CAP_EXCEEDED'
  | 'MISSING_APPROVAL'
  | 'MISSING_CONSENT'
  | 'MISSING_PUNCH'
  | 'DUPLICATE_ENTRY';

export interface OtOdComplianceFlag {
  code: OtOdComplianceCode;
  severity: 'warning' | 'error';
  message: string;
  date?: string;
}

export interface ShiftPolicyConfig {
  id: string;
  name: string;
  scope: 'company' | 'department' | 'location' | 'employee';
  targetDepartment?: string;
  targetLocation?: StaffWorkLocation;
  targetStaffId?: string;
  shiftStartTime: string; // HH:mm e.g. '09:00'
  shiftEndTime: string; // HH:mm e.g. '18:00'
  breakDurationMinutes: number; // e.g. 60 unpaid minutes
  normalWorkingHours: number; // e.g. 8 (after unpaid break)
  weeklyWorkingDays: number; // e.g. 6
  weeklyOffDays: WeeklyOffDay[]; // e.g. ['Sunday']
  dailyOtThresholdHours: number; // e.g. 8 (or 9 if break=0)
  weeklyOtThresholdHours: number; // e.g. 48
  dailyLegalMaxHours: number; // e.g. 9
  weeklyLegalMaxHours: number; // e.g. 48
  otMonthlyMaxHours: number; // e.g. 50
  otQuarterlyMaxHours: number; // e.g. 125
  otMultiplier: number; // e.g. 2 (statutory double ordinary wage)
  otConversionHours: number; // default 9 hours = 1 OT Day Equivalent
  otDayEquivalentPolicy: OtDayEquivalentPolicy;
  otApprovalRequired: boolean;
  otConsentRequired: boolean;
  odEnabled: boolean;
  odPartialProRataEnabled: boolean;
  odPaymentMode: OdPaymentMode;
  odWeeklyOffMultiplier: number; // e.g. 1.0 or 2.0
  odHolidayMultiplier: number; // e.g. 2.0
  odCustomDailyRate?: number;
  establishmentType: EstablishmentType;
  stateJurisdiction: 'Bihar' | 'Central' | 'Custom';
  employeeCategoryNote?: string;
  isActive: boolean;
}

export interface DailyAttendanceRecord {
  id: string;
  staffId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  date: string; // YYYY-MM-DD
  checkInTime?: string; // effective HH:mm
  checkOutTime?: string; // effective HH:mm
  registerInTime?: string; // original immutable register punch HH:mm
  registerOutTime?: string; // original immutable register punch HH:mm
  editedInTime?: string; // authorized edited HH:mm
  editedOutTime?: string; // authorized edited HH:mm
  totalWorkingHours: number; // actual working hours after break deduction
  shiftPolicyId?: string;
  scheduledShiftLabel?: string;
  breakDurationMinutes?: number;
  normalWorkingHours?: number;
  actualWorkingHours?: number;
  extraWorkingHours?: number;
  calculatedOtHours?: number;
  approvedOtHours?: number;
  otApprovalStatus?: OtApprovalStatus;
  otRequestReason?: string;
  otConsentConfirmed?: boolean;
  otRequestedAt?: string;
  otRequestedBy?: string;
  otApprovedBy?: string;
  otApprovedAt?: string;
  otRejectionReason?: string;
  odEligible?: boolean;
  odDayType?: OdDayType;
  odStatus?: OdApprovalStatus;
  odCredit?: number; // 0, 0.5, 1, or pro-rata
  odReason?: string;
  odRequestedAt?: string;
  odRequestedBy?: string;
  odApprovedBy?: string;
  odApprovedAt?: string;
  odRejectionReason?: string;
  status: AttendanceStatus;
  workLocation: StaffWorkLocation;
  remarks?: string;
  enteredBy: string;
  enteredByRole?: string;
  entryTimestamp: string;
  updatedAt?: string;
  updatedBy?: string;
  editedBy?: string;
  editedAt?: string;
  editReason?: string;
  editHistory?: AttendanceEditAuditEntry[];
  complianceFlags?: OtOdComplianceFlag[];
  linkedLeaveId?: string;
  isSelfMarked?: boolean;
}

export interface MonthlyAttendanceSummaryRow {
  staffId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  workLocation: StaffWorkLocation;
  weeklyOff: WeeklyOffDay;
  status: StaffStatus;
  year: number;
  month: number; // 1-12
  daysInMonth: number;
  dayStatusMap: Record<number, AttendanceStatus | ''>;
  dayRecordMap: Record<number, DailyAttendanceRecord | undefined>;
  presentDays: number;
  absentDays: number;
  halfDays: number;
  paidLeaves: number;
  unpaidLeaves: number;
  weeklyOffs: number;
  holidays: number;
  totalWorkingDays: number;
  totalPayableDays: number;
  totalHoursWorked: number;
  overtimeHours: number; // approved payable OT hours (legacy-compatible)
  calculatedOtHours?: number;
  approvedOtHours?: number;
  pendingOtHours?: number;
  weeklyThresholdOtHours?: number;
  otConversionHours?: number;
  otDayEquivalent?: number;
  remainingOtHours?: number;
  approvedOdDays?: number;
  pendingOdDays?: number;
  weeklyOffOdDays?: number;
  holidayOdDays?: number;
  complianceFlags?: OtOdComplianceFlag[];
}

export type LeaveType = 'Paid Leave' | 'Unpaid Leave' | 'Casual Leave' | 'Sick Leave';

export type LeaveRequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export interface LeaveRequestRecord {
  id: string;
  staffId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  leaveType: LeaveType;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  totalDays: number;
  reason: string;
  status: LeaveRequestStatus;
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionRemarks?: string;
}

export interface HolidayRecord {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: 'National' | 'Festival' | 'Company';
  isPaid: boolean;
  remarks?: string;
  createdAt: string;
  createdBy?: string;
}

export interface ProjectSiteAssignment {
  id: string;
  projectName: string;
  customerName: string;
  siteAddress: string;
  assignedStaffIds: string[];
  siteIncharge?: string;
  startDate: string;
  expectedEndDate?: string;
  status: 'Active' | 'Completed' | 'On Hold';
  workDetails?: string;
  createdAt: string;
  createdBy?: string;
  updatedAt: string;
  updatedBy?: string;
}

export type PayrollPaymentMode = 'Bank Transfer' | 'NEFT' | 'IMPS' | 'UPI' | 'Cash' | 'Cheque';

export type PayrollPaymentStatus = 'Pending' | 'Partially Paid' | 'Fully Paid';

export type PayrollRecordStatus = 'Draft' | 'Reviewed' | 'Approved' | 'Locked';

export interface SalaryAdvanceRecord {
  id: string;
  staffId: string;
  employeeCode: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  amount: number;
  paymentMode: PayrollPaymentMode;
  reference?: string;
  reason: string;
  status: 'Open' | 'Deducted' | 'Cancelled';
  deductedInMonth?: string; // YYYY-MM
  deductedSalaryId?: string;
  recordedBy: string;
  createdAt: string;
}

export interface SalaryPaymentRecord {
  id: string;
  paymentDate: string; // YYYY-MM-DD
  amount: number;
  paymentMode: PayrollPaymentMode;
  transactionReference: string;
  remarks?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface SalaryCorrectionEntry {
  timestamp: string;
  actorName: string;
  reason: string;
  previousNetPayable: number;
  newNetPayable: number;
}

export interface PayrollCalculationSnapshot {
  computedAt: string;
  policyId: string;
  policyName: string;
  basisDays: number;
  normalWorkingHours: number;
  ordinaryDailyRate: number;
  ordinaryHourlyRate: number;
  otMultiplier: number;
  approvedOtHours: number;
  pendingOtHoursExcluded: number;
  weeklyThresholdOtHours: number;
  otConversionHours: number;
  otCarryForwardFromPrevious: number;
  otDayEquivalent: number;
  remainingOtHours: number;
  otDayEquivalentPolicy: OtDayEquivalentPolicy;
  otWageAmount: number;
  otDayEquivalentBenefitAmount: number;
  approvedOdDays: number;
  pendingOdDaysExcluded: number;
  odWeeklyOffDays: number;
  odHolidayDays: number;
  odWeeklyOffRate: number;
  odHolidayRate: number;
  odWageAmount: number;
  doublePaymentGuardPassed: boolean;
  otFormulaSummary: string;
  odFormulaSummary: string;
  complianceWarnings: OtOdComplianceFlag[];
  finalizedAt?: string;
  finalizedBy?: string;
  locked?: boolean;
}

export interface MonthlySalaryRecord {
  id: string;
  staffId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  workLocation: StaffWorkLocation;
  salaryType: StaffSalaryType;
  salaryMonth: string; // YYYY-MM
  daysInMonth: number;
  presentDays: number;
  absentDays: number;
  halfDays: number;
  paidLeaves: number;
  unpaidLeaves: number;
  weeklyOffs: number;
  holidays: number;
  totalPayableDays: number;
  basicSalary: number;
  allowances: number;
  incentives: number;
  overtimeHours: number;
  overtimeAmount: number;
  otDayEquivalent?: number;
  remainingOtHours?: number;
  otCarryForwardFromPrevious?: number;
  otDayEquivalentPolicy?: OtDayEquivalentPolicy;
  otDayEquivalentBenefitAmount?: number;
  approvedOdDays?: number;
  odWeeklyOffDays?: number;
  odHolidayDays?: number;
  odDailyRate?: number;
  odAmount?: number;
  bonus: number;
  otherEarnings: number;
  absentDeduction: number;
  unpaidLeaveDeduction: number;
  advanceSalaryDeduction: number;
  otherDeductions: number;
  grossSalary: number;
  totalDeductions: number;
  netPayableSalary: number;
  amountPaid: number;
  balanceAmount: number;
  paymentDate?: string;
  paymentMode?: PayrollPaymentMode;
  transactionReference?: string;
  paymentStatus: PayrollPaymentStatus;
  payrollStatus: PayrollRecordStatus;
  deductedAdvanceIds: string[];
  payments: SalaryPaymentRecord[];
  remarks?: string;
  generatedAt: string;
  generatedBy: string;
  approvedAt?: string;
  approvedBy?: string;
  lockedAt?: string;
  lockedBy?: string;
  updatedAt: string;
  updatedBy?: string;
  correctionHistory?: SalaryCorrectionEntry[];
  calculationSnapshot?: PayrollCalculationSnapshot;
}

export interface StaffLoginHistoryRecord {
  id: string;
  staffId?: string;
  employeeCode?: string;
  staffName?: string;
  identifier: string;
  assignedWorkLocation?: StaffWorkLocation;
  selectedWorkLocation?: StaffWorkLocation;
  loginAt: string;
  logoutAt?: string;
  activityStatus: 'Active' | 'Logged Out' | 'Revoked' | 'Blocked' | 'Failed';
  ipAddress?: string;
  userAgent?: string;
  details: string;
}

export interface AdministrationSettings {
  workingDaysBasis: 'calendar_days' | 'fixed_26' | 'fixed_30';
  halfDayDeductionRatio: number; // e.g. 0.5
  weeklyOffPaid: boolean;
  holidayPaid: boolean;
  standardDailyHours: number; // e.g. 8
  overtimeHourlyMultiplier: number; // e.g. 2.0
  defaultShiftStart: string; // e.g. 09:00
  defaultShiftEnd: string; // e.g. 18:00
  allowStaffSelfAttendanceGlobally: boolean;
  annualPaidLeaveQuota: number;
  annualCasualLeaveQuota: number;
  annualSickLeaveQuota: number;
  autoRevokeWebsiteLoginOnTransfer: boolean;
  defaultStaffSelfPermissions: StaffSelfPermission[];
  defaultShiftPolicy?: ShiftPolicyConfig;
  shiftPolicies?: ShiftPolicyConfig[];
  payrollPeriodStartDay?: number; // 1
  payrollPeriodEndDay?: number; // 31
  otCarryForwardEnabled?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface StaffOtOdSelfSummary {
  month: string;
  presentDays: number;
  totalPayableDays: number;
  totalWorkingHours: number;
  totalApprovedOtHours: number;
  pendingOtHours: number;
  otConversionHours: number;
  otDayEquivalent: number;
  remainingOtHours: number;
  otCarryForwardFromPrevious: number;
  totalApprovedOdDays: number;
  pendingOdDays: number;
  pendingOtRequestsCount: number;
  pendingOdRequestsCount: number;
  otEarnings: number;
  odEarnings: number;
  totalExtraEarnings: number;
  paymentStatus: PayrollPaymentStatus | 'Not Generated';
  policySummary: {
    shiftLabel: string;
    breakDurationMinutes: number;
    normalWorkingHours: number;
    otMultiplier: number;
    otConversionHours: number;
    otDayEquivalentPolicy: OtDayEquivalentPolicy;
  };
  records: DailyAttendanceRecord[];
}

// ==========================================
// WEBSITE MEDIA LIBRARY, SIZE GUIDE & SUPER ADMIN MEDIA MANAGEMENT
// ==========================================

export type MediaAssetType = 'image' | 'video';

export type MediaFitMode = 'cover' | 'contain' | 'fill' | 'original' | 'custom';

export type MediaDeviceTarget = 'all' | 'desktop' | 'mobile' | 'tablet';

export type MediaAssetStatus = 'Active' | 'Inactive' | 'Draft' | 'Archived';

export type MediaPageBucket =
  | 'home'
  | 'about'
  | 'products'
  | 'ice-cream-machine'
  | 'industrial-machinery'
  | '3d-showroom'
  | 'contact'
  | 'testimonials'
  | 'header-footer'
  | 'gallery'
  | 'other';

export type MediaCategoryKey =
  | 'main_hero_banner'
  | 'hero_banner_mobile'
  | 'homepage_promo_poster'
  | 'wide_promo_banner'
  | 'product_main_image'
  | 'product_thumbnail'
  | 'product_category_image'
  | 'industrial_machinery_image'
  | 'about_us_image'
  | 'client_profile_photo'
  | 'client_company_logo'
  | 'gallery_image'
  | 'website_logo'
  | 'website_favicon'
  | 'video_hero_banner'
  | 'promotional_video'
  | 'mobile_promotional_video'
  | 'product_demo_video';

export interface MediaSizeGuideItem {
  key: MediaCategoryKey;
  label: string;
  assetType: MediaAssetType;
  recommendedWidth: number;
  recommendedHeight: number;
  aspectRatio: string;
  maxFileSizeKB: number;
  allowedFormats: string[];
  notes?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface MediaUsageRef {
  id: string;
  entityType:
    | 'product'
    | 'category'
    | 'website_page'
    | 'website_cms'
    | 'about_us'
    | 'testimonial'
    | 'settings'
    | 'ice_cream_process'
    | 'planner'
    | 'invoice'
    | 'static_asset';
  entityId: string;
  entityName: string;
  pageBucket: MediaPageBucket;
  pageLabel: string;
  fieldPath: string;
  deviceTarget: MediaDeviceTarget;
}

export interface MediaVersionEntry {
  id: string;
  versionNumber: number;
  url: string;
  originalUrl?: string;
  optimizedUrl?: string;
  thumbnailUrl?: string;
  fileType: string;
  actualWidth: number | null;
  actualHeight: number | null;
  aspectRatio: string;
  fileSizeBytes: number | null;
  fitMode: MediaFitMode;
  objectPosition?: string;
  changedAt: string;
  changedBy: string;
  changedByRole: string;
  note?: string;
  pageOrLocation?: string;
}

export interface MediaVideoConfig {
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  posterUrl?: string;
  mobileVideoUrl?: string;
  startTimeSec?: number;
  endTimeSec?: number;
  displayPosition?: 'hero' | 'banner' | 'section' | 'product-detail' | 'modal';
  showDesktop: boolean;
  showMobile: boolean;
  durationSeconds?: number | null;
}

export interface MediaAssetDraftPayload {
  name: string;
  url: string;
  originalUrl?: string;
  optimizedUrl?: string;
  thumbnailUrl?: string;
  fileType: string;
  mimeType?: string;
  actualWidth: number | null;
  actualHeight: number | null;
  aspectRatio: string;
  fileSizeBytes: number | null;
  fitMode: MediaFitMode;
  objectPosition?: string;
  altText?: string;
  categoryKey: MediaCategoryKey;
  deviceTarget: MediaDeviceTarget;
  videoConfig?: MediaVideoConfig;
  overrideDimensionWarning?: boolean;
  isOptimized?: boolean;
  savedAt: string;
  savedBy: string;
}

export interface MediaAssetRecord {
  id: string;
  name: string;
  assetType: MediaAssetType;
  categoryKey: MediaCategoryKey;
  url: string;
  originalUrl?: string;
  optimizedUrl?: string;
  thumbnailUrl?: string;
  fileType: string;
  mimeType?: string;
  actualWidth: number | null;
  actualHeight: number | null;
  aspectRatio: string;
  fileSizeBytes: number | null;
  dimensionSource: 'binary_header' | 'browser_measured' | 'pending_measurement';
  fitMode: MediaFitMode;
  objectPosition?: string;
  altText?: string;
  deviceTarget: MediaDeviceTarget;
  pageBucket: MediaPageBucket;
  pageLabel: string;
  locationSummary: string;
  status: MediaAssetStatus;
  overrideDimensionWarning?: boolean;
  isOptimized?: boolean;
  videoConfig?: MediaVideoConfig;
  usages: MediaUsageRef[];
  versions: MediaVersionEntry[];
  draft?: MediaAssetDraftPayload | null;
  hasUnpublishedDraft?: boolean;
  uploadedAt: string;
  uploadedBy: string;
  updatedAt: string;
  updatedBy: string;
  archivedAt?: string;
  archivedBy?: string;
}

export interface MediaAuditSummary {
  totalAssets: number;
  imagesCount: number;
  videosCount: number;
  activeCount: number;
  draftCount: number;
  archivedCount: number;
  dimensionMismatchCount: number;
  oversizedCount: number;
  unmeasuredCount: number;
  lastAuditAt: string;
}

export interface MediaValidationFeedback {
  recommendedSizeLabel: string;
  actualSizeLabel: string;
  recommendedFileSizeLabel: string;
  actualFileSizeLabel: string;
  isDimensionMeasured: boolean;
  hasDimensionMismatch: boolean;
  isFileSizeTooLarge: boolean;
  isOptimized: boolean;
  statusTags: Array<
    | 'Recommended Size'
    | 'Actual Uploaded Size'
    | 'Dimension Mismatch'
    | 'File Size Too Large'
    | 'Image Successfully Optimized'
    | 'Optimal Fit'
  >;
  messages: string[];
}

// --- Premium 3D Cinematic Welcome Popup, Latest Offers & Announcements ---

export type WelcomePopupFrequency =
  | 'first_visit'
  | 'once_per_session'
  | 'every_visit'
  | 'interval_hours';

export type WelcomePopupPosition = 'center' | 'top-center' | 'bottom-center';

export type WelcomePopupEntranceAnimation =
  | 'cinematic-zoom'
  | 'slide-up'
  | 'fade-scale'
  | 'flip-3d';

export type WelcomePopupWidthPreset = 'compact' | 'medium' | 'wide' | 'custom';

export type WelcomePopupCtaActionType =
  | 'view'
  | 'category'
  | 'product'
  | 'offer_details'
  | 'contact'
  | 'whatsapp'
  | 'external';

export type WelcomePopupAnnouncementStatus =
  | 'Published'
  | 'Draft'
  | 'Unpublished'
  | 'Archived';

export type WelcomePopupCategoryTag =
  | 'Latest Offers'
  | 'Special Discounts'
  | 'New Product Launch'
  | 'New Machinery Launch'
  | 'Festival Offers'
  | 'Commercial Kitchen Equipment Offers'
  | 'Restaurant & Hotel Kitchen Setup Offers'
  | 'Industrial Canteen Setup'
  | 'Food Truck Launch'
  | 'New Theme Restaurant Projects'
  | 'Dealer / Distributor Recruitment'
  | 'Important Company Announcements'
  | 'Latest Projects and Achievements'
  | 'Exhibition and Event Announcements';

export interface WelcomePopupImageAsset {
  url: string;
  actualWidth: number | null;
  actualHeight: number | null;
  aspectRatio: string;
  fileSizeBytes: number | null;
  fileType: string;
  objectPosition: string;
  fitMode: 'cover' | 'contain';
}

export interface WelcomePopupAnnouncementSnapshot {
  versionNumber: number;
  savedAt: string;
  savedBy: string;
  note?: string;
  title: string;
  categoryTag: WelcomePopupCategoryTag;
  mainHeading: string;
  subheading: string;
  detailedMessage: string;
  offerTitle: string;
  discountDetails: string;
  offerStartDate?: string;
  offerExpiryDate?: string;
  ctaText: string;
  ctaActionType: WelcomePopupCtaActionType;
  ctaDestination: string;
  whatsappCtaEnabled: boolean;
  whatsappCtaText?: string;
  whatsappMessage?: string;
  useSingleImage: boolean;
  desktopImage: WelcomePopupImageAsset;
  mobileImage?: WelcomePopupImageAsset | null;
  status: WelcomePopupAnnouncementStatus;
}

export interface WelcomePopupAnnouncement {
  id: string;
  title: string;
  categoryTag: WelcomePopupCategoryTag;
  mainHeading: string;
  subheading: string;
  detailedMessage: string;
  offerTitle: string;
  discountDetails: string;
  offerStartDate?: string;
  offerExpiryDate?: string;
  ctaText: string;
  ctaActionType: WelcomePopupCtaActionType;
  ctaDestination: string;
  whatsappCtaEnabled: boolean;
  whatsappCtaText?: string;
  whatsappMessage?: string;
  useSingleImage: boolean;
  desktopImage: WelcomePopupImageAsset;
  mobileImage?: WelcomePopupImageAsset | null;
  status: WelcomePopupAnnouncementStatus;
  sortOrder: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  publishedAt?: string;
  archivedAt?: string;
  versions: WelcomePopupAnnouncementSnapshot[];
}

export interface WelcomePopupSettings {
  enabled: boolean;
  autoplay: boolean;
  imageAnimationEnabled: boolean;
  cinematic3dEnabled: boolean;
  colorLightingEnabled: boolean;
  backgroundBlurEnabled: boolean;
  backgroundOverlayEnabled: boolean;
  widthPreset: WelcomePopupWidthPreset;
  customWidthPx: number;
  customHeightPx: number;
  position: WelcomePopupPosition;
  entranceAnimation: WelcomePopupEntranceAnimation;
  slideTransitionSpeedMs: number;
  frequency: WelcomePopupFrequency;
  repeatIntervalHours: number;
  displayDelayMs: number;
  autoCloseSeconds: number;
  slideDurationMs: number;
  campaignStartDate?: string;
  campaignEndDate?: string;
  targetScope: 'all_pages' | 'selected_pages';
  targetPages: string[];
  showOnDesktop: boolean;
  showOnMobile: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface WelcomePopupPublicBundle {
  settings: WelcomePopupSettings;
  slides: WelcomePopupAnnouncement[];
}

export interface WelcomePopupAdminBundle {
  settings: WelcomePopupSettings;
  announcements: WelcomePopupAnnouncement[];
}

// =============================================================================
// CENTRAL PAYMENT MANAGEMENT SYSTEM (Bank QR, Bank Details, Razorpay, Ledger)
// =============================================================================

export type CentralPaymentMethodKey =
  | 'company_bank_qr'
  | 'razorpay_checkout'
  | 'razorpay_dynamic_qr'
  | 'razorpay_payment_link'
  | 'bank_transfer'
  | 'manual_submission';

export type CentralPaymentGatewayName = 'Company Bank QR' | 'Bank Transfer' | 'Razorpay' | 'Manual';

export type CentralPaymentMode = 'test' | 'live';

export type CentralDocumentPaymentStatus =
  | 'Unpaid'
  | 'Payment Submitted'
  | 'Verification Pending'
  | 'Partially Paid'
  | 'Paid'
  | 'Failed'
  | 'Refunded'
  | 'Cancelled';

export type CentralTransactionVerificationStatus =
  | 'Not Required'
  | 'Pending Verification'
  | 'Verified'
  | 'Rejected';

export type CentralRefundStatus =
  | 'None'
  | 'Requested'
  | 'Approved'
  | 'Processing'
  | 'Partially Refunded'
  | 'Refunded'
  | 'Rejected'
  | 'Failed';

export type CompanyBankAccountType = 'Current' | 'Savings' | 'OD / CC' | 'Merchant Settlement';

export interface CompanyBankAccount {
  id: string;
  accountHolderName: string;
  bankName: string;
  branchName: string;
  accountNumber: string;
  ifscCode: string;
  accountType: CompanyBankAccountType;
  branchAddress: string;
  upiId: string;
  displayName: string;
  paymentInstructions: string;
  isActive: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CompanyPaymentQr {
  id: string;
  displayName: string;
  imageUrl: string;
  mimeType: string;
  fileName: string;
  fileSizeBytes: number;
  widthPx?: number;
  heightPx?: number;
  linkedBankAccountId?: string;
  paymentInstructions: string;
  qrReadabilityChecked?: boolean;
  qrReadabilityNote?: string;
  isActive: boolean;
  isDefault: boolean;
  uploadedAt: string;
  uploadedBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface RazorpayGatewayStoredConfig {
  mode: CentralPaymentMode;
  enabled: boolean;
  keyIdEncrypted: string;
  keySecretEncrypted: string;
  webhookSecretEncrypted: string;
  accountReference: string;
  supportedMethods: Array<'upi' | 'card' | 'netbanking' | 'wallet' | 'emi'>;
  defaultCurrency: 'INR';
  displayName: string;
  successUrl: string;
  failureUrl: string;
  lastConnectionCheckedAt?: string;
  lastConnectionStatus: 'not_configured' | 'connected' | 'failed' | 'disabled';
  lastConnectionMessage?: string;
  liveVerified: boolean;
  testVerified: boolean;
  webhookEndpointStatus: 'not_configured' | 'configured' | 'verified' | 'error';
  lastWebhookReceivedAt?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface RazorpayGatewayPublicAdminConfig {
  mode: CentralPaymentMode;
  enabled: boolean;
  hasKeyId: boolean;
  maskedKeyId: string;
  hasKeySecret: boolean;
  hasWebhookSecret: boolean;
  keySource: 'database_encrypted' | 'environment' | 'none';
  accountReference: string;
  supportedMethods: Array<'upi' | 'card' | 'netbanking' | 'wallet' | 'emi'>;
  defaultCurrency: 'INR';
  displayName: string;
  successUrl: string;
  failureUrl: string;
  webhookEndpointUrl: string;
  lastConnectionCheckedAt?: string;
  lastConnectionStatus: 'not_configured' | 'connected' | 'failed' | 'disabled';
  lastConnectionMessage?: string;
  liveVerified: boolean;
  testVerified: boolean;
  webhookEndpointStatus: 'not_configured' | 'configured' | 'verified' | 'error';
  /** Diagnostics: the stored webhook secret looks like a URL (the endpoint was saved in the secret field) — signatures will fail. */
  webhookSecretLooksLikeUrl?: boolean;
  lastWebhookReceivedAt?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface PaymentMethodControl {
  key: CentralPaymentMethodKey;
  label: string;
  description: string;
  enabled: boolean;
  displayOrder: number;
  requiresRazorpay?: boolean;
}

export interface DocumentPaymentDisplaySettings {
  showQrInInvoicePdf: boolean;
  showQrInQuotationPdf: boolean;
  showBankDetails: boolean;
  showUpiId: boolean;
  showPaymentInstructions: boolean;
  showPaymentLink: boolean;
  showRemainingBalance: boolean;
  showPaymentStatus: boolean;
  invoicePaymentNotice: string;
  quotationPaymentNotice: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CentralPaymentSettings {
  bankAccounts: CompanyBankAccount[];
  paymentQrs: CompanyPaymentQr[];
  razorpay: RazorpayGatewayStoredConfig;
  methods: PaymentMethodControl[];
  documentDisplay: DocumentPaymentDisplaySettings;
  updatedAt: string;
  updatedBy: string;
}

export interface CentralPaymentAdminBundle {
  bankAccounts: CompanyBankAccount[];
  paymentQrs: CompanyPaymentQr[];
  razorpay: RazorpayGatewayPublicAdminConfig | null;
  methods: PaymentMethodControl[];
  documentDisplay: DocumentPaymentDisplaySettings;
  updatedAt: string;
  updatedBy: string;
}

export interface CentralPaymentPublicConfig {
  methods: PaymentMethodControl[];
  defaultBankAccount: {
    id: string;
    accountHolderName: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    ifscCode: string;
    accountType: CompanyBankAccountType;
    branchAddress: string;
    upiId: string;
    displayName: string;
    paymentInstructions: string;
  } | null;
  defaultPaymentQr: {
    id: string;
    displayName: string;
    imageUrl: string;
    linkedBankAccountId?: string;
    paymentInstructions: string;
    fileName: string;
  } | null;
  razorpay: {
    enabled: boolean;
    mode: CentralPaymentMode;
    keyId: string;
    displayName: string;
    defaultCurrency: 'INR';
    supportedMethods: Array<'upi' | 'card' | 'netbanking' | 'wallet' | 'emi'>;
    successUrl: string;
    failureUrl: string;
  } | null;
  documentDisplay: DocumentPaymentDisplaySettings;
}

export interface QuotationPaymentConfig {
  enabled: boolean;
  mode: 'advance_percent' | 'advance_amount' | 'booking_amount' | 'custom_amount';
  advancePercentage: number;
  advanceAmount: number;
  bookingAmount: number;
  customAmount: number;
  paymentInstructions: string;
  paymentValidUntil?: string;
  showPaymentQr: boolean;
  paymentLinkId?: string;
  paymentLinkUrl?: string;
  paymentLinkAmount?: number;
  paymentLinkCreatedAt?: string;
}

export interface CentralTransactionAuditEntry {
  at: string;
  actor: string;
  actorRole: string;
  action: string;
  note?: string;
}

export interface CentralPaymentTransaction {
  id: string;
  transactionId: string; // e.g. KK-PAY-2026-00001
  receiptNumber?: string; // issued once verified/paid
  entityType: 'order' | 'invoice' | 'quotation';
  orderId?: string;
  orderNumber?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  quotationId?: string;
  quotationNumber?: string;
  quotationVersion?: number;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  paymentMethodKey: CentralPaymentMethodKey;
  paymentMethodLabel: string;
  gateway: CentralPaymentGatewayName;
  mode: CentralPaymentMode;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignatureVerified?: boolean;
  razorpayQrCodeId?: string;
  razorpayQrImageUrl?: string;
  razorpayQrCloseBy?: string;
  razorpayPaymentLinkId?: string;
  razorpayPaymentLinkUrl?: string;
  utrReference?: string;
  screenshotUrl?: string;
  bankAccountId?: string;
  bankAccountName?: string;
  paymentQrId?: string;
  amount: number;
  currency: 'INR';
  paymentDate: string;
  submittedAt: string;
  paymentStatus: CentralDocumentPaymentStatus;
  verificationStatus: CentralTransactionVerificationStatus;
  refundStatus: CentralRefundStatus;
  refundedAmount: number;
  verifiedBy?: string;
  verifiedByRole?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  remarks?: string;
  isAdvanceReceipt?: boolean;
  auditTrail: CentralTransactionAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRefundRecord {
  id: string;
  refundReference: string; // e.g. KK-REF-2026-0001
  transactionId: string;
  internalTransactionId: string;
  entityType: 'order' | 'invoice' | 'quotation';
  entityNumber: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  gateway: CentralPaymentGatewayName;
  mode: CentralPaymentMode;
  originalAmount: number;
  refundAmount: number;
  reason: string;
  approvalStatus: 'Pending Approval' | 'Approved' | 'Rejected';
  refundStatus: 'Requested' | 'Processing' | 'Refunded' | 'Failed' | 'Rejected';
  razorpayRefundId?: string;
  bankRefundReference?: string;
  requestedBy: string;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  processedBy?: string;
  refundDate?: string;
  remarks?: string;
  updatedAt: string;
}

export interface RazorpayWebhookEventLog {
  id: string;
  eventId: string;
  eventType: string;
  mode: CentralPaymentMode;
  signatureValid: boolean;
  processed: boolean;
  duplicateIgnored: boolean;
  relatedTransactionId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  amountInr?: number;
  errorMessage?: string;
  receivedAt: string;
}

export interface PaymentDashboardMetrics {
  totalPaymentsReceived: number;
  todayCollections: number;
  monthlyCollections: number;
  razorpayCollections: number;
  companyBankQrCollections: number;
  bankTransferCollections: number;
  pendingVerificationCount: number;
  pendingVerificationAmount: number;
  partiallyPaidInvoicesCount: number;
  partiallyPaidInvoicesBalance: number;
  unpaidInvoicesCount: number;
  unpaidInvoicesBalance: number;
  pendingQuotationAdvancesCount: number;
  pendingQuotationAdvancesAmount: number;
  failedTransactionsCount: number;
  refundsCount: number;
  refundsAmount: number;
  reconciledCount: number;
  unreconciledCount: number;
  testModeTransactionsCount: number;
  methodBreakdown: Array<{
    methodKey: CentralPaymentMethodKey;
    label: string;
    count: number;
    verifiedAmount: number;
    pendingAmount: number;
  }>;
  generatedAt: string;
}

// ============================================================================
// DYNAMIC CINEMATIC BACKGROUND VIDEO MANAGEMENT SYSTEM (PAGE-WISE ADMIN CONTROL)
// ============================================================================

export type CinematicVideoPageKey =
  | 'home'
  | 'ice-cream-machine'
  | 'industrial-machinery'
  | 'about'
  | 'products'
  | '3d-showroom'
  | 'contact';

export type CinematicVideoDeviceMode =
  | 'same_all_devices'
  | 'separate_desktop_mobile'
  | 'static_poster_mobile'
  | 'disable_mobile';

export type CinematicVideoOverlayStyle =
  | 'dark'
  | 'gradient-navy'
  | 'gradient-bottom'
  | 'vignette'
  | 'none';

export type CinematicVideoStatus = 'published' | 'draft' | 'scheduled' | 'disabled' | 'archived';

export interface CinematicVideoMediaMeta {
  url: string;
  fileName: string;
  mimeType: string;
  format: string; // 'MP4' | 'WEBM'
  width: number | null;
  height: number | null;
  aspectRatio: string;
  durationSec: number | null;
  fps: number | null;
  fileSizeBytes: number | null;
  optimized?: boolean;
}

export interface CinematicVideoDisplaySettings {
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  playbackSpeed: number; // 0.5 - 1.5
  startTimeSec: number;
  endTimeSec: number | null;
  overlayStyle: CinematicVideoOverlayStyle;
  overlayColor: string;
  overlayOpacity: number; // 0 - 90 (%)
  brightness: number; // 50 - 150 (%)
  contrast: number; // 50 - 150 (%)
  saturation: number; // 0 - 150 (%)
  objectPosition: 'center' | 'top' | 'bottom' | 'left' | 'right';
  objectFit: 'cover' | 'contain';
  fadeInMs: number;
  fadeOutMs: number;
  smoothTransition: boolean;
  textContrastMode: 'auto' | 'light' | 'dark';
  deviceMode: CinematicVideoDeviceMode;
}

export interface CinematicVideoItem {
  id: string;
  title: string;
  description?: string;
  desktopVideo: CinematicVideoMediaMeta;
  mobileVideo?: CinematicVideoMediaMeta | null;
  posterUrl: string;
  posterFileName?: string;
  display: CinematicVideoDisplaySettings;
  priority: number;
  status: CinematicVideoStatus;
  scheduleEnabled: boolean;
  startDate?: string; // ISO date or datetime
  endDate?: string;   // ISO date or datetime
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CinematicVideoHistoryEntry {
  id: string;
  versionNumber: number;
  pageKey: CinematicVideoPageKey;
  action: 'publish' | 'replace' | 'save_draft' | 'restore' | 'toggle' | 'delete_video';
  note: string;
  savedAt: string;
  savedBy: string;
  snapshot: {
    enabled: boolean;
    rotationEnabled: boolean;
    rotationIntervalSec: number;
    activeVideoId: string | null;
    videos: CinematicVideoItem[];
  };
}

export interface CinematicVideoPageConfig {
  pageKey: CinematicVideoPageKey;
  pageLabel: string;
  pageCategory: 'primary' | 'expandable';
  heroPreviewHeading: string;
  heroPreviewSubheading: string;
  heroPreviewPrimaryCta: string;
  heroPreviewSecondaryCta?: string;
  enabled: boolean;
  rotationEnabled: boolean;
  rotationIntervalSec: number;
  activeVideoId: string | null;
  videos: CinematicVideoItem[];
  publishedSnapshot: {
    enabled: boolean;
    rotationEnabled: boolean;
    rotationIntervalSec: number;
    activeVideoId: string | null;
    videos: CinematicVideoItem[];
    publishedAt: string;
    publishedBy: string;
  } | null;
  hasUnpublishedDraft: boolean;
  history: CinematicVideoHistoryEntry[];
  updatedAt: string;
  updatedBy: string;
}

export interface CinematicVideoPublicPagePayload {
  pageKey: CinematicVideoPageKey;
  enabled: boolean;
  rotationEnabled: boolean;
  rotationIntervalSec: number;
  activeVideoId: string | null;
  videos: CinematicVideoItem[];
  updatedAt: string;
}

export interface CinematicVideoAuditEntry {
  id: string;
  pageKey: CinematicVideoPageKey;
  action: string;
  actor: string;
  actorRole: string;
  timestamp: string;
  details: string;
}

// ============================================================================
// 3D CINEMATIC CHEF WELCOME INTRODUCTION & ADMIN EXPERIENCE MANAGER
// ============================================================================

export type ChefWelcomeModelMode = 'studio_realistic' | 'glb_3d';
export type ChefUniformAppearance = 'classic_white' | 'emerald_piping' | 'ivory_gold';
export type ChefWelcomeTextDirection = 'forward' | 'rise' | 'expand';
export type ChefWelcomeVoiceType = 'female' | 'male' | 'duet' | 'uploaded';
export type ChefWelcomeEntryAnimation = 'fade_glide' | 'cinematic_zoom' | 'curtain_reveal';
export type ChefWelcomeCameraMovement = 'subtle_push' | 'pan_sweep' | 'static';
export type ChefWelcomeSceneTransition = 'fade' | 'curtain_lift' | 'zoom_dissolve';
export type ChefWelcomeDisplayFrequency =
  | 'every_visit'
  | 'once_per_session'
  | 'once_per_day'
  | 'first_time_only'
  | 'disable_returning';

export interface ChefWelcomeCharacterConfig {
  enabled: boolean;
  label: string;
  modelMode: ChefWelcomeModelMode;
  studioImageUrl: string;
  model3dUrl: string;
  modelFileName?: string;
  positionX: number;
  positionY: number;
  depthZ: number;
  scale: number;
  lightingIntensity: number;
  uniformAppearance: ChefUniformAppearance;
}

export interface ChefWelcomeFlagConfig {
  animationEnabled: boolean;
  fabricTextureUrl: string;
  fabricBaseColor: string;
  fabricAccentColor: string;
  logoUrl: string;
  useOriginalCompanyLogo: boolean;
  logoScale: number;
  logoOffsetX: number;
  logoOffsetY: number;
  flagWidth: number;
  flagHeight: number;
  poleHeight: number;
  poleOffsetX: number;
  poleColor: string;
  waveSpeed: number;
  waveIntensity: number;
  tricolourBorderEnabled: boolean;
  tricolourBorderThickness: number;
  lightSweepEnabled: boolean;
  borderAnimationEnabled: boolean;
  lightGlowIntensity: number;
  lightAnimationSpeed: number;
}

export interface ChefWelcomeTextConfig {
  text: string;
  fontFamily: 'Playfair Display' | 'Cinzel' | 'Montserrat' | 'Inter';
  fontSizePx: number;
  fontWeight: 600 | 700 | 800 | 900;
  textColor: string;
  depth3d: number;
  direction: ChefWelcomeTextDirection;
  animationSpeed: number;
  glowIntensity: number;
  positionY: number;
  displayDurationSec: number;
}

export interface ChefWelcomeAudioConfig {
  enabled: boolean;
  voiceType: ChefWelcomeVoiceType;
  audioUrl: string;
  audioFileName?: string;
  speechText: string;
  volume: number;
  syncDelayMs: number;
}

export interface ChefWelcomeAnimationConfig {
  introDurationSec: number;
  chefEntryAnimation: ChefWelcomeEntryAnimation;
  flagWaveSpeed: number;
  textRevealSpeed: number;
  depth3dIntensity: number;
  lightingIntensity: number;
  cameraMovement: ChefWelcomeCameraMovement;
  sceneTransition: ChefWelcomeSceneTransition;
  backgroundColor: string;
  backgroundImageUrl: string;
  backgroundDimOpacity: number;
  repeatEnabled: boolean;
  skipButtonVisible: boolean;
}

export interface ChefWelcomeFrequencyConfig {
  displayFrequency: ChefWelcomeDisplayFrequency;
  showReplayButton: boolean;
}

export interface ChefWelcomeConfig {
  enabled: boolean;
  maleChef: ChefWelcomeCharacterConfig;
  femaleChef: ChefWelcomeCharacterConfig;
  flag: ChefWelcomeFlagConfig;
  welcomeText: ChefWelcomeTextConfig;
  audio: ChefWelcomeAudioConfig;
  animation: ChefWelcomeAnimationConfig;
  frequency: ChefWelcomeFrequencyConfig;
}

export interface ChefWelcomeVersionEntry {
  versionId: string;
  versionNumber: number;
  savedAt: string;
  savedBy: string;
  actorRole: string;
  action: 'publish' | 'restore';
  note?: string;
  snapshot: ChefWelcomeConfig;
}

export interface ChefWelcomeManagerState {
  draft: ChefWelcomeConfig;
  published: ChefWelcomeConfig;
  hasUnpublishedChanges: boolean;
  versions: ChefWelcomeVersionEntry[];
  updatedAt: string;
  updatedBy: string;
  publishedAt: string;
  publishedBy: string;
}








// ============================================================================
// CUSTOMER COMPLAINTS, RESOLUTIONS, REFUND WORKFLOW & RECORD GOVERNANCE
// ============================================================================

export type ComplaintCategoryKey =
  | 'product-damage'
  | 'manufacturing-defect'
  | 'missing-item'
  | 'wrong-product'
  | 'delivery-damage'
  | 'installation-service'
  | 'other';

export type ComplaintStatusKey =
  | 'processing'
  | 'pending-verification'
  | 'under-review'
  | 'exchange-requested'
  | 'exchange-approved'
  | 'service-requested'
  | 'service-approved'
  | 'refund-requested'
  | 'refund-approved'
  | 'awaiting-accounts'
  | 'awaiting-customer'
  | 'resolved'
  | 'rejected'
  | 'closed';

export type ComplaintResolutionType = 'exchange' | 'service' | 'refund';

export type ComplaintResolutionStatusKey =
  | 'Submitted'
  | 'Verification'
  | 'Approved'
  | 'Processing'
  | 'Awaiting Action'
  | 'Completed'
  | 'Customer Notified'
  | 'Closed'
  | 'Rejected';

export interface ComplaintAttachmentRecord {
  id: string;
  complaintId: string;
  storedFileName: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedByRole: string;
}

export interface ComplaintPublicAttachment {
  id: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

export interface ComplaintMessageRecord {
  id: string;
  complaintId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  message: string;
  createdAt: string;
}

export interface ComplaintInternalNoteRecord {
  id: string;
  complaintId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  note: string;
  createdAt: string;
}

export interface ComplaintAssignmentRecord {
  id: string;
  complaintId: string;
  assigneeId: string;
  assigneeName: string;
  assigneeRole: string;
  team: 'sales' | 'service' | 'accounts' | 'admin';
  note?: string;
  assignedBy: string;
  assignedAt: string;
}

export interface ComplaintVerificationRecord {
  id: string;
  complaintId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action:
    | 'recommended'
    | 'forwarded'
    | 'approved'
    | 'rejected'
    | 'returned'
    | 'closed'
    | 'response_published'
    | 'info_requested';
  resolutionType?: ComplaintResolutionType;
  note?: string;
  createdAt: string;
}

export interface ComplaintCustomerNotificationRecord {
  id: string;
  complaintId: string;
  orderId?: string;
  customerId: string;
  customerEmail: string;
  channel: 'email' | 'in_app';
  event: string;
  subject: string;
  body: string;
  status: 'Logged' | 'Sent' | 'Failed';
  errorMessage?: string;
  attempts: number;
  lastAttemptAt: string;
  createdAt: string;
}

export interface ExchangeRecord {
  id: string;
  complaintId: string;
  orderId: string;
  orderNumber: string;
  productName: string;
  productId?: string;
  reason: string;
  oldProductDetails: string;
  replacementProductName: string;
  replacementProductDetails: string;
  pickupRequirement: string;
  replacementDispatch: string;
  replacementTrackingNumber?: string;
  replacementDeliveredAt?: string;
  status: ComplaintResolutionStatusKey;
  createdAt: string;
  updatedAt: string;
  history: Array<{ at: string; actor: string; actorRole: string; status: string; note?: string }>;
}

export interface ServiceRecord {
  id: string;
  complaintId: string;
  orderId: string;
  orderNumber: string;
  serviceType: string;
  description: string;
  technicianTeam: string;
  scheduledVisit?: string;
  completionDate?: string;
  imageUrls: string[];
  customerVisibleUpdates: Array<{ at: string; message: string; author: string }>;
  status: ComplaintResolutionStatusKey;
  createdAt: string;
  updatedAt: string;
  history: Array<{ at: string; actor: string; actorRole: string; status: string; note?: string }>;
}

export interface RefundRequestRecord {
  id: string;
  complaintId: string;
  orderId: string;
  orderNumber: string;
  invoiceId?: string;
  invoiceNumber?: string;
  paymentTransactionId?: string;
  paymentTransactionNumber?: string;
  paymentMethodLabel?: string;
  originalPaymentMethod?: string;
  requestedAmount: number;
  approvedAmount?: number;
  reason: string;
  status: 'Requested' | 'Approved' | 'Rejected' | 'Awaiting Accounts' | 'Processing' | 'Completed' | 'Failed' | 'Cancelled';
  requestedBy: string;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalNote?: string;
  executedBy?: string;
  executedAt?: string;
  executionMode?: 'razorpay' | 'manual';
  gatewayRefundId?: string;
  bankRefundReference?: string;
  transactionReference?: string;
  idempotencyKey?: string;
  failureReason?: string;
  processedAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintRecord {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  orderId: string;
  orderNumber: string;
  orderItemId?: string;
  productId?: string;
  productName: string;
  quantity?: number;
  deliveryDate?: string;
  complaintDeadlineAt?: string;
  category: ComplaintCategoryKey;
  message: string;
  status: ComplaintStatusKey;
  resolutionType?: ComplaintResolutionType;
  resolutionStatus?: ComplaintResolutionStatusKey;
  resolutionRecordId?: string;
  refundRequestId?: string;
  paymentRefundId?: string;
  responseSummary?: string;
  latestCustomerResponse?: {
    message: string;
    authorName: string;
    authorRole: string;
    publishedAt: string;
  };
  requiresCustomerInfo?: string;
  assignedSalesManagerId?: string;
  assignedSalesManagerName?: string;
  verificationUserId?: string;
  verificationUserName?: string;
  verifiedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  closedBy?: string;
  closedAt?: string;
  rejectionReason?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintAdminRecord extends ComplaintRecord {
  attachments: ComplaintPublicAttachment[];
  customerMessages: ComplaintMessageRecord[];
  internalNotes: ComplaintInternalNoteRecord[];
  verifications: ComplaintVerificationRecord[];
  assignments: ComplaintAssignmentRecord[];
  refundRequest?: RefundRequestRecord | null;
  exchangeRecord?: ExchangeRecord | null;
  serviceRecord?: ServiceRecord | null;
  notifications: ComplaintCustomerNotificationRecord[];
}

export interface OrderComplaintSnapshot {
  orderId: string;
  orderNumber: string;
  deliveredAt?: string;
  deliveredAtIso?: string;
  complaintDeadlineAt?: string;
  windowMinutes: number;
  canComplain: boolean;
  minutesRemaining?: number;
  secondsRemaining?: number;
  deadlinePassed: boolean;
  complaints: Array<{
    id: string;
    ticketNumber: string;
    category: ComplaintCategoryKey;
    status: ComplaintStatusKey;
    createdAt: string;
    resolutionType?: ComplaintResolutionType;
    resolutionStatus?: ComplaintResolutionStatusKey;
    latestCustomerResponse?: { message: string; publishedAt: string; authorName: string; authorRole: string };
    responseSummary?: string;
    refundStatus?: string;
    attachments: ComplaintPublicAttachment[];
  }>;
  alreadyComplained: boolean;
  additionalComplaintAllowed?: boolean;
}

export interface ComplaintSettings {
  complaintWindowMinutes: number;
  complaintCategories: Array<{ key: ComplaintCategoryKey; label: string; enabled: boolean }>;
  allowedImageFormats: string[];
  maxImagesPerComplaint: number;
  maxImageSizeMb: number;
  autoAssignSalesManager: boolean;
  notifySuperAdmin: boolean;
  notifySalesManager: boolean;
  exchangeEnabled: boolean;
  serviceEnabled: boolean;
  refundEnabled: boolean;
  accountsRefundButtonEnabled: boolean;
  deletionPermissions: {
    softDeleteEnabled: boolean;
    allowStaffArchive: boolean;
    allowCustomerHide: boolean;
  };
  customerDeletionPermissions: {
    allowCustomerHideOrders: boolean;
    allowCustomerDeleteAddresses: boolean;
  };
  escalationReminderHours: number;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ComplaintSettingsChangeEntry {
  id: string;
  at: string;
  actorName: string;
  actorRole: string;
  changes: Array<{ field: string; before: string; after: string }>;
}

export interface RecordDeletionLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  recordLabel: string;
  action: 'soft_delete' | 'hard_delete' | 'archive' | 'cancel' | 'void' | 'reverse' | 'restore' | 'hide';
  actorId: string;
  actorName: string;
  actorRole: string;
  reason?: string;
  timestamp: string;
}

export interface RefundReceiptRecord {
  id: string;
  refundId: string;
  receiptNumber: string;
  orderId: string;
  orderNumber: string;
  complaintId?: string;
  complaintTicket?: string;
  amount: number;
  mode: 'razorpay' | 'manual';
  reference: string;
  issuedAt: string;
  issuedBy: string;
}