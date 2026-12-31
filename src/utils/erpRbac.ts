import {
  EmployeePermission,
  EmployeeRole,
  EWayBillPayload,
  EWayBillValidationRules,
  ExpenseRecord,
  Invoice,
  Order,
  PaymentLedgerEntry,
  PurchaseOrder,
  Quotation,
} from '../types';
import { convertNumberToWordsINR } from './tax';

export const INDIAN_STATES: Array<{ name: string; code: string }> = [
  { name: 'Jammu & Kashmir', code: '01' },
  { name: 'Himachal Pradesh', code: '02' },
  { name: 'Punjab', code: '03' },
  { name: 'Chandigarh', code: '04' },
  { name: 'Uttarakhand', code: '05' },
  { name: 'Haryana', code: '06' },
  { name: 'Delhi', code: '07' },
  { name: 'Rajasthan', code: '08' },
  { name: 'Uttar Pradesh', code: '09' },
  { name: 'Bihar', code: '10' },
  { name: 'Sikkim', code: '11' },
  { name: 'Arunachal Pradesh', code: '12' },
  { name: 'Nagaland', code: '13' },
  { name: 'Manipur', code: '14' },
  { name: 'Mizoram', code: '15' },
  { name: 'Tripura', code: '16' },
  { name: 'Meghalaya', code: '17' },
  { name: 'Assam', code: '18' },
  { name: 'West Bengal', code: '19' },
  { name: 'Jharkhand', code: '20' },
  { name: 'Odisha', code: '21' },
  { name: 'Chhattisgarh', code: '22' },
  { name: 'Madhya Pradesh', code: '23' },
  { name: 'Gujarat', code: '24' },
  { name: 'Dadra & Nagar Haveli and Daman & Diu', code: '26' },
  { name: 'Maharashtra', code: '27' },
  { name: 'Karnataka', code: '29' },
  { name: 'Goa', code: '30' },
  { name: 'Lakshadweep', code: '31' },
  { name: 'Kerala', code: '32' },
  { name: 'Tamil Nadu', code: '33' },
  { name: 'Puducherry', code: '34' },
  { name: 'Andaman & Nicobar Islands', code: '35' },
  { name: 'Telangana', code: '36' },
  { name: 'Andhra Pradesh', code: '37' },
  { name: 'Ladakh', code: '38' },
];

export function resolveStateCode(stateNameOrCode?: string): string {
  const raw = String(stateNameOrCode || '').trim();
  if (!raw) return '10';
  if (/^\d{2}$/.test(raw)) return raw;
  const lower = raw.toLowerCase();
  const exact = INDIAN_STATES.find(
    (s) => s.name.toLowerCase() === lower || lower.includes(s.name.toLowerCase())
  );
  return exact ? exact.code : '10';
}

export function extractStateCodeFromGstin(gstin?: string): string | null {
  const clean = String(gstin || '').trim().toUpperCase();
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(clean)) {
    return clean.slice(0, 2);
  }
  return null;
}

// --- Role-Based Access Control (RBAC) Matrix ---

export const ALL_EMPLOYEE_PERMISSIONS: EmployeePermission[] = [
  'dashboard.super_admin',
  'dashboard.sales',
  'dashboard.accountant',
  'cms.manage',
  'cms.home',
  'cms.about',
  'cms.products_page',
  'cms.ice_cream_page',
  'cms.industrial_page',
  'cms.showroom_page',
  'cms.contact_page',
  'cms.global_settings',
  'cms.chef_welcome',
  'media.view',
  'media.manage',
  'media.publish',
  'media.delete',
  'announcements.view',
  'announcements.manage',
  'announcements.publish',
  'announcements.delete',
  'cinematic_videos.view',
  'cinematic_videos.manage',
  'testimonials.manage',
  'settings.manage',
  'products.view',
  'products.create',
  'products.edit',
  'products.pricing',
  'products.purchase_price',
  'products.gst_hsn',
  'products.delete',
  'products.restore',
  'products.categories',
  'products.export',
  'products.manage',
  'showroom3d.manage',
  'employees.manage',
  'audit.view',
  'backup.manage',
  'crm.manage',
  'customers.view',
  'customers.manage',
  'quotations.manage',
  'quotations.approve',
  'orders.view',
  'orders.manage',
  'invoices.manage',
  'invoices.cancel',
  'payments.config',
  'payments.view',
  'payments.verify',
  'payments.refund',
  'payments.links',
  'purchases.manage',
  'suppliers.manage',
  'inventory.manage',
  'inventory.adjust',
  'accounting.manage',
  'expenses.manage',
  'reports.sales',
  'reports.financial',
  'ewaybill.manage',
  'ewaybill.config',
  'admin_staff.view',
  'admin_staff.manage',
  'admin_attendance.manage',
  'admin_payroll.manage',
  'admin_payroll.approve',
  'admin_payroll.pay',
  'admin_site_login.manage',
  'admin_leave.manage',
  'admin_reports.export',
  'admin_settings.manage',
  'admin_ot_od.view',
  'admin_ot_od.approve',
  'admin_shifts.manage',
  'user_profiles.view',
  'user_profiles.manage',
  'user_profiles.status',
  'complaints.view',
  'complaints.verify',
  'complaints.approve',
  'complaints.settings',
  'refunds.approve',
  'refunds.execute',
];

export const PERMISSION_LABELS: Record<EmployeePermission, string> = {
  'dashboard.super_admin': 'Super Admin Executive Dashboard',
  'dashboard.sales': 'Sales Manager Dashboard',
  'dashboard.accountant': 'Accounts & ERP Dashboard',
  'cms.manage': 'Full Website Management Access (All Pages & Global Settings)',
  'cms.home': 'Website: Home Page Editor & Publishing',
  'cms.about': 'Website: About Us Page Editor & Publishing',
  'cms.products_page': 'Website: Products Page & Catalog Manager',
  'cms.ice_cream_page': 'Website: Ice Cream Machine Page Editor',
  'cms.industrial_page': 'Website: Industrial Machinery Page Editor',
  'cms.showroom_page': 'Website: 3D Showroom Page Editor',
  'cms.contact_page': 'Website: Contact Us Page Editor',
  'cms.global_settings': 'Website: Global Settings (Logo, Header, Footer, Theme, SEO)',
  'cms.chef_welcome': 'Website: 3D Cinematic Chef Welcome Experience Manager',
  'media.view': 'Website: View Media Library, Audit & Size Guide',
  'media.manage': 'Website: Upload, Edit, Optimize & Replace Media Assets',
  'media.publish': 'Website: Publish Media Changes & Restore Previous Versions',
  'media.delete': 'Website: Archive & Permanently Delete Unreferenced Media Assets',
  'announcements.view': 'Website: View Welcome Popup, Offers & Announcements',
  'announcements.manage': 'Website: Create, Edit, Reorder & Configure Welcome Popups',
  'announcements.publish': 'Website: Publish, Unpublish & Restore Welcome Popup Versions',
  'announcements.delete': 'Website: Archive & Permanently Delete Announcements',
  'cinematic_videos.view': 'Website: View Cinematic Background Video Management',
  'cinematic_videos.manage': 'Website: Upload, Edit, Schedule, Publish & Restore Cinematic Background Videos',
  'testimonials.manage': 'Website: Manage Verified Client Testimonials (Add, Edit, Publish, Archive, Delete)',
  'settings.manage': 'Company Profile, Logo, Addresses & Bank Settings',
  'products.view': 'View Product Catalog, Specs & Available Stock',
  'products.create': 'Add New Products & Save Drafts',
  'products.edit': 'Edit Product Details, Descriptions & Media',
  'products.pricing': 'Update Product Selling Price & Discounts',
  'products.purchase_price': 'View & Edit Product Purchase / Cost Price',
  'products.gst_hsn': 'Edit Product GST Rate & HSN Code',
  'products.delete': 'Delete / Archive Products',
  'products.restore': 'Restore Archived Products',
  'products.categories': 'Create, Edit & Delete Product Categories',
  'products.export': 'Export Product Catalog & Inventory CSV',
  'products.manage': 'Full Product Catalog Administration',
  'showroom3d.manage': '3D Showroom, 3D Models (GLB/GLTF) & Planner Settings',
  'employees.manage': 'Employee Accounts, Roles & Permissions',
  'audit.view': 'System Audit Logs, Product History & Login History',
  'backup.manage': 'Database Export & Backup',
  'crm.manage': 'CRM Leads, Enquiries & Follow-ups',
  'customers.view': 'View Customer Records',
  'customers.manage': 'Manage Customers, Carts & Wishlists',
  'quotations.manage': 'Create, Edit & Send Quotations',
  'quotations.approve': 'Approve Quotations & Convert to Order/Invoice',
  'orders.view': 'View Sales Orders & Tracking',
  'orders.manage': 'Update Order Dispatch & Fulfillment',
  'invoices.manage': 'Create, Edit Draft & Manage GST Invoices',
  'invoices.cancel': 'Controlled Invoice Cancellation / Reversal',
  'payments.config': 'Payment Settings: Company Bank Accounts, Payment QR, Razorpay Credentials & Method Toggles',
  'payments.view': 'Payment Management: View Payment Dashboard, Transactions & Payment Statuses',
  'payments.verify': 'Payment Management: Verify/Reject Bank QR & Transfer Payments & Reconcile Ledger',
  'payments.refund': 'Payment Management: Initiate, Approve & Process Refunds / Reversals',
  'payments.links': 'Payment Management: Generate & Share Customer Payment Links',
  'purchases.manage': 'Purchase Orders, Purchase Register & Returns',
  'suppliers.manage': 'Supplier / Vendor Directory Management',
  'inventory.manage': 'View Inventory, Stock Movements & Purchase Stock In',
  'inventory.adjust': 'Manual Stock Adjustment & Opening Stock Control',
  'accounting.manage': 'Ledger, Receivables, Payables & Credit/Debit Notes',
  'expenses.manage': 'Record & Manage Factory/Business Expenses',
  'reports.sales': 'Sales Performance & Pipeline Reports',
  'reports.financial': 'GST Reports & Financial Statements',
  'ewaybill.manage': 'E-Way Bill Review, Generation & Part-B Records',
  'ewaybill.config': 'Configure E-Way Bill Thresholds & Rules',
  'admin_staff.view': 'Administration: View Staff Register & Profiles',
  'admin_staff.manage': 'Administration: Add, Edit, Activate & Deactivate Staff',
  'admin_attendance.manage': 'Administration: Manage Daily & Monthly Attendance Registers',
  'admin_payroll.manage': 'Administration: Generate & Edit Monthly Salary Register',
  'admin_payroll.approve': 'Administration: Review, Approve & Lock Monthly Payroll',
  'admin_payroll.pay': 'Administration: Record Salary Payments & Advances',
  'admin_site_login.manage': 'Administration: Manage Staff Site Login, Work Locations & Project Sites',
  'admin_leave.manage': 'Administration: Approve Leaves & Manage Holiday Calendar',
  'admin_reports.export': 'Administration: View, Print & Export Staff Reports',
  'admin_settings.manage': 'Administration: Configure Payroll, Attendance & Access Settings',
  'admin_ot_od.view': 'Administration: View Overtime (OT) & Over Day (OD) Dashboards & Reports',
  'admin_ot_od.approve': 'Administration: Review, Approve & Reject Overtime (OT) & Over Day (OD) Entries',
  'admin_shifts.manage': 'Administration: Configure Shifts, Working Hours, Break Rules & Labour Compliance',
  'user_profiles.view': 'Administration: View All User Profiles, Photos & Activity History',
  'user_profiles.manage': 'Administration: Edit User Profiles, Photos & Reset Passwords',
  'user_profiles.status': 'Administration: Activate or Deactivate User Accounts',
  'complaints.view': 'Customer Complaints: View Complaints & Resolution History',
  'complaints.verify': 'Customer Complaints: Verify Complaints, Add Internal Notes & Recommend Resolutions',
  'complaints.approve': 'Customer Complaints: Approve/Reject Complaints, Resolutions & Customer Responses',
  'complaints.settings': 'Order, Complaint & Refund Settings (Window, Categories, Permissions)',
  'refunds.approve': 'Refunds: Super Admin Approval of Complaint Refunds',
  'refunds.execute': 'Refunds: Accounts Execution of Approved Refunds',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<EmployeeRole, EmployeePermission[]> = {
  super_admin: [...ALL_EMPLOYEE_PERMISSIONS],
  sales_manager: [
    'dashboard.sales',
    'crm.manage',
    'customers.view',
    'customers.manage',
    'products.view',
    'products.create',
    'products.edit',
    'products.pricing',
    'products.export',
    'quotations.manage',
    'quotations.approve',
    'orders.view',
    'orders.manage',
    'payments.view',
    'payments.links',
    'reports.sales',
    'complaints.view',
    'complaints.verify',
  ],
  accountant: [
    'dashboard.accountant',
    'products.view',
    'products.create',
    'products.edit',
    'products.purchase_price',
    'products.gst_hsn',
    'products.export',
    'customers.view',
    'quotations.manage',
    'quotations.approve',
    'orders.view',
    'invoices.manage',
    'invoices.cancel',
    'payments.view',
    'payments.verify',
    'payments.refund',
    'payments.links',
    'complaints.view',
    'refunds.execute',
    'purchases.manage',
    'suppliers.manage',
    'inventory.manage',
    'inventory.adjust',
    'accounting.manage',
    'expenses.manage',
    'reports.financial',
    'reports.sales',
    'ewaybill.manage',
    'ewaybill.config',
  ],
};

export const MODULE_REQUIRED_PERMISSION: Record<string, EmployeePermission> = {
  dashboard: 'dashboard.super_admin', // handled dynamically by role
  'sales-dashboard': 'dashboard.sales',
  'accountant-dashboard': 'dashboard.accountant',
  website: 'cms.manage',
  about: 'cms.about',
  'web-home': 'cms.home',
  'web-about': 'cms.about',
  'web-products': 'cms.products_page',
  'web-ice-cream': 'cms.ice_cream_page',
  'web-industrial': 'cms.industrial_page',
  'web-showroom': 'cms.showroom_page',
  'web-contact': 'cms.contact_page',
  'web-global': 'cms.global_settings',
  'web-footer': 'cms.global_settings',
  'web-media-library': 'media.view',
  'web-welcome-popup': 'announcements.view',
  'web-chef-welcome': 'cms.chef_welcome',
  'web-cinematic-videos': 'cinematic_videos.view',
  'web-history': 'cms.manage',
  testimonials: 'testimonials.manage',
  'trusted-brands': 'cms.global_settings',
  'product-reviews': 'testimonials.manage',
  settings: 'settings.manage',
  staff: 'employees.manage',
  audit: 'audit.view',
  products: 'products.view',
  'products-catalog': 'products.view',
  'products-categories': 'products.categories',
  'products-media': 'products.edit',
  'products-3d-models': 'showroom3d.manage',
  'products-history': 'products.view',
  'products-archived': 'products.restore',
  machinery: 'products.edit',
  'ice-cream-machinery': 'products.edit',
  'custom-fabrication': 'products.edit',
  'showroom-3d': 'showroom3d.manage',
  crm: 'crm.manage',
  customers: 'customers.view',
  'customer-carts': 'customers.manage',
  'wishlist-compare': 'customers.manage',
  quotations: 'quotations.manage',
  orders: 'orders.view',
  invoices: 'invoices.manage',
  challans: 'invoices.manage',
  'document-studio': 'invoices.manage',
  payments: 'payments.view',
  'pay-dashboard': 'payments.view',
  'pay-bank-settings': 'payments.config',
  'pay-razorpay-settings': 'payments.config',
  'pay-transactions': 'payments.view',
  'pay-refunds': 'payments.refund',
  erp: 'accounting.manage',
  purchases: 'purchases.manage',
  inventory: 'inventory.manage',
  reports: 'reports.financial',
  'sales-reports': 'reports.sales',
  'eway-bill': 'ewaybill.manage',
  'adm-staff-register': 'admin_staff.view',
  'adm-daily-attendance': 'admin_attendance.manage',
  'adm-monthly-attendance': 'admin_attendance.manage',
  'adm-salary-register': 'admin_payroll.manage',
  'adm-site-login': 'admin_site_login.manage',
  'adm-leave-holiday': 'admin_leave.manage',
  'adm-staff-reports': 'admin_reports.export',
  'adm-settings': 'admin_settings.manage',
  'adm-shift-settings': 'admin_shifts.manage',
  'adm-ot-dashboard': 'admin_ot_od.view',
  'adm-od-dashboard': 'admin_ot_od.view',
  'adm-user-profiles': 'user_profiles.view',
  complaints: 'complaints.view',
  'complaint-settings': 'complaints.settings',
};

export function resolveEffectivePermissions(
  role: EmployeeRole | string,
  customPermissions: EmployeePermission[] = [],
  revokedPermissions: EmployeePermission[] = []
): EmployeePermission[] {
  const normalizedRole: EmployeeRole =
    role === 'super_admin' || role === 'admin'
      ? 'super_admin'
      : role === 'sales_manager'
      ? 'sales_manager'
      : 'accountant';
  if (normalizedRole === 'super_admin') {
    return [...ALL_EMPLOYEE_PERMISSIONS];
  }
  const base = ROLE_DEFAULT_PERMISSIONS[normalizedRole] || [];
  const revokedSet = new Set(revokedPermissions || []);
  const merged = Array.from(new Set([...base, ...(customPermissions || [])]));
  return merged.filter((p) => !revokedSet.has(p));
}

export function hasEmployeePermission(
  session: { role?: string; permissions?: EmployeePermission[]; restrictedModules?: string[] } | null | undefined,
  permission: EmployeePermission
): boolean {
  if (!session || !session.role) return false;
  if (session.role === 'customer' || session.role === 'staff') return false;
  if (session.role === 'super_admin' || session.role === 'admin') return true;
  const effective = session.permissions?.length
    ? session.permissions
    : resolveEffectivePermissions(session.role);
  if (effective.includes(permission)) return true;
  // Backward compatibility: legacy `products.manage` grants standard product management ops
  if (
    effective.includes('products.manage') &&
    (permission === 'products.view' ||
      permission === 'products.create' ||
      permission === 'products.edit' ||
      permission === 'products.pricing' ||
      permission === 'products.export')
  ) {
    return true;
  }
  // Backward compatibility: `cms.manage` grants access to all website page editors
  if (
    effective.includes('cms.manage') &&
    permission.startsWith('cms.')
  ) {
    return true;
  }
  return false;
}

export function canEmployeeAccessModule(
  session: { role?: string; permissions?: EmployeePermission[]; restrictedModules?: string[] } | null | undefined,
  moduleId: string
): boolean {
  if (!session || !session.role || session.role === 'customer' || session.role === 'staff') return false;
  if (session.role === 'super_admin' || session.role === 'admin') return true;
  if (session.restrictedModules?.includes(moduleId)) return false;
  if (moduleId === 'dashboard' || moduleId === 'my-profile') return true;
  const required = MODULE_REQUIRED_PERMISSION[moduleId];
  if (!required) return false;
  return hasEmployeePermission(session, required);
}

export function getRoleDisplayTitle(role: string): string {
  if (role === 'super_admin' || role === 'admin') return 'Super Admin';
  if (role === 'sales_manager') return 'Sales Manager';
  if (role === 'accountant') return 'Accounts';
  return 'Staff';
}

// --- Authoritative GST Invoice & Quotation Line Calculator ---

export interface DocumentLineInput {
  productId?: string;
  description: string;
  size?: string;
  sku?: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  rate: number;
  discountPercent?: number;
  discountAmount?: number;
  gstRate: number;
}

export interface ComputedDocumentLine {
  sNo: number;
  productId?: string;
  description: string;
  size?: string;
  sku?: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  rate: number;
  discountPercent: number;
  discountAmount: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalGst: number;
  totalAmount: number;
}

export interface ComputedDocumentTotals {
  lines: ComputedDocumentLine[];
  subtotal: number;
  discountTotal: number;
  taxableTotal: number;
  freightCharges: number;
  otherCharges: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalGst: number;
  grossTotal: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
}

export function calculateDocumentLinesAndTotals(
  rawLines: DocumentLineInput[],
  options: {
    isInterState: boolean;
    isExempt?: boolean;
    freightCharges?: number;
    freightGstRate?: number;
    otherCharges?: number;
    overallDiscountAmount?: number;
  }
): ComputedDocumentTotals {
  const isInterState = Boolean(options.isInterState);
  const isExempt = Boolean(options.isExempt);
  const freightCharges = Math.max(0, Number(options.freightCharges || 0));
  const freightGstRate = isExempt ? 0 : Math.max(0, Number(options.freightGstRate ?? 18));
  const otherCharges = Math.max(0, Number(options.otherCharges || 0));
  const overallDiscountAmount = Math.max(0, Number(options.overallDiscountAmount || 0));

  let subtotal = 0;
  let lineDiscountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const lines: ComputedDocumentLine[] = rawLines.map((row, idx) => {
    const qty = Math.max(0, Number(row.quantity) || 0);
    const rate = Math.max(0, Number(row.rate) || 0);
    const grossLine = qty * rate;
    const discPct = Math.min(100, Math.max(0, Number(row.discountPercent || 0)));
    const discAmt =
      row.discountAmount !== undefined && row.discountAmount > 0
        ? Math.min(grossLine, Number(row.discountAmount))
        : (grossLine * discPct) / 100;

    const taxableValue = Math.max(0, grossLine - discAmt);
    const gstRate = isExempt ? 0 : Math.max(0, Number(row.gstRate) || 0);
    const gstAmt = isExempt ? 0 : (taxableValue * gstRate) / 100;
    const cgst = isInterState || isExempt ? 0 : gstAmt / 2;
    const sgst = isInterState || isExempt ? 0 : gstAmt / 2;
    const igst = isInterState && !isExempt ? gstAmt : 0;

    subtotal += grossLine;
    lineDiscountTotal += discAmt;
    taxableTotal += taxableValue;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;

    return {
      sNo: idx + 1,
      productId: row.productId,
      description: String(row.description || '').trim(),
      size: row.size,
      sku: row.sku,
      hsnCode: String(row.hsnCode || '84198120').trim(),
      quantity: qty,
      unit: String(row.unit || 'Nos').trim() || 'Nos',
      rate: Number(rate.toFixed(2)),
      discountPercent: Number(discPct.toFixed(2)),
      discountAmount: Number(discAmt.toFixed(2)),
      taxableValue: Number(taxableValue.toFixed(2)),
      gstRate,
      cgstAmount: Number(cgst.toFixed(2)),
      sgstAmount: Number(sgst.toFixed(2)),
      igstAmount: Number(igst.toFixed(2)),
      totalGst: Number(gstAmt.toFixed(2)),
      totalAmount: Number((taxableValue + gstAmt).toFixed(2)),
    };
  });

  let appliedOverallDiscount = 0;
  if (overallDiscountAmount > 0 && taxableTotal > 0) {
    appliedOverallDiscount = Math.min(taxableTotal, overallDiscountAmount);
    const ratio = (taxableTotal - appliedOverallDiscount) / taxableTotal;
    taxableTotal -= appliedOverallDiscount;
    cgstTotal *= ratio;
    sgstTotal *= ratio;
    igstTotal *= ratio;
  }

  if (freightCharges > 0) {
    taxableTotal += freightCharges;
    const fGst = isExempt ? 0 : (freightCharges * freightGstRate) / 100;
    if (isInterState) {
      igstTotal += fGst;
    } else {
      cgstTotal += fGst / 2;
      sgstTotal += fGst / 2;
    }
  }

  const totalGst = cgstTotal + sgstTotal + igstTotal;
  const grossTotal = taxableTotal + totalGst + otherCharges;
  const grandTotal = Math.round(grossTotal);
  const roundOff = Number((grandTotal - grossTotal).toFixed(2));

  return {
    lines,
    subtotal: Number(subtotal.toFixed(2)),
    discountTotal: Number((lineDiscountTotal + appliedOverallDiscount).toFixed(2)),
    taxableTotal: Number(taxableTotal.toFixed(2)),
    freightCharges: Number(freightCharges.toFixed(2)),
    otherCharges: Number(otherCharges.toFixed(2)),
    cgstTotal: Number(cgstTotal.toFixed(2)),
    sgstTotal: Number(sgstTotal.toFixed(2)),
    igstTotal: Number(igstTotal.toFixed(2)),
    totalGst: Number(totalGst.toFixed(2)),
    grossTotal: Number(grossTotal.toFixed(2)),
    roundOff,
    grandTotal,
    amountInWords: convertNumberToWordsINR(grandTotal),
  };
}

// --- E-Way Bill Payload Validation (Configurable Rules, Zero Hardcoded Legal Thresholds) ---

const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PIN_REGEX = /^\d{6}$/;

export function validateEWayBillPayload(
  payload: Partial<EWayBillPayload>,
  rules: EWayBillValidationRules
): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!payload.invoiceNumber?.trim()) errors.push('Invoice number is required.');
  if (!payload.invoiceDate?.trim()) errors.push('Invoice date is required.');
  if (!payload.supplierGstin?.trim() || !GSTIN_REGEX.test(payload.supplierGstin.trim().toUpperCase())) {
    errors.push('Valid 15-character Supplier GSTIN is required.');
  }
  const recGstin = String(payload.recipientGstin || '').trim().toUpperCase();
  if (recGstin && recGstin !== 'URP' && !GSTIN_REGEX.test(recGstin)) {
    errors.push('Recipient GSTIN must be a valid 15-character GSTIN or URP (Unregistered Person).');
  }
  if (!payload.goodsDescription?.trim()) errors.push('Goods description is required.');
  if (!payload.hsnCode?.trim()) errors.push('HSN code is required.');
  if (!payload.quantity || Number(payload.quantity) <= 0) errors.push('Quantity must be greater than zero.');
  if (!payload.taxableValue || Number(payload.taxableValue) <= 0) errors.push('Taxable value must be greater than zero.');
  if (!payload.fromAddress?.trim()) errors.push('Dispatch (From) address is required.');
  if (!payload.toAddress?.trim()) errors.push('Delivery (To) address is required.');

  if (rules.enforceSixDigitPin) {
    if (!PIN_REGEX.test(String(payload.fromPinCode || '').trim())) {
      errors.push('Valid 6-digit Dispatch (From) PIN code is required.');
    }
    if (!PIN_REGEX.test(String(payload.toPinCode || '').trim())) {
      errors.push('Valid 6-digit Delivery (To) PIN code is required.');
    }
  }

  if (!payload.approxDistanceKm || Number(payload.approxDistanceKm) <= 0) {
    errors.push('Approximate transport distance (in km) must be greater than zero.');
  }

  if (payload.transportMode === 'Road' && rules.requireVehicleForRoad) {
    const hasVehicle = Boolean(payload.vehicleNumber?.trim());
    const hasTransporterId = Boolean(payload.transporterId?.trim());
    if (!hasVehicle && !hasTransporterId) {
      errors.push('For Road transport, provide either Vehicle Number or Transporter ID.');
    }
  }

  if (
    rules.gstConsignmentThresholdInr > 0 &&
    Number(payload.totalInvoiceValue || 0) < rules.gstConsignmentThresholdInr
  ) {
    warnings.push(
      `Invoice value ₹${Number(payload.totalInvoiceValue || 0).toLocaleString('en-IN')} is below the configured consignment threshold of ₹${rules.gstConsignmentThresholdInr.toLocaleString('en-IN')}. Confirm applicability as per current state/central GST rules.`
    );
  }

  return { valid: errors.length === 0, errors, warnings };
}

// --- Accountant ERP Financial Summary Computation ---

export interface AccountingFinancialSummary {
  todaySales: number;
  monthlySales: number;
  totalSales: number;
  totalPurchases: number;
  totalExpenses: number;
  totalReceivables: number;
  totalPayables: number;
  pendingInvoicesCount: number;
  pendingQuotationsCount: number;
  outputCgst: number;
  outputSgst: number;
  outputIgst: number;
  totalOutputGst: number;
  inputGstCredit: number;
  netGstPayable: number;
}

export function computeAccountingFinancialSummary(input: {
  invoices: Invoice[];
  orders: Order[];
  quotations: Quotation[];
  purchaseOrders: PurchaseOrder[];
  expenses: ExpenseRecord[];
  payments?: PaymentLedgerEntry[];
  nowDate?: Date;
}): AccountingFinancialSummary {
  const now = input.nowDate || new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);

  const activeInvoices = input.invoices.filter((i) => i.status !== 'Cancelled' && i.status !== 'Draft' && !i.isDraft);

  let todaySales = 0;
  let monthlySales = 0;
  let totalSales = 0;
  let totalReceivables = 0;
  let pendingInvoicesCount = 0;
  let outputCgst = 0;
  let outputSgst = 0;
  let outputIgst = 0;

  for (const inv of activeInvoices) {
    const invDate = String(inv.invoiceDate || '').slice(0, 10);
    const grand = Number(inv.grandTotal || 0);
    const paid = Number(inv.paidAmount || 0);
    const due = Math.max(0, grand - paid);

    totalSales += grand;
    if (invDate === todayIso) todaySales += grand;
    if (invDate.startsWith(monthPrefix)) monthlySales += grand;
    if (due > 0 && inv.status !== 'Paid') {
      totalReceivables += due;
      pendingInvoicesCount += 1;
    }
    outputCgst += Number(inv.cgstTotal || 0);
    outputSgst += Number(inv.sgstTotal || 0);
    outputIgst += Number(inv.igstTotal || 0);
  }

  const activePurchases = input.purchaseOrders.filter(
    (p) => p.status !== 'Cancelled' && !p.isReturn && !p.archived
  );
  let totalPurchases = 0;
  let totalPayables = 0;
  let inputGstCredit = 0;

  for (const po of activePurchases) {
    const amt = Number(po.totalAmount || 0);
    const paid = Number(po.paidAmount || 0);
    totalPurchases += amt;
    if (po.paymentStatus !== 'Paid') {
      totalPayables += Math.max(0, amt - paid);
    }
    inputGstCredit += Number(po.gstAmount || 0);
  }

  const totalExpenses = input.expenses
    .filter((e) => !e.voided && !e.archived)
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const pendingQuotationsCount = input.quotations.filter(
    (q) => !q.archived && ['Draft', 'Sent', 'Viewed'].includes(q.status)
  ).length;

  const totalOutputGst = outputCgst + outputSgst + outputIgst;
  const netGstPayable = Math.max(0, totalOutputGst - inputGstCredit);

  return {
    todaySales: Number(todaySales.toFixed(2)),
    monthlySales: Number(monthlySales.toFixed(2)),
    totalSales: Number(totalSales.toFixed(2)),
    totalPurchases: Number(totalPurchases.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    totalReceivables: Number(totalReceivables.toFixed(2)),
    totalPayables: Number(totalPayables.toFixed(2)),
    pendingInvoicesCount,
    pendingQuotationsCount,
    outputCgst: Number(outputCgst.toFixed(2)),
    outputSgst: Number(outputSgst.toFixed(2)),
    outputIgst: Number(outputIgst.toFixed(2)),
    totalOutputGst: Number(totalOutputGst.toFixed(2)),
    inputGstCredit: Number(inputGstCredit.toFixed(2)),
    netGstPayable: Number(netGstPayable.toFixed(2)),
  };
}
