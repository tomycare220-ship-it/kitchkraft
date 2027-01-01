import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  History,
  Mail,
  Package,
  RefreshCw,
  Send,
  Truck,
  X,
  AlertCircle,
  Edit,
  Ban,
  Save,
  Loader2,
  ClipboardList,
  Trash2,
} from 'lucide-react';
import { Invoice, Order, OrderEmailNotification, OrderStatus } from '../../types';
import { api } from '../../utils/api';
import {
  ADMIN_MANAGEABLE_ORDER_STATUSES,
  FULFILLMENT_PIPELINE_STEPS,
  getFulfillmentStepIndex,
  getNextRecommendedOrderStatus,
  getOrderStatusBadgeClass,
} from '../../utils/orderStatus';
import { filterSortPaginateRecords } from '../../utils/recordManagement';
import { RecordFilterBar, RecordPaginationBar } from './records/RecordFilterBar';
import { RecordHistoryDrawer } from './records/RecordHistoryDrawer';
import {
  RecordActionConfirmModal,
  type ConfirmRecordActionType,
} from './records/RecordActionConfirmModal';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface OrderManagementPanelProps {
  orders: Order[];
  invoices: Invoice[];
  canManageOrders: boolean;
  canManageInvoices: boolean;
  isSuperAdmin?: boolean;
  adminName: string;
  onOrderUpdated: (updatedOrder: Order) => void;
  onOrderDeleted?: (deletedOrderId: string, deletedIds?: string[]) => void;
  onOpenInvoice: (invoice: Invoice) => void;
  onShowBanner: (message: string, type?: 'success' | 'error') => void;
}

type OrderFilterKey =
  | 'all'
  | 'pending'
  | 'Confirmed'
  | 'Processing'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getEmailBadgeClass(status?: OrderEmailNotification['deliveryStatus']): string {
  switch (status) {
    case 'Sent':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'Logged (SMTP Not Configured)':
      return 'bg-sky-50 text-sky-700 border border-sky-200';
    case 'Failed':
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border border-slate-200';
  }
}

export const OrderManagementPanel: React.FC<OrderManagementPanelProps> = ({
  orders,
  invoices,
  canManageOrders,
  canManageInvoices,
  isSuperAdmin = false,
  adminName,
  onOrderUpdated,
  onOrderDeleted,
  onOpenInvoice,
  onShowBanner,
}) => {
  const [statusFilter, setStatusFilter] = useState<OrderFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  // Status Update Modal State
  const [statusModalOrder, setStatusModalOrder] = useState<Order | null>(null);
  const [targetStatus, setTargetStatus] = useState<OrderStatus>('Confirmed');
  const [courier, setCourier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [estimatedDeliveryDate, setEstimatedDeliveryDate] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [modalError, setModalError] = useState('');

  // Edit Permitted Order Details Modal
  const [editDetailsOrder, setEditDetailsOrder] = useState<{
    id: string;
    orderNumber: string;
    fullName: string;
    companyName: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    gstin: string;
    trackingCourier: string;
    trackingNumber: string;
    estimatedDeliveryDate: string;
    notes: string;
  } | null>(null);
  const [editDetailsInitial, setEditDetailsInitial] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);

  // Controlled Cancel, Permanent Delete & Record Audit History Drawer
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [deleteTargetOrder, setDeleteTargetOrder] = useState<Order | null>(null);
  const [historyOrder, setHistoryOrder] = useState<Order | null>(null);

  // Bulk delete (SUPER_ADMIN) — checkbox selection + "Delete Duplicates" helper.
  const [selectedOrderIds, setSelectedOrderIds] = useState<Record<string, boolean>>({});
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkConfirmIds, setBulkConfirmIds] = useState<Order[]>([]);
  const [bulkConfirmLabel, setBulkConfirmLabel] = useState('');

  // Timeline & Email Log Drawer State
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [expandedEmailId, setExpandedEmailId] = useState<string | null>(null);
  const [isResendingEmail, setIsResendingEmail] = useState(false);

  const isEditDetailsDirty = Boolean(
    editDetailsOrder && JSON.stringify(editDetailsOrder) !== editDetailsInitial
  );
  const unsavedGuard = useUnsavedChanges(isEditDetailsDirty);

  const detailOrder = useMemo(
    () => (detailOrderId ? orders.find((o) => o.id === detailOrderId) || null : null),
    [detailOrderId, orders]
  );

  const counts = useMemo(() => {
    const pendingStatuses: OrderStatus[] = [
      'Pending Payment',
      'Payment Submitted',
      'Payment Under Review',
      'Payment Approved',
      'Payment Rejected',
    ];
    return {
      all: orders.length,
      pending: orders.filter((o) => pendingStatuses.includes(o.orderStatus)).length,
      Confirmed: orders.filter((o) => o.orderStatus === 'Confirmed').length,
      Processing: orders.filter((o) => o.orderStatus === 'Processing').length,
      Dispatched: orders.filter((o) => o.orderStatus === 'Dispatched').length,
      Delivered: orders.filter((o) => o.orderStatus === 'Delivered').length,
      Cancelled: orders.filter((o) => o.orderStatus === 'Cancelled' || o.orderStatus === 'Refunded').length,
    };
  }, [orders]);

  const statusFilteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      if (statusFilter === 'pending') {
        return (
          ord.orderStatus === 'Pending Payment' ||
          ord.orderStatus === 'Payment Submitted' ||
          ord.orderStatus === 'Payment Under Review' ||
          ord.orderStatus === 'Payment Approved' ||
          ord.orderStatus === 'Payment Rejected'
        );
      }
      if (statusFilter === 'Cancelled') {
        return ord.orderStatus === 'Cancelled' || ord.orderStatus === 'Refunded';
      }
      if (statusFilter !== 'all') {
        return ord.orderStatus === statusFilter;
      }
      return true;
    });
  }, [orders, statusFilter]);

  const ordersPage = useMemo(
    () =>
      filterSortPaginateRecords(statusFilteredOrders, {
        search: searchQuery,
        searchExtractor: (ord) => [
          ord.orderNumber,
          ord.customer.fullName,
          ord.customer.companyName || '',
          ord.customer.email || '',
          ord.customer.phone || '',
          ord.customer.city || '',
          ord.trackingNumber || '',
        ],
        dateFrom,
        dateTo,
        dateExtractor: (ord) => ord.createdAt,
        sortBy,
        sortDir,
        sortExtractors: {
          createdAt: (ord) => ord.createdAt || '',
          amount: (ord) => Number(ord.netPayable || 0),
          orderNumber: (ord) => ord.orderNumber || '',
        },
        page,
        pageSize: 12,
      }),
    [statusFilteredOrders, searchQuery, dateFrom, dateTo, sortBy, sortDir, page]
  );

  const openStatusModal = (order: Order, preselectedStatus?: OrderStatus) => {
    const nextStatus = preselectedStatus || getNextRecommendedOrderStatus(order.orderStatus) || order.orderStatus;
    setStatusModalOrder(order);
    setTargetStatus(nextStatus);
    setCourier(order.trackingCourier || 'V-Trans Logistics');
    setTrackingNumber(
      order.trackingNumber ||
        (nextStatus === 'Dispatched' ? `VTR-${Math.floor(10000000 + Math.random() * 90000000)}` : '')
    );
    setEstimatedDeliveryDate(order.estimatedDeliveryDate || '');
    setStatusNote('');
    setSendEmail(true);
    setModalError('');
  };

  const openEditDetailsModal = (order: Order) => {
    const draft = {
      id: order.id,
      orderNumber: order.orderNumber,
      fullName: order.customer.fullName || '',
      companyName: order.customer.companyName || '',
      phone: order.customer.phone || '',
      street: order.customer.street || '',
      city: order.customer.city || '',
      state: order.customer.state || '',
      pincode: order.customer.pinCode || '',
      gstin: order.customer.gstin || '',
      trackingCourier: order.trackingCourier || '',
      trackingNumber: order.trackingNumber || '',
      estimatedDeliveryDate: order.estimatedDeliveryDate || '',
      notes: order.notes || '',
    };
    setEditDetailsOrder(draft);
    setEditDetailsInitial(JSON.stringify(draft));
  };

  const handleSaveEditDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDetailsOrder || savingDetails) return;
    setSavingDetails(true);
    try {
      const updated = await api.updateAdminOrderDetails(editDetailsOrder.id, {
        fullName: editDetailsOrder.fullName.trim(),
        companyName: editDetailsOrder.companyName.trim(),
        phone: editDetailsOrder.phone.trim(),
        street: editDetailsOrder.street.trim(),
        city: editDetailsOrder.city.trim(),
        state: editDetailsOrder.state.trim(),
        pincode: editDetailsOrder.pincode.trim(),
        gstin: editDetailsOrder.gstin.trim().toUpperCase(),
        trackingCourier: editDetailsOrder.trackingCourier.trim(),
        trackingNumber: editDetailsOrder.trackingNumber.trim(),
        estimatedDeliveryDate: editDetailsOrder.estimatedDeliveryDate.trim(),
        notes: editDetailsOrder.notes.trim(),
      });
      onOrderUpdated(updated);
      setEditDetailsOrder(null);
      setEditDetailsInitial('');
      onShowBanner(`Order #${updated.orderNumber} details updated & recorded in audit history.`, 'success');
    } catch (err: any) {
      onShowBanner(err?.message || 'Could not save order details.', 'error');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleConfirmCancelOrder = async (_action: ConfirmRecordActionType, reason: string) => {
    if (!cancelTargetOrder) return;
    const updated = await api.cancelAdminOrder(cancelTargetOrder.id, reason);
    onOrderUpdated(updated);
    onShowBanner(`Order #${updated.orderNumber} cancelled with documented reason.`, 'success');
  };

  const handleConfirmDeleteOrder = async (action: ConfirmRecordActionType, reason: string) => {
    if (!deleteTargetOrder) return;
    // SUPER_ADMIN: always a permanent hard delete regardless of status or linked invoice.
    // Other staff: the server enforces the invoice-linked guard (throws a clear error).
    if (action !== 'delete' && !isSuperAdmin) {
      await api.cancelAdminOrder(deleteTargetOrder.id, reason || 'Order cancelled instead of deletion');
      onShowBanner('Order cancelled (non-super-admin cannot permanently delete invoice-linked orders).', 'success');
      return;
    }
    const result = await api.deleteAdminOrder(deleteTargetOrder.id, reason);
    onOrderDeleted?.(result.deletedId);
    setSelectedOrderIds((prev) => {
      if (!prev[deleteTargetOrder.id]) return prev;
      const next = { ...prev };
      delete next[deleteTargetOrder.id];
      return next;
    });
    const extraMsg =
      (result as any).removedInvoices || (result as any).removedPaymentTransactions
        ? ` (cleaned ${(result as any).removedInvoices || 0} invoice, ${(result as any).removedPaymentTransactions || 0} payment record${(result as any).removedPaymentTransactions === 1 ? '' : 's'}).`
        : '.';
    onShowBanner(`Order #${result.orderNumber} permanently deleted${extraMsg}`, 'success');
  };

  // ---- Bulk delete / duplicate cleanup helpers (SUPER_ADMIN only) ----
  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedOrderIds[o.id]),
    [orders, selectedOrderIds]
  );

  const toggleSelectOrder = (orderId: string) => {
    setSelectedOrderIds((prev) => {
      const next = { ...prev };
      if (next[orderId]) delete next[orderId];
      else next[orderId] = true;
      return next;
    });
  };

  const clearSelection = () => setSelectedOrderIds({});

  /** Finds groups of orders with the same customer email/phone AND same payable amount — likely duplicates/test orders. */
  const detectDuplicateOrders = (): Order[] => {
    const groups = new Map<string, Order[]>();
    for (const o of orders) {
      const key = `${(o.customer?.email || '').toLowerCase()}|${(o.customer?.phone || '').replace(/\D/g, '')}|${Math.round(Number(o.netPayable) || 0)}`;
      const arr = groups.get(key) || [];
      arr.push(o);
      groups.set(key, arr);
    }
    const dupeIds = new Set<string>();
    for (const arr of groups.values()) {
      if (arr.length < 2) continue;
      // Keep the oldest order in each duplicate group, flag the rest for deletion.
      const sorted = [...arr].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      sorted.slice(1).forEach((o) => dupeIds.add(o.id));
    }
    return orders.filter((o) => dupeIds.has(o.id));
  };

  const openBulkDeleteConfirm = (list: Order[], label: string) => {
    if (!isSuperAdmin || list.length === 0) return;
    setBulkConfirmIds(list);
    setBulkConfirmLabel(label);
    setBulkConfirmOpen(true);
  };

  const handleConfirmBulkDelete = async () => {
    if (!isSuperAdmin || bulkConfirmIds.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    try {
      const ids = bulkConfirmIds.map((o) => o.id);
      const res = await api.bulkDeleteAdminOrders(ids, 'Bulk delete / duplicate cleanup by Super Admin');
      clearSelection();
      setBulkConfirmOpen(false);
      setBulkConfirmIds([]);
      onOrderDeleted?.(ids[0] || '', ids);
      onShowBanner(
        `Permanently deleted ${res.deletedCount} order${res.deletedCount === 1 ? '' : 's'}${res.failed?.length ? ` (${res.failed.length} failed)` : ''}.`,
        res.deletedCount > 0 ? 'success' : 'error'
      );
    } catch (err: any) {
      onShowBanner(err?.message || 'Bulk delete failed.', 'error');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleSelectTargetStatus = (next: OrderStatus) => {
    setTargetStatus(next);
    setModalError('');
    if (next === 'Dispatched' && !trackingNumber.trim()) {
      setTrackingNumber(
        statusModalOrder?.trackingNumber || `VTR-${Math.floor(10000000 + Math.random() * 90000000)}`
      );
    }
  };

  const handleSubmitStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalOrder || isUpdating) return;

    if (targetStatus === 'Dispatched' && (!courier.trim() || !trackingNumber.trim())) {
      setModalError('Logistics partner and tracking / LR docket number are required for Dispatched status.');
      return;
    }

    setIsUpdating(true);
    setModalError('');
    try {
      const result = await api.updateOrderStatus(
        statusModalOrder.id,
        targetStatus,
        {
          courier: targetStatus === 'Dispatched' ? courier.trim() : undefined,
          trackingNumber: targetStatus === 'Dispatched' ? trackingNumber.trim() : undefined,
          estimatedDeliveryDate: estimatedDeliveryDate.trim() || undefined,
          note: statusNote.trim() || undefined,
          sendEmailNotification: sendEmail,
        },
        adminName
      );

      onOrderUpdated(result.order);

      const emailSummary = result.emailNotification
        ? result.emailNotification.deliveryStatus === 'Sent'
          ? ` Email sent to ${result.emailNotification.recipientEmail}.`
          : result.emailNotification.deliveryStatus === 'Logged (SMTP Not Configured)'
          ? ` Notification logged for ${result.emailNotification.recipientEmail} (configure SMTP env vars for live inbox delivery).`
          : ` Email notification failed: ${result.emailNotification.errorMessage || 'check SMTP settings'}.`
        : '';

      onShowBanner(`Order #${result.order.orderNumber} updated to ${targetStatus}.${emailSummary}`);
      setStatusModalOrder(null);
    } catch (err: any) {
      setModalError(err.message || 'Could not update order status.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleResendNotification = async (order: Order) => {
    if (isResendingEmail) return;
    setIsResendingEmail(true);
    try {
      const result = await api.resendOrderNotification(order.id);
      onOrderUpdated(result.order);
      onShowBanner(
        `Status notification for #${order.orderNumber} (${order.orderStatus}) processed for ${result.emailNotification.recipientEmail} — ${result.emailNotification.deliveryStatus}.`
      );
    } catch (err: any) {
      onShowBanner(err.message || 'Failed to resend email notification', 'error');
    } finally {
      setIsResendingEmail(false);
    }
  };

  const filterTabs: Array<{ key: OrderFilterKey; label: string; count: number }> = [
    { key: 'all', label: 'All Orders', count: counts.all },
    { key: 'pending', label: 'Pending / Payment', count: counts.pending },
    { key: 'Confirmed', label: 'Confirmed', count: counts.Confirmed },
    { key: 'Processing', label: 'Processing', count: counts.Processing },
    { key: 'Dispatched', label: 'Dispatched', count: counts.Dispatched },
    { key: 'Delivered', label: 'Delivered', count: counts.Delivered },
    { key: 'Cancelled', label: 'Cancelled', count: counts.Cancelled },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Sales Orders &amp; Fulfillment Pipeline
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time order progression, editable dispatch/shipping details, controlled cancellation, email logs, and modification audit history.
          </p>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0B2D5C] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Filter Bar */}
      <RecordFilterBar
        search={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(1);
        }}
        searchPlaceholder="Search by Order #, customer, company, email, phone, city, or tracking #..."
        dateFrom={dateFrom}
        onDateFromChange={(val) => {
          setDateFrom(val);
          setPage(1);
        }}
        dateTo={dateTo}
        onDateToChange={(val) => {
          setDateTo(val);
          setPage(1);
        }}
        sortBy={sortBy}
        sortDir={sortDir}
        sortOptions={[
          { value: 'createdAt', label: 'Sort: Order Date' },
          { value: 'amount', label: 'Sort: Order Value' },
          { value: 'orderNumber', label: 'Sort: Order #' },
        ]}
        onSortChange={(sb, sd) => {
          setSortBy(sb);
          setSortDir(sd);
          setPage(1);
        }}
        onClearFilters={() => {
          setSearchQuery('');
          setStatusFilter('all');
          setDateFrom('');
          setDateTo('');
          setSortBy('createdAt');
          setSortDir('desc');
          setPage(1);
        }}
      />

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2">
          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wide">
            Commercial Orders ({ordersPage.totalCount} of {orders.length})
          </h3>
          {isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedOrders.length > 0 && (
                <>
                  <span className="text-[11px] font-semibold text-slate-600">
                    {selectedOrders.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => openBulkDeleteConfirm(selectedOrders, 'Delete Selected Orders')}
                    className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete Selected ({selectedOrders.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-[11px] font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="orders-delete-duplicates-btn"
                onClick={() => {
                  const dupes = detectDuplicateOrders();
                  if (dupes.length === 0) {
                    onShowBanner('No duplicate orders detected (same customer + same payable amount).', 'success');
                    return;
                  }
                  openBulkDeleteConfirm(dupes, 'Delete Duplicate Orders');
                }}
                className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold cursor-pointer"
                title="Select repeated orders (same customer & amount) and delete the newer duplicates"
              >
                Delete Duplicates
              </button>
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                {isSuperAdmin && (
                  <th className="py-3 px-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all orders on this page"
                      checked={
                        ordersPage.items.length > 0 && ordersPage.items.every((o) => selectedOrderIds[o.id])
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedOrderIds((prev) => {
                            const next = { ...prev };
                            ordersPage.items.forEach((o) => { next[o.id] = true; });
                            return next;
                          });
                        } else {
                          setSelectedOrderIds((prev) => {
                            const next = { ...prev };
                            ordersPage.items.forEach((o) => { delete next[o.id]; });
                            return next;
                          });
                        }
                      }}
                      className="cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3 px-4">Order #</th>
                <th className="py-3 px-4">Customer &amp; Site</th>
                <th className="py-3 px-4 text-right">Payable</th>
                <th className="py-3 px-4 text-center">Payment</th>
                <th className="py-3 px-4">Fulfillment Status</th>
                <th className="py-3 px-4">Email Alerts</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordersPage.items.length === 0 ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 8 : 7} className="py-10 text-center text-slate-400 text-xs">
                    No commercial orders match the selected filter.
                  </td>
                </tr>
              ) : (
                ordersPage.items.map((ord) => {
                  const nextStatus = getNextRecommendedOrderStatus(ord.orderStatus);
                  const emailCount = ord.emailNotifications?.length || 0;
                  const latestEmail = ord.emailNotifications?.[0];
                  const isDeliveredLocked =
                    ord.orderStatus === 'Delivered' || ord.deliveryStatus === 'Delivered' || Boolean(ord.deliveredAt);
                  const canCancelOrder =
                    canManageOrders &&
                    !isDeliveredLocked &&
                    ord.orderStatus !== 'Cancelled' &&
                    ord.orderStatus !== 'Refunded';

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      {isSuperAdmin && (
                        <td className="py-3.5 px-3 align-top">
                          <input
                            type="checkbox"
                            aria-label={`Select order ${ord.orderNumber}`}
                            data-testid={`order-select-${ord.id}`}
                            checked={Boolean(selectedOrderIds[ord.id])}
                            onChange={() => toggleSelectOrder(ord.id)}
                            className="cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-bold text-slate-900">{ord.orderNumber}</div>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                          {new Date(ord.createdAt).toLocaleDateString('en-IN')} • {ord.items.length} item(s)
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-900">{ord.customer.fullName}</div>
                        <div className="text-[11px] text-slate-600">{ord.customer.email}</div>
                        <div className="text-[10px] text-slate-500">
                          {ord.customer.city}, {ord.customer.state}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono">
                        <div className="font-bold text-slate-900 tabular-nums">
                          ₹{ord.netPayable.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          GST ₹{ord.totalGst.toLocaleString('en-IN')}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-center">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            ord.paymentStatus === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ord.paymentStatus === 'Submitted'
                              ? 'bg-amber-100 text-amber-800'
                              : ord.paymentStatus === 'Rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {ord.paymentStatus}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-md ${getOrderStatusBadgeClass(
                            ord.orderStatus
                          )}`}
                        >
                          {ord.orderStatus}
                        </span>
                        {ord.customerDeletedAt && (
                          <div className="mt-1">
                            <span
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700"
                              title={`Deleted by customer ${ord.customerDeletedBy || ''} on ${formatDateTime(ord.customerDeletedAt)}. Record, invoice and payments are preserved.`}
                            >
                              Deleted by customer
                            </span>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {formatDateTime(ord.customerDeletedAt)}
                            </div>
                          </div>
                        )}
                        {ord.trackingNumber && (
                          <div className="text-[10px] text-slate-600 mt-1 font-mono">
                            {ord.trackingCourier ? `${ord.trackingCourier}: ` : ''}
                            {ord.trackingNumber}
                          </div>
                        )}
                        {ord.updatedAt && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Updated {formatDateTime(ord.updatedAt)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {emailCount > 0 && latestEmail ? (
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md ${getEmailBadgeClass(
                                latestEmail.deliveryStatus
                              )}`}
                            >
                              <Mail className="w-3 h-3" />
                              <span>
                                {emailCount} {emailCount === 1 ? 'Alert' : 'Alerts'}
                              </span>
                            </span>
                            <div className="text-[10px] text-slate-500 truncate max-w-[160px]" title={latestEmail.deliveryStatus}>
                              {latestEmail.deliveryStatus}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">No email sent yet</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          {isDeliveredLocked && (
                            <span
                              className="px-2 py-1 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1"
                              title="Delivered orders are locked historical records. Complaints are handled separately."
                              data-testid={`order-delivered-lock-${ord.id}`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Delivered • Locked</span>
                            </span>
                          )}
                          {canManageOrders && !isDeliveredLocked && nextStatus && (
                            <button
                              type="button"
                              onClick={() => openStatusModal(ord, nextStatus)}
                              className={`px-2 py-1 rounded-md text-[11px] font-bold text-white transition-colors cursor-pointer ${
                                nextStatus === 'Confirmed'
                                  ? 'bg-sky-600 hover:bg-sky-700'
                                  : nextStatus === 'Dispatched'
                                  ? 'bg-[#0B2D5C] hover:bg-[#082246]'
                                  : nextStatus === 'Delivered'
                                  ? 'bg-[#07834B] hover:bg-emerald-800'
                                  : 'bg-indigo-600 hover:bg-indigo-700'
                              }`}
                            >
                              {nextStatus === 'Confirmed'
                                ? 'Confirm'
                                : nextStatus === 'Processing'
                                ? 'Start Processing'
                                : nextStatus === 'Dispatched'
                                ? 'Dispatch'
                                : 'Mark Delivered'}
                            </button>
                          )}

                          {canManageOrders && (
                            <>
                              {!isDeliveredLocked && (
                              <button
                                type="button"
                                onClick={() => openEditDetailsModal(ord)}
                                className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[#0B2D5C] hover:bg-[#082246] text-white inline-flex items-center gap-1 cursor-pointer"
                                title="Edit shipping address, phone, courier, or notes"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              )}
                              {!isDeliveredLocked && (
                              <button
                                type="button"
                                onClick={() => openStatusModal(ord)}
                                className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                Status
                              </button>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setDetailOrderId(ord.id);
                              setExpandedEmailId(null);
                            }}
                            className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                            title="View status timeline and email notifications"
                          >
                            <ClipboardList className="w-3 h-3" />
                            <span>Timeline</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setHistoryOrder(ord)}
                            className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                            title="View field modification history"
                          >
                            <History className="w-3 h-3" />
                            <span>History</span>
                          </button>

                          {canCancelOrder && (
                            <button
                              type="button"
                              onClick={() => setCancelTargetOrder(ord)}
                              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center gap-1 cursor-pointer"
                              title="Controlled Cancel Order"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Cancel</span>
                            </button>
                          )}

                          {canManageOrders && (
                            <button
                              type="button"
                              onClick={() => setDeleteTargetOrder(ord)}
                              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-red-600 hover:bg-red-700 text-white inline-flex items-center gap-1 cursor-pointer"
                              title="Delete Order"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}

                          {ord.invoiceNumber && canManageInvoices && (
                            <button
                              type="button"
                              onClick={() => {
                                const inv = invoices.find((i) => i.invoiceNumber === ord.invoiceNumber);
                                if (inv) onOpenInvoice(inv);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Invoice</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <RecordPaginationBar
          page={ordersPage.page}
          totalPages={ordersPage.totalPages}
          totalCount={ordersPage.totalCount}
          startIndex={ordersPage.startIndex}
          endIndex={ordersPage.endIndex}
          onPageChange={setPage}
          itemLabel="orders"
        />
      </div>

      {/* Edit Permitted Order Details Modal */}
      {editDetailsOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditDetails}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Edit Order Details — {editDetailsOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Update permitted customer contact, delivery site address, logistics tracking, or internal notes. Line totals remain locked for billing integrity.
                </p>
              </div>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditDetailsOrder(null))}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Contact Name *</label>
                <input
                  type="text"
                  required
                  value={editDetailsOrder.fullName}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  value={editDetailsOrder.companyName}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, companyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mobile *</label>
                <input
                  type="text"
                  required
                  value={editDetailsOrder.phone}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                <input
                  type="text"
                  value={editDetailsOrder.gstin}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, gstin: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Delivery Street / Site Address</label>
                <input
                  type="text"
                  value={editDetailsOrder.street}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, street: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">City</label>
                <input
                  type="text"
                  value={editDetailsOrder.city}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, city: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State &amp; Pincode</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={editDetailsOrder.state}
                    onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, state: e.target.value })}
                    placeholder="State"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={editDetailsOrder.pincode}
                    onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, pincode: e.target.value })}
                    placeholder="PIN"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Logistics Partner</label>
                <input
                  type="text"
                  value={editDetailsOrder.trackingCourier}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, trackingCourier: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tracking / LR #</label>
                <input
                  type="text"
                  value={editDetailsOrder.trackingNumber}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, trackingNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Estimated Delivery Date</label>
                <input
                  type="date"
                  value={editDetailsOrder.estimatedDeliveryDate}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, estimatedDeliveryDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Operational Notes</label>
                <textarea
                  rows={2}
                  value={editDetailsOrder.notes}
                  onChange={(e) => setEditDetailsOrder({ ...editDetailsOrder, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditDetailsOrder(null))}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDetails}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingDetails ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savingDetails ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Update Status & Email Notification Modal */}
      {statusModalOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-status-modal-title"
        >
          <form
            onSubmit={handleSubmitStatusUpdate}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 id="order-status-modal-title" className="text-sm font-black text-slate-900">
                  Update Order Status — {statusModalOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Customer: {statusModalOrder.customer.fullName} ({statusModalOrder.customer.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatusModalOrder(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-2">Select New Fulfillment Status *</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ADMIN_MANAGEABLE_ORDER_STATUSES.map((st) => {
                  const selected = targetStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleSelectTargetStatus(st)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold border text-left transition-colors cursor-pointer flex items-center justify-between ${
                        selected
                          ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{st}</span>
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {targetStatus === 'Dispatched' && (
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                <div className="text-[11px] font-bold text-blue-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4" />
                  <span>Dispatch &amp; Logistics Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ord-courier" className="block font-semibold text-slate-700 mb-1">
                      Logistics / Courier Partner *
                    </label>
                    <input
                      id="ord-courier"
                      type="text"
                      required
                      value={courier}
                      onChange={(e) => setCourier(e.target.value)}
                      placeholder="e.g. V-Trans Logistics"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="ord-tracking" className="block font-semibold text-slate-700 mb-1">
                      Tracking / LR Docket # *
                    </label>
                    <input
                      id="ord-tracking"
                      type="text"
                      required
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. VTR-98451234"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="ord-eta" className="block font-semibold text-slate-700 mb-1">
                    Estimated Delivery Date (Optional)
                  </label>
                  <input
                    id="ord-eta"
                    type="date"
                    value={estimatedDeliveryDate}
                    onChange={(e) => setEstimatedDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="ord-note" className="block font-semibold text-slate-700 mb-1">
                Status Update Note (Included in timeline &amp; email)
              </label>
              <textarea
                id="ord-note"
                rows={2}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Optional note for operations log and customer notification..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-700" />
                  <span>Send automated status email notification</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Delivers a formatted KitchKraft status update to{' '}
                  <span className="font-mono text-slate-700">{statusModalOrder.customer.email || 'customer email'}</span>{' '}
                  and logs the delivery result in this order&apos;s audit record.
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStatusModalOrder(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUpdating}
                className="px-4 py-2 bg-[#0B2D5C] hover:bg-[#082246] disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isUpdating ? 'Saving & Notifying...' : `Update to ${targetStatus}`}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Status Timeline & Email Notifications Modal */}
      {detailOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-timeline-modal-title"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 text-xs">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-start bg-slate-50 rounded-t-2xl">
              <div>
                <h3 id="order-timeline-modal-title" className="text-base font-black text-slate-900">
                  Order {detailOrder.orderNumber} — Timeline &amp; Email Log
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {detailOrder.customer.fullName} • {detailOrder.customer.email} • ₹
                  {detailOrder.netPayable.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canManageOrders && (
                  <button
                    type="button"
                    data-testid="order-detail-delete-btn"
                    onClick={() => {
                      setDetailOrderId(null);
                      setDeleteTargetOrder(detailOrder);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Permanently delete this order"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Order</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailOrderId(null)}
                  aria-label="Close timeline"
                  className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-3">
                  Fulfillment Progression
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {FULFILLMENT_PIPELINE_STEPS.map((step, idx) => {
                    const currentIdx = getFulfillmentStepIndex(detailOrder.orderStatus);
                    const reached = currentIdx >= idx;
                    const isCurrent = detailOrder.orderStatus === step;
                    return (
                      <div
                        key={step}
                        className={`p-2.5 rounded-xl border text-center ${
                          isCurrent
                            ? 'bg-blue-50 border-blue-400 text-blue-900'
                            : reached
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <div className="flex justify-center mb-1">
                          {step === 'Dispatched' ? (
                            <Truck className="w-4 h-4" />
                          ) : step === 'Delivered' ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Package className="w-4 h-4" />
                          )}
                        </div>
                        <div className="font-bold text-[11px]">{step}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Status History ({detailOrder.statusHistory?.length || 0})
                  </h4>
                  {canManageOrders && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailOrderId(null);
                        openStatusModal(detailOrder);
                      }}
                      className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      Change Status
                    </button>
                  )}
                </div>

                <div className="space-y-2.5 border-l-2 border-slate-200 pl-4 ml-1.5">
                  {[...(detailOrder.statusHistory || [])].reverse().map((entry) => (
                    <div key={entry.id} className="relative bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600 absolute -left-[22px] top-4 ring-4 ring-white" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${getOrderStatusBadgeClass(
                            entry.status
                          )}`}
                        >
                          {entry.status}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(entry.updatedAt)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-700 mt-1.5">
                        Updated by <strong>{entry.updatedBy}</strong>
                        {entry.previousStatus ? ` (from ${entry.previousStatus})` : ''}
                      </div>
                      {entry.note && <p className="text-[11px] text-slate-600 mt-1">{entry.note}</p>}
                      {(entry.trackingCourier || entry.trackingNumber) && (
                        <div className="text-[11px] font-mono text-blue-800 mt-1">
                          {entry.trackingCourier} • {entry.trackingNumber}
                          {entry.estimatedDeliveryDate ? ` • ETA: ${entry.estimatedDeliveryDate}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Email Notifications ({detailOrder.emailNotifications?.length || 0})
                  </h4>
                  {canManageOrders && (
                    <button
                      type="button"
                      disabled={isResendingEmail}
                      onClick={() => handleResendNotification(detailOrder)}
                      className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isResendingEmail ? 'animate-spin' : ''}`} />
                      <span>{isResendingEmail ? 'Sending...' : 'Resend Status Email'}</span>
                    </button>
                  )}
                </div>

                {!detailOrder.emailNotifications || detailOrder.emailNotifications.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 text-center">
                    No email notifications have been sent for this order yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {detailOrder.emailNotifications.map((notif) => {
                      const isExpanded = expandedEmailId === notif.id;
                      return (
                        <div
                          key={notif.id}
                          className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-bold text-slate-900">{notif.subject}</div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${getEmailBadgeClass(
                                notif.deliveryStatus
                              )}`}
                            >
                              {notif.deliveryStatus}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              To: <strong className="text-slate-700">{notif.recipientEmail}</strong> • By{' '}
                              {notif.triggeredBy}
                            </span>
                            <span className="font-mono">{formatDateTime(notif.sentAt)}</span>
                          </div>
                          {notif.errorMessage && (
                            <div className="text-[11px] text-rose-700 font-semibold">{notif.errorMessage}</div>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedEmailId(isExpanded ? null : notif.id)}
                            className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            {isExpanded ? 'Hide Email Content' : 'View Email Content'}
                          </button>
                          {isExpanded && (
                            <pre className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                              {notif.bodyText}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Controlled Cancel Order Confirm Modal */}
      <RecordActionConfirmModal
        isOpen={Boolean(cancelTargetOrder)}
        onClose={() => setCancelTargetOrder(null)}
        entityType="order"
        entityId={cancelTargetOrder?.id || ''}
        recordLabel={cancelTargetOrder?.orderNumber || ''}
        preferredMode="cancel"
        onConfirm={handleConfirmCancelOrder}
      />

      {/* Permanent Delete Order Confirm Modal */}
      <RecordActionConfirmModal
        isOpen={Boolean(deleteTargetOrder)}
        onClose={() => setDeleteTargetOrder(null)}
        entityType="order"
        entityId={deleteTargetOrder?.id || ''}
        recordLabel={
          deleteTargetOrder
            ? `${deleteTargetOrder.orderNumber} — ${deleteTargetOrder.customer?.fullName || deleteTargetOrder.customer?.email || ''}`
            : ''
        }
        preferredMode={isSuperAdmin ? 'delete' : 'auto'}
        onConfirm={handleConfirmDeleteOrder}
      />

      {/* Bulk permanent delete confirmation (SUPER_ADMIN) */}
      {bulkConfirmOpen && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-order-delete-title"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="px-5 py-4 bg-red-50 border-b border-red-200 flex items-start justify-between gap-3">
              <div>
                <h3 id="bulk-order-delete-title" className="text-sm font-bold text-red-900">
                  {bulkConfirmLabel} — Permanent Deletion
                </h3>
                <p className="text-[11px] text-red-800 mt-0.5">
                  This permanently deletes the orders AND their linked invoices, payment records,
                  challans and ledger entries from the database. This cannot be undone.
                </p>
              </div>
              <button type="button" onClick={() => setBulkConfirmOpen(false)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer" aria-label="Cancel">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[50vh] overflow-y-auto">
              <p className="font-bold text-slate-700">{bulkConfirmIds.length} order(s) will be deleted:</p>
              <ul className="space-y-1.5 text-[11px]">
                {bulkConfirmIds.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                    <span className="font-mono font-bold text-slate-900">{o.orderNumber}</span>
                    <span className="text-slate-600 truncate">{o.customer?.fullName || o.customer?.email || '—'}</span>
                    <span className="font-mono text-slate-700">₹{Number(o.netPayable || 0).toLocaleString('en-IN')}</span>
                    <span className="text-[10px] font-semibold uppercase text-slate-500">{o.orderStatus}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setBulkConfirmOpen(false)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="bulk-delete-confirm-btn"
                disabled={bulkDeleting}
                onClick={() => void handleConfirmBulkDelete()}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {bulkDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>{bulkDeleting ? 'Deleting...' : `Delete ${bulkConfirmIds.length} Permanently`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Record Field Diff Audit History Drawer */}
      <RecordHistoryDrawer
        isOpen={Boolean(historyOrder)}
        onClose={() => setHistoryOrder(null)}
        entityType="order"
        entityId={historyOrder?.id || ''}
        recordLabel={historyOrder?.orderNumber || ''}
      />

      <UnsavedChangesDialog
        isOpen={unsavedGuard.promptOpen}
        saving={unsavedGuard.savingBeforeLeave}
        onDiscard={unsavedGuard.confirmDiscard}
        onContinueEditing={unsavedGuard.cancelLeave}
      />
    </div>
  );
};
