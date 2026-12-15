import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Film,
  History,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sliders,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CinematicVideoDeviceMode,
  CinematicVideoDisplaySettings,
  CinematicVideoItem,
  CinematicVideoOverlayStyle,
  CinematicVideoPageConfig,
  CinematicVideoPublicPagePayload,
  CinematicVideoStatus,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  CINEMATIC_VIDEO_RECOMMENDED_SPECS,
  DEFAULT_CINEMATIC_DISPLAY_SETTINGS,
  formatVideoDuration,
  formatVideoFileSize,
  validateCinematicVideoMetadata,
} from '../../../utils/cinematicVideos';
import {
  CinematicVideoPreviewFrame,
  PreviewViewportMode,
} from './CinematicVideoPreviewFrame';
import { invalidateCinematicVideoCache } from '../../common/CinematicHeroVideoLayer';

interface CinematicVideoEditorModalProps {
  page: CinematicVideoPageConfig;
  initialTab?: 'controls' | 'mobile_schedule' | 'history';
  focusUpload?: boolean;
  onClose: () => void;
  onUpdated: (updatedPage: CinematicVideoPageConfig, message: string) => void;
}

export const CinematicVideoEditorModal: React.FC<CinematicVideoEditorModalProps> = ({
  page,
  initialTab = 'controls',
  focusUpload = false,
  onClose,
  onUpdated,
}) => {
  const [enabled, setEnabled] = useState<boolean>(page.enabled);
  const [rotationEnabled, setRotationEnabled] = useState<boolean>(page.rotationEnabled);
  const [rotationIntervalSec, setRotationIntervalSec] = useState<number>(
    page.rotationIntervalSec || 12
  );
  const [videos, setVideos] = useState<CinematicVideoItem[]>(() =>
    JSON.parse(JSON.stringify(page.videos || []))
  );
  const [activeVideoId, setActiveVideoId] = useState<string | null>(
    page.activeVideoId || page.videos[0]?.id || null
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(
    page.activeVideoId || page.videos[0]?.id || null
  );

  const [rightTab, setRightTab] = useState<'controls' | 'mobile_schedule' | 'history'>(initialTab);
  const [viewport, setViewport] = useState<PreviewViewportMode>('desktop');
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [optimizeOnUpload, setOptimizeOnUpload] = useState<boolean>(true);
  const [changeNote, setChangeNote] = useState<string>('');

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingLabel, setUploadingLabel] = useState<string>('');
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | 'restore' | 'delete' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingDeleteVideo, setPendingDeleteVideo] = useState<CinematicVideoItem | null>(null);

  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const addNewInputRef = useRef<HTMLInputElement | null>(null);

  const selectedVideo = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) || videos[0] || null,
    [videos, selectedVideoId]
  );

  const desktopSpecCheck = useMemo(() => {
    if (!selectedVideo?.desktopVideo) return null;
    return validateCinematicVideoMetadata(selectedVideo.desktopVideo, 'desktop');
  }, [selectedVideo?.desktopVideo]);

  const mobileSpecCheck = useMemo(() => {
    if (!selectedVideo?.mobileVideo) return null;
    return validateCinematicVideoMetadata(selectedVideo.mobileVideo, 'mobile');
  }, [selectedVideo?.mobileVideo]);

  const draftPreviewPayload: CinematicVideoPublicPagePayload = useMemo(
    () => ({
      pageKey: page.pageKey,
      enabled,
      rotationEnabled,
      rotationIntervalSec,
      activeVideoId: selectedVideo?.id || activeVideoId,
      videos: videos.map((v) => ({
        ...v,
        // Ensure selected draft item renders in preview even while still marked draft
        status: v.id === selectedVideo?.id && v.status === 'draft' ? 'published' : v.status,
      })),
      updatedAt: new Date().toISOString(),
    }),
    [page.pageKey, enabled, rotationEnabled, rotationIntervalSec, activeVideoId, selectedVideo?.id, videos]
  );

  const publishedPreviewPayload: CinematicVideoPublicPagePayload | null = useMemo(() => {
    if (!page.publishedSnapshot) return null;
    return {
      pageKey: page.pageKey,
      enabled: page.publishedSnapshot.enabled,
      rotationEnabled: page.publishedSnapshot.rotationEnabled,
      rotationIntervalSec: page.publishedSnapshot.rotationIntervalSec,
      activeVideoId: page.publishedSnapshot.activeVideoId,
      videos: page.publishedSnapshot.videos,
      updatedAt: page.publishedSnapshot.publishedAt,
    };
  }, [page]);

  const updateSelectedVideo = (updater: (v: CinematicVideoItem) => CinematicVideoItem) => {
    if (!selectedVideo) return;
    setVideos((prev) => prev.map((item) => (item.id === selectedVideo.id ? updater(item) : item)));
  };

  const updateSelectedDisplay = <K extends keyof CinematicVideoDisplaySettings>(
    key: K,
    value: CinematicVideoDisplaySettings[K]
  ) => {
    updateSelectedVideo((item) => ({
      ...item,
      display: {
        ...item.display,
        [key]: value,
      },
    }));
  };

  const handleVideoFileUpload = async (
    file: File | undefined,
    mode: 'replace_desktop' | 'replace_mobile' | 'add_new'
  ) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusNotice(null);
    const target = mode === 'replace_mobile' ? 'mobile' : 'desktop';
    setUploadingLabel(
      mode === 'add_new'
        ? `Uploading "${file.name}"...`
        : mode === 'replace_mobile'
        ? `Uploading Mobile Video "${file.name}"...`
        : `Uploading Desktop Video "${file.name}"...`
    );
    setUploadProgress(5);

    try {
      const meta = await api.uploadCinematicVideoFile(
        file,
        { optimize: optimizeOnUpload && file.name.toLowerCase().endsWith('.mp4'), target },
        (pct) => setUploadProgress(pct)
      );

      if (mode === 'add_new' || !selectedVideo) {
        const newId = `cin-${page.pageKey}-${Date.now()}`;
        const newItem: CinematicVideoItem = {
          id: newId,
          title: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
          description: '',
          desktopVideo: meta,
          mobileVideo: null,
          posterUrl: videos[0]?.posterUrl || '',
          posterFileName: videos[0]?.posterFileName || '',
          display: { ...DEFAULT_CINEMATIC_DISPLAY_SETTINGS },
          priority: videos.length + 1,
          status: 'published',
          scheduleEnabled: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          updatedBy: 'Super Admin',
        };
        setVideos((prev) => [...prev, newItem]);
        setSelectedVideoId(newId);
        if (!activeVideoId) setActiveVideoId(newId);
        if (!enabled) setEnabled(true);
        setStatusNotice(
          `Uploaded "${meta.fileName}" (${meta.width || '?'}×${meta.height || '?'}px · ${formatVideoDuration(meta.durationSec)} · ${formatVideoFileSize(meta.fileSizeBytes)}). Publish Live or Save Draft to persist.`
        );
      } else if (mode === 'replace_desktop') {
        updateSelectedVideo((item) => ({
          ...item,
          desktopVideo: meta,
          updatedAt: new Date().toISOString(),
        }));
        setStatusNotice(
          `Replaced desktop video with "${meta.fileName}" (${meta.width || '?'}×${meta.height || '?'}px · ${formatVideoDuration(meta.durationSec)}). Click Publish Live to apply.`
        );
      } else {
        updateSelectedVideo((item) => ({
          ...item,
          mobileVideo: meta,
          display: {
            ...item.display,
            deviceMode: 'separate_desktop_mobile',
          },
          updatedAt: new Date().toISOString(),
        }));
        setStatusNotice(
          `Uploaded dedicated mobile video "${meta.fileName}" (${meta.width || '?'}×${meta.height || '?'}px). Device behavior switched to Separate Desktop & Mobile.`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Video upload failed.');
    } finally {
      setUploadProgress(null);
      setUploadingLabel('');
    }
  };

  const handlePosterUpload = async (file: File | undefined) => {
    if (!file || !selectedVideo) return;
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const poster = await api.uploadCinematicPoster({
        fileName: file.name,
        dataBase64: dataUrl,
      });
      updateSelectedVideo((item) => ({
        ...item,
        posterUrl: poster.url,
        posterFileName: poster.fileName,
      }));
      setStatusNotice(`Poster image "${poster.fileName}" uploaded (${formatVideoFileSize(poster.fileSizeBytes)}).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Poster upload failed.');
    }
  };

  const handleSave = async (mode: 'draft' | 'publish') => {
    setErrorMsg(null);
    setStatusNotice(null);
    if (enabled && videos.length === 0) {
      setErrorMsg('Upload at least one MP4/WEBM video before enabling this page.');
      return;
    }
    setSavingMode(mode);
    try {
      const updated = await api.saveCinematicVideoPage(page.pageKey, {
        enabled,
        rotationEnabled,
        rotationIntervalSec,
        activeVideoId: activeVideoId || videos[0]?.id || null,
        videos,
        mode,
        changeNote: changeNote.trim() || undefined,
      });
      if (mode === 'publish') {
        invalidateCinematicVideoCache(page.pageKey);
      }
      onUpdated(
        updated,
        mode === 'publish'
          ? `Published live cinematic background video for ${page.pageLabel}.`
          : `Saved unpublished draft for ${page.pageLabel}.`
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save changes.');
    } finally {
      setSavingMode(null);
    }
  };

  const handleRestoreVersion = async (historyId: string, versionNumber: number) => {
    setErrorMsg(null);
    setSavingMode('restore');
    try {
      const updated = await api.restoreCinematicVideoVersion(page.pageKey, historyId);
      invalidateCinematicVideoCache(page.pageKey);
      onUpdated(updated, `Restored ${page.pageLabel} to Version #${versionNumber}.`);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to restore previous version.');
    } finally {
      setSavingMode(null);
    }
  };

  const handleConfirmDeleteVideo = async () => {
    if (!pendingDeleteVideo) return;
    setErrorMsg(null);
    setSavingMode('delete');
    const idToDelete = pendingDeleteVideo.id;
    const isServerPersisted = page.videos.some((v) => v.id === idToDelete);

    try {
      if (isServerPersisted) {
        const res = await api.deleteCinematicVideo(page.pageKey, idToDelete, true);
        invalidateCinematicVideoCache(page.pageKey);
        setVideos(res.page.videos);
        setActiveVideoId(res.page.activeVideoId);
        setSelectedVideoId(res.page.activeVideoId || res.page.videos[0]?.id || null);
        setEnabled(res.page.enabled);
        onUpdated(res.page, `Removed "${pendingDeleteVideo.title}" from ${page.pageLabel}.`);
      } else {
        const remaining = videos.filter((v) => v.id !== idToDelete);
        setVideos(remaining);
        if (activeVideoId === idToDelete) setActiveVideoId(remaining[0]?.id || null);
        if (selectedVideoId === idToDelete) setSelectedVideoId(remaining[0]?.id || null);
      }
      setPendingDeleteVideo(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remove video.');
    } finally {
      setSavingMode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit Cinematic Background Video — ${page.pageLabel}`}
    >
      <div className="flex max-h-[94vh] w-full max-w-[1320px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Sticky Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0B162C] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-emerald-300">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold leading-tight">
                {page.pageLabel} — Cinematic Background Video Editor
              </h3>
              <p className="text-xs text-slate-300">
                {page.hasUnpublishedDraft
                  ? 'Has unpublished draft changes'
                  : page.publishedSnapshot?.enabled
                  ? 'Live on website'
                  : 'Currently disabled on website'}{' '}
                · {videos.length} video{videos.length === 1 ? '' : 's'} configured
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-emerald-500"
              />
              Enable on {page.pageLabel}
            </label>

            <button
              type="button"
              disabled={savingMode !== null || uploadProgress !== null}
              onClick={() => handleSave('draft')}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingMode === 'draft' ? 'Saving Draft...' : 'Save as Draft'}
            </button>

            <button
              type="button"
              disabled={savingMode !== null || uploadProgress !== null}
              onClick={() => handleSave('publish')}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {savingMode === 'publish' ? 'Publishing...' : 'Publish Live'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
              aria-label="Close editor"
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
          </div>
        </div>

        {/* Banners */}
        {(errorMsg || statusNotice || uploadProgress !== null) && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-2.5 space-y-2">
            {uploadProgress !== null && (
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>{uploadingLabel}</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
            {errorMsg && (
              <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            {statusNotice && (
              <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{statusNotice}</span>
              </div>
            )}
          </div>
        )}

        {/* Main 2-Column Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left 7 cols: Live Preview + Video Playlist + Upload & Replace */}
          <div className="space-y-5 lg:col-span-7">
            <CinematicVideoPreviewFrame
              page={page}
              draftPayload={draftPreviewPayload}
              publishedPayload={publishedPreviewPayload}
              viewport={viewport}
              onViewportChange={setViewport}
              compareMode={compareMode}
              onCompareModeChange={setCompareMode}
            />

            {/* Multi-Video Library for this Page */}
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[#0B162C]">
                    Page Videos ({videos.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Manage multiple videos per page, select the active video, or enable optional rotation.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={optimizeOnUpload}
                      onChange={(e) => setOptimizeOnUpload(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#0B162C]"
                    />
                    Auto-optimize MP4 (Fast-Start)
                  </label>
                  <input
                    ref={addNewInputRef}
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    className="hidden"
                    onChange={(e) => {
                      handleVideoFileUpload(e.target.files?.[0], 'add_new');
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => addNewInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0B162C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Upload New Video
                  </button>
                </div>
              </div>

              {videos.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <Film className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No cinematic video configured for {page.pageLabel} yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Recommended Desktop: 3840×2160 4K (16:9) · MP4/WEBM · 8–20s · 24–30 FPS · Under 50 MB
                  </p>
                  <button
                    type="button"
                    onClick={() => addNewInputRef.current?.click()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload First Video
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {videos.map((item) => {
                    const isSelected = selectedVideo?.id === item.id;
                    const isPrimaryActive = activeVideoId === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedVideoId(item.id)}
                        className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition ${
                          isSelected
                            ? 'border-[#0B162C] bg-slate-50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-900">
                            {item.posterUrl ? (
                              <img
                                src={item.posterUrl}
                                alt={item.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-slate-400">
                                <Film className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-[#0B162C]">
                                {item.title}
                              </p>
                              {isPrimaryActive && (
                                <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                                  · Active
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500 tabular-nums">
                              {item.desktopVideo.fileName} ·{' '}
                              {item.desktopVideo.width && item.desktopVideo.height
                                ? `${item.desktopVideo.width}×${item.desktopVideo.height}`
                                : 'Unmeasured'}{' '}
                              · {formatVideoDuration(item.desktopVideo.durationSec)} ·{' '}
                              {formatVideoFileSize(item.desktopVideo.fileSizeBytes)} · Priority{' '}
                              {item.priority}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          {!isPrimaryActive && (
                            <button
                              type="button"
                              onClick={() => setActiveVideoId(item.id)}
                              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Set Active
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPendingDeleteVideo(item)}
                            className="rounded border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                            title="Delete video"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Video Media & Replacement Box */}
            {selectedVideo && (
              <div
                className={`rounded-lg border p-4 ${
                  focusUpload ? 'border-emerald-400 bg-emerald-50/30' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#0B162C]">
                    Selected Video Files & Metadata
                  </h4>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Recommended: {CINEMATIC_VIDEO_RECOMMENDED_SPECS.desktop.width}×
                    {CINEMATIC_VIDEO_RECOMMENDED_SPECS.desktop.height} · 16:9 · 8–20s · 24–30 FPS
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 mb-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Video Title
                    </label>
                    <input
                      type="text"
                      value={selectedVideo.title}
                      onChange={(e) =>
                        updateSelectedVideo((v) => ({ ...v, title: e.target.value }))
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#0B162C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Video Status
                    </label>
                    <select
                      value={selectedVideo.status}
                      onChange={(e) =>
                        updateSelectedVideo((v) => ({
                          ...v,
                          status: e.target.value as CinematicVideoStatus,
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0B162C] focus:outline-none"
                    >
                      <option value="published">Published (Live)</option>
                      <option value="scheduled">Scheduled Window</option>
                      <option value="draft">Draft Only</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {/* Desktop Video Replace */}
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-[#0B162C]">Desktop Video (16:9)</p>
                    <p className="mt-1 truncate text-[11px] text-slate-600 tabular-nums">
                      {selectedVideo.desktopVideo.width && selectedVideo.desktopVideo.height
                        ? `${selectedVideo.desktopVideo.width}×${selectedVideo.desktopVideo.height}px`
                        : 'Unmeasured'}{' '}
                      · {selectedVideo.desktopVideo.aspectRatio} ·{' '}
                      {formatVideoDuration(selectedVideo.desktopVideo.durationSec)} ·{' '}
                      {selectedVideo.desktopVideo.fps ? `${Math.round(selectedVideo.desktopVideo.fps)} FPS` : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {selectedVideo.desktopVideo.format} ·{' '}
                      {formatVideoFileSize(selectedVideo.desktopVideo.fileSizeBytes)}
                    </p>
                    <input
                      ref={desktopInputRef}
                      type="file"
                      accept="video/mp4,video/webm,.mp4,.webm"
                      className="hidden"
                      onChange={(e) => {
                        handleVideoFileUpload(e.target.files?.[0], 'replace_desktop');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => desktopInputRef.current?.click()}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Replace Desktop Video
                    </button>
                  </div>

                  {/* Mobile Video Upload */}
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-[#0B162C]">Mobile Video (Optional 9:16)</p>
                    {selectedVideo.mobileVideo ? (
                      <>
                        <p className="mt-1 truncate text-[11px] text-slate-600 tabular-nums">
                          {selectedVideo.mobileVideo.width}×{selectedVideo.mobileVideo.height}px ·{' '}
                          {formatVideoDuration(selectedVideo.mobileVideo.durationSec)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {selectedVideo.mobileVideo.format} ·{' '}
                          {formatVideoFileSize(selectedVideo.mobileVideo.fileSizeBytes)}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Not set — uses Desktop video or Poster based on Mobile settings.
                      </p>
                    )}
                    <input
                      ref={mobileInputRef}
                      type="file"
                      accept="video/mp4,video/webm,.mp4,.webm"
                      className="hidden"
                      onChange={(e) => {
                        handleVideoFileUpload(e.target.files?.[0], 'replace_mobile');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => mobileInputRef.current?.click()}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      {selectedVideo.mobileVideo ? 'Replace Mobile Video' : 'Upload Mobile Video'}
                    </button>
                  </div>

                  {/* Poster / Fallback Image */}
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-[#0B162C]">Poster / Fallback Image</p>
                    <p className="mt-1 truncate text-[11px] text-slate-600">
                      {selectedVideo.posterFileName || (selectedVideo.posterUrl ? 'Poster configured' : 'No poster image')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Shown instantly while buffering & for reduced motion
                    </p>
                    <input
                      ref={posterInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => {
                        handlePosterUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => posterInputRef.current?.click()}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      {selectedVideo.posterUrl ? 'Replace Poster' : 'Upload Poster'}
                    </button>
                  </div>
                </div>

                {/* Measured Validation Readout */}
                {desktopSpecCheck && (
                  <div
                    className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                      desktopSpecCheck.warnings.length === 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    <span className="font-semibold">Desktop Specs Check: </span>
                    {desktopSpecCheck.summary}
                    {mobileSpecCheck && mobileSpecCheck.warnings.length > 0 && (
                      <div className="mt-1">
                        <span className="font-semibold">Mobile Specs: </span>
                        {mobileSpecCheck.summary}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Change Note (Saved to Version History)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Adjusted navy overlay opacity for sharper hero CTA legibility"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0B162C] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right 5 cols: Display Settings / Mobile & Schedule / Version History */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white lg:col-span-5">
            <div className="flex border-b border-slate-200 bg-slate-50 px-2 pt-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRightTab('controls')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 transition ${
                  rightTab === 'controls'
                    ? 'border-[#0B162C] text-[#0B162C]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                Display & Visuals
              </button>
              <button
                type="button"
                onClick={() => setRightTab('mobile_schedule')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 transition ${
                  rightTab === 'mobile_schedule'
                    ? 'border-[#0B162C] text-[#0B162C]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                Mobile & Schedule
              </button>
              <button
                type="button"
                onClick={() => setRightTab('history')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 transition ${
                  rightTab === 'history'
                    ? 'border-[#0B162C] text-[#0B162C]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                History ({page.history?.length || 0})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {rightTab === 'controls' && selectedVideo && (
                <div className="space-y-4">
                  {/* Playback Toggles */}
                  <div>
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                      Playback Behavior
                    </h5>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedVideo.display.autoplay}
                          onChange={(e) => updateSelectedDisplay('autoplay', e.target.checked)}
                          className="accent-[#0B162C]"
                        />
                        Autoplay
                      </label>
                      <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedVideo.display.muted}
                          onChange={(e) => updateSelectedDisplay('muted', e.target.checked)}
                          className="accent-[#0B162C]"
                        />
                        Muted (Recommended)
                      </label>
                      <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedVideo.display.loop}
                          onChange={(e) => updateSelectedDisplay('loop', e.target.checked)}
                          className="accent-[#0B162C]"
                        />
                        Seamless Loop
                      </label>
                      <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedVideo.display.smoothTransition}
                          onChange={(e) =>
                            updateSelectedDisplay('smoothTransition', e.target.checked)
                          }
                          className="accent-[#0B162C]"
                        />
                        Smooth Fade-In
                      </label>
                    </div>
                  </div>

                  {/* Speed & Trim */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Speed ({selectedVideo.display.playbackSpeed}x)
                      </label>
                      <select
                        value={selectedVideo.display.playbackSpeed}
                        onChange={(e) =>
                          updateSelectedDisplay('playbackSpeed', Number(e.target.value))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value={0.5}>0.5x Slow</option>
                        <option value={0.75}>0.75x Cinema</option>
                        <option value={1}>1.0x Normal</option>
                        <option value={1.25}>1.25x Crisp</option>
                        <option value={1.5}>1.5x Fast</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Start Time (s)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={selectedVideo.display.startTimeSec}
                        onChange={(e) =>
                          updateSelectedDisplay('startTimeSec', Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        End Time (s)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        placeholder="Full"
                        value={selectedVideo.display.endTimeSec ?? ''}
                        onChange={(e) =>
                          updateSelectedDisplay(
                            'endTimeSec',
                            e.target.value === '' ? null : Number(e.target.value)
                          )
                        }
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Overlay & Readability Controls */}
                  <div className="border-t border-slate-100 pt-3">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                      Overlay & Text Readability
                    </h5>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Overlay Style
                        </label>
                        <select
                          value={selectedVideo.display.overlayStyle}
                          onChange={(e) =>
                            updateSelectedDisplay(
                              'overlayStyle',
                              e.target.value as CinematicVideoOverlayStyle
                            )
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="gradient-navy">Corporate Navy Gradient</option>
                          <option value="dark">Uniform Dark Tint</option>
                          <option value="gradient-bottom">Bottom-Weighted Gradient</option>
                          <option value="vignette">Cinematic Vignette</option>
                          <option value="none">No Overlay</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Overlay Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={selectedVideo.display.overlayColor}
                            onChange={(e) =>
                              updateSelectedDisplay('overlayColor', e.target.value)
                            }
                            className="h-8 w-10 cursor-pointer rounded border border-slate-300"
                          />
                          <input
                            type="text"
                            value={selectedVideo.display.overlayColor}
                            onChange={(e) =>
                              updateSelectedDisplay('overlayColor', e.target.value)
                            }
                            className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700">Overlay Opacity</span>
                          <span className="tabular-nums text-slate-600">
                            {selectedVideo.display.overlayOpacity}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={90}
                          value={selectedVideo.display.overlayOpacity}
                          onChange={(e) =>
                            updateSelectedDisplay('overlayOpacity', Number(e.target.value))
                          }
                          className="w-full accent-[#0B162C]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700">Brightness</span>
                          <span className="tabular-nums text-slate-600">
                            {selectedVideo.display.brightness}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={140}
                          value={selectedVideo.display.brightness}
                          onChange={(e) =>
                            updateSelectedDisplay('brightness', Number(e.target.value))
                          }
                          className="w-full accent-[#0B162C]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700">Contrast</span>
                          <span className="tabular-nums text-slate-600">
                            {selectedVideo.display.contrast}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={140}
                          value={selectedVideo.display.contrast}
                          onChange={(e) =>
                            updateSelectedDisplay('contrast', Number(e.target.value))
                          }
                          className="w-full accent-[#0B162C]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700">Color Saturation</span>
                          <span className="tabular-nums text-slate-600">
                            {selectedVideo.display.saturation}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={150}
                          value={selectedVideo.display.saturation}
                          onChange={(e) =>
                            updateSelectedDisplay('saturation', Number(e.target.value))
                          }
                          className="w-full accent-[#0B162C]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Framing & Position */}
                  <div className="border-t border-slate-100 pt-3 grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Object Fit
                      </label>
                      <select
                        value={selectedVideo.display.objectFit}
                        onChange={(e) =>
                          updateSelectedDisplay('objectFit', e.target.value as 'cover' | 'contain')
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="cover">Cover (Full Bleed)</option>
                        <option value="contain">Contain</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Focal Position
                      </label>
                      <select
                        value={selectedVideo.display.objectPosition}
                        onChange={(e) =>
                          updateSelectedDisplay(
                            'objectPosition',
                            e.target.value as CinematicVideoDisplaySettings['objectPosition']
                          )
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="center">Center</option>
                        <option value="top">Top</option>
                        <option value="bottom">Bottom</option>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fade-In (ms)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={2500}
                        step={50}
                        value={selectedVideo.display.fadeInMs}
                        onChange={(e) =>
                          updateSelectedDisplay('fadeInMs', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'controls' && !selectedVideo && (
                <p className="text-xs text-slate-500">
                  Upload a video first to configure playback and visual overlay controls.
                </p>
              )}

              {rightTab === 'mobile_schedule' && selectedVideo && (
                <div className="space-y-4">
                  <div>
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                      Mobile & Responsive Delivery
                    </h5>
                    <select
                      value={selectedVideo.display.deviceMode}
                      onChange={(e) =>
                        updateSelectedDisplay(
                          'deviceMode',
                          e.target.value as CinematicVideoDeviceMode
                        )
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="same_all_devices">Play Same Video on Desktop & Mobile</option>
                      <option value="separate_desktop_mobile">
                        Use Dedicated Mobile Video (Fallback to Desktop)
                      </option>
                      <option value="static_poster_mobile">
                        Show Static Poster Image on Mobile (Data Saver)
                      </option>
                      <option value="disable_mobile">Disable Background Video on Mobile</option>
                    </select>
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-3">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Priority & Schedule Window
                    </h5>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Display Priority (1 = Highest)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={selectedVideo.priority}
                          onChange={(e) =>
                            updateSelectedVideo((v) => ({
                              ...v,
                              priority: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={selectedVideo.scheduleEnabled}
                            onChange={(e) =>
                              updateSelectedVideo((v) => ({
                                ...v,
                                scheduleEnabled: e.target.checked,
                              }))
                            }
                            className="accent-[#0B162C]"
                          />
                          Enable Schedule Window
                        </label>
                      </div>
                    </div>

                    {selectedVideo.scheduleEnabled && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Start Date & Time
                          </label>
                          <input
                            type="datetime-local"
                            value={selectedVideo.startDate ? selectedVideo.startDate.slice(0, 16) : ''}
                            onChange={(e) =>
                              updateSelectedVideo((v) => ({
                                ...v,
                                startDate: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                              }))
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            End Date & Time
                          </label>
                          <input
                            type="datetime-local"
                            value={selectedVideo.endDate ? selectedVideo.endDate.slice(0, 16) : ''}
                            onChange={(e) =>
                              updateSelectedVideo((v) => ({
                                ...v,
                                endDate: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                              }))
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-2.5">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Multi-Video Rotation (Opt-In Only)
                    </h5>
                    <label className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={rotationEnabled}
                        onChange={(e) => setRotationEnabled(e.target.checked)}
                        className="mt-0.5 accent-[#0B162C]"
                      />
                      <span>
                        <strong className="block text-[#0B162C]">
                          Enable Automatic Rotation Between Page Videos
                        </strong>
                        Off by default. Only activates when enabled here and at least 2 active videos exist on this page.
                      </span>
                    </label>
                    {rotationEnabled && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Rotation Interval (seconds)
                        </label>
                        <input
                          type="number"
                          min={4}
                          max={120}
                          value={rotationIntervalSec}
                          onChange={(e) =>
                            setRotationIntervalSec(Math.max(4, Number(e.target.value) || 12))
                          }
                          className="w-36 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {rightTab === 'history' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Every publish, draft save, toggle, and deletion creates a backup snapshot so you can restore a previous video configuration with one click.
                  </p>
                  {(!page.history || page.history.length === 0) ? (
                    <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                      No saved version history yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {page.history.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-md border border-slate-200 bg-slate-50/70 p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-semibold text-[#0B162C]">
                                Version #{entry.versionNumber} · {entry.action.replace('_', ' ').toUpperCase()}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-600">{entry.note}</p>
                              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                                {new Date(entry.savedAt).toLocaleString('en-IN')} · {entry.savedBy} ·{' '}
                                {entry.snapshot.videos.length} video(s)
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={savingMode !== null}
                              onClick={() => handleRestoreVersion(entry.id, entry.versionNumber)}
                              className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B162C] hover:bg-slate-100 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* In-App Confirmation Dialog for Deleting Active Video (Zero browser window.confirm) */}
      {pendingDeleteVideo && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#0B162C]">
                  Confirm Video Removal
                </h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to remove <strong>"{pendingDeleteVideo.title}"</strong> from{' '}
                  <strong>{page.pageLabel}</strong>? A version backup will be saved in Version History before removal.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteVideo(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep Video
              </button>
              <button
                type="button"
                disabled={savingMode === 'delete'}
                onClick={handleConfirmDeleteVideo}
                className="rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {savingMode === 'delete' ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
