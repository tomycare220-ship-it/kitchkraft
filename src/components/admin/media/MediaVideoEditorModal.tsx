import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Loader2,
  Monitor,
  Save,
  Send,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  MediaAssetRecord,
  MediaCategoryKey,
  MediaDeviceTarget,
  MediaPageBucket,
  MediaSizeGuideItem,
  MediaVideoConfig,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  MEDIA_PAGE_BUCKETS,
  computeAspectRatioLabel,
  formatFileSize,
  getMediaSizeGuideByKey,
  validateMediaAgainstGuide,
} from '../../../utils/mediaLibrary';

interface MediaVideoEditorModalProps {
  isOpen: boolean;
  asset: MediaAssetRecord | null;
  sizeGuide: MediaSizeGuideItem[];
  canPublish: boolean;
  defaultPageBucket?: MediaPageBucket;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function probeVideoFileMetadata(file: File): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.onloadedmetadata = () => {
      const w = vid.videoWidth || 0;
      const h = vid.videoHeight || 0;
      const d = Number.isFinite(vid.duration) ? Number(vid.duration.toFixed(1)) : 0;
      URL.revokeObjectURL(objUrl);
      resolve({ width: w, height: h, duration: d });
    };
    vid.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve({ width: 0, height: 0, duration: 0 });
    };
    vid.src = objUrl;
  });
}

export const MediaVideoEditorModal: React.FC<MediaVideoEditorModalProps> = ({
  isOpen,
  asset,
  sizeGuide,
  canPublish,
  defaultPageBucket = 'home',
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(asset?.id);
  const videoGuides = useMemo(() => sizeGuide.filter((g) => g.assetType === 'video'), [sizeGuide]);

  const [name, setName] = useState('');
  const [categoryKey, setCategoryKey] = useState<MediaCategoryKey>('promotional_video');
  const [pageBucket, setPageBucket] = useState<MediaPageBucket>(defaultPageBucket);
  const [deviceTarget, setDeviceTarget] = useState<MediaDeviceTarget>('all');
  const [videoUrl, setVideoUrl] = useState('');
  const [actualWidth, setActualWidth] = useState<number | null>(null);
  const [actualHeight, setActualHeight] = useState<number | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [fileType, setFileType] = useState('MP4');

  const [videoConfig, setVideoConfig] = useState<MediaVideoConfig>({
    autoplay: true,
    muted: true,
    loop: true,
    posterUrl: '',
    mobileVideoUrl: '',
    startTimeSec: 0,
    endTimeSec: undefined,
    displayPosition: 'hero',
    showDesktop: true,
    showMobile: true,
    durationSeconds: null,
  });

  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [uploadingSlot, setUploadingSlot] = useState<'desktop' | 'mobile' | 'poster' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setInfoNote(null);
    if (asset) {
      const src = asset.draft || asset;
      setName(src.name || asset.name);
      setCategoryKey(src.categoryKey || 'promotional_video');
      setPageBucket(asset.pageBucket || defaultPageBucket);
      setDeviceTarget(src.deviceTarget || 'all');
      setVideoUrl(src.url);
      setActualWidth(src.actualWidth);
      setActualHeight(src.actualHeight);
      setFileSizeBytes(src.fileSizeBytes);
      setFileType(src.fileType || 'MP4');
      setVideoConfig({
        autoplay: true,
        muted: true,
        loop: true,
        showDesktop: true,
        showMobile: true,
        displayPosition: 'hero',
        ...(src.videoConfig || asset.videoConfig || {}),
      });
    } else {
      setName('');
      setCategoryKey('promotional_video');
      setPageBucket(defaultPageBucket);
      setDeviceTarget('all');
      setVideoUrl('');
      setActualWidth(null);
      setActualHeight(null);
      setFileSizeBytes(null);
      setFileType('MP4');
      setVideoConfig({
        autoplay: true,
        muted: true,
        loop: true,
        posterUrl: '',
        mobileVideoUrl: '',
        startTimeSec: 0,
        endTimeSec: undefined,
        displayPosition: 'hero',
        showDesktop: true,
        showMobile: true,
        durationSeconds: null,
      });
    }
  }, [isOpen, asset, defaultPageBucket]);

  const activeGuide = useMemo(
    () => getMediaSizeGuideByKey(categoryKey, sizeGuide),
    [categoryKey, sizeGuide]
  );

  const validation = useMemo(
    () =>
      validateMediaAgainstGuide(
        { actualWidth, actualHeight, fileSizeBytes, categoryKey },
        sizeGuide
      ),
    [actualWidth, actualHeight, fileSizeBytes, categoryKey, sizeGuide]
  );

  const handleUploadVideoFile = async (file: File | null, slot: 'desktop' | 'mobile') => {
    if (!file) return;
    setError(null);
    setInfoNote(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.mp4') && !lower.endsWith('.webm')) {
      setError('Only MP4 and WEBM video formats are supported.');
      return;
    }
    if (file.size > 28 * 1024 * 1024) {
      setError('Video exceeds the 28 MB maximum upload limit.');
      return;
    }
    setUploadingSlot(slot);
    try {
      const meta = await probeVideoFileMetadata(file);
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await api.uploadMediaLibraryFile({
        fileName: file.name,
        dataBase64,
        kind: 'video',
      });
      if (slot === 'desktop') {
        setVideoUrl(uploaded.url);
        setActualWidth(meta.width > 0 ? meta.width : null);
        setActualHeight(meta.height > 0 ? meta.height : null);
        setFileSizeBytes(uploaded.sizeBytes);
        setFileType(uploaded.fileType);
        setVideoConfig((prev) => ({
          ...prev,
          durationSeconds: meta.duration > 0 ? meta.duration : prev.durationSeconds,
        }));
        if (!name.trim()) {
          setName(file.name.replace(/\.[a-zA-Z0-9]+$/, '').replace(/[-_]+/g, ' '));
        }
        setInfoNote(
          `Uploaded ${uploaded.fileType} (${meta.width || '?'} × ${meta.height || '?'} px, ${
            meta.duration ? `${meta.duration}s` : 'duration pending'
          }, ${formatFileSize(uploaded.sizeBytes)}).`
        );
      } else {
        setVideoConfig((prev) => ({ ...prev, mobileVideoUrl: uploaded.url }));
        setInfoNote(`Uploaded separate Mobile video variant (${formatFileSize(uploaded.sizeBytes)}).`);
      }
    } catch (err: any) {
      setError(err?.message || 'Video upload failed.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleUploadPoster = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setUploadingSlot('poster');
    try {
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await api.uploadMediaLibraryFile({
        fileName: file.name,
        dataBase64,
        kind: 'image',
      });
      setVideoConfig((prev) => ({ ...prev, posterUrl: uploaded.url }));
      setInfoNote('Uploaded poster / fallback thumbnail image.');
    } catch (err: any) {
      setError(err?.message || 'Poster upload failed.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handlePersist = async (actionMode: 'draft' | 'publish') => {
    setError(null);
    if (!name.trim()) {
      setError('Video Name is required.');
      return;
    }
    if (!videoUrl.trim()) {
      setError('Upload an MP4/WEBM video file or provide a valid video URL.');
      return;
    }
    setSubmitting(true);
    try {
      const normalizedConfig: MediaVideoConfig = {
        ...videoConfig,
        // Enforce browser autoplay standard: muted by default when autoplay is active
        muted: videoConfig.autoplay ? true : videoConfig.muted,
      };
      if (!isEdit) {
        await api.createMediaAsset({
          name: name.trim(),
          url: videoUrl.trim(),
          originalUrl: videoUrl.trim(),
          thumbnailUrl: normalizedConfig.posterUrl || undefined,
          assetType: 'video',
          categoryKey,
          pageBucket,
          deviceTarget,
          fitMode: 'cover',
          actualWidth,
          actualHeight,
          fileSizeBytes,
          fileType,
          videoConfig: normalizedConfig,
          saveAsDraft: actionMode === 'draft',
        });
        await onSaved(
          actionMode === 'draft'
            ? `Saved video "${name.trim()}" as Draft.`
            : `Published video "${name.trim()}" to the Video Library.`
        );
      } else if (asset) {
        const res = await api.updateMediaAsset(asset.id, {
          name: name.trim(),
          url: videoUrl.trim(),
          thumbnailUrl: normalizedConfig.posterUrl || undefined,
          categoryKey,
          pageBucket,
          deviceTarget,
          actualWidth,
          actualHeight,
          fileSizeBytes,
          fileType,
          videoConfig: normalizedConfig,
          saveAsDraft: actionMode === 'draft',
          publishNow: actionMode === 'publish',
        });
        await onSaved(
          actionMode === 'draft'
            ? `Saved draft for video "${name.trim()}".`
            : `Published video "${name.trim()}" (${res.propagatedCount} live placement(s) updated).`
        );
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save video configuration.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const activePreviewUrl =
    previewDevice === 'mobile' && videoConfig.mobileVideoUrl ? videoConfig.mobileVideoUrl : videoUrl;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-video-editor-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Film className="w-5 h-5 text-[#0B2D5C] shrink-0" />
            <div className="min-w-0">
              <h2 id="media-video-editor-title" className="text-base font-extrabold text-[#0B2D5C] truncate">
                {isEdit ? `Edit & Configure Video — ${asset?.name}` : 'Upload & Configure Website Video'}
              </h2>
              <p className="text-xs text-slate-500">
                Supports MP4 &amp; WEBM · Separate Desktop &amp; Mobile videos · Poster fallback &amp; playback controls.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video editor"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {infoNote && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#07834B] shrink-0 mt-0.5" />
              <span>{infoNote}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Video Preview & Upload Slots */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold text-[#0B2D5C]">Live Video Preview</div>
                  <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      className={`px-2.5 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                        previewDevice === 'desktop' ? 'bg-[#0B2D5C] text-white' : 'text-slate-600'
                      }`}
                    >
                      <Monitor className="w-3 h-3" /> Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      className={`px-2.5 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                        previewDevice === 'mobile' ? 'bg-[#0B2D5C] text-white' : 'text-slate-600'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" /> Mobile
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center min-h-[220px]">
                  {activePreviewUrl ? (
                    <video
                      key={`${activePreviewUrl}-${videoConfig.posterUrl}`}
                      src={activePreviewUrl}
                      poster={videoConfig.posterUrl || undefined}
                      controls
                      muted={videoConfig.muted}
                      loop={videoConfig.loop}
                      playsInline
                      className={
                        previewDevice === 'mobile'
                          ? 'max-h-[340px] w-[200px] object-cover'
                          : 'w-full max-h-[300px] object-contain'
                      }
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        if (!actualWidth && v.videoWidth > 0) {
                          setActualWidth(v.videoWidth);
                          setActualHeight(v.videoHeight);
                        }
                        if (!videoConfig.durationSeconds && Number.isFinite(v.duration)) {
                          setVideoConfig((prev) => ({
                            ...prev,
                            durationSeconds: Number(v.duration.toFixed(1)),
                          }));
                        }
                      }}
                    />
                  ) : (
                    <div className="text-center p-8 text-slate-400 text-xs">
                      <Film className="w-8 h-8 mx-auto mb-2 opacity-60" />
                      Upload an MP4 or WEBM video to preview playback and metadata.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <button
                    type="button"
                    disabled={uploadingSlot !== null}
                    onClick={() => desktopInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-[#0B2D5C] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {uploadingSlot === 'desktop' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {videoUrl ? 'Replace Desktop Video' : 'Upload Desktop Video'}
                  </button>
                  <button
                    type="button"
                    disabled={uploadingSlot !== null}
                    onClick={() => mobileInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {uploadingSlot === 'mobile' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Smartphone className="w-3.5 h-3.5" />
                    )}
                    {videoConfig.mobileVideoUrl ? 'Replace Mobile Video' : 'Upload Mobile Video'}
                  </button>
                  <button
                    type="button"
                    disabled={uploadingSlot !== null}
                    onClick={() => posterInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {uploadingSlot === 'poster' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {videoConfig.posterUrl ? 'Change Poster Image' : 'Upload Poster Image'}
                  </button>

                  <input
                    ref={desktopInputRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadVideoFile(e.target.files?.[0] || null, 'desktop');
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={mobileInputRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadVideoFile(e.target.files?.[0] || null, 'mobile');
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={posterInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadPoster(e.target.files?.[0] || null);
                      e.target.value = '';
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">Recommended</div>
                    <div className="font-mono tabular-nums font-bold text-[#0B2D5C]">
                      {activeGuide.recommendedWidth}×{activeGuide.recommendedHeight} ({activeGuide.aspectRatio})
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Actual Resolution</div>
                    <div className="font-mono tabular-nums font-bold text-slate-900">
                      {actualWidth && actualHeight
                        ? `${actualWidth}×${actualHeight} (${computeAspectRatioLabel(actualWidth, actualHeight)})`
                        : 'Pending'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Duration</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-800">
                      {videoConfig.durationSeconds ? `${videoConfig.durationSeconds}s` : 'Not Measured'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">File Size</div>
                    <div
                      className={`font-mono tabular-nums font-bold ${
                        validation.isFileSizeTooLarge ? 'text-rose-700' : 'text-slate-900'
                      }`}
                    >
                      {formatFileSize(fileSizeBytes)} · {fileType}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Metadata & Playback Configuration */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-100 pb-2">
                  Video Placement &amp; Playback Controls
                </h3>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Video Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Commercial Kitchen Manufacturing Tour"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Video Guide Category</label>
                  <select
                    value={categoryKey}
                    onChange={(e) => setCategoryKey(e.target.value as MediaCategoryKey)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {videoGuides.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label} ({g.recommendedWidth}×{g.recommendedHeight} · {g.aspectRatio})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Website Page</label>
                    <select
                      value={pageBucket}
                      onChange={(e) => setPageBucket(e.target.value as MediaPageBucket)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {MEDIA_PAGE_BUCKETS.map((b) => (
                        <option key={b.key} value={b.key}>
                          {b.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Display Position</label>
                    <select
                      value={videoConfig.displayPosition || 'hero'}
                      onChange={(e) =>
                        setVideoConfig((prev) => ({
                          ...prev,
                          displayPosition: e.target.value as MediaVideoConfig['displayPosition'],
                        }))
                      }
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="hero">Hero Banner</option>
                      <option value="banner">Promotional Banner</option>
                      <option value="section">Page Section</option>
                      <option value="product-detail">Product Demonstration</option>
                      <option value="modal">Popup / Lightbox</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Start Time (sec)</label>
                    <input
                      type="number"
                      min={0}
                      value={videoConfig.startTimeSec ?? 0}
                      onChange={(e) =>
                        setVideoConfig((prev) => ({
                          ...prev,
                          startTimeSec: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">End Time (sec, optional)</label>
                    <input
                      type="number"
                      min={0}
                      value={videoConfig.endTimeSec ?? ''}
                      onChange={(e) =>
                        setVideoConfig((prev) => ({
                          ...prev,
                          endTimeSec: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                        }))
                      }
                      placeholder="Full length"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-slate-800">Autoplay (muted by default)</span>
                    <input
                      type="checkbox"
                      checked={videoConfig.autoplay}
                      onChange={(e) =>
                        setVideoConfig((prev) => ({
                          ...prev,
                          autoplay: e.target.checked,
                          muted: e.target.checked ? true : prev.muted,
                        }))
                      }
                      className="accent-[#0B2D5C] w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-slate-800">Muted Playback</span>
                    <input
                      type="checkbox"
                      checked={videoConfig.muted}
                      onChange={(e) => setVideoConfig((prev) => ({ ...prev, muted: e.target.checked }))}
                      className="accent-[#0B2D5C] w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-slate-800">Loop Continuously</span>
                    <input
                      type="checkbox"
                      checked={videoConfig.loop}
                      onChange={(e) => setVideoConfig((prev) => ({ ...prev, loop: e.target.checked }))}
                      className="accent-[#0B2D5C] w-4 h-4"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="flex items-center gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={videoConfig.showDesktop}
                        onChange={(e) =>
                          setVideoConfig((prev) => ({ ...prev, showDesktop: e.target.checked }))
                        }
                        className="accent-[#07834B]"
                      />
                      <span className="font-semibold text-slate-800">Show Desktop</span>
                    </label>
                    <label className="flex items-center gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={videoConfig.showMobile}
                        onChange={(e) =>
                          setVideoConfig((prev) => ({ ...prev, showMobile: e.target.checked }))
                        }
                        className="accent-[#07834B]"
                      />
                      <span className="font-semibold text-slate-800">Show Mobile</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Video URL (MP4 / WEBM)</label>
                  <input
                    type="text"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="/api/uploads/media/..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePersist('draft')}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save as Draft
            </button>
            {canPublish && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handlePersist('publish')}
                className="px-4 py-2 rounded-lg bg-[#07834B] hover:bg-[#066d3e] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Publish Video
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
