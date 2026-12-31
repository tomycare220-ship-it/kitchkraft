import {
  ComplaintCategoryKey,
  ComplaintRecord,
  ComplaintSettings,
  ComplaintStatusKey,
  Order,
} from '../types';

export const DEFAULT_COMPLAINT_CATEGORIES: Array<{ key: ComplaintCategoryKey; label: string; enabled: boolean }> = [
  { key: 'product-damage', label: 'Product Damage', enabled: true },
  { key: 'manufacturing-defect', label: 'Manufacturing Defect', enabled: true },
  { key: 'missing-item', label: 'Missing Item', enabled: true },
  { key: 'wrong-product', label: 'Wrong Product', enabled: true },
  { key: 'delivery-damage', label: 'Delivery Damage', enabled: true },
  { key: 'installation-service', label: 'Installation / Service Issue', enabled: true },
  { key: 'other', label: 'Other', enabled: true },
];

export const COMPLAINT_CATEGORY_LABELS: Record<ComplaintCategoryKey, string> = {
  'product-damage': 'Product Damage',
  'manufacturing-defect': 'Manufacturing Defect',
  'missing-item': 'Missing Item',
  'wrong-product': 'Wrong Product',
  'delivery-damage': 'Delivery Damage',
  'installation-service': 'Installation / Service Issue',
  other: 'Other',
};

export const DEFAULT_COMPLAINT_SETTINGS: ComplaintSettings = {
  complaintWindowMinutes: 10,
  complaintCategories: DEFAULT_COMPLAINT_CATEGORIES,
  allowedImageFormats: ['jpg', 'jpeg', 'png', 'webp'],
  maxImagesPerComplaint: 6,
  maxImageSizeMb: 8,
  autoAssignSalesManager: true,
  notifySuperAdmin: true,
  notifySalesManager: true,
  exchangeEnabled: true,
  serviceEnabled: true,
  refundEnabled: true,
  accountsRefundButtonEnabled: true,
  deletionPermissions: {
    softDeleteEnabled: true,
    allowStaffArchive: true,
    allowCustomerHide: true,
  },
  customerDeletionPermissions: {
    allowCustomerHideOrders: true,
    allowCustomerDeleteAddresses: true,
  },
  escalationReminderHours: 24,
  grievanceOfficerName: 'Grievance Officer',
  grievanceOfficerEmail: '',
  grievanceOfficerPhone: '',
  updatedAt: new Date(0).toISOString(),
  updatedBy: 'System',
};

export function normalizeComplaintSettings(raw?: Partial<ComplaintSettings> | null): ComplaintSettings {
  const src = raw || {};
  const base = DEFAULT_COMPLAINT_SETTINGS;
  const windowMinutes = Number(src.complaintWindowMinutes);
  const maxImages = Number(src.maxImagesPerComplaint);
  const maxSize = Number(src.maxImageSizeMb);
  const reminder = Number(src.escalationReminderHours);
  const categories = Array.isArray(src.complaintCategories) && src.complaintCategories.length > 0
    ? src.complaintCategories
      .filter((c) => c && typeof c.key === 'string' && typeof c.label === 'string')
      .map((c) => ({ key: c.key as ComplaintCategoryKey, label: c.label, enabled: c.enabled !== false }))
    : base.complaintCategories.map((c) => ({ ...c }));
  const formats = Array.isArray(src.allowedImageFormats) && src.allowedImageFormats.length > 0
    ? src.allowedImageFormats
      .map((f) => String(f).toLowerCase().replace(/^\./, '').trim())
      .filter((f) => ['jpg', 'jpeg', 'png', 'webp'].includes(f))
    : [...base.allowedImageFormats];
  return {
    complaintWindowMinutes: Number.isFinite(windowMinutes) && windowMinutes >= 1 && windowMinutes <= 1440 ? Math.floor(windowMinutes) : base.complaintWindowMinutes,
    complaintCategories: categories,
    allowedImageFormats: Array.from(new Set(formats.length ? formats : base.allowedImageFormats)),
    maxImagesPerComplaint: Number.isFinite(maxImages) && maxImages >= 1 && maxImages <= 20 ? Math.floor(maxImages) : base.maxImagesPerComplaint,
    maxImageSizeMb: Number.isFinite(maxSize) && maxSize >= 0.5 && maxSize <= 25 ? maxSize : base.maxImageSizeMb,
    autoAssignSalesManager: src.autoAssignSalesManager !== false,
    notifySuperAdmin: src.notifySuperAdmin !== false,
    notifySalesManager: src.notifySalesManager !== false,
    exchangeEnabled: src.exchangeEnabled !== false,
    serviceEnabled: src.serviceEnabled !== false,
    refundEnabled: src.refundEnabled !== false,
    accountsRefundButtonEnabled: src.accountsRefundButtonEnabled !== false,
    deletionPermissions: {
      softDeleteEnabled: src.deletionPermissions?.softDeleteEnabled !== false,
      allowStaffArchive: src.deletionPermissions?.allowStaffArchive !== false,
      allowCustomerHide: src.deletionPermissions?.allowCustomerHide !== false,
    },
    customerDeletionPermissions: {
      allowCustomerHideOrders: src.customerDeletionPermissions?.allowCustomerHideOrders !== false,
      allowCustomerDeleteAddresses: src.customerDeletionPermissions?.allowCustomerDeleteAddresses !== false,
    },
    escalationReminderHours: Number.isFinite(reminder) && reminder >= 1 && reminder <= 240 ? Math.floor(reminder) : base.escalationReminderHours,
    grievanceOfficerName: String(src.grievanceOfficerName || '').trim() || base.grievanceOfficerName,
    grievanceOfficerEmail: String(src.grievanceOfficerEmail || '').trim(),
    grievanceOfficerPhone: String(src.grievanceOfficerPhone || '').trim(),
    updatedAt: src.updatedAt || base.updatedAt,
    updatedBy: src.updatedBy || base.updatedBy,
  };
}

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatusKey, string> = {
  processing: 'Complaint Submitted — Processing',
  'pending-verification': 'Pending Verification',
  'under-review': 'Under Review',
  'exchange-requested': 'Exchange Requested',
  'exchange-approved': 'Exchange Approved',
  'service-requested': 'Service Requested',
  'service-approved': 'Service Approved',
  'refund-requested': 'Refund Requested',
  'refund-approved': 'Refund Approved',
  'awaiting-accounts': 'Awaiting Accounts',
  'awaiting-customer': 'Awaiting Customer Update',
  resolved: 'Resolved',
  rejected: 'Rejected',
  closed: 'Closed',
};

export const ACTIVE_COMPLAINT_STATUSES: ComplaintStatusKey[] = [
  'processing',
  'pending-verification',
  'under-review',
  'exchange-requested',
  'exchange-approved',
  'service-requested',
  'service-approved',
  'refund-requested',
  'refund-approved',
  'awaiting-accounts',
  'awaiting-customer',
];

export const COMPLAINT_STATUS_ORDER: ComplaintStatusKey[] = [
  'processing',
  'pending-verification',
  'under-review',
  'exchange-requested',
  'exchange-approved',
  'service-requested',
  'service-approved',
  'refund-requested',
  'refund-approved',
  'awaiting-accounts',
  'awaiting-customer',
  'resolved',
  'rejected',
  'closed',
];

export type ComplaintStatusBucket =
  | 'new'
  | 'pending-verification'
  | 'under-review'
  | 'exchange'
  | 'service'
  | 'refund'
  | 'awaiting-accounts'
  | 'awaiting-customer'
  | 'resolved'
  | 'rejected-closed';

export function getComplaintStatusBucket(status: ComplaintStatusKey): ComplaintStatusBucket {
  switch (status) {
    case 'processing':
      return 'new';
    case 'pending-verification':
      return 'pending-verification';
    case 'under-review':
      return 'under-review';
    case 'exchange-requested':
    case 'exchange-approved':
      return 'exchange';
    case 'service-requested':
    case 'service-approved':
      return 'service';
    case 'refund-requested':
    case 'refund-approved':
      return 'refund';
    case 'awaiting-accounts':
      return 'awaiting-accounts';
    case 'awaiting-customer':
      return 'awaiting-customer';
    case 'resolved':
      return 'resolved';
    case 'rejected':
    case 'closed':
    default:
      return 'rejected-closed';
  }
}

export function getComplaintStatusBadgeClass(status: ComplaintStatusKey): string {
  switch (status) {
    case 'resolved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'rejected':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'closed':
      return 'bg-slate-200 text-slate-700 border-slate-300';
    case 'processing':
    case 'pending-verification':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'under-review':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'awaiting-accounts':
    case 'refund-approved':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'awaiting-customer':
      return 'bg-violet-100 text-violet-800 border-violet-200';
    default:
      return 'bg-blue-100 text-blue-800 border-blue-200';
  }
}

/**
 * Returns the exact timestamp the order was marked Delivered (server-derived).
 */
export function resolveDeliveredTimestamp(order: Pick<Order, 'deliveredAt' | 'statusHistory' | 'orderStatus'>): string | undefined {
  if (order.deliveredAt) return order.deliveredAt;
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i]?.status === 'Delivered' && history[i]?.updatedAt) return history[i].updatedAt;
  }
  return undefined;
}

export interface ComplaintWindowInfo {
  deliveredAt?: string;
  deadlineAt?: string;
  windowMinutes: number;
  serverNow: string;
  msRemaining: number;
  minutesRemaining: number;
  secondsRemaining: number;
  canComplain: boolean;
  deadlinePassed: boolean;
  isDelivered: boolean;
}

export function computeComplaintWindow(
  order: Pick<Order, 'deliveredAt' | 'statusHistory' | 'orderStatus' | 'deliveryStatus'>,
  windowMinutes: number,
  serverNow: Date
): ComplaintWindowInfo {
  const deliveredAt = resolveDeliveredTimestamp(order);
  const isDelivered = order.orderStatus === 'Delivered' || order.deliveryStatus === 'Delivered';
  const wm = Number.isFinite(windowMinutes) && windowMinutes > 0 ? windowMinutes : 10;
  if (!deliveredAt || !isDelivered) {
    return {
      windowMinutes: wm,
      serverNow: serverNow.toISOString(),
      msRemaining: 0,
      minutesRemaining: 0,
      secondsRemaining: 0,
      canComplain: false,
      deadlinePassed: false,
      isDelivered: false,
    };
  }
  const deliveredMs = Date.parse(deliveredAt);
  if (!Number.isFinite(deliveredMs)) {
    return {
      deliveredAt,
      windowMinutes: wm,
      serverNow: serverNow.toISOString(),
      msRemaining: 0,
      minutesRemaining: 0,
      secondsRemaining: 0,
      canComplain: false,
      deadlinePassed: true,
      isDelivered: true,
    };
  }
  const deadlineMs = deliveredMs + wm * 60 * 1000;
  const msRemaining = Math.max(0, deadlineMs - serverNow.getTime());
  const canComplain = serverNow.getTime() <= deadlineMs;
  return {
    deliveredAt,
    deadlineAt: new Date(deadlineMs).toISOString(),
    windowMinutes: wm,
    serverNow: serverNow.toISOString(),
    msRemaining,
    minutesRemaining: Math.floor(msRemaining / 60000),
    secondsRemaining: Math.floor((msRemaining % 60000) / 1000),
    canComplain,
    deadlinePassed: !canComplain,
    isDelivered: true,
  };
}

export function formatComplaintStatusLabel(status: ComplaintStatusKey): string {
  return COMPLAINT_STATUS_LABELS[status] || status;
}

/**
 * Latest company-facing message for a complaint. Returns a safe, honest message
 * before any verified response is published.
 */
export function resolveCustomerFacingComplaintMessage(complaint: Pick<ComplaintRecord, 'latestCustomerResponse' | 'status' | 'responseSummary'>): {
  text: string;
  publishedAt?: string;
  isPending: boolean;
} {
  if (complaint.latestCustomerResponse?.message) {
    return {
      text: complaint.latestCustomerResponse.message,
      publishedAt: complaint.latestCustomerResponse.publishedAt,
      isPending: false,
    };
  }
  return {
    text: 'Processing — Your complaint is under review.',
    isPending: true,
  };
}

export function isComplaintFinalStatus(status: ComplaintStatusKey): boolean {
  return status === 'resolved' || status === 'rejected' || status === 'closed';
}

export function validateComplaintInput(input: {
  category: string;
  message: string;
  enabledCategories: string[];
}): { valid: boolean; error?: string } {
  const category = String(input.category || '').trim();
  if (!category) return { valid: false, error: 'Please select a complaint category.' };
  if (!DEFAULT_COMPLAINT_CATEGORIES.some((c) => c.key === category)) {
    return { valid: false, error: 'Invalid complaint category.' };
  }
  if (!input.enabledCategories.includes(category)) {
    return { valid: false, error: 'This complaint category is currently disabled. Please choose another category.' };
  }
  const message = String(input.message || '').trim();
  if (message.length < 10) return { valid: false, error: 'Please describe the issue in at least 10 characters.' };
  if (message.length > 3000) return { valid: false, error: 'Complaint message is too long (max 3000 characters).' };
  return { valid: true };
}

export function mapOrderItemById(order: Order, orderItemId?: string) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (!orderItemId) return items[0];
  return items.find((i) => `${i.productId}:${i.sku}` === orderItemId || i.sku === orderItemId) || items[0];
}