import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Move,
  RotateCcw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  ALLOWED_PROFILE_PHOTO_EXTENSIONS,
  MAX_PROFILE_PHOTO_BYTES,
} from '../../utils/profileManagement';

export interface ProfilePhotoUploadPayload {
  fileName: string;
  dataBase64: string;
  mimeType: string;
}

interface ProfilePhotoCropModalProps {
  open: boolean;
  subjectName: string;
  currentPhotoUrl?: string;
  onClose: () => void;
  onUpload: (payload: ProfilePhotoUploadPayload) => Promise<void>;
}

const CROP_VIEWPORT_PX = 240;
const EXPORT_SIZE_PX = 512;

export const ProfilePhotoCropModal: React.FC<ProfilePhotoCropModalProps> = ({
  open,
  subjectName,
  currentPhotoUrl,
  onClose,
  onUpload,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  }>({ active: false, startX: 0, startY: 0, originOffsetX: 0, originOffsetY: 0 });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imageSrc, setImageSrc] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);

  useEffect(() => {
    if (!open) {
      setSelectedFile(null);
      setImageSrc('');
      setNaturalSize(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setErrorMsg('');
      setUploading(false);
      setProgressPct(0);
    }
  }, [open]);

  const computeBaseCoverScale = useCallback(
    (natW: number, natH: number) => {
      if (!natW || !natH) return 1;
      return Math.max(CROP_VIEWPORT_PX / natW, CROP_VIEWPORT_PX / natH);
    },
    []
  );

  const clampOffset = useCallback(
    (nextX: number, nextY: number, currentZoom: number, nat: { width: number; height: number } | null) => {
      if (!nat) return { x: 0, y: 0 };
      const baseScale = computeBaseCoverScale(nat.width, nat.height);
      const renderedW = nat.width * baseScale * currentZoom;
      const renderedH = nat.height * baseScale * currentZoom;
      const maxX = Math.max(0, (renderedW - CROP_VIEWPORT_PX) / 2);
      const maxY = Math.max(0, (renderedH - CROP_VIEWPORT_PX) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [computeBaseCoverScale]
  );

  useEffect(() => {
    if (naturalSize) {
      setOffset((prev) => clampOffset(prev.x, prev.y, zoom, naturalSize));
    }
  }, [zoom, naturalSize, clampOffset]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    const ext = file.name.includes('.') ? `.${file.name.split('.').pop()?.toLowerCase() || ''}` : '';
    if (!ALLOWED_PROFILE_PHOTO_EXTENSIONS.includes(ext as any)) {
      setErrorMsg('Unsupported image format. Please choose a JPG, JPEG, PNG, or WEBP file.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PROFILE_PHOTO_BYTES) {
      setErrorMsg('Image exceeds the 5 MB limit. Please select a smaller file.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setErrorMsg('Could not read the selected image file.');
        return;
      }
      const probe = new Image();
      probe.onload = () => {
        loadedImageRef.current = probe;
        setSelectedFile(file);
        setImageSrc(result);
        setNaturalSize({ width: probe.naturalWidth, height: probe.naturalHeight });
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      };
      probe.onerror = () => {
        setErrorMsg('The selected file is not a valid image. Please pick another JPG, PNG, or WEBP.');
      };
      probe.src = result;
    };
    reader.onerror = () => {
      setErrorMsg('Failed to read the image file. Please try again.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originOffsetX: offset.x,
      originOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !naturalSize) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setOffset(
      clampOffset(
        dragStateRef.current.originOffsetX + dx,
        dragStateRef.current.originOffsetY + dy,
        zoom,
        naturalSize
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if pointer already released
      }
    }
  };

  const buildCroppedPayload = (): ProfilePhotoUploadPayload => {
    const img = loadedImageRef.current;
    const file = selectedFile;
    if (!img || !naturalSize || !file) {
      throw new Error('Please choose a photo before saving.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_SIZE_PX;
    canvas.height = EXPORT_SIZE_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        fileName: file.name,
        dataBase64: imageSrc,
        mimeType: file.type || 'image/jpeg',
      };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, EXPORT_SIZE_PX, EXPORT_SIZE_PX);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const baseScale = computeBaseCoverScale(naturalSize.width, naturalSize.height);
    const renderedW = naturalSize.width * baseScale * zoom;
    const renderedH = naturalSize.height * baseScale * zoom;
    const ratio = EXPORT_SIZE_PX / CROP_VIEWPORT_PX;

    const drawW = renderedW * ratio;
    const drawH = renderedH * ratio;
    const drawX = (EXPORT_SIZE_PX - drawW) / 2 + offset.x * ratio;
    const drawY = (EXPORT_SIZE_PX - drawH) / 2 + offset.y * ratio;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // Preserve PNG transparency only when source is PNG and zoom didn't expose edges, otherwise optimized JPEG
    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    const targetMime = isPng ? 'image/png' : 'image/jpeg';
    const dataUrl = targetMime === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', 0.9);
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile-photo';
    const targetExt = targetMime === 'image/png' ? 'png' : 'jpg';

    return {
      fileName: `${baseName}.${targetExt}`,
      dataBase64: dataUrl,
      mimeType: targetMime,
    };
  };

  const handleSave = async () => {
    if (!selectedFile || !naturalSize) {
      setErrorMsg('Please select an image first.');
      return;
    }
    setErrorMsg('');
    setUploading(true);
    setProgressPct(20);

    try {
      const payload = buildCroppedPayload();
      setProgressPct(55);
      await onUpload(payload);
      setProgressPct(100);
      setTimeout(() => {
        setUploading(false);
        onClose();
      }, 220);
    } catch (err: any) {
      setUploading(false);
      setProgressPct(0);
      setErrorMsg(err?.message || 'Could not upload profile photo. Please try again.');
    }
  };

  if (!open) return null;

  const baseScale = naturalSize ? computeBaseCoverScale(naturalSize.width, naturalSize.height) : 1;
  const imgDisplayW = naturalSize ? naturalSize.width * baseScale * zoom : CROP_VIEWPORT_PX;
  const imgDisplayH = naturalSize ? naturalSize.height * baseScale * zoom : CROP_VIEWPORT_PX;

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-photo-title"
    >
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#0B2D5C] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#07834B] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h3 id="crop-photo-title" className="text-sm font-bold truncate">
                Upload & Crop Profile Photo
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {subjectName} • JPG, JPEG, PNG or WEBP (Max 5 MB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close photo upload dialog"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!imageSrc ? (
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center bg-slate-50/70">
              {currentPhotoUrl && (
                <div className="mb-4 flex justify-center">
                  <img
                    src={currentPhotoUrl}
                    alt="Current profile"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover ring-2 ring-slate-200"
                  />
                </div>
              )}
              <div className="w-12 h-12 rounded-full bg-[#0B2D5C]/10 text-[#0B2D5C] flex items-center justify-center mx-auto mb-3">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                Select a profile photo to preview and crop
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Supported formats: JPG, JPEG, PNG, WEBP • Maximum file size: 5 MB
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-[#092347] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Choose Image File
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-[240px_1fr] gap-5 items-start">
              {/* Interactive Crop Viewport */}
              <div className="flex flex-col items-center gap-2.5">
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ width: CROP_VIEWPORT_PX, height: CROP_VIEWPORT_PX }}
                  className="relative rounded-xl overflow-hidden bg-slate-900 border-2 border-[#0B2D5C] cursor-grab active:cursor-grabbing select-none touch-none"
                >
                  <img
                    src={imageSrc}
                    alt="Crop preview"
                    draggable={false}
                    style={{
                      width: `${imgDisplayW}px`,
                      height: `${imgDisplayH}px`,
                      transform: `translate(${(CROP_VIEWPORT_PX - imgDisplayW) / 2 + offset.x}px, ${
                        (CROP_VIEWPORT_PX - imgDisplayH) / 2 + offset.y
                      }px)`,
                    }}
                    className="max-w-none pointer-events-none select-none"
                  />
                  {/* Circular safe guide */}
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full ring-[999px] ring-slate-950/45 border-2 border-white/90"
                    aria-hidden="true"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Move className="w-3.5 h-3.5 text-[#0B2D5C]" />
                  <span>Drag photo to reposition</span>
                </div>
              </div>

              {/* Controls & Live Previews */}
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                    <span>Zoom & Resize</span>
                    <span className="font-mono tabular-nums text-[#0B2D5C]">{zoom.toFixed(2)}x</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                      aria-label="Zoom out"
                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(parseFloat(e.target.value))}
                      aria-label="Zoom level"
                      className="flex-1 accent-[#07834B] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                      aria-label="Zoom in"
                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live Avatar Preview Sizes */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Live Header & Profile Preview
                  </div>
                  <div className="flex items-center gap-4">
                    {[
                      { label: 'Header', px: 38 },
                      { label: 'Profile', px: 64 },
                    ].map((preview) => {
                      const ratio = preview.px / CROP_VIEWPORT_PX;
                      const pw = imgDisplayW * ratio;
                      const ph = imgDisplayH * ratio;
                      return (
                        <div key={preview.label} className="flex flex-col items-center gap-1">
                          <div
                            style={{ width: preview.px, height: preview.px }}
                            className="relative rounded-full overflow-hidden ring-2 ring-[#0B2D5C]/20 bg-slate-200"
                          >
                            <img
                              src={imageSrc}
                              alt={`${preview.label} preview`}
                              draggable={false}
                              style={{
                                width: `${pw}px`,
                                height: `${ph}px`,
                                transform: `translate(${(preview.px - pw) / 2 + offset.x * ratio}px, ${
                                  (preview.px - ph) / 2 + offset.y * ratio
                                }px)`,
                              }}
                              className="max-w-none pointer-events-none"
                            />
                          </div>
                          <span className="text-[10px] font-medium text-slate-500">{preview.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Crop
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-[#0B2D5C] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose Different Photo
                  </button>
                </div>

                {selectedFile && (
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    {selectedFile.name} ({(selectedFile.size / 1024).toFixed(0)} KB)
                  </p>
                )}
              </div>
            </div>
          )}

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0B2D5C]">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Uploading and optimizing photo...
                </span>
                <span className="font-mono tabular-nums">{progressPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#07834B] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!imageSrc || uploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#07834B] text-white text-xs font-semibold hover:bg-[#066d3e] transition-colors cursor-pointer disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Save Profile Photo
          </button>
        </div>
      </div>
    </div>
  );
};
