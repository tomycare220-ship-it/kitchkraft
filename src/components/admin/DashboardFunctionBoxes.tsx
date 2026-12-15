import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Globe,
  Layers,
  LayoutGrid,
  Package,
  Palette,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { DashboardDesignSettings } from '../../types';
import {
  DashboardLiveSummaryData,
  DashboardSectionMeta,
  buildDashboardSectionMeta,
  getDashboardCardPaddingClasses,
  getDashboardGridClasses,
  normalizeDashboardDesignSettings,
  normalizeGroupDisplayTitle,
  normalizeGroupKey,
} from '../../utils/dashboardDesign';

export interface DashboardFunctionItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  badgeColor?: string;
}

export interface DashboardFunctionGroup {
  name: string;
  items: DashboardFunctionItem[];
}

interface DashboardFunctionBoxesProps {
  groups: DashboardFunctionGroup[];
  designSettings?: DashboardDesignSettings | null;
  liveStats: DashboardLiveSummaryData;
  onNavigateModule: (moduleId: string) => void;
  roleLabel?: string;
  isSuperAdmin?: boolean;
  onOpenDesignSettings?: () => void;
  isPreview?: boolean;
  initialExpandedKey?: string | null;
}

function renderSectionIcon(iconKey: DashboardSectionMeta['iconKey'], className = 'w-6 h-6') {
  switch (iconKey) {
    case 'sales':
      return <TrendingUp className={className} />;
    case 'billing':
      return <Receipt className={className} />;
    case 'products':
      return <Package className={className} />;
    case 'website':
      return <Globe className={className} />;
    case 'payments':
      return <CreditCard className={className} />;
    case 'administration':
      return <Users className={className} />;
    case 'governance':
      return <ShieldCheck className={className} />;
    default:
      return <Layers className={className} />;
  }
}

export const DashboardFunctionBoxes: React.FC<DashboardFunctionBoxesProps> = ({
  groups,
  designSettings,
  liveStats,
  onNavigateModule,
  roleLabel,
  isSuperAdmin = false,
  onOpenDesignSettings,
  isPreview = false,
  initialExpandedKey = null,
}) => {
  const settings = useMemo(
    () => normalizeDashboardDesignSettings(designSettings),
    [designSettings]
  );

  // Strictly include only groups that have at least one RBAC-permitted module
  const visibleSections = useMemo(() => {
    return groups
      .filter((g) => g.name !== 'Overview' && Array.isArray(g.items) && g.items.length > 0)
      .map((group) => ({
        group,
        meta: buildDashboardSectionMeta(group.name, group.items.length, liveStats),
      }));
  }, [groups, liveStats]);

  const [expandedKey, setExpandedKey] = useState<string | null>(initialExpandedKey);
  const [previewSelectedLabel, setPreviewSelectedLabel] = useState<string | null>(null);
  const submenuPanelRef = useRef<HTMLDivElement | null>(null);

  // If the expanded group is no longer authorized (e.g. role switch), clear it safely
  useEffect(() => {
    if (expandedKey && !visibleSections.some((s) => s.meta.key === expandedKey)) {
      setExpandedKey(null);
    }
  }, [expandedKey, visibleSections]);

  const expandedSection = useMemo(
    () => visibleSections.find((s) => s.meta.key === expandedKey) || null,
    [visibleSections, expandedKey]
  );

  const totalPermittedModules = useMemo(
    () => visibleSections.reduce((sum, s) => sum + s.group.items.length, 0),
    [visibleSections]
  );

  const cssVars = {
    '--kk-dash-green-1': settings.primaryGreen,
    '--kk-dash-green-2': settings.secondaryGreen,
  } as React.CSSProperties;

  const handleToggleCard = (sectionKey: string) => {
    setPreviewSelectedLabel(null);
    setExpandedKey((prev) => {
      const next = prev === sectionKey ? null : sectionKey;
      if (next && !isPreview) {
        window.setTimeout(() => {
          submenuPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 80);
      }
      return next;
    });
  };

  const handleSelectSubmenu = (item: DashboardFunctionItem) => {
    if (isPreview) {
      setPreviewSelectedLabel(item.label);
      return;
    }
    onNavigateModule(item.id);
  };

  if (visibleSections.length === 0) return null;

  const gridClasses = getDashboardGridClasses(settings);
  const paddingClasses = getDashboardCardPaddingClasses(settings.cardSize);

  return (
    <section
      style={cssVars}
      data-testid={isPreview ? 'dashboard-green-boxes-preview' : 'dashboard-green-boxes-section'}
      aria-label="Dashboard Function Modules"
      className="space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
            style={{
              background: `linear-gradient(145deg, ${settings.primaryGreen}, ${settings.secondaryGreen})`,
            }}
          >
            <LayoutGrid className="w-4.5 h-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                {isPreview ? 'Live Dashboard Green Boxes Preview' : 'Workspace Function Modules'}
              </h2>
              {roleLabel && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {roleLabel}
                </span>
              )}
              <span className="text-[11px] font-semibold text-slate-500">
                {visibleSections.length} Sections • {totalPermittedModules} Functions
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any green function card below to expand its tools and jump directly into live records.
            </p>
          </div>
        </div>

        {isSuperAdmin && onOpenDesignSettings && !isPreview && (
          <button
            type="button"
            onClick={onOpenDesignSettings}
            data-testid="btn-open-dashboard-design"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 shadow-xs transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            Dashboard Card Design
          </button>
        )}
      </div>

      {/* Responsive Function Box Grid */}
      <div className={gridClasses} data-testid="dashboard-green-boxes-grid">
        {visibleSections.map(({ group, meta }) => {
          const isExpanded = expandedKey === meta.key;
          const totalGroupAlerts = group.items.reduce(
            (acc, item) => acc + (typeof item.badge === 'number' && item.badge > 0 ? item.badge : 0),
            0
          );

          if (!settings.enabled) {
            // Clean Standard Corporate Card Fallback when Green Card Design is disabled by Super Admin
            return (
              <button
                key={meta.key}
                type="button"
                onClick={() => handleToggleCard(meta.key)}
                aria-expanded={isExpanded}
                data-testid={`green-fn-card-${meta.key}`}
                data-green-mode="disabled"
                className={`group flex flex-col justify-between text-left w-full h-full rounded-2xl bg-white border-2 transition-all shadow-xs hover:shadow-md ${paddingClasses} ${
                  isExpanded
                    ? 'border-emerald-600 ring-2 ring-emerald-200'
                    : 'border-slate-200 hover:border-emerald-400'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    {settings.showIcons ? (
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                        {renderSectionIcon(meta.iconKey, 'w-5 h-5')}
                      </div>
                    ) : (
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 mt-1.5" />
                    )}
                    <div className="flex items-center gap-1.5">
                      {totalGroupAlerts > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          {totalGroupAlerts} Pending
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                        {group.items.length} Tools
                      </span>
                    </div>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                    {meta.displayTitle}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {meta.subtitle}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                  {settings.showLiveSummaries && meta.metrics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {meta.metrics.map((metric) => (
                        <span
                          key={metric.label}
                          className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md font-semibold ${
                            metric.alert
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="opacity-75">{metric.label}:</span>
                          <span className="font-extrabold">{metric.value}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
                    <span>
                      {isExpanded
                        ? 'Hide functions'
                        : `Open ${group.items.length} ${group.items.length === 1 ? 'function' : 'functions'}`}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    )}
                  </div>
                </div>
              </button>
            );
          }

          // Premium Green 3D Corporate Function Box
          return (
            <button
              key={meta.key}
              type="button"
              onClick={() => handleToggleCard(meta.key)}
              aria-expanded={isExpanded}
              data-testid={`green-fn-card-${meta.key}`}
              data-green-mode="enabled"
              className={`kk-green-fn-card group ${paddingClasses} ${
                settings.hover3DEffect ? 'kk-green-fn-hover-3d' : ''
              } ${isExpanded ? 'kk-green-fn-card-active' : ''}`}
            >
              {/* Top Section: Icon + Badges + Title */}
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  {settings.showIcons ? (
                    <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 backdrop-blur-xs flex items-center justify-center text-white shadow-inner shrink-0 group-hover:bg-white/20 transition-colors">
                      {renderSectionIcon(meta.iconKey, 'w-5.5 h-5.5')}
                    </div>
                  ) : (
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-200 mt-1.5 shadow-xs" />
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {totalGroupAlerts > 0 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950 shadow-xs">
                        {totalGroupAlerts} Action
                      </span>
                    )}
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-black/20 text-emerald-50 border border-white/15">
                      {group.items.length} {group.items.length === 1 ? 'Module' : 'Modules'}
                    </span>
                  </div>
                </div>

                <h3 className="kk-green-fn-title text-[15px] sm:text-base font-extrabold text-white tracking-tight leading-snug">
                  {meta.displayTitle}
                </h3>
                <p className="kk-green-fn-subtitle text-xs text-emerald-50/85 mt-1 line-clamp-2 leading-relaxed">
                  {meta.subtitle}
                </p>
              </div>

              {/* Bottom Section: Dynamic Live Database Summary Chips + Action Cue */}
              <div className="mt-4 pt-3 border-t border-white/18 space-y-2.5">
                {settings.showLiveSummaries && meta.metrics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {meta.metrics.map((metric) => (
                      <span
                        key={metric.label}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md font-semibold ${
                          metric.alert
                            ? 'bg-amber-300/25 text-amber-100 border border-amber-200/40'
                            : 'bg-black/20 text-emerald-50 border border-white/12'
                        }`}
                      >
                        <span className="opacity-85">{metric.label}:</span>
                        <span className="kk-green-fn-stat-value font-extrabold text-white">
                          {metric.value}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs font-bold text-emerald-50">
                  <span>
                    {isExpanded
                      ? 'Showing functions below'
                      : `Explore ${group.items.length} ${group.items.length === 1 ? 'function' : 'functions'}`}
                  </span>
                  <span className="w-6 h-6 rounded-full bg-white/15 border border-white/20 flex items-center justify-center">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-white" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-white group-hover:translate-x-0.5 transition-transform" />
                    )}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded Green-Highlighted Submenu Panel */}
      {expandedSection && (
        <div
          ref={submenuPanelRef}
          data-testid={`green-fn-submenu-panel-${expandedSection.meta.key}`}
          className="kk-green-fn-submenu-panel rounded-2xl border-2 bg-white shadow-lg overflow-hidden"
          style={{ borderColor: settings.primaryGreen }}
        >
          {/* Green-Highlighted Section Banner */}
          <div
            className="px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3"
            style={{
              background: `linear-gradient(120deg, ${settings.primaryGreen} 0%, ${settings.secondaryGreen} 100%)`,
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                {renderSectionIcon(expandedSection.meta.iconKey, 'w-5 h-5 text-white')}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                    {expandedSection.meta.displayTitle}
                  </h3>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/20 text-emerald-50 border border-white/15">
                    {expandedSection.group.items.length} Functions
                  </span>
                </div>
                <p className="text-xs text-emerald-50/85 truncate">
                  {expandedSection.meta.subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpandedKey(null)}
              data-testid="btn-close-submenu-panel"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>

          {/* Clickable White/Light Submenu Cards */}
          <div className="kk-green-fn-submenu-body p-4 sm:p-5">
            {isPreview && previewSelectedLabel && (
              <div className="mb-3 px-3.5 py-2 rounded-xl bg-emerald-100/80 border border-emerald-300 text-xs font-bold text-emerald-900 flex items-center justify-between">
                <span>
                  Preview click captured: &ldquo;{previewSelectedLabel}&rdquo; opens the live module in production dashboards.
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewSelectedLabel(null)}
                  className="text-emerald-700 hover:text-emerald-950 ml-3"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {expandedSection.group.items.map((item) => {
                const ItemIcon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSubmenu(item)}
                    data-testid={`submenu-card-${item.id}`}
                    className="kk-green-fn-subcard group flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200 text-left shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition-colors"
                        style={{
                          backgroundColor: `${settings.primaryGreen}14`,
                          borderColor: `${settings.primaryGreen}33`,
                          color: settings.primaryGreen,
                        }}
                      >
                        <ItemIcon className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-emerald-800 truncate transition-colors">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {typeof item.badge === 'number' && item.badge > 0
                            ? `${item.badge} pending item${item.badge === 1 ? '' : 's'}`
                            : 'Open module workspace'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold text-white ${
                            item.badgeColor || 'bg-emerald-600'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

interface AdminModuleBreadcrumbProps {
  groups: DashboardFunctionGroup[];
  activeModule: string;
  designSettings?: DashboardDesignSettings | null;
  onBackToDashboard: () => void;
  onNavigateModule: (moduleId: string) => void;
}

export const AdminModuleBreadcrumb: React.FC<AdminModuleBreadcrumbProps> = ({
  groups,
  activeModule,
  designSettings,
  onBackToDashboard,
  onNavigateModule,
}) => {
  const settings = useMemo(
    () => normalizeDashboardDesignSettings(designSettings),
    [designSettings]
  );

  const match = useMemo(() => {
    for (const group of groups) {
      if (group.name === 'Overview') continue;
      const found = group.items.find((item) => item.id === activeModule);
      if (found) {
        return {
          group,
          item: found,
          groupTitle: normalizeGroupDisplayTitle(group.name),
          groupKey: normalizeGroupKey(group.name),
        };
      }
    }
    return null;
  }, [groups, activeModule]);

  if (!match) return null;

  const ActiveIcon = match.item.icon;

  return (
    <div
      data-testid="admin-module-breadcrumb"
      className="mb-5 flex flex-col gap-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div
            className="kk-green-page-heading"
            data-testid={`page-heading-${match.item.id}`}
          >
            <ActiveIcon className="w-4 h-4 text-white shrink-0" />
            <h1 className="text-sm sm:text-[15px] font-extrabold tracking-tight text-white">
              {match.item.label}
            </h1>
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>{match.groupTitle}</span>
            <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="font-mono text-[10px]">
              {match.group.items.length} tools
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={onBackToDashboard}
          data-testid="btn-back-to-dashboard"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold shadow-2xs transition-colors shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </button>
      </div>

      {/* Sibling Quick-Switch Chips within the Same Authorized Group */}
      {match.group.items.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1 border-t border-slate-100">
          {match.group.items.map((sibling) => {
            const isCurrent = sibling.id === activeModule;
            const SiblingIcon = sibling.icon;
            return (
              <button
                key={sibling.id}
                type="button"
                onClick={() => onNavigateModule(sibling.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                  isCurrent
                    ? 'text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200'
                }`}
                style={
                  isCurrent
                    ? {
                        background: `linear-gradient(135deg, ${settings.primaryGreen}, ${settings.secondaryGreen})`,
                      }
                    : undefined
                }
              >
                <SiblingIcon className="w-3.5 h-3.5" />
                <span>{sibling.label}</span>
                {typeof sibling.badge === 'number' && sibling.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isCurrent ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {sibling.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
