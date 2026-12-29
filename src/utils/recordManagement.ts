export type RecordEntityType =
  | 'invoice'
  | 'quotation'
  | 'challan'
  | 'crm_lead'
  | 'supplier'
  | 'purchase_order'
  | 'expense'
  | 'payment_entry'
  | 'credit_debit_note'
  | 'stock_movement'
  | 'customer'
  | 'order'
  | 'product';

export type RecordHistoryAction =
  | 'created'
  | 'updated'
  | 'archived'
  | 'restored'
  | 'deleted'
  | 'cancelled'
  | 'voided'
  | 'reversed'
  | 'status_changed';

export interface RecordFieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface RecordHistoryEntry {
  id: string;
  entityType: RecordEntityType;
  entityId: string;
  recordLabel: string;
  action: RecordHistoryAction;
  actorId?: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  reason?: string;
  summary: string;
  changes: RecordFieldDiff[];
}

export interface RecordLinkItem {
  entityType: string;
  count: number;
  references: string[];
  blocksHardDelete: boolean;
  message: string;
}

export interface RecordLinkSummary {
  entityType: RecordEntityType;
  entityId: string;
  recordLabel: string;
  links: RecordLinkItem[];
  totalLinkedCount: number;
  recommendedAction: 'delete' | 'archive' | 'cancel' | 'void' | 'reverse';
  allowPermanentDelete: boolean;
  requireReason: boolean;
  policyExplanation: string;
}

export interface RecordFilterOptions<T> {
  search?: string;
  searchExtractor?: (item: T) => string[];
  status?: string;
  statusExtractor?: (item: T) => string;
  archivedExtractor?: (item: T) => boolean;
  archivedMode?: 'active' | 'archived' | 'all';
  dateFrom?: string;
  dateTo?: string;
  dateExtractor?: (item: T) => string | undefined;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  sortExtractors?: Record<string, (item: T) => string | number>;
  page?: number;
  pageSize?: number;
}

export interface PaginatedRecordsResult<T> {
  items: T[];
  totalCount: number;
  activeCount: number;
  archivedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

const SENSITIVE_FIELD_PATTERN = /(password|hash|secret|token|key|salt|cookie)/i;

function formatDiffValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '—';
    return String(val);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return '—';
    return trimmed.length > 160 ? `${trimmed.slice(0, 157)}...` : trimmed;
  }
  if (Array.isArray(val)) {
    return `${val.length} item(s)`;
  }
  if (typeof val === 'object') {
    try {
      const s = JSON.stringify(val);
      return s.length > 160 ? `${s.slice(0, 157)}...` : s;
    } catch {
      return '[Object]';
    }
  }
  return String(val);
}

/**
 * Computes human-readable before/after field diffs for Record History audit logs.
 * Automatically ignores unchanged fields and never records sensitive credential fields.
 */
export function computeFieldDiffs(
  beforeObj: Record<string, any> | null | undefined,
  afterObj: Record<string, any> | null | undefined,
  fieldLabels: Record<string, string>
): RecordFieldDiff[] {
  const diffs: RecordFieldDiff[] = [];
  const before = beforeObj || {};
  const after = afterObj || {};

  for (const [field, label] of Object.entries(fieldLabels)) {
    if (SENSITIVE_FIELD_PATTERN.test(field)) continue;
    const prevRaw = before[field];
    const nextRaw = after[field];
    const prevStr = formatDiffValue(prevRaw);
    const nextStr = formatDiffValue(nextRaw);
    if (prevStr !== nextStr) {
      diffs.push({
        field,
        label,
        before: prevStr,
        after: nextStr,
      });
    }
  }
  return diffs;
}

/**
 * Evaluates legal, accounting, and referential-integrity delete/archive policies
 * for every record type in the KitchKraft ERP & Admin Panel.
 */
export function evaluateDeletePolicy(
  entityType: RecordEntityType,
  record: Record<string, any>,
  links: RecordLinkItem[]
): RecordLinkSummary {
  const entityId = String(record?.id || '');
  const recordLabel =
    record?.invoiceNumber ||
    record?.quotationNumber ||
    record?.challanNumber ||
    record?.poNumber ||
    record?.noteNumber ||
    record?.orderNumber ||
    record?.name ||
    record?.fullName ||
    record?.title ||
    record?.description ||
    record?.partyName ||
    entityId;

  const totalLinkedCount = links.reduce((sum, l) => sum + (l.count || 0), 0);
  const hasBlockingLinks = links.some((l) => l.blocksHardDelete && l.count > 0);

  if (entityType === 'invoice') {
    const isDraft = Boolean(record?.isDraft) || record?.status === 'Draft';
    if (!isDraft) {
      return {
        entityType,
        entityId,
        recordLabel,
        links,
        totalLinkedCount,
        recommendedAction: 'cancel',
        allowPermanentDelete: false,
        requireReason: true,
        policyExplanation:
          'Finalized GST Tax Invoices cannot be permanently deleted. Cancel the invoice with an accounting reason or issue a Credit Note to preserve the GST register and audit trail.',
      };
    }
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'delete',
      allowPermanentDelete: !hasBlockingLinks,
      requireReason: false,
      policyExplanation: hasBlockingLinks
        ? 'This draft invoice has linked records and should be cancelled instead of permanently deleted.'
        : 'This invoice is still an unissued Draft and can be safely deleted with audit logging.',
    };
  }

  if (entityType === 'quotation') {
    const isConverted =
      record?.status === 'Converted' ||
      Boolean(record?.convertedOrderId) ||
      Boolean(record?.convertedInvoiceId) ||
      hasBlockingLinks;
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: isConverted ? 'archive' : 'archive',
      allowPermanentDelete: !isConverted,
      requireReason: isConverted,
      policyExplanation: isConverted
        ? 'This quotation is linked to a converted Sales Order or GST Invoice. Permanent deletion is blocked to preserve commercial history — archive it instead.'
        : 'Archiving moves this quotation out of active lists while allowing future restoration. Unconverted quotations may also be permanently deleted by authorized roles.',
    };
  }

  if (entityType === 'challan') {
    const isDraft = Boolean(record?.isDraft) || record?.status === 'Draft';
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: isDraft ? 'archive' : 'cancel',
      allowPermanentDelete: false,
      requireReason: !isDraft,
      policyExplanation: isDraft
        ? 'Draft delivery challans can be archived and restored later without breaking numbering sequences.'
        : 'Issued or dispatched Delivery Challans cannot be permanently deleted. Use Controlled Cancel with a reason to preserve dispatch audit records.',
    };
  }

  if (entityType === 'payment_entry') {
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'reverse',
      allowPermanentDelete: false,
      requireReason: true,
      policyExplanation:
        'Accounting payment ledger entries cannot be permanently deleted. Recording a Controlled Reversal posts an audited contra entry and recalculates the linked Invoice or Purchase Order balance.',
    };
  }

  if (entityType === 'credit_debit_note') {
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'cancel',
      allowPermanentDelete: false,
      requireReason: true,
      policyExplanation:
        'GST Credit and Debit Notes must retain sequential audit records. Cancel with a documented reason to exclude from active GST adjustments.',
    };
  }

  if (entityType === 'expense') {
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'void',
      allowPermanentDelete: false,
      requireReason: true,
      policyExplanation:
        'Expense vouchers are voided/archived rather than permanently deleted so profit-and-loss totals and payment audit trails stay accurate and restorable.',
    };
  }

  if (entityType === 'purchase_order') {
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'cancel',
      allowPermanentDelete: false,
      requireReason: true,
      policyExplanation:
        'Purchase orders and supplier bills are cancelled/archived with an audit reason (and stock reversal if already received) rather than permanently deleted.',
    };
  }

  if (entityType === 'stock_movement') {
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'reverse',
      allowPermanentDelete: false,
      requireReason: true,
      policyExplanation:
        'Inventory movement logs are immutable. Posting a Reversal Adjustment creates a compensating entry and recalculates current stock accurately.',
    };
  }

  if (entityType === 'order') {
    // SUPER_ADMIN may permanently delete ANY sales order (any status / payment state),
    // including ones linked to a GST invoice — the server-side db.deleteAdminOrder
    // removes/cleans the dependent invoice, payment, challan and ledger records in the
    // same atomic operation. Other roles are still blocked by the API for invoice-linked
    // orders (the guard lives in db.deleteAdminOrder).
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'delete',
      allowPermanentDelete: true,
      requireReason: hasBlockingLinks,
      policyExplanation: hasBlockingLinks
        ? 'This sales order has linked GST Invoice record(s). SUPER_ADMIN permanent delete will remove the order together with its linked invoice, payment, challan and ledger records. This cannot be undone.'
        : 'This sales order can be permanently deleted from the database together with its dependent records (items, timeline, email logs). This cannot be undone.',
    };
  }

  if (entityType === 'supplier' || entityType === 'customer') {
    return {
      entityType,
      entityId,
      recordLabel,
      links,
      totalLinkedCount,
      recommendedAction: 'archive',
      allowPermanentDelete: entityType === 'supplier' && !hasBlockingLinks,
      requireReason: hasBlockingLinks,
      policyExplanation: hasBlockingLinks
        ? `This ${entityType} is linked to ${totalLinkedCount} existing transaction record(s). Permanent deletion is blocked — archive the account instead to preserve history.`
        : `Archiving hides this ${entityType} from active selection lists while keeping audit history intact and restorable.`,
    };
  }

  // crm_lead and other non-statutory records
  return {
    entityType,
    entityId,
    recordLabel,
    links,
    totalLinkedCount,
    recommendedAction: 'archive',
    allowPermanentDelete: !hasBlockingLinks,
    requireReason: false,
    policyExplanation: hasBlockingLinks
      ? 'This record has linked commercial documents and should be archived rather than permanently deleted.'
      : 'Archive to hide from active lists (restorable anytime), or permanently delete if no longer needed.',
  };
}

/**
 * Normalizes a date string (YYYY-MM-DD or ISO timestamp) into comparable YYYY-MM-DD format.
 */
function normalizeDateOnly(value?: string): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Unified search, status filter, archived toggle, date-range filter, sorting, and pagination helper
 * used across all Admin Panel record tables.
 */
export function filterSortPaginateRecords<T>(
  records: T[],
  options: RecordFilterOptions<T> = {}
): PaginatedRecordsResult<T> {
  const {
    search = '',
    searchExtractor,
    status = 'ALL',
    statusExtractor,
    archivedExtractor,
    archivedMode = 'active',
    dateFrom = '',
    dateTo = '',
    dateExtractor,
    sortBy,
    sortDir = 'desc',
    sortExtractors,
    page = 1,
    pageSize = 15,
  } = options;

  let activeCount = 0;
  let archivedCount = 0;

  if (archivedExtractor) {
    for (const item of records) {
      if (archivedExtractor(item)) archivedCount += 1;
      else activeCount += 1;
    }
  } else {
    activeCount = records.length;
  }

  const q = search.trim().toLowerCase();
  const fromNorm = normalizeDateOnly(dateFrom);
  const toNorm = normalizeDateOnly(dateTo);

  const filtered = records.filter((item) => {
    if (archivedExtractor) {
      const isArch = archivedExtractor(item);
      if (archivedMode === 'active' && isArch) return false;
      if (archivedMode === 'archived' && !isArch) return false;
    }

    if (status && status !== 'ALL' && statusExtractor) {
      if (statusExtractor(item) !== status) return false;
    }

    if ((fromNorm || toNorm) && dateExtractor) {
      const itemDate = normalizeDateOnly(dateExtractor(item));
      if (!itemDate) return false;
      if (fromNorm && itemDate < fromNorm) return false;
      if (toNorm && itemDate > toNorm) return false;
    }

    if (q && searchExtractor) {
      const fields = searchExtractor(item);
      const matched = fields.some((f) => String(f || '').toLowerCase().includes(q));
      if (!matched) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  if (sortBy && sortExtractors && sortExtractors[sortBy]) {
    const getter = sortExtractors[sortBy];
    sorted.sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va ?? '').localeCompare(String(vb ?? ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }

  const safePageSize = Math.max(1, Math.min(200, Math.floor(pageSize)));
  const totalCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(page)));
  const startIndex = (safePage - 1) * safePageSize;
  const items = sorted.slice(startIndex, startIndex + safePageSize);
  const endIndex = Math.min(totalCount, startIndex + items.length);

  return {
    items,
    totalCount,
    activeCount,
    archivedCount,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    startIndex: totalCount === 0 ? 0 : startIndex + 1,
    endIndex,
  };
}

/**
 * Maps each record entity type to the backend RBAC permissions required for viewing history
 * and executing mutations. Used on both server routes and frontend UI gating.
 */
export function getRequiredPermissionsForRecordAction(
  entityType: RecordEntityType,
  action: 'view' | 'edit' | 'archive' | 'delete' | 'cancel' | 'reverse' | 'history'
): string[] {
  switch (entityType) {
    case 'invoice':
      if (action === 'cancel') return ['invoices.cancel'];
      return ['invoices.manage'];
    case 'quotation':
      return ['quotations.manage'];
    case 'challan':
      return ['invoices.manage'];
    case 'crm_lead':
      return ['crm.manage'];
    case 'supplier':
      return ['suppliers.manage'];
    case 'purchase_order':
      return ['purchases.manage'];
    case 'expense':
      return ['expenses.manage'];
    case 'payment_entry':
    case 'credit_debit_note':
      return ['accounting.manage'];
    case 'stock_movement':
      if (action === 'view' || action === 'history') return ['inventory.manage', 'products.view'];
      return ['inventory.manage'];
    case 'customer':
      if (action === 'view' || action === 'history') return ['customers.view'];
      return ['customers.view'];
    case 'order':
      if (action === 'view' || action === 'history') return ['orders.view', 'orders.manage'];
      return ['orders.manage'];
    case 'product':
      if (action === 'delete') return ['products.delete'];
      if (action === 'view' || action === 'history') return ['products.view', 'products.manage'];
      return ['products.manage'];
    default:
      return ['audit.view'];
  }
}
