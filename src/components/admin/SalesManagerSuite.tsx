import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Phone,
  Mail,
  CalendarClock,
  FileSpreadsheet,
  MessageSquarePlus,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Edit,
  Archive,
  RotateCcw,
  History,
  Save,
} from 'lucide-react';
import { CRMLead, Order, Quotation } from '../../types';
import { api } from '../../utils/api';
import { filterSortPaginateRecords } from '../../utils/recordManagement';
import { RecordFilterBar, RecordPaginationBar } from './records/RecordFilterBar';
import { RecordHistoryDrawer } from './records/RecordHistoryDrawer';
import {
  RecordActionConfirmModal,
  type ConfirmRecordActionType,
} from './records/RecordActionConfirmModal';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface SalesManagerSuiteProps {
  leads: CRMLead[];
  quotations: Quotation[];
  orders: Order[];
  actorName: string;
  onRefresh: () => Promise<void>;
  onCreateQuotationForLead: (lead: CRMLead) => void;
}

const STAGES: CRMLead['stage'][] = [
  'New',
  'Contacted',
  'Qualified',
  'Quotation Sent',
  'Negotiation',
  'Won',
  'Lost',
];

const BLANK_NEW_LEAD = () => ({
  title: '',
  contactPerson: '',
  companyName: '',
  email: '',
  phone: '',
  city: '',
  companyAddress: '',
  source: 'Website Inquiry' as CRMLead['source'],
  estimatedBudget: 0,
  requirements: '',
  followUpDate: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0],
});

export const SalesManagerSuite: React.FC<SalesManagerSuiteProps> = ({
  leads,
  quotations: _quotations,
  orders,
  actorName,
  onRefresh,
  onCreateQuotationForLead,
}) => {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [archivedMode, setArchivedMode] = useState<'active' | 'archived' | 'all'>('active');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [selectedLead, setSelectedLead] = useState<CRMLead | null>(null);
  const [showAddLead, setShowAddLead] = useState(false);

  // Add Lead form
  const [newLead, setNewLead] = useState(BLANK_NEW_LEAD);
  const [addLeadInitial, setAddLeadInitial] = useState('');

  // Edit Lead Modal
  const [editingLead, setEditingLead] = useState<CRMLead | null>(null);
  const [editLeadInitial, setEditLeadInitial] = useState('');

  // Confirm Archive/Delete & History Drawer
  const [confirmLead, setConfirmLead] = useState<CRMLead | null>(null);
  const [historyLead, setHistoryLead] = useState<CRMLead | null>(null);

  // Communication Note form
  const [noteText, setNoteText] = useState('');
  const [noteChannel, setNoteChannel] = useState<'Call' | 'Email' | 'WhatsApp' | 'Meeting' | 'Internal Note'>('Call');
  const [followUpDate, setFollowUpDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isModalDirty = useMemo(() => {
    if (showAddLead && JSON.stringify(newLead) !== addLeadInitial) return true;
    if (editingLead && JSON.stringify(editingLead) !== editLeadInitial) return true;
    return false;
  }, [showAddLead, newLead, addLeadInitial, editingLead, editLeadInitial]);

  const unsavedGuard = useUnsavedChanges(isModalDirty);

  const leadsPage = useMemo(
    () =>
      filterSortPaginateRecords(leads, {
        search,
        searchExtractor: (l) => [
          l.title,
          l.contactPerson,
          l.companyName || '',
          l.phone,
          l.email,
          l.city,
          l.source,
        ],
        status: stageFilter,
        statusExtractor: (l) => l.stage,
        archivedExtractor: (l) => Boolean(l.archived),
        archivedMode,
        dateFrom,
        dateTo,
        dateExtractor: (l) => l.createdAt || l.followUpDate,
        sortBy,
        sortDir,
        sortExtractors: {
          createdAt: (l) => l.createdAt || '',
          budget: (l) => Number(l.estimatedBudget || 0),
          followUpDate: (l) => l.followUpDate || '',
          contactPerson: (l) => l.contactPerson || '',
        },
        page,
        pageSize: 12,
      }),
    [leads, search, stageFilter, archivedMode, dateFrom, dateTo, sortBy, sortDir, page]
  );

  const pipelineStats = useMemo(() => {
    const activeLeads = leads.filter((l) => !l.archived);
    const totalBudget = activeLeads.reduce((s, l) => s + (Number(l.estimatedBudget) || 0), 0);
    const wonLeads = activeLeads.filter((l) => l.stage === 'Won').length;
    const pendingFollowUps = activeLeads.filter(
      (l) => l.followUpDate && l.stage !== 'Won' && l.stage !== 'Lost'
    ).length;
    const conversionRate = activeLeads.length > 0 ? Math.round((wonLeads / activeLeads.length) * 100) : 0;
    return { activeCount: activeLeads.length, totalBudget, wonLeads, pendingFollowUps, conversionRate };
  }, [leads]);

  const openAddModal = () => {
    const fresh = BLANK_NEW_LEAD();
    setNewLead(fresh);
    setAddLeadInitial(JSON.stringify(fresh));
    setShowAddLead(true);
  };

  const openEditModal = (lead: CRMLead) => {
    const copy = { ...lead };
    setEditingLead(copy);
    setEditLeadInitial(JSON.stringify(copy));
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await api.saveCRMLead(
        {
          ...newLead,
          stage: 'New',
          assignedTo: actorName,
          notes: [
            {
              id: `note-${Date.now()}`,
              date: new Date().toISOString().split('T')[0],
              text: `Lead created by ${actorName}.`,
              author: actorName,
              channel: 'Internal Note',
            },
          ],
        },
        actorName
      );
      setShowAddLead(false);
      setNewLead(BLANK_NEW_LEAD());
      setAddLeadInitial('');
      setFeedback({ type: 'success', text: 'Saved Successfully — New customer lead added to pipeline.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save customer lead.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.saveCRMLead(editingLead, actorName);
      if (selectedLead?.id === updated.id) {
        setSelectedLead(updated);
      }
      setEditingLead(null);
      setEditLeadInitial('');
      setFeedback({
        type: 'success',
        text: `Saved Successfully — Lead "${updated.title}" updated and audit logged.`,
      });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update lead.' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateLeadStage = async (lead: CRMLead, stage: CRMLead['stage']) => {
    setFeedback(null);
    try {
      const updated = await api.saveCRMLead({ ...lead, stage }, actorName);
      if (selectedLead?.id === lead.id) {
        setSelectedLead(updated);
      }
      setFeedback({ type: 'success', text: `Saved Successfully — Lead stage updated to "${stage}".` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update lead stage.' });
    }
  };

  const handleConfirmLeadAction = async (action: ConfirmRecordActionType, reason: string) => {
    if (!confirmLead) return;
    setFeedback(null);
    if (action === 'delete') {
      await api.deleteCRMLead(confirmLead.id, reason);
      if (selectedLead?.id === confirmLead.id) setSelectedLead(null);
      setFeedback({ type: 'success', text: `Lead "${confirmLead.title}" permanently deleted.` });
    } else {
      const archived = await api.archiveCRMLead(confirmLead.id, reason);
      if (selectedLead?.id === confirmLead.id) setSelectedLead(archived);
      setFeedback({ type: 'success', text: `Lead "${confirmLead.title}" archived. Restore anytime from Archived view.` });
    }
    await onRefresh();
  };

  const handleRestoreLead = async (lead: CRMLead) => {
    setFeedback(null);
    try {
      const restored = await api.restoreCRMLead(lead.id);
      if (selectedLead?.id === lead.id) setSelectedLead(restored);
      setFeedback({ type: 'success', text: `Lead "${lead.title}" restored to Active pipeline.` });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not restore lead.' });
    }
  };

  const handleAddCommunicationLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !noteText.trim() || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updatedNotes = [
        ...(selectedLead.notes || []),
        {
          id: `note-${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
          text: noteText.trim(),
          author: actorName,
          channel: noteChannel,
        },
      ];
      const updated = await api.saveCRMLead(
        {
          ...selectedLead,
          notes: updatedNotes,
          followUpDate: followUpDate || selectedLead.followUpDate,
        },
        actorName
      );
      setSelectedLead(updated);
      setNoteText('');
      setFeedback({ type: 'success', text: 'Saved Successfully — Follow-up & communication log recorded.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save communication entry.' });
    } finally {
      setSaving(false);
    }
  };

  const exportSalesCsv = () => {
    const header = ['Lead ID', 'Title', 'Customer', 'Company', 'Phone', 'Email', 'City', 'Source', 'Stage', 'Budget', 'Next Follow-up', 'Archived'];
    const rows = leadsPage.items.map((l) => [
      l.id,
      l.title,
      l.contactPerson,
      l.companyName || '',
      l.phone,
      l.email,
      l.city,
      l.source,
      l.stage,
      l.estimatedBudget,
      l.followUpDate || '',
      l.archived ? 'Yes' : 'No',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kitchkraft-sales-leads-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Sales KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
              <Users className="w-5 h-5 text-[#07834B]" />
              Sales CRM, Website Leads &amp; Follow-up Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track customer enquiries, edit lead details, archive/restore records, log follow-ups, and convert leads into GST quotations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportSalesCsv}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Sales CSV
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Customer Lead
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Total Active Leads</div>
            <div className="text-xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">{pipelineStats.activeCount}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Pending Follow-ups</div>
            <div className="text-xl font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {pipelineStats.pendingFollowUps}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Pipeline Value</div>
            <div className="text-xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              ₹{pipelineStats.totalBudget.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Won Rate / Orders</div>
            <div className="text-xl font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
              {pipelineStats.conversionRate}% &bull; {orders.length} Orders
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

      {/* Unified Filter Bar */}
      <RecordFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search leads, customer, company, phone, email, city..."
        status={stageFilter === 'ALL' ? 'all' : stageFilter}
        onStatusChange={(val) => {
          setStageFilter(val === 'all' ? 'ALL' : val);
          setPage(1);
        }}
        statusOptions={[
          { value: 'all', label: 'All Stages' },
          ...STAGES.map((st) => ({ value: st, label: st })),
        ]}
        archivedMode={archivedMode}
        onArchivedModeChange={(mode) => {
          setArchivedMode(mode);
          setPage(1);
        }}
        activeCount={leadsPage.activeCount}
        archivedCount={leadsPage.archivedCount}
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
          { value: 'createdAt', label: 'Sort: Created Date' },
          { value: 'budget', label: 'Sort: Budget' },
          { value: 'followUpDate', label: 'Sort: Follow-up' },
          { value: 'contactPerson', label: 'Sort: Contact' },
        ]}
        onSortChange={(sb, sd) => {
          setSortBy(sb);
          setSortDir(sd);
          setPage(1);
        }}
        onClearFilters={() => {
          setSearch('');
          setStageFilter('ALL');
          setArchivedMode('active');
          setDateFrom('');
          setDateTo('');
          setSortBy('createdAt');
          setSortDir('desc');
          setPage(1);
        }}
      />

      {/* Main Split: Leads Table + Detail Communication Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Lead &amp; Customer</th>
                  <th className="px-4 py-3">Source &amp; Budget</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Follow-up</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leadsPage.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No leads match your search or stage filter.
                    </td>
                  </tr>
                ) : (
                  leadsPage.items.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => {
                        setSelectedLead(lead);
                        setFollowUpDate(lead.followUpDate || '');
                      }}
                      className={`cursor-pointer transition-colors ${
                        selectedLead?.id === lead.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{lead.title}</span>
                          {lead.archived && (
                            <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px]">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {lead.contactPerson} {lead.companyName ? `• ${lead.companyName}` : ''}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {lead.phone} &bull; {lead.city || 'India'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[11px] font-medium text-slate-700">{lead.source}</div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums">
                          ₹{(Number(lead.estimatedBudget) || 0).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={lead.stage}
                          disabled={Boolean(lead.archived)}
                          onChange={(e) => handleUpdateLeadStage(lead, e.target.value as CRMLead['stage'])}
                          className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold disabled:opacity-50"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {lead.followUpDate || '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openEditModal(lead)}
                          className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white font-semibold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit className="w-3 h-3" />
                          Edit
                        </button>
                        {!lead.archived && (
                          <button
                            type="button"
                            onClick={() => onCreateQuotationForLead(lead)}
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3 h-3" />
                            Quote
                          </button>
                        )}
                        {lead.archived ? (
                          <button
                            type="button"
                            onClick={() => handleRestoreLead(lead)}
                            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmLead(lead)}
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            Archive
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setHistoryLead(lead)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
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
            page={leadsPage.page}
            totalPages={leadsPage.totalPages}
            totalCount={leadsPage.totalCount}
            startIndex={leadsPage.startIndex}
            endIndex={leadsPage.endIndex}
            onPageChange={setPage}
            itemLabel="leads"
          />
        </div>

        {/* Selected Lead Communication History & Follow-up Panel */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
          {selectedLead ? (
            <>
              <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-950">{selectedLead.contactPerson}</div>
                  <div className="text-slate-500">{selectedLead.companyName || selectedLead.title}</div>
                  <div className="flex flex-wrap gap-3 mt-2 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {selectedLead.phone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      {selectedLead.email}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedLead)}
                    className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit className="w-3 h-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryLead(selectedLead)}
                    className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="text-[11px] font-bold text-slate-700 mb-1">Requirement Brief</div>
                <p className="text-slate-600 leading-relaxed">{selectedLead.requirements || 'No notes recorded.'}</p>
              </div>

              {/* Log Communication & Set Reminder */}
              <form onSubmit={handleAddCommunicationLog} className="space-y-2.5 border-t border-slate-100 pt-3">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <MessageSquarePlus className="w-4 h-4 text-[#0B2D5C]" />
                  Log Follow-up &amp; Communication
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={noteChannel}
                    onChange={(e) => setNoteChannel(e.target.value as any)}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Call">Phone Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                    <option value="Meeting">Site Visit / Meeting</option>
                    <option value="Internal Note">Internal Note</option>
                  </select>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    title="Next Follow-up Reminder"
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Enter discussion summary, customer feedback, or next step..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Communication'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateQuotationForLead(selectedLead)}
                    className="px-3.5 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-xl cursor-pointer"
                  >
                    Prepare Quote
                  </button>
                </div>
              </form>

              {/* History Timeline */}
              <div className="space-y-2 border-t border-slate-100 pt-3 max-h-56 overflow-y-auto">
                <div className="font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                  Communication History ({(selectedLead.notes || []).length})
                </div>
                {(selectedLead.notes || []).length === 0 ? (
                  <p className="text-slate-400">No communication entries logged yet.</p>
                ) : (
                  [...(selectedLead.notes || [])].reverse().map((n, i) => (
                    <div key={i} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-bold text-slate-800">
                          {n.channel || 'Note'} &bull; {n.author}
                        </span>
                        <span className="font-mono">{n.date}</span>
                      </div>
                      <p className="text-slate-700 mt-1">{n.text}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <CalendarClock className="w-7 h-7 mx-auto text-slate-300" />
              <p>Select any customer lead on the left to view requirement details, log calls/WhatsApp follow-ups, or issue a quotation.</p>
            </div>
          )}
        </div>
      </div>

      {/* Add Lead Modal */}
      {showAddLead && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Add New Customer Lead / Enquiry</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setShowAddLead(false))}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Enquiry Title / Project *</label>
                  <input
                    type="text"
                    required
                    value={newLead.title}
                    onChange={(e) => setNewLead({ ...newLead, title: e.target.value })}
                    placeholder="e.g. Full Restaurant Kitchen Setup — Ranchi"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={newLead.contactPerson}
                    onChange={(e) => setNewLead({ ...newLead, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company / Hotel Name</label>
                  <input
                    type="text"
                    value={newLead.companyName}
                    onChange={(e) => setNewLead({ ...newLead, companyName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile *</label>
                  <input
                    type="text"
                    required
                    value={newLead.phone}
                    onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={newLead.email}
                    onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={newLead.city}
                    onChange={(e) => setNewLead({ ...newLead, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimated Budget (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={newLead.estimatedBudget}
                    onChange={(e) => setNewLead({ ...newLead, estimatedBudget: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lead Source</label>
                  <select
                    value={newLead.source}
                    onChange={(e) => setNewLead({ ...newLead, source: e.target.value as CRMLead['source'] })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Website Inquiry">Website Inquiry</option>
                    <option value="Direct Call">Direct Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Trade Exhibition">Trade Exhibition</option>
                    <option value="Architect/Consultant Referral">Architect/Consultant Referral</option>
                    <option value="3D Showroom Enquiry">3D Showroom Enquiry</option>
                    <option value="Custom Fabrication Enquiry">Custom Fabrication Enquiry</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Next Follow-up Date</label>
                  <input
                    type="date"
                    value={newLead.followUpDate}
                    onChange={(e) => setNewLead({ ...newLead, followUpDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Equipment Requirements</label>
                  <textarea
                    rows={2}
                    value={newLead.requirements}
                    onChange={(e) => setNewLead({ ...newLead, requirements: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => unsavedGuard.requestLeave(() => setShowAddLead(false))}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {saving ? 'Saving...' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Lead Modal */}
      {editingLead && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Customer Lead — {editingLead.title}</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditingLead(null))}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditLead} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Enquiry Title / Project *</label>
                  <input
                    type="text"
                    required
                    value={editingLead.title}
                    onChange={(e) => setEditingLead({ ...editingLead, title: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={editingLead.contactPerson}
                    onChange={(e) => setEditingLead({ ...editingLead, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company / Hotel Name</label>
                  <input
                    type="text"
                    value={editingLead.companyName || ''}
                    onChange={(e) => setEditingLead({ ...editingLead, companyName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile *</label>
                  <input
                    type="text"
                    required
                    value={editingLead.phone}
                    onChange={(e) => setEditingLead({ ...editingLead, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={editingLead.email}
                    onChange={(e) => setEditingLead({ ...editingLead, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={editingLead.city || ''}
                    onChange={(e) => setEditingLead({ ...editingLead, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimated Budget (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingLead.estimatedBudget}
                    onChange={(e) => setEditingLead({ ...editingLead, estimatedBudget: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Stage</label>
                  <select
                    value={editingLead.stage}
                    onChange={(e) => setEditingLead({ ...editingLead, stage: e.target.value as CRMLead['stage'] })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Next Follow-up Date</label>
                  <input
                    type="date"
                    value={editingLead.followUpDate || ''}
                    onChange={(e) => setEditingLead({ ...editingLead, followUpDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Equipment Requirements</label>
                  <textarea
                    rows={3}
                    value={editingLead.requirements || ''}
                    onChange={(e) => setEditingLead({ ...editingLead, requirements: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => unsavedGuard.requestLeave(() => setEditingLead(null))}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <RecordActionConfirmModal
        isOpen={Boolean(confirmLead)}
        onClose={() => setConfirmLead(null)}
        entityType="crm_lead"
        entityId={confirmLead?.id || ''}
        recordLabel={confirmLead?.title || ''}
        preferredMode="auto"
        onConfirm={handleConfirmLeadAction}
      />

      <RecordHistoryDrawer
        isOpen={Boolean(historyLead)}
        onClose={() => setHistoryLead(null)}
        entityType="crm_lead"
        entityId={historyLead?.id || ''}
        recordLabel={historyLead?.title || ''}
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
