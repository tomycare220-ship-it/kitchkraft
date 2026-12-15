import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Crop,
  Image as ImageIcon,
  Monitor,
  RefreshCw,
  Sliders,
  Smartphone,
  Upload,
} from 'lucide-react';
import { WelcomePopupImageAsset } from '../../../types';
import { api } from '../../../utils/api';
import { POPUP_POSTER_GUIDELINES } from '../../../utils/welcomePopup';

interface WelcomePopupImageUploaderProps {
  useSingleImage: boolean;
  onToggleSingleImage: (value: boolean) => void;
  desktopImage: WelcomePopupImageAsset;
  mobileImage: WelcomePopupImageAsset | null;
  onDesktopImageChange: (next: WelcomePopupImageAsset) => void;
  onMobileImageChange: (next: WelcomePopupImageAsset | null) => void;
  canEdit: boolean;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function parseObjectPosition(pos?: string): { x: number; y: number } {
  const parts = String(pos || '50% 50%').trim().split(/\s+/);
  const parsePart = (p?: string) => {
    const num = parseFloat(String(p || '50').replace('%', ''));
    return Number.isFinite(num) ? Math.min(100, Math.max(0, Math.round(num))) : 50;
  };
  return { x: parsePart(parts[0]), y: parsePart(parts[1]) };
}

interface SingleSlotEditorProps {
  slot: 'desktop' | 'mobile';
  image: WelcomePopupImageAsset | null;
  onChange: (next: WelcomePopupImageAsset) => void;
  canEdit: boolean;
}

const SinglePosterSlotEditor: React.FC<SingleSlotEditorProps> = ({
  slot,
  image,
  onChange,
  canEdit,
}) => {
  const guide = POPUP_POSTER_GUIDELINES[slot];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pendingDataUrl, setPendingDataUrl] = useState<string | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string>('');
  const [pendingNaturalDims, setPendingNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [cropMode, setCropMode] = useState<boolean>(false);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropPosX, setCropPosX] = useState<number>(50);
  const [cropPosY, setCropPosY] = useState<number>(50);
  const [targetWidth, setTargetWidth] = useState<number>(guide.recommendedWidth);
  const [targetHeight, setTargetHeight] = useState<number>(guide.recommendedHeight);
  const [uploading, setUploading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const savedPos = parseObjectPosition(image?.objectPosition);

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);

    if (file.size > 8 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'File exceeds the 8 MB upload limit.' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const probe = new Image();
      probe.onload = () => {
        setPendingDataUrl(dataUrl);
        setPendingFileName(file.name);
        setPendingNaturalDims({ w: probe.naturalWidth, h: probe.naturalHeight });
        setCropZoom(1);
        setCropPosX(50);
        setCropPosY(50);
        setTargetWidth(guide.recommendedWidth);
        setTargetHeight(guide.recommendedHeight);
        setCropMode(true);
      };
      probe.onerror = () => {
        setStatusMessage({ type: 'error', text: 'Could not read image dimensions. Please choose a valid JPG, PNG, or WebP file.' });
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const renderCroppedDataUrl = async (): Promise<{ dataBase64: string; fileName: string }> => {
    if (!pendingDataUrl) {
      throw new Error('No pending image selected.');
    }

    // If user skipped crop/resize and wants raw upload
    if (!cropMode) {
      return { dataBase64: pendingDataUrl, fileName: pendingFileName || `popup-${slot}.jpg` };
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image into cropper.'));
      el.src = pendingDataUrl;
    });

    const outW = Math.min(1800, Math.max(300, Math.round(targetWidth || guide.recommendedWidth)));
    const outH = Math.min(1800, Math.max(300, Math.round(targetHeight || guide.recommendedHeight)));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.fillStyle = '#061832';
    ctx.fillRect(0, 0, outW, outH);

    // Cover-crop calculation with zoom + focal point
    const srcAspect = img.naturalWidth / img.naturalHeight;
    const dstAspect = outW / outH;

    let baseDrawW = outW;
    let baseDrawH = outH;
    if (srcAspect > dstAspect) {
      baseDrawH = outH;
      baseDrawW = outH * srcAspect;
    } else {
      baseDrawW = outW;
      baseDrawH = outW / srcAspect;
    }

    const drawW = baseDrawW * cropZoom;
    const drawH = baseDrawH * cropZoom;
    const offsetX = (outW - drawW) * (cropPosX / 100);
    const offsetY = (outH - drawH) * (cropPosY / 100);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    let exported = canvas.toDataURL('image/webp', 0.88);
    let ext = '.webp';
    if (!exported.startsWith('data:image/webp')) {
      exported = canvas.toDataURL('image/jpeg', 0.9);
      ext = '.jpg';
    }

    const baseName = (pendingFileName || `popup-${slot}`).replace(/\.[^.]+$/, '');
    return {
      dataBase64: exported,
      fileName: `${baseName}-${slot}-${outW}x${outH}${ext}`,
    };
  };

  const handleSaveUploadedImage = async () => {
    if (!pendingDataUrl) return;
    setUploading(true);
    setStatusMessage(null);
    try {
      const prepared = await renderCroppedDataUrl();
      const result = await api.uploadWelcomePopupPoster({
        fileName: prepared.fileName,
        dataBase64: prepared.dataBase64,
      });

      onChange({
        url: result.url,
        actualWidth: result.actualWidth,
        actualHeight: result.actualHeight,
        aspectRatio: result.aspectRatio,
        fileSizeBytes: result.fileSizeBytes,
        fileType: result.fileType,
        objectPosition: `${cropPosX}% ${cropPosY}%`,
        fitMode: image?.fitMode || 'cover',
      });

      setPendingDataUrl(null);
      setPendingFileName('');
      setCropMode(false);
      setStatusMessage({
        type: 'success',
        text: `Saved ${result.actualWidth || '?'} × ${result.actualHeight || '?'} px (${formatBytes(result.fileSizeBytes)}) to server.`,
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Poster upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const previewUrl = pendingDataUrl || image?.url || '';
  const activePosX = pendingDataUrl ? cropPosX : savedPos.x;
  const activePosY = pendingDataUrl ? cropPosY : savedPos.y;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          {slot === 'desktop' ? (
            <Monitor className="h-4 w-4 text-[#0B2D5C]" />
          ) : (
            <Smartphone className="h-4 w-4 text-[#07834B]" />
          )}
          <div>
            <h4 className="text-sm font-bold text-[#0B2D5C]">
              {slot === 'desktop' ? 'Desktop Poster Image' : 'Mobile Poster Image'}
            </h4>
            <p className="text-xs text-slate-500 tabular-nums">
              Recommended: {guide.recommendedWidth} × {guide.recommendedHeight} px ({guide.aspectRatio}) · Max ~{guide.maxFileSizeKB} KB
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2D5C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#082246]"
            >
              <Upload className="h-3.5 w-3.5" />
              {image?.url ? 'Replace Image' : 'Upload Image'}
            </button>
          </div>
        )}
      </div>

      {/* Preview + Live Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5">
          <div
            className={`relative overflow-hidden rounded-lg border border-slate-200 bg-[#061832] mx-auto ${
              slot === 'desktop' ? 'aspect-[4/3] max-w-[300px]' : 'aspect-[5/6] max-w-[220px]'
            }`}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`${slot} popup poster preview`}
                className={`h-full w-full ${
                  image?.fitMode === 'contain' && !pendingDataUrl ? 'object-contain' : 'object-cover'
                }`}
                style={{
                  objectPosition: `${activePosX}% ${activePosY}%`,
                  transform: pendingDataUrl && cropMode ? `scale(${cropZoom})` : undefined,
                }}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-slate-300">
                <ImageIcon className="mb-1.5 h-7 w-7 opacity-60" />
                <span className="text-xs">No poster uploaded</span>
              </div>
            )}
            <div className="absolute bottom-1.5 left-1.5 rounded bg-[#061832]/85 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white tabular-nums">
              {slot === 'desktop' ? 'Desktop 4:3' : 'Mobile 5:6'}
            </div>
          </div>
        </div>

        {/* Dimensions + Position / Crop Controls */}
        <div className="lg:col-span-7 space-y-3">
          {/* Actual Uploaded Specs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs tabular-nums">
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">Dimensions</span>
              <span className="font-bold text-[#0B2D5C]">
                {image?.actualWidth && image?.actualHeight
                  ? `${image.actualWidth} × ${image.actualHeight} px`
                  : '—'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">Aspect Ratio</span>
              <span className="font-bold text-[#0B2D5C]">{image?.aspectRatio || '—'}</span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">File Size</span>
              <span className="font-bold text-[#0B2D5C]">{formatBytes(image?.fileSizeBytes ?? null)}</span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">Format</span>
              <span className="font-bold text-[#0B2D5C]">{image?.fileType || '—'}</span>
            </div>
          </div>

          {/* Pending Upload Crop / Resize Workbench */}
          {pendingDataUrl ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0B2D5C] flex items-center gap-1.5">
                  <Crop className="h-3.5 w-3.5 text-[#07834B]" />
                  Crop, Resize & Position Before Saving
                </span>
                <span className="text-[11px] text-slate-600 tabular-nums">
                  Original: {pendingNaturalDims ? `${pendingNaturalDims.w} × ${pendingNaturalDims.h} px` : '—'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-xs font-semibold text-slate-700">
                  Target Width (px)
                  <input
                    type="number"
                    min={300}
                    max={1800}
                    value={targetWidth}
                    onChange={(e) => setTargetWidth(Number(e.target.value) || guide.recommendedWidth)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Target Height (px)
                  <input
                    type="number"
                    min={300}
                    max={1800}
                    value={targetHeight}
                    onChange={(e) => setTargetHeight(Number(e.target.value) || guide.recommendedHeight)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <label className="font-semibold text-slate-700">
                  Zoom ({cropZoom.toFixed(2)}×)
                  <input
                    type="range"
                    min={1}
                    max={2}
                    step={0.05}
                    value={cropZoom}
                    onChange={(e) => setCropZoom(Number(e.target.value))}
                    className="mt-1 w-full accent-[#07834B]"
                  />
                </label>
                <label className="font-semibold text-slate-700">
                  Horizontal ({cropPosX}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={cropPosX}
                    onChange={(e) => setCropPosX(Number(e.target.value))}
                    className="mt-1 w-full accent-[#0B2D5C]"
                  />
                </label>
                <label className="font-semibold text-slate-700">
                  Vertical ({cropPosY}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={cropPosY}
                    onChange={(e) => setCropPosY(Number(e.target.value))}
                    className="mt-1 w-full accent-[#0B2D5C]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cropMode}
                    onChange={(e) => setCropMode(e.target.checked)}
                    className="rounded border-slate-300 accent-[#07834B]"
                  />
                  Crop & optimize to {targetWidth} × {targetHeight} px WebP
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDataUrl(null);
                      setPendingFileName('');
                      setCropMode(false);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={handleSaveUploadedImage}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#07834B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#066d3e] disabled:opacity-60"
                  >
                    {uploading ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {uploading ? 'Uploading...' : 'Save Image'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            image?.url &&
            canEdit && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5 text-[#0B2D5C]" />
                    Frame Fit & Focal Position
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChange({ ...image, fitMode: 'cover' })}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        image.fitMode !== 'contain'
                          ? 'bg-[#0B2D5C] text-white'
                          : 'border border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      Cover
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ ...image, fitMode: 'contain' })}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        image.fitMode === 'contain'
                          ? 'bg-[#0B2D5C] text-white'
                          : 'border border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      Contain
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="text-slate-600">
                    Focal X ({savedPos.x}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={savedPos.x}
                      onChange={(e) =>
                        onChange({ ...image, objectPosition: `${e.target.value}% ${savedPos.y}%` })
                      }
                      className="mt-1 w-full accent-[#0B2D5C]"
                    />
                  </label>
                  <label className="text-slate-600">
                    Focal Y ({savedPos.y}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={savedPos.y}
                      onChange={(e) =>
                        onChange({ ...image, objectPosition: `${savedPos.x}% ${e.target.value}%` })
                      }
                      className="mt-1 w-full accent-[#0B2D5C]"
                    />
                  </label>
                </div>
              </div>
            )
          )}

          {statusMessage && (
            <div
              className={`rounded-lg px-3 py-2 text-xs font-medium ${
                statusMessage.type === 'success'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {statusMessage.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const WelcomePopupImageUploader: React.FC<WelcomePopupImageUploaderProps> = ({
  useSingleImage,
  onToggleSingleImage,
  desktopImage,
  mobileImage,
  onDesktopImageChange,
  onMobileImageChange,
  canEdit,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <p className="text-sm font-bold text-[#0B2D5C]">Poster Delivery Mode</p>
          <p className="text-xs text-slate-600">
            Use one responsive poster for all devices, or upload dedicated Desktop (4:3) & Mobile (5:6) posters.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => onToggleSingleImage(true)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              useSingleImage
                ? 'bg-[#0B2D5C] text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Single Poster (Desktop + Mobile)
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => onToggleSingleImage(false)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              !useSingleImage
                ? 'bg-[#07834B] text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Separate Desktop & Mobile Posters
          </button>
        </div>
      </div>

      <SinglePosterSlotEditor
        slot="desktop"
        image={desktopImage}
        onChange={onDesktopImageChange}
        canEdit={canEdit}
      />

      {!useSingleImage && (
        <SinglePosterSlotEditor
          slot="mobile"
          image={mobileImage}
          onChange={(next) => onMobileImageChange(next)}
          canEdit={canEdit}
        />
      )}
    </div>
  );
};
