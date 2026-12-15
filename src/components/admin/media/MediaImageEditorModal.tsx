import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crop,
  History,
  Loader2,
  Monitor,
  RotateCw,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Tablet,
  Upload,
  X,
} from 'lucide-react';
import {
  MediaAssetRecord,
  MediaCategoryKey,
  MediaDeviceTarget,
  MediaFitMode,
  MediaPageBucket,
  MediaSizeGuideItem,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  MEDIA_PAGE_BUCKETS,
  computeAspectRatioLabel,
  formatFileSize,
  getMediaSizeGuideByKey,
  resolveMediaFitObjectClass,
  validateMediaAgainstGuide,
} from '../../../utils/mediaLibrary';

interface MediaImageEditorModalProps {
  isOpen: boolean;
  asset: MediaAssetRecord | null; // null = Upload New Image
  sizeGuide: MediaSizeGuideItem[];
  canPublish: boolean;
  defaultPageBucket?: MediaPageBucket;
  defaultCategoryKey?: MediaCategoryKey;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image for canvas processing.'));
    img.src = src;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  return Math.round((b64.length * 3) / 4);
}

const FOCAL_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Center', value: '50% 50%' },
  { label: 'Top', value: '50% 15%' },
  { label: 'Bottom', value: '50% 85%' },
  { label: 'Left', value: '18% 50%' },
  { label: 'Right', value: '82% 50%' },
];

export const MediaImageEditorModal: React.FC<MediaImageEditorModalProps> = ({
  isOpen,
  asset,
  sizeGuide,
  canPublish,
  defaultPageBucket = 'home',
  defaultCategoryKey = 'homepage_promo_poster',
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(asset?.id);
  const imageGuides = useMemo(() => sizeGuide.filter((g) => g.assetType === 'image'), [sizeGuide]);

  const [name, setName] = useState('');
  const [altText, setAltText] = useState('');
  const [categoryKey, setCategoryKey] = useState<MediaCategoryKey>(defaultCategoryKey);
  const [pageBucket, setPageBucket] = useState<MediaPageBucket>(defaultPageBucket);
  const [deviceTarget, setDeviceTarget] = useState<MediaDeviceTarget>('all');
  const [fitMode, setFitMode] = useState<MediaFitMode>('cover');
  const [objectPosition, setObjectPosition] = useState('50% 50%');
  const [overrideWarning, setOverrideWarning] = useState(false);

  // Source & staged file state
  const [currentUrl, setCurrentUrl] = useState('');
  const [originalUrl, setOriginalUrl] = useState('');
  const [optimizedUrl, setOptimizedUrl] = useState<string | undefined>(undefined);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | undefined>(undefined);
  const [localFileName, setLocalFileName] = useState<string>('');
  const [localRawDataUrl, setLocalRawDataUrl] = useState<string | null>(null);
  const [actualWidth, setActualWidth] = useState<number | null>(null);
  const [actualHeight, setActualHeight] = useState<number | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [fileType, setFileType] = useState<string>('PNG');
  const [isOptimized, setIsOptimized] = useState(false);

  // Canvas editing state (crop, resize, rotate, WebP optimization)
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [cropZoom, setCropZoom] = useState(1); // 1.0 - 2.2
  const [cropOffsetX, setCropOffsetX] = useState(0); // -50 to 50
  const [cropOffsetY, setCropOffsetY] = useState(0); // -50 to 50
  const [lockGuideAspect, setLockGuideAspect] = useState(true);
  const [targetWidth, setTargetWidth] = useState<number>(1200);
  const [targetHeight, setTargetHeight] = useState<number>(1200);
  const [optimizeQuality, setOptimizeQuality] = useState<number>(84);
  const [processedDataUrl, setProcessedDataUrl] = useState<string | null>(null);
  const [processedThumbUrl, setProcessedThumbUrl] = useState<string | null>(null);

  // Preview & History UI state
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setInfoNote(null);
    setLocalRawDataUrl(null);
    setProcessedDataUrl(null);
    setProcessedThumbUrl(null);
    setRotationDeg(0);
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    setShowHistoryDrawer(false);

    if (asset) {
      const src = asset.draft || asset;
      setName(src.name || asset.name);
      setAltText(src.altText || asset.altText || asset.name);
      setCategoryKey(src.categoryKey || asset.categoryKey);
      setPageBucket(asset.pageBucket || 'home');
      setDeviceTarget(src.deviceTarget || asset.deviceTarget || 'all');
      setFitMode(src.fitMode || asset.fitMode || 'cover');
      setObjectPosition(src.objectPosition || asset.objectPosition || '50% 50%');
      setOverrideWarning(Boolean(src.overrideDimensionWarning));
      setCurrentUrl(src.url);
      setOriginalUrl(src.originalUrl || asset.originalUrl || src.url);
      setOptimizedUrl(src.optimizedUrl || asset.optimizedUrl);
      setThumbnailUrl(src.thumbnailUrl || asset.thumbnailUrl);
      setActualWidth(src.actualWidth);
      setActualHeight(src.actualHeight);
      setFileSizeBytes(src.fileSizeBytes);
      setFileType(src.fileType || asset.fileType || 'IMG');
      setIsOptimized(Boolean(src.isOptimized));
      const g = getMediaSizeGuideByKey(src.categoryKey || asset.categoryKey, sizeGuide);
      setTargetWidth(g.recommendedWidth);
      setTargetHeight(g.recommendedHeight);
    } else {
      setName('');
      setAltText('');
      setCategoryKey(defaultCategoryKey);
      setPageBucket(defaultPageBucket);
      setDeviceTarget('all');
      setFitMode(defaultCategoryKey === 'product_main_image' ? 'contain' : 'cover');
      setObjectPosition('50% 50%');
      setOverrideWarning(false);
      setCurrentUrl('');
      setOriginalUrl('');
      setOptimizedUrl(undefined);
      setThumbnailUrl(undefined);
      setLocalFileName('');
      setActualWidth(null);
      setActualHeight(null);
      setFileSizeBytes(null);
      setFileType('PNG');
      setIsOptimized(false);
      const g = getMediaSizeGuideByKey(defaultCategoryKey, sizeGuide);
      setTargetWidth(g.recommendedWidth);
      setTargetHeight(g.recommendedHeight);
    }
  }, [isOpen, asset, sizeGuide, defaultCategoryKey, defaultPageBucket]);

  const activeGuide = useMemo(
    () => getMediaSizeGuideByKey(categoryKey, sizeGuide),
    [categoryKey, sizeGuide]
  );

  const handleCategoryChange = (nextKey: MediaCategoryKey) => {
    setCategoryKey(nextKey);
    const g = getMediaSizeGuideByKey(nextKey, sizeGuide);
    setTargetWidth(g.recommendedWidth);
    setTargetHeight(g.recommendedHeight);
  };

  const validation = useMemo(
    () =>
      validateMediaAgainstGuide(
        {
          actualWidth,
          actualHeight,
          fileSizeBytes,
          categoryKey,
          isOptimized,
        },
        sizeGuide
      ),
    [actualWidth, actualHeight, fileSizeBytes, categoryKey, isOptimized, sizeGuide]
  );

  const handleSelectFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setInfoNote(null);
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP, GIF, or SVG).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Image exceeds the 12 MB maximum upload cap.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(dataUrl);
      setLocalFileName(file.name);
      setLocalRawDataUrl(dataUrl);
      setProcessedDataUrl(null);
      setProcessedThumbUrl(null);
      setCurrentUrl(dataUrl);
      setActualWidth(img.naturalWidth || null);
      setActualHeight(img.naturalHeight || null);
      setFileSizeBytes(file.size);
      setFileType(file.type.split('/')[1]?.toUpperCase().replace('JPEG', 'JPG') || 'IMG');
      setIsOptimized(false);
      setRotationDeg(0);
      setCropZoom(1);
      setCropOffsetX(0);
      setCropOffsetY(0);
      if (!name.trim()) {
        const cleanBase = file.name.replace(/\.[a-zA-Z0-9]+$/, '').replace(/[-_]+/g, ' ');
        setName(cleanBase);
        setAltText(cleanBase);
      }
      setInfoNote(
        `Detected actual uploaded size: ${img.naturalWidth} × ${img.naturalHeight} px (${computeAspectRatioLabel(
          img.naturalWidth,
          img.naturalHeight
        )}), ${formatFileSize(file.size)}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Could not read image dimensions.');
    }
  };

  const applyCanvasTransformAndOptimize = useCallback(
    async (mode: 'recommended' | 'custom') => {
      const source = localRawDataUrl || currentUrl;
      if (!source) {
        setError('Upload or select an image first.');
        return;
      }
      setError(null);
      setProcessing(true);
      try {
        const img = await loadImageElement(source);
        const outW =
          mode === 'recommended'
            ? activeGuide.recommendedWidth
            : Math.max(32, Math.min(4096, Math.round(targetWidth || img.naturalWidth)));
        const outH =
          mode === 'recommended'
            ? activeGuide.recommendedHeight
            : Math.max(32, Math.min(4096, Math.round(targetHeight || img.naturalHeight)));

        // First render rotated source onto temp canvas
        const swapped = rotationDeg === 90 || rotationDeg === 270;
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = swapped ? img.naturalHeight : img.naturalWidth;
        rotCanvas.height = swapped ? img.naturalWidth : img.naturalHeight;
        const rCtx = rotCanvas.getContext('2d');
        if (!rCtx) throw new Error('Canvas 2D context unavailable.');
        rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
        rCtx.rotate((rotationDeg * Math.PI) / 180);
        rCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

        // Compute centered crop box respecting zoom, offset, and aspect ratio
        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const oCtx = outCanvas.getContext('2d');
        if (!oCtx) throw new Error('Canvas 2D context unavailable.');

        const srcW = rotCanvas.width;
        const srcH = rotCanvas.height;
        const targetRatio = outW / outH;
        const srcRatio = srcW / srcH;

        let cropW = srcW;
        let cropH = srcH;
        if (lockGuideAspect || mode === 'recommended') {
          if (srcRatio > targetRatio) {
            cropW = srcH * targetRatio;
          } else {
            cropH = srcW / targetRatio;
          }
        }
        cropW = cropW / cropZoom;
        cropH = cropH / cropZoom;

        const maxShiftX = Math.max(0, (srcW - cropW) / 2);
        const maxShiftY = Math.max(0, (srcH - cropH) / 2);
        const sx = Math.max(0, Math.min(srcW - cropW, (srcW - cropW) / 2 + (cropOffsetX / 50) * maxShiftX));
        const sy = Math.max(0, Math.min(srcH - cropH, (srcH - cropH) / 2 + (cropOffsetY / 50) * maxShiftY));

        oCtx.imageSmoothingEnabled = true;
        oCtx.imageSmoothingQuality = 'high';
        oCtx.drawImage(rotCanvas, sx, sy, cropW, cropH, 0, 0, outW, outH);

        const q = Math.max(0.5, Math.min(0.95, optimizeQuality / 100));
        let optimizedDataUrl = outCanvas.toDataURL('image/webp', q);
        let outFormat = 'WEBP';
        if (!optimizedDataUrl.startsWith('data:image/webp')) {
          optimizedDataUrl = outCanvas.toDataURL('image/jpeg', q);
          outFormat = 'JPG';
        }

        // Generate crisp 400px thumbnail for library grid speed
        const thumbMax = 400;
        const scale = Math.min(1, thumbMax / Math.max(outW, outH));
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = Math.max(32, Math.round(outW * scale));
        thumbCanvas.height = Math.max(32, Math.round(outH * scale));
        const tCtx = thumbCanvas.getContext('2d');
        let thumbDataUrl: string | null = null;
        if (tCtx) {
          tCtx.imageSmoothingEnabled = true;
          tCtx.imageSmoothingQuality = 'high';
          tCtx.drawImage(outCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
          thumbDataUrl = thumbCanvas.toDataURL('image/webp', 0.78);
        }

        const optBytes = estimateBase64Bytes(optimizedDataUrl);
        setProcessedDataUrl(optimizedDataUrl);
        setProcessedThumbUrl(thumbDataUrl);
        setCurrentUrl(optimizedDataUrl);
        setActualWidth(outW);
        setActualHeight(outH);
        setFileSizeBytes(optBytes);
        setFileType(outFormat);
        setIsOptimized(true);
        setTargetWidth(outW);
        setTargetHeight(outH);
        setInfoNote(
          `Image Successfully Optimized to ${outW} × ${outH} px (${outFormat}, ${formatFileSize(
            optBytes
          )}). Original file remains preserved as backup.`
        );
      } catch (err: any) {
        setError(
          err?.message ||
            'Could not crop/optimize this remote URL due to cross-origin restrictions. Upload a local replacement image to crop and optimize.'
        );
      } finally {
        setProcessing(false);
      }
    },
    [
      localRawDataUrl,
      currentUrl,
      activeGuide,
      targetWidth,
      targetHeight,
      rotationDeg,
      lockGuideAspect,
      cropZoom,
      cropOffsetX,
      cropOffsetY,
      optimizeQuality,
    ]
  );

  const handlePersist = async (actionMode: 'draft' | 'save' | 'publish') => {
    setError(null);
    if (!name.trim()) {
      setError('Media Name is required.');
      return;
    }
    if (!currentUrl.trim()) {
      setError('Please upload an image file or provide a valid image URL.');
      return;
    }
    if (validation.hasDimensionMismatch && !overrideWarning && actionMode === 'publish') {
      setError(
        'Dimension Mismatch detected. Use "Optimize to Recommended Size" or enable "Super Admin Override" to publish alternative dimensions.'
      );
      return;
    }

    setSubmitting(true);
    try {
      let finalUrl = currentUrl;
      let finalOriginalUrl = originalUrl || currentUrl;
      let finalOptimizedUrl = optimizedUrl;
      let finalThumbUrl = thumbnailUrl;
      let finalWidth = actualWidth;
      let finalHeight = actualHeight;
      let finalBytes = fileSizeBytes;
      let finalFileType = fileType;
      let finalMime = 'image/webp';

      // Upload new or processed binary data cleanly to confined server storage
      if (localRawDataUrl || processedDataUrl) {
        const baseFileName = localFileName || `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
        const optExt = processedDataUrl?.startsWith('data:image/webp') ? '.webp' : '.jpg';
        const uploadPayload: Parameters<typeof api.uploadMediaLibraryFile>[0] = {
          fileName: baseFileName,
          dataBase64: localRawDataUrl || processedDataUrl || '',
          kind: 'image',
        };
        if (processedDataUrl && localRawDataUrl) {
          uploadPayload.optimizedFileName = baseFileName.replace(/\.[a-zA-Z0-9]+$/, '') + `-opt${optExt}`;
          uploadPayload.optimizedBase64 = processedDataUrl;
        }
        if (processedThumbUrl) {
          uploadPayload.thumbnailFileName = baseFileName.replace(/\.[a-zA-Z0-9]+$/, '') + '-thumb.webp';
          uploadPayload.thumbnailBase64 = processedThumbUrl;
        }
        const uploaded = await api.uploadMediaLibraryFile(uploadPayload);
        finalUrl = uploaded.url;
        finalOriginalUrl = uploaded.originalUrl;
        finalOptimizedUrl = uploaded.optimizedUrl;
        finalThumbUrl = uploaded.thumbnailUrl;
        finalWidth = uploaded.actualWidth ?? finalWidth;
        finalHeight = uploaded.actualHeight ?? finalHeight;
        finalBytes = uploaded.sizeBytes ?? finalBytes;
        finalFileType = uploaded.fileType || finalFileType;
        finalMime = uploaded.mimeType;
      }

      if (!isEdit) {
        await api.createMediaAsset({
          name: name.trim(),
          url: finalUrl,
          originalUrl: finalOriginalUrl,
          optimizedUrl: finalOptimizedUrl,
          thumbnailUrl: finalThumbUrl,
          assetType: 'image',
          categoryKey,
          pageBucket,
          deviceTarget,
          fitMode,
          objectPosition,
          altText: altText.trim() || name.trim(),
          actualWidth: finalWidth,
          actualHeight: finalHeight,
          fileSizeBytes: finalBytes,
          fileType: finalFileType,
          mimeType: finalMime,
          isOptimized,
          overrideDimensionWarning: overrideWarning,
          saveAsDraft: actionMode === 'draft',
        });
        await onSaved(
          actionMode === 'draft'
            ? `Uploaded "${name.trim()}" and saved as Draft.`
            : `Uploaded and published "${name.trim()}" to the Media Library.`
        );
      } else if (asset) {
        const res = await api.updateMediaAsset(asset.id, {
          name: name.trim(),
          url: finalUrl,
          originalUrl: finalOriginalUrl,
          optimizedUrl: finalOptimizedUrl,
          thumbnailUrl: finalThumbUrl,
          categoryKey,
          pageBucket,
          deviceTarget,
          fitMode,
          objectPosition,
          altText: altText.trim() || name.trim(),
          actualWidth: finalWidth,
          actualHeight: finalHeight,
          fileSizeBytes: finalBytes,
          fileType: finalFileType,
          mimeType: finalMime,
          isOptimized,
          overrideDimensionWarning: overrideWarning,
          saveAsDraft: actionMode === 'draft',
          publishNow: actionMode === 'publish',
        });
        await onSaved(
          actionMode === 'draft'
            ? `Saved draft for "${name.trim()}". Live website remains unchanged until published.`
            : res.propagatedCount > 0
            ? `Published "${name.trim()}" — updated ${res.propagatedCount} live website placement(s) automatically.`
            : `Saved & published changes for "${name.trim()}".`
        );
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save media asset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!asset) return;
    setRestoringVersionId(versionId);
    setError(null);
    try {
      const res = await api.restoreMediaAssetVersion(asset.id, versionId);
      await onSaved(
        `Restored previous version of "${asset.name}" (${res.propagatedCount} live placement(s) synced).`
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not restore previous version.');
    } finally {
      setRestoringVersionId(null);
    }
  };

  if (!isOpen) return null;

  const previewFrameWidth =
    previewDevice === 'mobile' ? 'max-w-[260px]' : previewDevice === 'tablet' ? 'max-w-[440px]' : 'w-full';
  const previewAspectStyle = {
    aspectRatio: `${activeGuide.recommendedWidth} / ${activeGuide.recommendedHeight}`,
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-image-editor-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-6xl max-h-[93vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="min-w-0">
            <h2 id="media-image-editor-title" className="text-base font-extrabold text-[#0B2D5C] truncate">
              {isEdit ? `Edit & Replace Image — ${asset?.name}` : 'Upload & Optimize New Image'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEdit && asset?.usages?.length
                ? `Active in ${asset.usages.length} location(s) · Replacing preserves page placement, links & order automatically.`
                : 'Auto-validates actual dimensions, supports crop/resize/rotate/WebP optimization, and keeps original backups.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isEdit && asset && (asset.versions?.length || 0) > 0 && (
              <button
                type="button"
                onClick={() => setShowHistoryDrawer((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  showHistoryDrawer
                    ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Versions ({asset.versions.length})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close image editor"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2"
            >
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

          {showHistoryDrawer && asset && (
            <div className="mb-5 bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2D5C]">
                  Version History &amp; One-Click Restore
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(false)}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Hide
                </button>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {asset.versions.map((ver, idx) => (
                  <div
                    key={ver.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={ver.thumbnailUrl || ver.url}
                        alt={`Version ${ver.versionNumber}`}
                        className="w-12 h-10 object-contain bg-white border border-slate-200 rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          Version #{ver.versionNumber}{' '}
                          {idx === 0 && (
                            <span className="text-[#07834B] font-semibold">· Current Live</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                          {ver.actualWidth && ver.actualHeight
                            ? `${ver.actualWidth} × ${ver.actualHeight} px (${ver.aspectRatio})`
                            : 'Unmeasured'}{' '}
                          · {formatFileSize(ver.fileSizeBytes)} · {ver.changedBy} ·{' '}
                          {new Date(ver.changedAt).toLocaleString('en-IN')}
                        </div>
                        {ver.note && <div className="text-[11px] text-slate-500 truncate">{ver.note}</div>}
                      </div>
                    </div>
                    {idx > 0 && (
                      <button
                        type="button"
                        disabled={restoringVersionId === ver.id}
                        onClick={() => handleRestoreVersion(ver.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] text-white font-bold text-[11px] hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {restoringVersionId === ver.id ? 'Restoring...' : 'Restore Previous Image'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 7 cols: Live Responsive Preview + Upload + Canvas Editor */}
            <div className="lg:col-span-7 space-y-4">
              {/* Responsive Preview Frame */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="text-xs font-extrabold text-[#0B2D5C]">
                    Live Responsive Preview ({activeGuide.label})
                  </div>
                  <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5 text-[11px] font-semibold">
                    {(
                      [
                        { id: 'desktop', label: 'Desktop', icon: Monitor },
                        { id: 'tablet', label: 'Tablet', icon: Tablet },
                        { id: 'mobile', label: 'Mobile', icon: Smartphone },
                      ] as const
                    ).map((d) => {
                      const Icon = d.icon;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setPreviewDevice(d.id)}
                          className={`px-2.5 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                            previewDevice === d.id
                              ? 'bg-[#0B2D5C] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-4 flex items-center justify-center min-h-[220px]">
                  <div
                    className={`${previewFrameWidth} mx-auto bg-white border border-slate-300 rounded-lg overflow-hidden relative max-h-[340px] flex items-center justify-center`}
                    style={previewAspectStyle}
                  >
                    {currentUrl ? (
                      <img
                        src={currentUrl}
                        alt={altText || name || 'Media preview'}
                        className={`w-full h-full ${resolveMediaFitObjectClass(fitMode)}`}
                        style={{
                          objectPosition,
                          transform:
                            !processedDataUrl && (rotationDeg !== 0 || cropZoom !== 1)
                              ? `rotate(${rotationDeg}deg) scale(${cropZoom})`
                              : undefined,
                        }}
                        onLoad={(e) => {
                          const imgEl = e.currentTarget;
                          if (!actualWidth && imgEl.naturalWidth > 0) {
                            setActualWidth(imgEl.naturalWidth);
                            setActualHeight(imgEl.naturalHeight);
                          }
                        }}
                      />
                    ) : (
                      <div className="text-center p-6 text-slate-400 text-xs">
                        <Upload className="w-7 h-7 mx-auto mb-2 text-slate-300" />
                        Upload an image to preview across Desktop, Tablet &amp; Mobile viewports.
                      </div>
                    )}
                  </div>
                </div>

                {/* Upload / Replace File Action Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg bg-[#0B2D5C] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {isEdit ? 'Upload Replacement Image' : 'Select Image File'}
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      data-testid="media-image-file-input"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectFile(e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                    />
                    <span className="text-[11px] text-slate-500 font-mono">
                      PNG, JPG, WEBP, GIF, SVG · Max 12 MB
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600">
                    {actualWidth && actualHeight
                      ? `${actualWidth} × ${actualHeight} px · ${computeAspectRatioLabel(
                          actualWidth,
                          actualHeight
                        )} · ${formatFileSize(fileSizeBytes)}`
                      : 'No file loaded'}
                  </div>
                </div>
              </div>

              {/* Validation & Size Comparison Panel */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Automatic Dimension &amp; File Size Validation
                  </h3>
                  <div className="text-[11px] font-bold">
                    {validation.hasDimensionMismatch ? (
                      <span className="text-amber-700">Dimension Mismatch</span>
                    ) : validation.isFileSizeTooLarge ? (
                      <span className="text-rose-700">File Size Too Large</span>
                    ) : validation.isOptimized ? (
                      <span className="text-[#07834B]">Image Successfully Optimized</span>
                    ) : validation.isDimensionMeasured ? (
                      <span className="text-[#07834B]">Optimal Fit</span>
                    ) : (
                      <span className="text-slate-500">Awaiting File</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">Recommended Size</div>
                    <div className="font-mono tabular-nums font-bold text-[#0B2D5C] mt-0.5">
                      {validation.recommendedSizeLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Actual Uploaded Size</div>
                    <div
                      className={`font-mono tabular-nums font-bold mt-0.5 ${
                        validation.hasDimensionMismatch ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {validation.actualSizeLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Recommended File Size</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                      {validation.recommendedFileSizeLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Actual File Size</div>
                    <div
                      className={`font-mono tabular-nums font-bold mt-0.5 ${
                        validation.isFileSizeTooLarge ? 'text-rose-700' : 'text-slate-900'
                      }`}
                    >
                      {validation.actualFileSizeLabel}
                    </div>
                  </div>
                </div>

                {validation.messages.length > 0 && (
                  <div className="space-y-1 text-[11px] text-slate-600 pt-1">
                    {validation.messages.map((msg, i) => (
                      <div key={i} className="leading-relaxed">
                        • {msg}
                      </div>
                    ))}
                  </div>
                )}

                {validation.hasDimensionMismatch && (
                  <label className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideWarning}
                      onChange={(e) => setOverrideWarning(e.target.checked)}
                      className="accent-[#0B2D5C] w-4 h-4"
                    />
                    <span className="font-semibold text-slate-800">
                      Super Admin Override — Approve alternative dimensions for this placement
                    </span>
                  </label>
                )}
              </div>

              {/* Crop, Resize, Rotate & WebP Optimizer Controls */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Crop className="w-4 h-4 text-[#0B2D5C]" />
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2D5C]">
                      Crop, Resize, Rotate &amp; WebP Optimizer
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRotationDeg((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                      Rotate 90° ({rotationDeg}°)
                    </button>
                    <button
                      type="button"
                      data-testid="optimize-recommended-btn"
                      disabled={processing || !currentUrl}
                      onClick={() => void applyCanvasTransformAndOptimize('recommended')}
                      className="px-3 py-1 rounded-lg bg-[#07834B] hover:bg-[#066d3e] disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {processing ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      Crop &amp; Optimize to {activeGuide.recommendedWidth}×{activeGuide.recommendedHeight}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Target Width (px)
                    </label>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={targetWidth}
                      onChange={(e) => setTargetWidth(Number(e.target.value) || activeGuide.recommendedWidth)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Target Height (px)
                    </label>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={targetHeight}
                      onChange={(e) => setTargetHeight(Number(e.target.value) || activeGuide.recommendedHeight)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Zoom ({cropZoom.toFixed(2)}×)
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={2.2}
                      step={0.05}
                      value={cropZoom}
                      onChange={(e) => setCropZoom(Number(e.target.value))}
                      className="w-full accent-[#0B2D5C] mt-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      WebP Quality ({optimizeQuality}%)
                    </label>
                    <input
                      type="range"
                      min={55}
                      max={95}
                      step={1}
                      value={optimizeQuality}
                      onChange={(e) => setOptimizeQuality(Number(e.target.value))}
                      className="w-full accent-[#07834B] mt-1.5"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-center pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Crop Pan X ({cropOffsetX}%)
                    </label>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={cropOffsetX}
                      onChange={(e) => setCropOffsetX(Number(e.target.value))}
                      className="w-full accent-[#0B2D5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Crop Pan Y ({cropOffsetY}%)
                    </label>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={cropOffsetY}
                      onChange={(e) => setCropOffsetY(Number(e.target.value))}
                      className="w-full accent-[#0B2D5C]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lockGuideAspect}
                        onChange={(e) => setLockGuideAspect(e.target.checked)}
                        className="accent-[#0B2D5C]"
                      />
                      Lock Aspect
                    </label>
                    <button
                      type="button"
                      disabled={processing || !currentUrl}
                      onClick={() => void applyCanvasTransformAndOptimize('custom')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      Apply Custom
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 cols: Metadata, Placement, Fit Mode & Repositioning */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 text-xs">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-100 pb-2">
                  Media Details &amp; Display Settings
                </h3>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Media Name *</label>
                  <input
                    type="text"
                    data-testid="media-name-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Home Hero Banner — Commercial Kitchen Setup"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Alt Text (SEO &amp; Accessibility)</label>
                  <input
                    type="text"
                    value={altText}
                    onChange={(e) => setAltText(e.target.value)}
                    placeholder="Descriptive text for search engines & screen readers"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Media Type / Size Guide Target</label>
                  <select
                    data-testid="media-category-select"
                    value={categoryKey}
                    onChange={(e) => handleCategoryChange(e.target.value as MediaCategoryKey)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {imageGuides.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label} ({g.recommendedWidth}×{g.recommendedHeight} · {g.aspectRatio})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Page / Section</label>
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
                      <option value="gallery">Gallery</option>
                      <option value="other">Other / Unassigned</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Device Usage</label>
                    <select
                      value={deviceTarget}
                      onChange={(e) => setDeviceTarget(e.target.value as MediaDeviceTarget)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">All Devices (Responsive)</option>
                      <option value="desktop">Desktop Only</option>
                      <option value="tablet">Tablet</option>
                      <option value="mobile">Mobile Only</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Image Fit Mode</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['cover', 'contain', 'fill', 'original', 'custom'] as MediaFitMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setFitMode(m)}
                        className={`py-1.5 rounded-lg border text-[11px] font-bold capitalize cursor-pointer ${
                          fitMode === m
                            ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Use <span className="font-semibold text-slate-700">Contain</span> for product photos so machinery is never cropped or stretched.
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Focal Point / Reposition</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {FOCAL_PRESETS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setObjectPosition(p.value)}
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                          objectPosition === p.value
                            ? 'bg-[#07834B] text-white border-[#07834B]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={objectPosition}
                    onChange={(e) => setObjectPosition(e.target.value)}
                    placeholder="50% 50%"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
                  />
                </div>

                {!localRawDataUrl && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Direct Asset Path / URL</label>
                    <input
                      type="text"
                      value={currentUrl}
                      onChange={(e) => setCurrentUrl(e.target.value)}
                      placeholder="/api/uploads/media/... or https://..."
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
                    />
                  </div>
                )}

                {isEdit && asset && asset.usages.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-slate-700 mb-1.5">
                      Linked Live Website Placements ({asset.usages.length})
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-slate-600">
                      {asset.usages.slice(0, 8).map((u) => (
                        <div key={u.id} className="truncate">
                          • <span className="font-semibold text-slate-800">{u.pageLabel}</span> · {u.entityName}
                        </div>
                      ))}
                      {asset.usages.length > 8 && (
                        <div className="text-slate-500">+ {asset.usages.length - 8} more placement(s)</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="media-save-draft-btn"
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
                data-testid="media-publish-btn"
                disabled={submitting}
                onClick={() => void handlePersist('publish')}
                className="px-4 py-2 rounded-lg bg-[#07834B] hover:bg-[#066d3e] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {isEdit ? 'Publish & Sync Website' : 'Upload & Publish'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
