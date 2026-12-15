import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Eye,
  Edit,
  Archive,
  RotateCcw,
  History,
  X,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Heart,
  RefreshCw,
  MapPin,
} from 'lucide-react';
import { api } from '../../utils/api';
import type { CustomerAccount } from '../../types';
import { filterSortPaginateRecords } from '../../utils/recordManagement';
import { RecordFilterBar, RecordPaginationBar } from './records/RecordFilterBar';
import { RecordHistoryDrawer } from './records/RecordHistoryDrawer';
import {
  RecordActionConfirmModal,
  type ConfirmRecordActionType,
} from './records/RecordActionConfirmModal';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

type AdminCustomerRow = Omit<CustomerAccount, 'passwordHash'> & {
  ordersCount: number;
  invoicesCount: number;
  quotationsCount: number;
  totalOrderValue: number;
};

interface CustomerMasterAdminProps {
  canOpenWishlistAnalytics?: boolean;
  onOpenWishlistAnalytics?: () => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

export const CustomerMasterAdmin: React.FC<CustomerMasterAdminProps> = ({
  canOpenWishlistAnalytics,
  onOpenWishlistAnalytics,
  onNotify,
}) => {
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [filter, setFilter] = useState({
    search: '',
    archivedMode: 'active' as 'active' | 'archived' | 'all',
    sortBy: 'name',
    sortDir: 'asc' as 'asc' | 'desc',
    page: 1,
  });

  const [viewCustomer, setViewCustomer] = useState<AdminCustomerRow | null>(null);
  const [editCustomer, setEditCustomer] = useState<{
    id: string;
    name: string;
    email: string;
    phone: string;
    companyName: string;
    gstin: string;
    notes: string;
  } | null>(null);
  const [editInitial, setEditInitial] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<AdminCustomerRow | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AdminCustomerRow | null>(null);

  const isEditDirty = Boolean(editCustomer && JSON.stringify(editCustomer) !== editInitial);
  const unsavedGuard = useUnsavedChanges(isEditDirty);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const data = await api.getAdminCustomers();
      setCustomers(data);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not load customer directory.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const kpis = useMemo(() => {
    const active = customers.filter((c) => !c.archived).length;
    const archived = customers.filter((c) => Boolean(c.archived)).length;
    const totalOrderValue = customers.reduce((s, c) => s + Number(c.totalOrderValue || 0), 0);
    return { total: customers.length, active, archived, totalOrderValue };
  }, [customers]);

  const pageData = useMemo(
    () =>
      filterSortPaginateRecords(customers, {
        search: filter.search,
        searchExtractor: (c) => [
          c.name,
          c.companyName || '',
          c.email,
          c.phone || '',
          c.gstin || '',
          c.id,
        ],
        archivedExtractor: (c) => Boolean(c.archived),
        archivedMode: filter.archivedMode,
        sortBy: filter.sortBy,
        sortDir: filter.sortDir,
        sortExtractors: {
          name: (c) => c.name || '',
          company: (c) => c.companyName || c.name || '',
          orders: (c) => Number(c.ordersCount || 0),
          value: (c) => Number(c.totalOrderValue || 0),
        },
        page: filter.page,
        pageSize: 12,
      }),
    [customers, filter]
  );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCustomer || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await api.updateAdminCustomer(editCustomer.id, {
        name: editCustomer.name.trim(),
        email: editCustomer.email.trim(),
        phone: editCustomer.phone.trim(),
        companyName: editCustomer.companyName.trim(),
        gstin: editCustomer.gstin.trim().toUpperCase(),
        notes: editCustomer.notes.trim(),
      });
      const label = editCustomer.name;
      setEditCustomer(null);
      setEditInitial('');
      const msg = `Saved Successfully — Customer profile "${label}" updated.`;
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
      await loadCustomers();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update customer profile.' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmArchive = async (_action: ConfirmRecordActionType, reason: string) => {
    if (!confirmTarget) return;
    await api.archiveAdminCustomer(confirmTarget.id, reason);
    const msg = `Customer "${confirmTarget.name}" archived. Linked orders and invoices remain intact.`;
    setFeedback({ type: 'success', text: msg });
    onNotify?.(msg, 'success');
    await loadCustomers();
  };

  const handleRestore = async (cust: AdminCustomerRow) => {
    setFeedback(null);
    try {
      await api.restoreAdminCustomer(cust.id);
      const msg = `Customer "${cust.name}" restored to Active directory.`;
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
      await loadCustomers();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not restore customer.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-slate-900 flex items-center gap-2 tracking-tight">
              <Users className="w-5 h-5 text-[#0B2D5C]" />
              Customer Master Directory
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              View, edit, archive, restore, and inspect audit history and linked commercial records for every registered B2B &amp; retail customer.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canOpenWishlistAnalytics && onOpenWishlistAnalytics && (
              <button
                type="button"
                onClick={onOpenWishlistAnalytics}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 text-rose-600" />
                Wishlist &amp; Compare Analytics
              </button>
            )}
            <button
              type="button"
              onClick={loadCustomers}
              className="px-3.5 py-2 bg-[#0B2D5C] hover:bg-[#082246] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Directory
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Customers</div>
            <div className="text-xl font-black text-slate-950 font-mono tabular-nums mt-0.5">{kpis.total}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Active Accounts</div>
            <div className="text-xl font-black text-[#07834B] font-mono tabular-nums mt-0.5">{kpis.active}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Archived Accounts</div>
            <div className="text-xl font-black text-amber-700 font-mono tabular-nums mt-0.5">{kpis.archived}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Cumulative Order Value</div>
            <div className="text-xl font-black text-[#0B2D5C] font-mono tabular-nums mt-0.5">
              ₹{kpis.totalOrderValue.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <RecordFilterBar
        search={filter.search}
        onSearchChange={(val) => setFilter((p) => ({ ...p, search: val, page: 1 }))}
        searchPlaceholder="Search customers by name, company, email, mobile, GSTIN..."
        archivedMode={filter.archivedMode}
        onArchivedModeChange={(mode) => setFilter((p) => ({ ...p, archivedMode: mode, page: 1 }))}
        activeCount={pageData.activeCount}
        archivedCount={pageData.archivedCount}
        sortBy={filter.sortBy}
        sortDir={filter.sortDir}
        sortOptions={[
          { value: 'name', label: 'Sort: Customer Name' },
          { value: 'company', label: 'Sort: Company' },
          { value: 'orders', label: 'Sort: Orders Count' },
          { value: 'value', label: 'Sort: Order Value' },
        ]}
        onSortChange={(sortBy, sortDir) => setFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
        onClearFilters={() =>
          setFilter({ search: '', archivedMode: 'active', sortBy: 'name', sortDir: 'asc', page: 1 })
        }
      />

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-3 px-4">Customer &amp; Company</th>
                <th className="py-3 px-4">Contact &amp; GSTIN</th>
                <th className="py-3 px-4 text-center">Linked Documents</th>
                <th className="py-3 px-4 text-right">Total Order Value</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-[#0B2D5C]" />
                    Loading customer directory...
                  </td>
                </tr>
              ) : pageData.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No customers match the current search or filter.
                  </td>
                </tr>
              ) : (
                pageData.items.map((cust) => (
                  <tr key={cust.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{cust.name}</div>
                      <div className="text-[11px] text-slate-500">{cust.companyName || 'Individual / Retail'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700">{cust.email}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {cust.phone || '—'} {cust.gstin ? `• GSTIN: ${cust.gstin}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-700 tabular-nums">
                      <span>{cust.ordersCount} Orders</span> &bull; <span>{cust.invoicesCount} Inv</span> &bull;{' '}
                      <span>{cust.quotationsCount} Quotes</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      ₹{Number(cust.totalOrderValue || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          cust.archived
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {cust.archived ? 'Archived' : 'Active'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => setViewCustomer(cust)}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const draft = {
                            id: cust.id,
                            name: cust.name || '',
                            email: cust.email || '',
                            phone: cust.phone || '',
                            companyName: cust.companyName || '',
                            gstin: cust.gstin || '',
                            notes: cust.notes || '',
                          };
                          setEditCustomer(draft);
                          setEditInitial(JSON.stringify(draft));
                        }}
                        className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit className="w-3 h-3" />
                        Edit
                      </button>
                      {cust.archived ? (
                        <button
                          type="button"
                          onClick={() => handleRestore(cust)}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(cust)}
                          className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          Archive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setHistoryTarget(cust)}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        History
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <RecordPaginationBar
          page={pageData.page}
          totalPages={pageData.totalPages}
          totalCount={pageData.totalCount}
          startIndex={pageData.startIndex}
          endIndex={pageData.endIndex}
          onPageChange={(page) => setFilter((p) => ({ ...p, page }))}
          itemLabel="customers"
        />
      </div>

      {/* View Customer Modal */}
      {viewCustomer && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewCustomer(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0B2D5C] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Customer Profile — {viewCustomer.name}</h3>
              <button type="button" onClick={() => setViewCustomer(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-slate-500 block">Full Name</span><strong>{viewCustomer.name}</strong></div>
                <div><span className="text-slate-500 block">Company</span><strong>{viewCustomer.companyName || '—'}</strong></div>
                <div><span className="text-slate-500 block">Email</span><strong>{viewCustomer.email}</strong></div>
                <div><span className="text-slate-500 block">Mobile</span><strong className="font-mono">{viewCustomer.phone || '—'}</strong></div>
                <div><span className="text-slate-500 block">GSTIN</span><strong className="font-mono">{viewCustomer.gstin || '—'}</strong></div>
                <div><span className="text-slate-500 block">Status</span><strong>{viewCustomer.archived ? 'Archived' : 'Active'}</strong></div>
              </div>
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Orders</div>
                  <div className="font-mono font-black text-slate-900 text-sm">{viewCustomer.ordersCount}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">GST Invoices</div>
                  <div className="font-mono font-black text-slate-900 text-sm">{viewCustomer.invoicesCount}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Quotations</div>
                  <div className="font-mono font-black text-slate-900 text-sm">{viewCustomer.quotationsCount}</div>
                </div>
              </div>
              {viewCustomer.addresses && viewCustomer.addresses.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-700 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0B2D5C]" />
                    Saved Addresses ({viewCustomer.addresses.length})
                  </div>
                  {viewCustomer.addresses.map((addr) => (
                    <div key={addr.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="font-bold text-slate-900">{addr.label} — {addr.fullName}</div>
                      <div className="text-slate-600">
                        {addr.street}, {addr.city}, {addr.state} - {addr.pinCode}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {viewCustomer.notes && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-700 mb-1">Admin Notes</div>
                  <p className="text-slate-600">{viewCustomer.notes}</p>
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setViewCustomer(null)}
                className="px-4 py-2 bg-[#0B2D5C] text-white font-bold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editCustomer && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Customer Profile — {editCustomer.name}</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditCustomer(null))}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editCustomer.name}
                  onChange={(e) => setEditCustomer({ ...editCustomer, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company / Organization</label>
                <input
                  type="text"
                  value={editCustomer.companyName}
                  onChange={(e) => setEditCustomer({ ...editCustomer, companyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={editCustomer.email}
                  onChange={(e) => setEditCustomer({ ...editCustomer, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="text"
                  value={editCustomer.phone}
                  onChange={(e) => setEditCustomer({ ...editCustomer, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                <input
                  type="text"
                  value={editCustomer.gstin}
                  onChange={(e) => setEditCustomer({ ...editCustomer, gstin: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Internal Account Notes</label>
                <textarea
                  rows={2}
                  value={editCustomer.notes}
                  onChange={(e) => setEditCustomer({ ...editCustomer, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditCustomer(null))}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      <RecordActionConfirmModal
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        entityType="customer"
        entityId={confirmTarget?.id || ''}
        recordLabel={confirmTarget?.name || ''}
        preferredMode="archive"
        onConfirm={handleConfirmArchive}
      />

      {/* Audit History Drawer */}
      <RecordHistoryDrawer
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        entityType="customer"
        entityId={historyTarget?.id || ''}
        recordLabel={historyTarget?.name || ''}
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
