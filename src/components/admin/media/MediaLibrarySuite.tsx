import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Grid,
  History,
  Image as ImageIcon,
  ImageOff,
  Layers,
  List,
  Loader2,
  RefreshCw,
  RotateCcw,
  Ruler,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  MediaAssetRecord,
  MediaAuditSummary,
  MediaPageBucket,
  MediaSizeGuideItem,
  UserSession,
} from '../../../types';
import { api } from '../../../utils/api';
import { hasEmployeePermission } from '../../../utils/erpRbac';
import {
  DEFAULT_MEDIA_SIZE_GUIDE,
  MEDIA_PAGE_BUCKETS,
  formatFileSize,
  formatRecommendedFileSize,
  getMediaSizeGuideByKey,
  resolveMediaFitObjectClass,
  validateMediaAgainstGuide,
} from '../../../utils/mediaLibrary';
import { MediaImageEditorModal } from './MediaImageEditorModal';
import { MediaVideoEditorModal } from './MediaVideoEditorModal';
import { MediaSizeGuidePanel } from './MediaSizeGuidePanel';

interface MediaLibrarySuiteProps {
  currentUser: UserSession;
  onMediaPublished?: () => Promise<void> | void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type MediaTab = 'all' | 'videos' | 'pages' | 'size-guide' | 'history';

export const MediaLibrarySuite: React.FC<MediaLibrarySuiteProps> = ({
  currentUser,
  onMediaPublished,
  onNotify,
}) => {
  const canManage = hasEmployeePermission(currentUser, 'media.manage') || hasEmployeePermission(currentUser, 'cms.manage');
  const canPublish = hasEmployeePermission(currentUser, 'media.publish') || hasEmployeePermission(currentUser, 'cms.manage');
  const canDelete = hasEmployeePermission(currentUser, 'media.delete') || hasEmployeePermission(currentUser, 'cms.manage');

  const [activeTab, setActiveTab] = useState<MediaTab>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [summary, setSummary] = useState<MediaAuditSummary | null>(null);
  const [sizeGuide, setSizeGuide] = useState<MediaSizeGuideItem[]>(DEFAULT_MEDIA_SIZE_GUIDE);
  const [loading, setLoading] = useState(true);
  const [rescanning, setRescanning] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [pageFilter, setPageFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Draft' | 'Inactive' | 'Archived'>('all');
  const [healthFilter, setHealthFilter] = useState<'all' | 'mismatch' | 'oversized' | 'optimal'>('all');
  const [selectedPageBucket, setSelectedPageBucket] = useState<MediaPageBucket>('home');
  const [pageIdx, setPageIdx] = useState(1);
  const PAGE_SIZE = 20;

  // Modals
  const [imageEditorOpen, setImageEditorOpen] = useState(false);
  const [editingImageAsset, setEditingImageAsset] = useState<MediaAssetRecord | null>(null);
  const [videoEditorOpen, setVideoEditorOpen] = useState(false);
  const [editingVideoAsset, setEditingVideoAsset] = useState<MediaAssetRecord | null>(null);
  const [previewAsset, setPreviewAsset] = useState<MediaAssetRecord | null>(null);

  // Safe Delete / Archive Modal
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetRecord | null>(null);
  const [deleteSafety, setDeleteSafety] = useState<{
    canHardDelete: boolean;
    dependencyCount: number;
    dependencies: Array<{ label: string; pageLabel: string; entityType: string }>;
    warningMessage: string | null;
  } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Record<string, boolean>>({});

  // Deduplicate background browser natural dimension reporting
  const reportedDimsRef = useRef<Set<string>>(new Set());

  const notify = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'success') => {
      setBanner({ type, text });
      onNotify?.(text, type);
    },
    [onNotify]
  );

  const loadAudit = useCallback(async (forceRescan = false) => {
    if (forceRescan) setRescanning(true);
    else setLoading(true);
    try {
      const data = forceRescan
        ? await api.rescanMediaLibraryAudit()
        : await api.getMediaLibraryAudit();
      setAssets(data.assets || []);
      setSummary(data.summary || null);
      if (Array.isArray(data.sizeGuide) && data.sizeGuide.length > 0) {
        setSizeGuide(data.sizeGuide);
      }
      if (forceRescan) {
        notify(`Website Media Audit refreshed — ${(data.assets || []).length} media assets verified.`);
      }
    } catch (err: any) {
      notify(err?.message || 'Could not load website media audit.', 'error');
    } finally {
      setLoading(false);
      setRescanning(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAudit(false);
  }, [loadAudit]);

  useEffect(() => {
    setPageIdx(1);
  }, [search, pageFilter, typeFilter, statusFilter, healthFilter, activeTab]);

  const handleReportNaturalDimensions = useCallback(
    (asset: MediaAssetRecord, naturalWidth: number, naturalHeight: number) => {
      if (asset.actualWidth && asset.actualHeight) return;
      if (!naturalWidth || !naturalHeight) return;
      if (reportedDimsRef.current.has(asset.id)) return;
      reportedDimsRef.current.add(asset.id);
      void api
        .recordMeasuredMediaDimensions(asset.id, {
          actualWidth: naturalWidth,
          actualHeight: naturalHeight,
        })
        .then((updated) => {
          setAssets((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        })
        .catch(() => {
          // silent non-blocking enrichment
        });
    },
    []
  );

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (typeFilter !== 'all' && a.assetType !== typeFilter) return false;
      if (pageFilter !== 'all' && a.pageBucket !== pageFilter) return false;
      if (statusFilter === 'Draft') {
        if (a.status !== 'Draft' && !a.hasUnpublishedDraft) return false;
      } else if (statusFilter !== 'all' && a.status !== statusFilter) {
        return false;
      }
      if (healthFilter !== 'all') {
        const v = validateMediaAgainstGuide(
          {
            actualWidth: a.actualWidth,
            actualHeight: a.actualHeight,
            fileSizeBytes: a.fileSizeBytes,
            categoryKey: a.categoryKey,
            isOptimized: a.isOptimized,
          },
          sizeGuide
        );
        if (healthFilter === 'mismatch' && (!v.hasDimensionMismatch || a.overrideDimensionWarning)) return false;
        if (healthFilter === 'oversized' && !v.isFileSizeTooLarge) return false;
        if (healthFilter === 'optimal' && (v.hasDimensionMismatch || v.isFileSizeTooLarge || !v.isDimensionMeasured))
          return false;
      }
      if (q) {
        const hay = `${a.name} ${a.url} ${a.fileType} ${a.pageLabel} ${a.locationSummary} ${a.categoryKey} ${
          a.altText || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, search, typeFilter, pageFilter, statusFilter, healthFilter, sizeGuide]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / PAGE_SIZE));
  const pagedAssets = useMemo(() => {
    const start = (pageIdx - 1) * PAGE_SIZE;
    return filteredAssets.slice(start, start + PAGE_SIZE);
  }, [filteredAssets, pageIdx]);

  const videoAssets = useMemo(() => assets.filter((a) => a.assetType === 'video'), [assets]);

  const pageBucketCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of MEDIA_PAGE_BUCKETS) map[b.key] = 0;
    for (const a of assets) {
      if (a.status === 'Archived') continue;
      if (map[a.pageBucket] !== undefined) map[a.pageBucket] += 1;
      for (const u of a.usages || []) {
        if (u.pageBucket !== a.pageBucket && map[u.pageBucket] !== undefined) {
          map[u.pageBucket] += 1;
        }
      }
    }
    return map;
  }, [assets]);

  const pageBucketAssets = useMemo(() => {
    return assets.filter((a) => {
      if (a.status === 'Archived') return false;
      if (a.pageBucket === selectedPageBucket) return true;
      return (a.usages || []).some((u) => u.pageBucket === selectedPageBucket);
    });
  }, [assets, selectedPageBucket]);

  const allVersionEvents = useMemo(() => {
    const events: Array<{
      asset: MediaAssetRecord;
      version: MediaAssetRecord['versions'][number];
      isLatest: boolean;
    }> = [];
    for (const asset of assets) {
      (asset.versions || []).forEach((v, idx) => {
        events.push({ asset, version: v, isLatest: idx === 0 });
      });
    }
    return events.sort(
      (a, b) => new Date(b.version.changedAt).getTime() - new Date(a.version.changedAt).getTime()
    );
  }, [assets]);

  const handleOpenEdit = (asset: MediaAssetRecord) => {
    if (asset.assetType === 'video') {
      setEditingVideoAsset(asset);
      setVideoEditorOpen(true);
    } else {
      setEditingImageAsset(asset);
      setImageEditorOpen(true);
    }
  };

  const handlePublishDraft = async (asset: MediaAssetRecord) => {
    setBusyAssetId(asset.id);
    try {
      const res = await api.publishMediaAssetDraft(asset.id);
      await loadAudit(false);
      await onMediaPublished?.();
      notify(
        `Published draft for "${asset.name}" (${res.propagatedCount} live website placement(s) updated).`
      );
    } catch (err: any) {
      notify(err?.message || 'Failed to publish draft.', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleRestoreVersion = async (asset: MediaAssetRecord, versionId: string) => {
    setBusyAssetId(asset.id);
    try {
      const res = await api.restoreMediaAssetVersion(asset.id, versionId);
      await loadAudit(false);
      await onMediaPublished?.();
      notify(
        `Restored previous version of "${asset.name}" (${res.propagatedCount} live placement(s) updated).`
      );
    } catch (err: any) {
      notify(err?.message || 'Failed to restore previous version.', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleOpenDeleteModal = async (asset: MediaAssetRecord) => {
    setDeleteTarget(asset);
    setDeleteSafety(null);
    setDeleteLoading(true);
    try {
      const safety = await api.getMediaDeletionSafety(asset.id);
      setDeleteSafety(safety);
    } catch (err: any) {
      notify(err?.message || 'Could not verify asset dependencies.', 'error');
      setDeleteTarget(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmRemove = async (mode: 'archive' | 'delete') => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await api.archiveOrDeleteMediaAsset(deleteTarget.id, mode);
      const name = deleteTarget.name;
      setDeleteTarget(null);
      await loadAudit(false);
      await onMediaPublished?.();
      notify(
        mode === 'delete'
          ? `Permanently deleted unreferenced media asset "${name}".`
          : `Safely archived "${name}" without breaking website references.`
      );
    } catch (err: any) {
      notify(err?.message || 'Could not remove media asset.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleAfterEditorSaved = async (msg: string) => {
    await loadAudit(false);
    await onMediaPublished?.();
    notify(msg);
  };

  const renderValidationStatusText = (asset: MediaAssetRecord) => {
    const v = validateMediaAgainstGuide(
      {
        actualWidth: asset.actualWidth,
        actualHeight: asset.actualHeight,
        fileSizeBytes: asset.fileSizeBytes,
        categoryKey: asset.categoryKey,
        isOptimized: asset.isOptimized,
      },
      sizeGuide
    );
    if (!v.isDimensionMeasured) {
      return <span className="text-slate-500">Measuring…</span>;
    }
    if (v.hasDimensionMismatch && !asset.overrideDimensionWarning) {
      return <span className="text-amber-700 font-bold">Dimension Mismatch</span>;
    }
    if (v.isFileSizeTooLarge) {
      return <span className="text-rose-700 font-bold">File Size Too Large</span>;
    }
    if (asset.isOptimized) {
      return <span className="text-[#07834B] font-bold">Optimized</span>;
    }
    return <span className="text-[#07834B] font-semibold">Optimal</span>;
  };

  return (
    <div className="space-y-5" data-testid="media-library-suite">
      {/* Top Bar: Breadcrumb & Primary Actions */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Website Management / Media Library
          </div>
          <h2 className="text-lg font-extrabold text-[#0B2D5C] mt-0.5">
            Website Media Library, Image &amp; Video Size Manager
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Complete non-destructive audit of all KitchKraft images and videos with real pixel dimensions, editable size guides, optimizer, and version restore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="rescan-media-audit-btn"
            disabled={rescanning}
            onClick={() => void loadAudit(true)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rescanning ? 'animate-spin' : ''}`} />
            {rescanning ? 'Scanning…' : 'Rescan Website Audit'}
          </button>
          {canManage && (
            <>
              <button
                type="button"
                data-testid="upload-new-image-btn"
                onClick={() => {
                  setEditingImageAsset(null);
                  setImageEditorOpen(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0B2D5C] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Image
              </button>
              <button
                type="button"
                data-testid="upload-new-video-btn"
                onClick={() => {
                  setEditingVideoAsset(null);
                  setVideoEditorOpen(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#07834B] hover:bg-[#066d3e] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" />
                Upload Video
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {banner && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#07834B] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Single-Elevation Summary Strip */}
      {summary && (
        <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="px-4 py-3">
            <div className="text-[11px] font-semibold text-slate-500">Total Audited Media</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#0B2D5C] mt-0.5">
              {summary.totalAssets}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
              {summary.imagesCount} images · {summary.videosCount} videos
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-semibold text-slate-500">Active Live Assets</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#07834B] mt-0.5">
              {summary.activeCount}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
              {summary.draftCount} drafts · {summary.archivedCount} archived
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-semibold text-slate-500">Dimension Mismatches</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-amber-700 mt-0.5">
              {summary.dimensionMismatchCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Review or optimize</div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-semibold text-slate-500">Oversized Files</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-rose-700 mt-0.5">
              {summary.oversizedCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Exceeds size guide KB</div>
          </div>
          <div className="px-4 py-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-semibold text-slate-500">Last Complete Audit</div>
            <div className="text-xs font-bold font-mono tabular-nums text-slate-800 mt-1.5">
              {new Date(summary.lastAuditAt).toLocaleDateString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {new Date(summary.lastAuditAt).toLocaleTimeString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl px-2 py-1.5 flex flex-wrap items-center gap-1">
        {(
          [
            { id: 'all', label: `All Media (${assets.length})`, icon: ImageIcon },
            { id: 'videos', label: `Video Library (${videoAssets.length})`, icon: Film },
            { id: 'pages', label: 'Page-Wise Media', icon: Layers },
            { id: 'size-guide', label: `Size Guide (${sizeGuide.length})`, icon: Ruler },
            { id: 'history', label: `History & Backup (${allVersionEvents.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`media-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#0B2D5C] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Loading State */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#0B2D5C]" />
          Running live website media audit &amp; reading binary image dimensions…
        </div>
      ) : (
        <>
          {/* TAB 1: ALL MEDIA */}
          {activeTab === 'all' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Filter Bar */}
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                  <div className="relative flex-1 min-w-[210px] max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      data-testid="media-search-input"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search media name, page, product, URL, format…"
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                    />
                  </div>
                  <select
                    value={pageFilter}
                    onChange={(e) => setPageFilter(e.target.value)}
                    aria-label="Filter by website page"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Pages</option>
                    {MEDIA_PAGE_BUCKETS.map((b) => (
                      <option key={b.key} value={b.key}>
                        {b.shortLabel}
                      </option>
                    ))}
                  </select>
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as any)}
                    aria-label="Filter by media type"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">Images &amp; Videos</option>
                    <option value="image">Images Only</option>
                    <option value="video">Videos Only</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    aria-label="Filter by status"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Draft">Drafts</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Archived">Archived</option>
                  </select>
                  <select
                    value={healthFilter}
                    onChange={(e) => setHealthFilter(e.target.value as any)}
                    aria-label="Filter by size validation"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Sizes</option>
                    <option value="mismatch">Dimension Mismatch</option>
                    <option value="oversized">File Size Too Large</option>
                    <option value="optimal">Optimal Fit</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    Showing {filteredAssets.length} of {assets.length}
                  </span>
                  <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setViewMode('table')}
                      aria-label="Table view"
                      className={`p-1.5 rounded cursor-pointer ${
                        viewMode === 'table' ? 'bg-[#0B2D5C] text-white' : 'text-slate-600'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      className={`p-1.5 rounded cursor-pointer ${
                        viewMode === 'grid' ? 'bg-[#0B2D5C] text-white' : 'text-slate-600'
                      }`}
                    >
                      <Grid className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {filteredAssets.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  No media assets match your current filters. Clear filters or upload a new image/video.
                </div>
              ) : viewMode === 'table' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-2.5">Media &amp; Preview</th>
                        <th className="py-2.5 px-2">Type / Size</th>
                        <th className="py-2.5 px-2">Actual (px)</th>
                        <th className="py-2.5 px-2">Recommended</th>
                        <th className="py-2.5 px-2">Location &amp; Device</th>
                        <th className="py-2.5 px-2">Status</th>
                        <th className="py-2.5 px-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedAssets.map((asset) => {
                        const guide = getMediaSizeGuideByKey(asset.categoryKey, sizeGuide);
                        const isBroken = Boolean(brokenThumbIds[asset.id]);
                        return (
                          <tr key={asset.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-2.5 max-w-[210px]">
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewAsset(asset)}
                                  className="w-12 h-10 rounded border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                                >
                                  {asset.assetType === 'video' ? (
                                    asset.thumbnailUrl || asset.videoConfig?.posterUrl ? (
                                      <img
                                        src={asset.thumbnailUrl || asset.videoConfig?.posterUrl}
                                        alt={asset.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Film className="w-4 h-4 text-[#0B2D5C]" />
                                    )
                                  ) : isBroken ? (
                                    <ImageOff className="w-4 h-4 text-slate-400" />
                                  ) : (
                                    <img
                                      src={asset.thumbnailUrl || asset.url}
                                      alt={asset.name}
                                      loading="lazy"
                                      onError={() =>
                                        setBrokenThumbIds((prev) => ({ ...prev, [asset.id]: true }))
                                      }
                                      onLoad={(e) =>
                                        handleReportNaturalDimensions(
                                          asset,
                                          e.currentTarget.naturalWidth,
                                          e.currentTarget.naturalHeight
                                        )
                                      }
                                      className={`w-full h-full ${resolveMediaFitObjectClass(asset.fitMode)}`}
                                    />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate" title={asset.name}>
                                    {asset.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {guide.label}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-2 font-mono tabular-nums whitespace-nowrap">
                              <div className="font-bold text-slate-800">{asset.fileType}</div>
                              <div className="text-[11px] text-slate-500">
                                {formatFileSize(asset.fileSizeBytes)}
                              </div>
                            </td>

                            <td className="py-2.5 px-2 font-mono tabular-nums whitespace-nowrap">
                              <div className="font-bold text-slate-900">
                                {asset.actualWidth && asset.actualHeight
                                  ? `${asset.actualWidth}×${asset.actualHeight}`
                                  : isBroken
                                  ? 'Remote'
                                  : 'Pending'}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {asset.aspectRatio} · {renderValidationStatusText(asset)}
                              </div>
                            </td>

                            <td className="py-2.5 px-2 font-mono tabular-nums whitespace-nowrap">
                              <div className="text-slate-800 font-semibold">
                                {guide.recommendedWidth}×{guide.recommendedHeight}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {guide.aspectRatio} · {formatRecommendedFileSize(guide.maxFileSizeKB)}
                              </div>
                            </td>

                            <td className="py-2.5 px-2 max-w-[165px]">
                              <div className="font-semibold text-slate-800 truncate" title={asset.locationSummary}>
                                {asset.locationSummary}
                              </div>
                              <div className="text-[10px] text-slate-500 capitalize truncate">
                                {asset.deviceTarget} · Fit: {asset.fitMode}
                              </div>
                            </td>

                            <td className="py-2.5 px-2 whitespace-nowrap">
                              <div className="font-bold">
                                <span
                                  className={
                                    asset.status === 'Active'
                                      ? 'text-[#07834B]'
                                      : asset.status === 'Archived'
                                      ? 'text-slate-500'
                                      : 'text-amber-700'
                                  }
                                >
                                  {asset.status}
                                </span>
                                {asset.hasUnpublishedDraft && (
                                  <span className="text-amber-700 font-semibold"> · Draft</span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                {new Date(asset.updatedAt).toLocaleDateString('en-IN')}
                              </div>
                            </td>

                            <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewAsset(asset)}
                                  title="Preview Media"
                                  className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {canManage && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(asset)}
                                    title="Edit / Replace / Optimize"
                                    className="px-2 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    Edit
                                  </button>
                                )}
                                {canPublish && asset.hasUnpublishedDraft && (
                                  <button
                                    type="button"
                                    disabled={busyAssetId === asset.id}
                                    onClick={() => void handlePublishDraft(asset)}
                                    title="Publish Draft Live"
                                    className="px-2 py-1.5 rounded bg-[#07834B] text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Send className="w-3 h-3" />
                                    Publish
                                  </button>
                                )}
                                {canDelete && asset.status !== 'Archived' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenDeleteModal(asset)}
                                    title="Archive or Delete"
                                    className="p-1.5 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {pagedAssets.map((asset) => {
                    const guide = getMediaSizeGuideByKey(asset.categoryKey, sizeGuide);
                    return (
                      <div
                        key={asset.id}
                        className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewAsset(asset)}
                          className="aspect-[4/3] bg-slate-100 border-b border-slate-200 overflow-hidden flex items-center justify-center cursor-pointer"
                        >
                          {asset.assetType === 'video' ? (
                            <Film className="w-8 h-8 text-[#0B2D5C]" />
                          ) : (
                            <img
                              src={asset.thumbnailUrl || asset.url}
                              alt={asset.name}
                              loading="lazy"
                              onLoad={(e) =>
                                handleReportNaturalDimensions(
                                  asset,
                                  e.currentTarget.naturalWidth,
                                  e.currentTarget.naturalHeight
                                )
                              }
                              className={`w-full h-full ${resolveMediaFitObjectClass(asset.fitMode)}`}
                            />
                          )}
                        </button>
                        <div className="p-3 flex-1 flex flex-col justify-between gap-2 text-xs">
                          <div>
                            <div className="font-bold text-slate-900 truncate" title={asset.name}>
                              {asset.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {asset.pageLabel} · {guide.label}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-700 mt-1.5">
                              Actual:{' '}
                              {asset.actualWidth && asset.actualHeight
                                ? `${asset.actualWidth}×${asset.actualHeight} (${asset.aspectRatio})`
                                : 'Pending'}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              Rec: {guide.recommendedWidth}×{guide.recommendedHeight} · {formatFileSize(asset.fileSizeBytes)}
                            </div>
                            <div className="text-[11px] mt-1">
                              {renderValidationStatusText(asset)} ·{' '}
                              <span className="text-slate-600">{asset.status}</span>
                            </div>
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(asset)}
                                className="flex-1 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-800 cursor-pointer"
                              >
                                Edit / Replace
                              </button>
                            )}
                            {canDelete && asset.status !== 'Archived' && (
                              <button
                                type="button"
                                onClick={() => void handleOpenDeleteModal(asset)}
                                className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs bg-slate-50">
                  <span className="font-mono tabular-nums text-slate-600">
                    Page {pageIdx} of {totalPages} ({filteredAssets.length} items)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pageIdx <= 1}
                      onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={pageIdx >= totalPages}
                      onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DEDICATED VIDEO LIBRARY */}
          {activeTab === 'videos' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0B2D5C]">Video Library &amp; Playback Manager</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Manage MP4/WEBM hero videos, promotional reels, mobile 9:16 variants, poster thumbnails, and product demonstration videos.
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVideoAsset(null);
                      setVideoEditorOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#07834B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Upload New Video
                  </button>
                )}
              </div>

              {videoAssets.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 space-y-3">
                  <Film className="w-8 h-8 text-slate-300 mx-auto" />
                  <div>
                    No website videos uploaded yet. Upload a Hero Video (1920×1080), Promotional Video, Mobile 9:16 Video, or Product Demo Video.
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVideoAsset(null);
                        setVideoEditorOpen(true);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-bold cursor-pointer"
                    >
                      Upload First Website Video
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-4">Video &amp; Poster</th>
                        <th className="py-2.5 px-3">Resolution &amp; Aspect</th>
                        <th className="py-2.5 px-3">Duration &amp; Format</th>
                        <th className="py-2.5 px-3">Location &amp; Devices</th>
                        <th className="py-2.5 px-3">Playback Config</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {videoAssets.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-16 h-11 rounded bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center">
                                {v.videoConfig?.posterUrl || v.thumbnailUrl ? (
                                  <img
                                    src={v.videoConfig?.posterUrl || v.thumbnailUrl}
                                    alt={v.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Film className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900">{v.name}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  Uploaded {new Date(v.uploadedAt).toLocaleDateString('en-IN')}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums">
                            <div className="font-bold text-slate-900">
                              {v.actualWidth && v.actualHeight
                                ? `${v.actualWidth} × ${v.actualHeight} px`
                                : 'Pending'}
                            </div>
                            <div className="text-[11px] text-slate-500">Ratio: {v.aspectRatio}</div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums">
                            <div className="font-bold text-slate-800">
                              {v.videoConfig?.durationSeconds ? `${v.videoConfig.durationSeconds}s` : '—'} ·{' '}
                              {v.fileType}
                            </div>
                            <div className="text-[11px] text-slate-500">{formatFileSize(v.fileSizeBytes)}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-800">{v.pageLabel}</div>
                            <div className="text-[11px] text-slate-500">
                              {v.videoConfig?.showDesktop ? 'Desktop' : ''}{' '}
                              {v.videoConfig?.showDesktop && v.videoConfig?.showMobile ? '· ' : ''}
                              {v.videoConfig?.showMobile ? 'Mobile' : ''}
                              {v.videoConfig?.mobileVideoUrl ? ' (9:16 variant attached)' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600">
                            {v.videoConfig?.autoplay ? 'Autoplay' : 'Manual'} ·{' '}
                            {v.videoConfig?.muted ? 'Muted' : 'Sound'} ·{' '}
                            {v.videoConfig?.loop ? 'Loop' : 'Once'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewAsset(v)}
                                className="p-1.5 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(v)}
                                  className="px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-800 cursor-pointer"
                                >
                                  Configure / Replace
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleOpenDeleteModal(v)}
                                  className="p-1.5 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PAGE-WISE MEDIA MANAGEMENT */}
          {activeTab === 'pages' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-2 space-y-1 self-start">
                <div className="px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Website Pages &amp; Sections
                </div>
                {MEDIA_PAGE_BUCKETS.map((b) => {
                  const selected = selectedPageBucket === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      data-testid={`page-bucket-${b.key}`}
                      onClick={() => setSelectedPageBucket(b.key)}
                      className={`w-full px-3 py-2.5 rounded-lg text-left text-xs flex items-center justify-between cursor-pointer ${
                        selected
                          ? 'bg-[#0B2D5C] text-white font-bold'
                          : 'text-slate-700 hover:bg-slate-100 font-semibold'
                      }`}
                    >
                      <span className="truncate">{b.label}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          selected ? 'text-emerald-300' : 'text-slate-500'
                        }`}
                      >
                        {pageBucketCounts[b.key] || 0}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-9 bg-white border border-slate-200 rounded-xl overflow-hidden">
                {(() => {
                  const meta =
                    MEDIA_PAGE_BUCKETS.find((b) => b.key === selectedPageBucket) || MEDIA_PAGE_BUCKETS[0];
                  return (
                    <>
                      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0B2D5C]">{meta.label}</h3>
                          <p className="text-xs text-slate-600 mt-0.5">{meta.description}</p>
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingImageAsset(null);
                              setImageEditorOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Upload to {meta.shortLabel}
                          </button>
                        )}
                      </div>

                      {pageBucketAssets.length === 0 ? (
                        <div className="p-10 text-center text-xs text-slate-500">
                          No media assets are currently mapped to {meta.label}.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {pageBucketAssets.map((asset) => {
                            const guide = getMediaSizeGuideByKey(asset.categoryKey, sizeGuide);
                            return (
                              <div
                                key={asset.id}
                                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewAsset(asset)}
                                    className="w-20 h-14 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                                  >
                                    {asset.assetType === 'video' ? (
                                      <Film className="w-5 h-5 text-[#0B2D5C]" />
                                    ) : brokenThumbIds[asset.id] ? (
                                      <ImageOff className="w-5 h-5 text-slate-400" />
                                    ) : (
                                      <img
                                        src={asset.thumbnailUrl || asset.url}
                                        alt={asset.name}
                                        loading="lazy"
                                        onError={() =>
                                          setBrokenThumbIds((prev) => ({ ...prev, [asset.id]: true }))
                                        }
                                        onLoad={(e) =>
                                          handleReportNaturalDimensions(
                                            asset,
                                            e.currentTarget.naturalWidth,
                                            e.currentTarget.naturalHeight
                                          )
                                        }
                                        className={`w-full h-full ${resolveMediaFitObjectClass(asset.fitMode)}`}
                                      />
                                    )}
                                  </button>
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-900 truncate">
                                      {asset.name}
                                    </div>
                                    <div className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                                      Actual:{' '}
                                      {asset.actualWidth && asset.actualHeight
                                        ? `${asset.actualWidth}×${asset.actualHeight} px (${asset.aspectRatio})`
                                        : 'Pending'}{' '}
                                      · Rec: {guide.recommendedWidth}×{guide.recommendedHeight} px ·{' '}
                                      {formatFileSize(asset.fileSizeBytes)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                      {asset.locationSummary} · {renderValidationStatusText(asset)}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewAsset(asset)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                  >
                                    Preview
                                  </button>
                                  {canManage && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(asset)}
                                      className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] text-white text-[11px] font-bold hover:opacity-95 cursor-pointer"
                                    >
                                      Replace / Edit
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 4: EDITABLE SIZE GUIDE */}
          {activeTab === 'size-guide' && (
            <MediaSizeGuidePanel
              guide={sizeGuide}
              canManage={canManage}
              onSave={async (items) => {
                const updated = await api.updateMediaSizeGuide(items);
                setSizeGuide(updated);
                notify('Saved Recommended Media Size Guide.');
              }}
              onReset={async () => {
                const reset = await api.resetMediaSizeGuide();
                setSizeGuide(reset);
                notify('Restored default Recommended Media Size Guide.');
              }}
            />
          )}

          {/* TAB 5: HISTORY & BACKUP */}
          {activeTab === 'history' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-extrabold text-[#0B2D5C]">
                  Media Replacement History, Original Backups &amp; One-Click Restore
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Every image/video upload and replacement is versioned with actor attribution and one-click rollback across all linked pages.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Preview &amp; Media Asset</th>
                      <th className="py-2.5 px-3">Version &amp; Dimensions</th>
                      <th className="py-2.5 px-3">Location &amp; Change Note</th>
                      <th className="py-2.5 px-3">Admin / Timestamp</th>
                      <th className="py-2.5 px-4 text-right">Restore</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allVersionEvents.slice(0, 80).map(({ asset, version, isLatest }) => (
                      <tr key={version.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={version.thumbnailUrl || version.url}
                              alt={asset.name}
                              loading="lazy"
                              className="w-12 h-9 object-contain bg-slate-100 border border-slate-200 rounded shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate max-w-[220px]">
                                {asset.name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {version.fileType} · {formatFileSize(version.fileSizeBytes)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            v{version.versionNumber}{' '}
                            {isLatest && <span className="text-[#07834B]">· Live</span>}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {version.actualWidth && version.actualHeight
                              ? `${version.actualWidth}×${version.actualHeight} (${version.aspectRatio})`
                              : 'Unmeasured'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="text-slate-800 font-semibold truncate">
                            {version.pageOrLocation || asset.locationSummary}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{version.note || '—'}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{version.changedBy}</div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            {new Date(version.changedAt).toLocaleString('en-IN')}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {isLatest ? (
                            <span className="text-[11px] font-bold text-[#07834B]">Active Version</span>
                          ) : canPublish ? (
                            <button
                              type="button"
                              disabled={busyAssetId === asset.id}
                              onClick={() => void handleRestoreVersion(asset, version.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0B2D5C] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-95 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore Previous Version
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Read-only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Preview Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl w-full max-w-3xl overflow-hidden border border-slate-200 shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#0B2D5C] truncate">{previewAsset.name}</h3>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {previewAsset.actualWidth && previewAsset.actualHeight
                    ? `${previewAsset.actualWidth} × ${previewAsset.actualHeight} px (${previewAsset.aspectRatio})`
                    : 'Dimensions pending'}{' '}
                  · {previewAsset.fileType} · {formatFileSize(previewAsset.fileSizeBytes)} ·{' '}
                  {previewAsset.locationSummary}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 bg-slate-100 flex items-center justify-center max-h-[65vh] overflow-auto">
              {previewAsset.assetType === 'video' ? (
                <video
                  src={previewAsset.url}
                  poster={previewAsset.videoConfig?.posterUrl}
                  controls
                  className="max-h-[55vh] rounded-lg bg-black"
                />
              ) : (
                <img
                  src={previewAsset.url}
                  alt={previewAsset.altText || previewAsset.name}
                  className="max-h-[55vh] object-contain rounded-lg bg-white border border-slate-200"
                />
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs bg-white">
              <span className="font-mono text-[11px] text-slate-500 truncate max-w-md">{previewAsset.url}</span>
              <div className="flex items-center gap-2">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewAsset;
                      setPreviewAsset(null);
                      handleOpenEdit(target);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0B2D5C] text-white font-bold cursor-pointer"
                  >
                    Edit / Replace
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewAsset(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Safe Deletion / Archive Dependency Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl w-full max-w-lg border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#0B2D5C]">
                Archive or Remove Media Asset
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="font-bold text-slate-900">{deleteTarget.name}</div>
              {deleteLoading ? (
                <div className="py-4 text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Checking live website, product, testimonial &amp; invoice dependencies…
                </div>
              ) : deleteSafety && !deleteSafety.canHardDelete ? (
                <div
                  data-testid="media-delete-dependency-warning"
                  className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2"
                >
                  <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Permanent Deletion Blocked — Active Dependencies Found
                  </div>
                  <p className="leading-relaxed">{deleteSafety.warningMessage}</p>
                  <div className="max-h-32 overflow-y-auto pt-1 space-y-1 text-[11px] font-mono">
                    {deleteSafety.dependencies.map((d, i) => (
                      <div key={i}>
                        • [{d.pageLabel}] {d.label}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                  No active website, product, testimonial, or invoice references found. You can safely archive or permanently delete this asset.
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="media-archive-confirm-btn"
                  disabled={deleteBusy || deleteLoading}
                  onClick={() => void handleConfirmRemove('archive')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0B2D5C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  Archive Safely
                </button>
                {deleteSafety?.canHardDelete && (
                  <button
                    type="button"
                    data-testid="media-delete-confirm-btn"
                    disabled={deleteBusy || deleteLoading}
                    onClick={() => void handleConfirmRemove('delete')}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Permanently
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <MediaImageEditorModal
        isOpen={imageEditorOpen}
        asset={editingImageAsset}
        sizeGuide={sizeGuide}
        canPublish={canPublish}
        defaultPageBucket={activeTab === 'pages' ? selectedPageBucket : 'home'}
        onClose={() => setImageEditorOpen(false)}
        onSaved={handleAfterEditorSaved}
      />

      <MediaVideoEditorModal
        isOpen={videoEditorOpen}
        asset={editingVideoAsset}
        sizeGuide={sizeGuide}
        canPublish={canPublish}
        defaultPageBucket={activeTab === 'pages' ? selectedPageBucket : 'home'}
        onClose={() => setVideoEditorOpen(false)}
        onSaved={handleAfterEditorSaved}
      />
    </div>
  );
};
