import {
  DashboardCardLayout,
  DashboardCardSize,
  DashboardCardSpacing,
  DashboardDesignSettings,
} from '../types';

export const DEFAULT_DASHBOARD_DESIGN_SETTINGS: DashboardDesignSettings = {
  enabled: true,
  primaryGreen: '#07834b',
  secondaryGreen: '#045c37',
  cardSize: 'normal',
  cardSpacing: 'normal',
  layoutColumns: 'auto',
  hover3DEffect: true,
  showIcons: true,
  showLiveSummaries: true,
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

function sanitizeHex(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function validateAndSanitizeDashboardDesignSettings(
  raw: Partial<DashboardDesignSettings> | null | undefined,
  base: DashboardDesignSettings = DEFAULT_DASHBOARD_DESIGN_SETTINGS
): { valid: boolean; errors: string[]; sanitized: DashboardDesignSettings } {
  const errors: string[] = [];
  const input = raw && typeof raw === 'object' ? raw : {};

  if (input.primaryGreen !== undefined && (typeof input.primaryGreen !== 'string' || !HEX_COLOR_RE.test(input.primaryGreen.trim()))) {
    errors.push('Primary green colour must be a valid hex color (e.g., #07834b).');
  }
  if (input.secondaryGreen !== undefined && (typeof input.secondaryGreen !== 'string' || !HEX_COLOR_RE.test(input.secondaryGreen.trim()))) {
    errors.push('Secondary dark green colour must be a valid hex color (e.g., #045c37).');
  }

  const cardSize: DashboardCardSize =
    input.cardSize === 'compact' || input.cardSize === 'normal' || input.cardSize === 'large'
      ? input.cardSize
      : base.cardSize;

  const cardSpacing: DashboardCardSpacing =
    input.cardSpacing === 'tight' || input.cardSpacing === 'normal' || input.cardSpacing === 'relaxed'
      ? input.cardSpacing
      : base.cardSpacing;

  const layoutColumns: DashboardCardLayout =
    input.layoutColumns === 'auto' || input.layoutColumns === '3' || input.layoutColumns === '4'
      ? input.layoutColumns
      : base.layoutColumns;

  const sanitized: DashboardDesignSettings = {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : base.enabled,
    primaryGreen: sanitizeHex(input.primaryGreen, base.primaryGreen),
    secondaryGreen: sanitizeHex(input.secondaryGreen, base.secondaryGreen),
    cardSize,
    cardSpacing,
    layoutColumns,
    hover3DEffect: typeof input.hover3DEffect === 'boolean' ? input.hover3DEffect : base.hover3DEffect,
    showIcons: typeof input.showIcons === 'boolean' ? input.showIcons : base.showIcons,
    showLiveSummaries:
      typeof input.showLiveSummaries === 'boolean' ? input.showLiveSummaries : base.showLiveSummaries,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : base.updatedAt,
    updatedBy: typeof input.updatedBy === 'string' ? input.updatedBy : base.updatedBy,
  };

  return { valid: errors.length === 0, errors, sanitized };
}

export function normalizeDashboardDesignSettings(
  raw?: Partial<DashboardDesignSettings> | null
): DashboardDesignSettings {
  return validateAndSanitizeDashboardDesignSettings(raw, DEFAULT_DASHBOARD_DESIGN_SETTINGS).sanitized;
}

export interface DashboardLiveSummaryData {
  pendingEnquiries: number;
  totalLeads: number;
  pendingQuotations: number;
  totalQuotations: number;
  totalOrders: number;
  todaySalesInr: number;
  totalSalesInr: number;
  pendingInvoices: number;
  totalInvoices: number;
  outstandingReceivablesInr: number;
  pendingPaymentVerifications: number;
  totalProducts: number;
  lowStockProducts: number;
  totalCategories: number;
  totalPurchaseOrders: number;
  totalAuditLogs: number;
}

export interface DashboardGroupMetric {
  label: string;
  value: string;
  alert?: boolean;
}

export interface DashboardSectionMeta {
  key: string;
  rawGroupName: string;
  displayTitle: string;
  subtitle: string;
  iconKey:
    | 'sales'
    | 'billing'
    | 'products'
    | 'website'
    | 'payments'
    | 'administration'
    | 'governance'
    | 'default';
  metrics: DashboardGroupMetric[];
}

export function normalizeGroupKey(rawGroupName: string): string {
  return String(rawGroupName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}

export function normalizeGroupDisplayTitle(rawGroupName: string): string {
  const clean = String(rawGroupName || '').trim();
  const upper = clean.toUpperCase();
  if (upper === 'SALES & CUSTOMERS' || upper === 'SALES & CUSTOMER') return 'Sales & Customer';
  if (upper === 'BILLING & ACCOUNTING') return 'Billing & Accounting';
  if (upper === 'PRODUCT & INVENTORY MANAGEMENT') return 'Product & Inventory Management';
  if (upper === 'WEBSITE MANAGEMENT') return 'Website Management';
  if (upper === 'PAYMENT MANAGEMENT') return 'Payment Management';
  if (upper === 'ADMINISTRATION') return 'Administration';
  if (upper === 'SYSTEM GOVERNANCE') return 'System Governance';
  return clean;
}

function formatCompactINR(amount: number): string {
  const n = Number(amount || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function buildDashboardSectionMeta(
  rawGroupName: string,
  moduleCount: number,
  stats: DashboardLiveSummaryData
): DashboardSectionMeta {
  const key = normalizeGroupKey(rawGroupName);
  const displayTitle = normalizeGroupDisplayTitle(rawGroupName);

  if (key.includes('sales')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'CRM leads, enquiries, quotations, commercial orders & customer carts',
      iconKey: 'sales',
      metrics: [
        { label: 'Pending Enquiries', value: String(stats.pendingEnquiries), alert: stats.pendingEnquiries > 0 },
        { label: 'Pending Quotes', value: String(stats.pendingQuotations) },
        { label: 'Orders', value: String(stats.totalOrders) },
      ],
    };
  }

  if (key.includes('billing') || key.includes('accounting')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'GST invoices, challans, purchases, ERP ledger, financial reports & E-Way bills',
      iconKey: 'billing',
      metrics: [
        { label: "Today's Sales", value: formatCompactINR(stats.todaySalesInr) },
        { label: 'Pending Invoices', value: String(stats.pendingInvoices), alert: stats.pendingInvoices > 0 },
        { label: 'Outstanding', value: formatCompactINR(stats.outstandingReceivablesInr) },
      ],
    };
  }

  if (key.includes('product') || key.includes('inventory')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'Catalog, industrial & ice cream machinery, 3D models, stock & categories',
      iconKey: 'products',
      metrics: [
        { label: 'Total Products', value: String(stats.totalProducts) },
        { label: 'Low Stock', value: String(stats.lowStockProducts), alert: stats.lowStockProducts > 0 },
        { label: 'Categories', value: String(stats.totalCategories) },
      ],
    };
  }

  if (key.includes('website')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'All pages, global header, cinematic videos, media library, popups & testimonials',
      iconKey: 'website',
      metrics: [
        { label: 'Managed Modules', value: String(moduleCount) },
        { label: 'Live Pages', value: '7' },
      ],
    };
  }

  if (key.includes('payment')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'Bank accounts, UPI/QR settings, Razorpay gateway, verification & refunds',
      iconKey: 'payments',
      metrics: [
        {
          label: 'Pending Verification',
          value: String(stats.pendingPaymentVerifications),
          alert: stats.pendingPaymentVerifications > 0,
        },
        { label: 'Receivables', value: formatCompactINR(stats.outstandingReceivablesInr) },
      ],
    };
  }

  if (key.includes('administration')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'Staff register, daily/monthly attendance, OT/OD, payroll, site login & leaves',
      iconKey: 'administration',
      metrics: [
        { label: 'HR & Payroll Tools', value: String(moduleCount) },
        { label: 'Status', value: 'Active' },
      ],
    };
  }

  if (key.includes('governance') || key.includes('system')) {
    return {
      key,
      rawGroupName,
      displayTitle,
      subtitle: 'Staff roles & permissions, company profile, bank defaults & system audit logs',
      iconKey: 'governance',
      metrics: [
        { label: 'Audit Entries', value: String(stats.totalAuditLogs) },
        { label: 'Controls', value: String(moduleCount) },
      ],
    };
  }

  return {
    key,
    rawGroupName,
    displayTitle,
    subtitle: 'Access all authorized workspace modules in this section',
    iconKey: 'default',
    metrics: [{ label: 'Modules', value: String(moduleCount) }],
  };
}

export function getDashboardGridClasses(settings: Pick<DashboardDesignSettings, 'layoutColumns' | 'cardSpacing'>): string {
  const cols =
    settings.layoutColumns === '3'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : settings.layoutColumns === '4'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  const gap =
    settings.cardSpacing === 'tight'
      ? 'gap-3'
      : settings.cardSpacing === 'relaxed'
      ? 'gap-6'
      : 'gap-4';

  return `grid ${cols} ${gap}`;
}

export function getDashboardCardPaddingClasses(cardSize: DashboardCardSize): string {
  if (cardSize === 'compact') return 'p-4 min-h-[154px]';
  if (cardSize === 'large') return 'p-6 min-h-[212px]';
  return 'p-5 min-h-[182px]';
}
