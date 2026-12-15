import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Film,
  History,
  Info,
  Pencil,
  RefreshCw,
  Upload,
  AlertTriangle,
  Power,
} from 'lucide-react';
import type {
  CinematicVideoAuditEntry,
  CinematicVideoPageConfig,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  formatVideoDuration,
  formatVideoFileSize,
} from '../../../utils/cinematicVideos';
import { CinematicVideoEditorModal } from './CinematicVideoEditorModal';
import { invalidateCinematicVideoCache } from '../../common/CinematicHeroVideoLayer';

interface CinematicVideoManagementSuiteProps {
  canManage: boolean;
}

export const CinematicVideoManagementSuite: React.FC<CinematicVideoManagementSuiteProps> = ({
  canManage,
}) => {
  const [pages, setPages] = useState<CinematicVideoPageConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<CinematicVideoAuditEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [showAuditPanel, setShowAuditPanel] = useState<boolean>(false);

  const [editorState, setEditorState] = useState<{
    page: CinematicVideoPageConfig;
    initialTab: 'controls' | 'mobile_schedule' | 'history';
    focusUpload: boolean;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getAdminCinematicVideos();
      setPages(res.pages);
      setAuditLogs(res.auditLogs);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Cinematic Background Video settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const primaryPages = useMemo(
    () => pages.filter((p) => p.pageCategory === 'primary'),
    [pages]
  );
  const expandablePages = useMemo(
    () => pages.filter((p) => p.pageCategory === 'expandable'),
    [pages]
  );

  const stats = useMemo(() => {
    const activeCount = pages.filter((p) => p.publishedSnapshot?.enabled && p.publishedSnapshot.videos.length > 0).length;
    const totalVideos = pages.reduce((sum, p) => sum + (p.videos?.length || 0), 0);
    const draftCount = pages.filter((p) => p.hasUnpublishedDraft).length;
    return { activeCount, totalVideos, draftCount, expandableCount: expandablePages.length };
  }, [pages, expandablePages.length]);

  const handleQuickToggle = async (page: CinematicVideoPageConfig) => {
    if (!canManage) return;
    setErrorMsg(null);
    setToastMsg(null);
    const nextEnabled = !page.enabled;
    if (nextEnabled && page.videos.length === 0) {
      // Open editor directly so Super Admin can upload a video for this expandable page
      setEditorState({ page, initialTab: 'controls', focusUpload: true });
      return;
    }
    setTogglingKey(page.pageKey);
    try {
      const updated = await api.toggleCinematicVideoPage(page.pageKey, nextEnabled);
      invalidateCinematicVideoCache(page.pageKey);
      setPages((prev) => prev.map((p) => (p.pageKey === updated.pageKey ? updated : p)));
      setToastMsg(
        `${nextEnabled ? 'Enabled' : 'Disabled'} cinematic background video on ${page.pageLabel}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update page status.');
    } finally {
      setTogglingKey(null);
    }
  };

  const renderPageCard = (page: CinematicVideoPageConfig) => {
    const activeVideo =
      page.videos.find((v) => v.id === page.activeVideoId) || page.videos[0] || null;
    const isLive = Boolean(page.publishedSnapshot?.enabled && page.publishedSnapshot.videos.length > 0);
    const statusText = page.hasUnpublishedDraft
      ? 'Draft Pending Publish'
      : isLive
      ? 'Live on Website'
      : page.videos.length > 0
      ? 'Disabled'
      : 'Ready to Configure';

    const statusColor = page.hasUnpublishedDraft
      ? 'text-amber-700'
      : isLive
      ? 'text-emerald-700'
      : 'text-slate-500';

    return (
      <div
        key={page.pageKey}
        data-testid={`cinematic-page-card-${page.pageKey}`}
        className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300"
      >
        {/* Thumbnail / Poster Frame */}
        <div className="relative aspect-video w-full overflow-hidden bg-[#0B162C]">
          {activeVideo?.posterUrl ? (
            <img
              src={activeVideo.posterUrl}
              alt={`${page.pageLabel} cinematic background poster`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B162C] to-slate-800 px-4 text-center text-slate-300">
              <Film className="h-8 w-8 text-slate-400" />
              <span className="mt-2 text-xs font-medium">No video uploaded yet</span>
            </div>
          )}

          {/* Subtle dark bottom gradient for card title readability */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent p-3.5 pt-10 text-white">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold tracking-tight">{page.pageLabel}</h4>
              <span className="text-[11px] font-medium text-slate-200 tabular-nums">
                {page.videos.length} video{page.videos.length === 1 ? '' : 's'}
              </span>
            </div>
            {activeVideo && (
              <p className="mt-0.5 truncate text-[11px] text-slate-300">
                {activeVideo.title}
              </p>
            )}
          </div>
        </div>

        {/* Metadata & Controls */}
        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold ${statusColor}`}>{statusText}</span>
              <button
                type="button"
                disabled={!canManage || togglingKey === page.pageKey}
                onClick={() => handleQuickToggle(page)}
                data-testid={`toggle-cinematic-${page.pageKey}`}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                  page.enabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Power className="h-3 w-3" />
                {togglingKey === page.pageKey
                  ? 'Updating...'
                  : page.enabled
                  ? 'Enabled'
                  : 'Disabled'}
              </button>
            </div>

            {/* Real Measured Video Specs (Zero-Pill dot-separated row) */}
            {activeVideo ? (
              <div className="mt-3 space-y-1 text-xs text-slate-600 tabular-nums">
                <p className="truncate font-medium text-slate-800" title={activeVideo.desktopVideo.fileName}>
                  {activeVideo.desktopVideo.fileName}
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeVideo.desktopVideo.width && activeVideo.desktopVideo.height
                    ? `${activeVideo.desktopVideo.width}×${activeVideo.desktopVideo.height}`
                    : 'Unmeasured'}{' '}
                  · {activeVideo.desktopVideo.aspectRatio} ·{' '}
                  {formatVideoDuration(activeVideo.desktopVideo.durationSec)} ·{' '}
                  {formatVideoFileSize(activeVideo.desktopVideo.fileSizeBytes)}
                </p>
                <p className="text-[11px] text-slate-400">
                  Updated {new Date(page.updatedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · {page.updatedBy}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                Independent background video slot ready for {page.pageLabel}. Upload an MP4 or WEBM clip to activate.
              </p>
            )}
          </div>

          {/* Action Row */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() =>
                setEditorState({ page, initialTab: 'controls', focusUpload: false })
              }
              data-testid={`edit-cinematic-${page.pageKey}`}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#0B162C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {activeVideo ? (
                <>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit & Preview
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Configure Video
                </>
              )}
            </button>

            {canManage && activeVideo && (
              <button
                type="button"
                onClick={() =>
                  setEditorState({ page, initialTab: 'controls', focusUpload: true })
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                title="Replace Video"
              >
                <Upload className="h-3.5 w-3.5" />
                Replace
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setEditorState({ page, initialTab: 'history', focusUpload: false })
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="Version History & Restore"
            >
              <History className="h-3.5 w-3.5" />
              {page.history?.length || 0}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Website Management · Page-Wise Hero Media
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-[#0B162C]">
            Cinematic Background Videos
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Control independent full-bleed background videos displayed behind hero headings, descriptions, and CTAs across KitchKraft website pages. All uploaded videos and posters sync automatically with the Website Media Library.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAuditPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition ${
              showAuditPanel
                ? 'border-[#0B162C] bg-[#0B162C] text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Activity Log ({auditLogs.length})
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Feedback Notices */}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {toastMsg && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Live Video Pages</p>
          <p className="mt-1 text-2xl font-bold text-[#0B162C] tabular-nums">
            {stats.activeCount} <span className="text-sm font-normal text-slate-400">/ {pages.length}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Managed Videos</p>
          <p className="mt-1 text-2xl font-bold text-[#0B162C] tabular-nums">{stats.totalVideos}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pending Drafts</p>
          <p className="mt-1 text-2xl font-bold text-[#0B162C] tabular-nums">{stats.draftCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Expandable Pages Ready</p>
          <p className="mt-1 text-2xl font-bold text-[#0B162C] tabular-nums">
            {stats.expandableCount}
          </p>
        </div>
      </div>

      {/* Recommended Specs Strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B162C]">
          <Info className="h-3.5 w-3.5 text-emerald-700" />
          Recommended Background Video Standards:
        </span>
        <span className="tabular-nums">
          <strong>Desktop:</strong> 3840×2160 4K (16:9) · MP4/WEBM · 8–20s · 24–30 FPS · Under 50 MB
        </span>
        <span className="tabular-nums">
          <strong>Mobile:</strong> 1080×1920 (9:16) or Poster Fallback · Under 10 MB
        </span>
      </div>

      {/* Audit Log Panel (Collapsible) */}
      {showAuditPanel && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-[#0B162C] mb-3">
            Cinematic Video Audit History
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No activity logged yet.</p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
              {auditLogs.slice(0, 25).map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-semibold text-[#0B162C]">{log.action}</span> ·{' '}
                    <span className="text-slate-700">{log.details}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {log.actor} · {new Date(log.timestamp).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {loading && pages.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading page-wise cinematic background videos...
        </div>
      ) : (
        <>
          {/* Section 1: Primary Enabled Pages */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B162C]">
                  Primary Cinematic Pages
                </h3>
                <p className="text-xs text-slate-500">
                  Home Page, Ice Cream Machinery, and Industrial Machinery hero backgrounds.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Eye className="h-3.5 w-3.5" />
                Independent video & display controls per page
              </span>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {primaryPages.map(renderPageCard)}
            </div>
          </div>

          {/* Section 2: Expandable Website Pages */}
          <div className="pt-2">
            <div className="mb-3">
              <h3 className="text-base font-bold text-[#0B162C]">
                Expandable Website Pages
              </h3>
              <p className="text-xs text-slate-500">
                Enable cinematic background videos for About Us, Products, 3D Showroom, or Contact Us anytime without code changes.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              {expandablePages.map(renderPageCard)}
            </div>
          </div>
        </>
      )}

      {/* Full Video Editor Modal */}
      {editorState && (
        <CinematicVideoEditorModal
          page={editorState.page}
          initialTab={editorState.initialTab}
          focusUpload={editorState.focusUpload}
          onClose={() => setEditorState(null)}
          onUpdated={(updatedPage, msg) => {
            setPages((prev) =>
              prev.map((p) => (p.pageKey === updatedPage.pageKey ? updatedPage : p))
            );
            setToastMsg(msg);
            loadData();
          }}
        />
      )}
    </div>
  );
};
