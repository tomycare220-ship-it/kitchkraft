import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  CreditCard,
  Eye,
  FileSpreadsheet,
  Globe,
  History,
  Landmark,
  LayoutGrid,
  Loader2,
  Palette,
  Receipt,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import {
  DashboardCardLayout,
  DashboardCardSize,
  DashboardCardSpacing,
  DashboardDesignSettings,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import {
  DEFAULT_DASHBOARD_DESIGN_SETTINGS,
  DashboardLiveSummaryData,
  normalizeDashboardDesignSettings,
  validateAndSanitizeDashboardDesignSettings,
} from '../../utils/dashboardDesign';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { DashboardFunctionBoxes, DashboardFunctionGroup } from './DashboardFunctionBoxes';

interface DashboardDesignSettingsPanelProps {
  settings: WebsiteSettings;
  onSettingsUpdated: (settings: WebsiteSettings) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const GREEN_PRESETS: Array<{ name: string; primary: string; secondary: string }> = [
  { name: 'KitchKraft Official Emerald', primary: '#07834b', secondary: '#045c37' },
  { name: 'Industrial Jade', primary: '#059669', secondary: '#065f46' },
  { name: 'Deep Forest Emerald', primary: '#0f766e', secondary: '#115e59' },
  { name: 'Steel Meadow Green', primary: '#15803d', secondary: '#14532d' },
];

const PREVIEW_GROUPS: DashboardFunctionGroup[] = [
  {
    name: 'Sales & Customers',
    items: [
      { id: 'crm', label: 'Leads & Enquiries CRM', icon: Users, badge: 4, badgeColor: 'bg-amber-500' },
      { id: 'quotations', label: 'Quotations', icon: FileSpreadsheet, badge: 6, badgeColor: 'bg-emerald-600' },
      { id: 'orders', label: 'Sales Orders', icon: TrendingUp, badge: 12, badgeColor: 'bg-emerald-600' },
    ],
  },
  {
    name: 'Billing & Accounting',
    items: [
      { id: 'invoices', label: 'GST Tax Invoices', icon: Receipt, badge: 3, badgeColor: 'bg-amber-500' },
      { id: 'challans', label: 'Delivery Challans', icon: Truck },
      { id: 'finance-reports', label: 'Financial Reports', icon: Landmark },
    ],
  },
  {
    name: 'Product & Inventory Management',
    items: [
      { id: 'products', label: 'Product Catalog & Stock', icon: Boxes, badge: 2, badgeColor: 'bg-rose-500' },
      { id: 'categories', label: 'Categories & Hierarchy', icon: LayoutGrid },
    ],
  },
  {
    name: 'Website Management',
    items: [
      { id: 'web-home', label: 'Home Page Editor', icon: Globe },
      { id: 'web-global', label: 'Global Design & Settings', icon: Settings },
    ],
  },
  {
    name: 'PAYMENT MANAGEMENT',
    items: [
      { id: 'payment-verification', label: 'Payment Verification', icon: CreditCard, badge: 2, badgeColor: 'bg-amber-500' },
      { id: 'payment-bank-upi', label: 'Bank & UPI QR Settings', icon: Landmark },
    ],
  },
  {
    name: 'ADMINISTRATION',
    items: [
      { id: 'hr-employees', label: 'Staff Register', icon: Users },
      { id: 'hr-payroll', label: 'Payroll & Salary Slips', icon: Receipt },
    ],
  },
  {
    name: 'System Governance',
    items: [
      { id: 'staff', label: 'Staff & Role Access', icon: ShieldCheck },
      { id: 'audit', label: 'System Audit Logs', icon: History },
    ],
  },
];

const PREVIEW_LIVE_STATS: DashboardLiveSummaryData = {
  pendingEnquiries: 4,
  totalLeads: 18,
  pendingQuotations: 6,
  totalQuotations: 14,
  totalOrders: 12,
  todaySalesInr: 485000,
  totalSalesInr: 3650000,
  pendingInvoices: 3,
  totalInvoices: 21,
  outstandingReceivablesInr: 620000,
  pendingPaymentVerifications: 2,
  totalProducts: 42,
  lowStockProducts: 2,
  totalCategories: 8,
  totalPurchaseOrders: 9,
  totalAuditLogs: 145,
};

export const DashboardDesignSettingsPanel: React.FC<DashboardDesignSettingsPanelProps> = ({
  settings,
  onSettingsUpdated,
  onNotify,
}) => {
  const initialConfig = useMemo(
    () => normalizeDashboardDesignSettings(settings.dashboardDesign),
    [settings.dashboardDesign]
  );

  const [draft, setDraft] = useState<DashboardDesignSettings>(initialConfig);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(initialConfig));
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const normalized = normalizeDashboardDesignSettings(settings.dashboardDesign);
    setDraft(normalized);
    setSavedSnapshot(JSON.stringify(normalized));
  }, [settings.dashboardDesign]);

  const isDirty = useMemo(() => JSON.stringify(draft) !== savedSnapshot, [draft, savedSnapshot]);
  useUnsavedChanges(isDirty);

  const validation = useMemo(
    () => validateAndSanitizeDashboardDesignSettings(draft, DEFAULT_DASHBOARD_DESIGN_SETTINGS),
    [draft]
  );

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!validation.valid) {
      setErrorMsg(validation.errors.join(' '));
      return;
    }

    setSaving(true);
    try {
      const result = await api.updateDashboardDesignSettings(validation.sanitized);
      onSettingsUpdated(result.settings);
      const nextSaved = normalizeDashboardDesignSettings(result.dashboardDesign);
      setDraft(nextSaved);
      setSavedSnapshot(JSON.stringify(nextSaved));
      const msg = 'Dashboard green card design published across Super Admin, Sale Manager & Accounts dashboards.';
      setSuccessMsg(msg);
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Dashboard Design settings.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setResetting(true);
    try {
      const result = await api.resetDashboardDesignSettings();
      onSettingsUpdated(result.settings);
      const nextSaved = normalizeDashboardDesignSettings(result.dashboardDesign);
      setDraft(nextSaved);
      setSavedSnapshot(JSON.stringify(nextSaved));
      const msg = 'Restored official KitchKraft emerald (#07834B / #045C37) dashboard card defaults.';
      setSuccessMsg(msg);
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to restore default dashboard card design.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleDiscard = () => {
    setDraft(initialConfig);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  return (
    <div className="space-y-6" data-testid="dashboard-design-settings-panel">
      {/* Header & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
            style={{
              background: `linear-gradient(145deg, ${validation.sanitized.primaryGreen}, ${validation.sanitized.secondaryGreen})`,
            }}
          >
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Dashboard Design Settings — Green Function Boxes
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Applies to All 3 Roles
              </span>
              {isDirty && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Unsaved Changes
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Super Admin control for the emerald green 3D function boxes across Super Admin, Sale Manager, and Accounts dashboards.
            </p>
            {draft.updatedAt && (
              <p className="text-[11px] text-slate-400 mt-1">
                Last published: {new Date(draft.updatedAt).toLocaleString('en-IN')}
                {draft.updatedBy ? ` by ${draft.updatedBy}` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Discard
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={resetting || saving}
            data-testid="btn-reset-dashboard-design"
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            Restore Default Design
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || resetting || !validation.valid}
            data-testid="btn-save-dashboard-design"
            className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{
              background: `linear-gradient(135deg, ${validation.sanitized.primaryGreen}, ${validation.sanitized.secondaryGreen})`,
            }}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Publishing...' : 'Save & Publish Changes'}
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div
          data-testid="dashboard-design-error"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          data-testid="dashboard-design-success"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Configuration Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Column 1: Activation & Brand Emerald Palette */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Enable Premium Green Card Design
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Display all dashboard functional sections inside bold emerald 3D boxes with crisp white typography.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                data-testid="toggle-dashboard-green-enabled"
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#07834B]" />
            </label>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Emerald Gradient Colors
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">
                  Primary Green Colour
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={validation.sanitized.primaryGreen}
                    onChange={(e) => setDraft((prev) => ({ ...prev, primaryGreen: e.target.value }))}
                    className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer shrink-0 bg-transparent"
                  />
                  <input
                    type="text"
                    value={draft.primaryGreen}
                    onChange={(e) => setDraft((prev) => ({ ...prev, primaryGreen: e.target.value }))}
                    data-testid="input-dashboard-primary-green"
                    placeholder="#07834b"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">
                  Secondary Dark Green
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={validation.sanitized.secondaryGreen}
                    onChange={(e) => setDraft((prev) => ({ ...prev, secondaryGreen: e.target.value }))}
                    className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer shrink-0 bg-transparent"
                  />
                  <input
                    type="text"
                    value={draft.secondaryGreen}
                    onChange={(e) => setDraft((prev) => ({ ...prev, secondaryGreen: e.target.value }))}
                    data-testid="input-dashboard-secondary-green"
                    placeholder="#045c37"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Quick Corporate Emerald Swatches */}
            <div className="pt-1">
              <span className="block text-[11px] font-bold text-slate-500 mb-2">
                Corporate Brand Presets
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GREEN_PRESETS.map((preset) => {
                  const isActive =
                    draft.primaryGreen.toLowerCase() === preset.primary &&
                    draft.secondaryGreen.toLowerCase() === preset.secondary;
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          primaryGreen: preset.primary,
                          secondaryGreen: preset.secondary,
                        }))
                      }
                      className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                        isActive
                          ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500'
                          : 'border-slate-200 hover:border-emerald-300 bg-white'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-lg shrink-0 shadow-xs border border-white/40"
                        style={{
                          background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                        }}
                      />
                      <span className="text-[11px] font-bold text-slate-800 truncate">{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Column 2: Layout, Size, Spacing & Interactive Effects */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          {/* Card Size */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Card Size
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {(['compact', 'normal', 'large'] as DashboardCardSize[]).map((size) => (
                <button
                  key={size}
                  type="button"
                  data-testid={`btn-card-size-${size}`}
                  onClick={() => setDraft((prev) => ({ ...prev, cardSize: size }))}
                  className={`px-3 py-2 rounded-xl text-xs font-bold capitalize border transition-colors cursor-pointer ${
                    draft.cardSize === size
                      ? 'bg-[#07834B] text-white border-[#07834B] shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Card Spacing */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Card Spacing
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {(['tight', 'normal', 'relaxed'] as DashboardCardSpacing[]).map((spacing) => (
                <button
                  key={spacing}
                  type="button"
                  data-testid={`btn-card-spacing-${spacing}`}
                  onClick={() => setDraft((prev) => ({ ...prev, cardSpacing: spacing }))}
                  className={`px-3 py-2 rounded-xl text-xs font-bold capitalize border transition-colors cursor-pointer ${
                    draft.cardSpacing === spacing
                      ? 'bg-[#07834B] text-white border-[#07834B] shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {spacing}
                </button>
              ))}
            </div>
          </div>

          {/* Desktop Grid Columns */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Desktop Grid Layout
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto (3–4)' },
                  { id: '3', label: '3 / Row' },
                  { id: '4', label: '4 / Row' },
                ] as Array<{ id: DashboardCardLayout; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`btn-card-layout-${opt.id}`}
                  onClick={() => setDraft((prev) => ({ ...prev, layoutColumns: opt.id }))}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    draft.layoutColumns === opt.id
                      ? 'bg-[#07834B] text-white border-[#07834B] shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Feature Toggles */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Visual Enhancements
            </h4>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Hover 3D Depth &amp; Glow</p>
                  <p className="text-[11px] text-slate-500">Subtle lift, metallic glint, and smooth scale on hover</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.hover3DEffect}
                onChange={(e) => setDraft((prev) => ({ ...prev, hover3DEffect: e.target.checked }))}
                data-testid="toggle-dashboard-hover-3d"
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Display Section Icons</p>
                  <p className="text-[11px] text-slate-500">Show glass-framed category icons inside each green box</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.showIcons}
                onChange={(e) => setDraft((prev) => ({ ...prev, showIcons: e.target.checked }))}
                data-testid="toggle-dashboard-show-icons"
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Show Live Database Summaries</p>
                  <p className="text-[11px] text-slate-500">Display real-time enquiries, quotes, invoices, stock &amp; audits</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.showLiveSummaries}
                onChange={(e) => setDraft((prev) => ({ ...prev, showLiveSummaries: e.target.checked }))}
                data-testid="toggle-dashboard-live-summaries"
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Live Interactive Preview Before Publish */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-extrabold text-slate-900">
              Interactive Preview Before Publish
            </h4>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Click any card below to test hover depth, colors, and submenu expansion
          </span>
        </div>

        <DashboardFunctionBoxes
          groups={PREVIEW_GROUPS}
          designSettings={validation.sanitized}
          liveStats={PREVIEW_LIVE_STATS}
          onNavigateModule={() => undefined}
          roleLabel="Preview Mode"
          isPreview
        />
      </div>
    </div>
  );
};
