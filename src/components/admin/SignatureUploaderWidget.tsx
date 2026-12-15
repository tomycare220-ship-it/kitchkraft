import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crop,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { DocumentKind, DocumentSignatureAsset, DocumentStudioConfig } from '../../types';
import { api } from '../../utils/api';
import {
  SIGNATURE_MAX_BYTES,
  SIGNATURE_REQUIRED_HEIGHT,
  SIGNATURE_REQUIRED_WIDTH,
  formatBytesKb,
  inspectSignatureFileInBrowser,
  processSignatureImageTo600x600,
  validateSignatureDataUrlStrict,
  validateSignatureMetadata,
} from '../../utils/signatureValidation';

interface SignatureUploaderWidgetProps {
  /** 'studio' syncs validated 600x600 imageUrl into parent form; 'inline-document' lets user upload, crop/compress, save directly to library, and apply to the active Invoice/Quotation */
  mode: 'studio' | 'inline-document';
  documentKind?: DocumentKind;
  /** Controlled image URL in studio mode */
  value?: string;
  onChange?: (imageUrl: string) => void;
  /** Called in inline-document mode when saved to backend signature library */
  onSavedSignature?: (signature: DocumentSignatureAsset, updatedConfig: DocumentStudioConfig) => void;
  /** Optional default signer name prefill */
  defaultSignerName?: string;
  disabled?: boolean;
}

const CHECKERBOARD_BG = {
  backgroundImage:
    'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
  backgroundColor: '#ffffff',
};

export const SignatureUploaderWidget: React.FC<SignatureUploaderWidgetProps> = ({
  mode,
  documentKind = 'invoice',
  value,
  onChange,
  onSavedSignature,
  defaultSignerName = '',
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Raw uploaded image state (for preview, validation, and cropping/resizing)
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceFileName, setSourceFileName] = useState('');
  const [sourceMeta, setSourceMeta] = useState<{
    mimeType: string;
    width: number;
    height: number;
    byteSize: number;
  } | null>(null);

  // Validated ready-to-save 600x600 <= 600KB output
  const [readyDataUrl, setReadyDataUrl] = useState<string>(value || '');
  const [readyMeta, setReadyMeta] = useState<{
    mimeType: string;
    width: number;
    height: number;
    byteSize: number;
  } | null>(null);

  // Crop / resize controls
  const [showCropper, setShowCropper] = useState(false);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [preserveTransparency, setPreserveTransparency] = useState<boolean>(true);

  // Inline-document library save fields
  const [label, setLabel] = useState('');
  const [signerName, setSignerName] = useState(defaultSignerName);
  const [setAsDefault, setSetAsDefault] = useState<Record<DocumentKind, boolean>>({
    invoice: documentKind === 'invoice',
    quotation: documentKind === 'quotation',
    challan: documentKind === 'challan',
  });

  // Status feedback
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [infoMessage, setInfoMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [savingToLibrary, setSavingToLibrary] = useState(false);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState('');

  // Sync controlled value in studio mode
  useEffect(() => {
    if (mode !== 'studio') return;
    const nextVal = value || '';
    setReadyDataUrl(nextVal);
    if (!nextVal) {
      setReadyMeta(null);
      setSourceImg(null);
      setSourceMeta(null);
      setShowCropper(false);
      setValidationErrors([]);
      return;
    }
    const check = validateSignatureDataUrlStrict(nextVal);
    if (check.valid && check.width && check.height && check.byteSize && check.mimeType) {
      setReadyMeta({
        mimeType: check.mimeType,
        width: check.width,
        height: check.height,
        byteSize: check.byteSize,
      });
    }
  }, [mode, value]);

  const handleFileSelected = async (file?: File) => {
    if (!file) return;
    setErrorMessage('');
    setInfoMessage('');
    setSavedSuccessMsg('');
    setValidationErrors([]);

    try {
      const { dataUrl, img, meta } = await inspectSignatureFileInBrowser(file);
      setSourceImg(img);
      setSourceFileName(file.name);
      setSourceMeta(meta);
      setPreserveTransparency(meta.mimeType === 'image/png');
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setFitMode('contain');

      if (!label.trim()) {
        const cleanBase = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setLabel(cleanBase ? `${cleanBase} Signature` : 'Authorised Signatory');
      }

      const check = validateSignatureMetadata(meta);
      if (check.valid) {
        setReadyDataUrl(dataUrl);
        setReadyMeta(meta);
        setShowCropper(false);
        setValidationErrors([]);
        setInfoMessage('Image meets exact 600 × 600 px and <= 600 KB requirements.');
        onChange?.(dataUrl);
      } else {
        // Do NOT silently upload/apply an invalid file! Require crop/resize/compress first.
        setReadyDataUrl('');
        setReadyMeta(null);
        onChange?.('');
        setValidationErrors(check.errors);
        setShowCropper(true);
      }
    } catch (err: any) {
      setReadyDataUrl('');
      setReadyMeta(null);
      setSourceImg(null);
      setSourceMeta(null);
      setShowCropper(false);
      setErrorMessage(err?.message || 'Invalid signature image file.');
      onChange?.('');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyCropAndCompress = () => {
    if (!sourceImg) return;
    setErrorMessage('');
    setInfoMessage('');
    try {
      const processed = processSignatureImageTo600x600(sourceImg, {
        mode: fitMode,
        zoom,
        offsetX,
        offsetY,
        preserveTransparency,
        preferredFormat:
          preserveTransparency && sourceMeta?.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
      });
      const strictCheck = validateSignatureDataUrlStrict(processed.dataUrl);
      if (!strictCheck.valid) {
        setErrorMessage(strictCheck.error || 'Could not optimize signature image to required limits.');
        return;
      }
      setReadyDataUrl(processed.dataUrl);
      setReadyMeta({
        mimeType: processed.mimeType,
        width: processed.width,
        height: processed.height,
        byteSize: processed.byteSize,
      });
      setValidationErrors([]);
      setInfoMessage(
        processed.note ||
          `Ready: ${processed.width} × ${processed.height} px • ${formatBytesKb(processed.byteSize)} (${
            processed.transparencyPreserved ? 'Transparent PNG' : 'JPEG'
          })`
      );
      onChange?.(processed.dataUrl);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to crop/resize image.');
    }
  };

  const handleRemove = () => {
    setSourceImg(null);
    setSourceFileName('');
    setSourceMeta(null);
    setReadyDataUrl('');
    setReadyMeta(null);
    setShowCropper(false);
    setValidationErrors([]);
    setInfoMessage('');
    setErrorMessage('');
    setSavedSuccessMsg('');
    onChange?.('');
  };

  const handleSaveToLibrary = async () => {
    setErrorMessage('');
    setSavedSuccessMsg('');
    if (!readyDataUrl) {
      setErrorMessage('Please upload and resize/compress a valid 600 × 600 px (<= 600 KB) signature first.');
      return;
    }
    const strict = validateSignatureDataUrlStrict(readyDataUrl);
    if (!strict.valid) {
      setErrorMessage(strict.error || 'Signature image failed 600 × 600 px / 600 KB validation.');
      return;
    }
    const finalLabel = label.trim() || `${signerName.trim() || 'Authorised'} Signature`;

    setSavingToLibrary(true);
    try {
      const res = await api.saveDocumentSignature({
        label: finalLabel,
        role: 'Authorized Signatory',
        signerName: signerName.trim(),
        imageUrl: readyDataUrl,
        isStamp: false,
        isEnabled: true,
        isApproved: true,
        isDefaultFor: {
          invoice: Boolean(setAsDefault.invoice),
          quotation: Boolean(setAsDefault.quotation),
          challan: Boolean(setAsDefault.challan),
        },
        position: 'right',
        widthPx: 140,
        heightPx: 54,
      });
      setSavedSuccessMsg(`Saved "${res.signature.label}" to Signature Library & applied to this document.`);
      onSavedSignature?.(res.signature, res.config);
      setShowCropper(false);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save signature to database.');
    } finally {
      setSavingToLibrary(false);
    }
  };

  const isValidReady = Boolean(
    readyDataUrl &&
      readyMeta &&
      readyMeta.width === SIGNATURE_REQUIRED_WIDTH &&
      readyMeta.height === SIGNATURE_REQUIRED_HEIGHT &&
      readyMeta.byteSize <= SIGNATURE_MAX_BYTES
  );

  return (
    <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[#5B2C83]" />
            <span>Signature Image Upload (600 × 600 px, Max 600 KB)</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Supports PNG (transparent background preserved), JPG, and JPEG. Auto crop/resize &amp; compress built-in.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <label
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F294D] hover:opacity-95 text-white font-semibold cursor-pointer ${
              disabled ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{readyDataUrl || sourceImg ? 'Replace Image' : 'Upload Signature'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              disabled={disabled}
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
              className="hidden"
            />
          </label>
          {(readyDataUrl || sourceImg) && (
            <button
              type="button"
              disabled={disabled}
              onClick={handleRemove}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>
      </div>

      {/* Validation Errors (never silently upload invalid file) */}
      {(errorMessage || validationErrors.length > 0) && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
          {errorMessage && (
            <div className="flex items-start gap-1.5 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
          {validationErrors.map((err, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{err}</span>
            </div>
          ))}
          {sourceImg && validationErrors.length > 0 && (
            <div className="pt-1.5">
              <button
                type="button"
                onClick={handleApplyCropAndCompress}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B2C83] hover:opacity-95 text-white font-bold cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Resize &amp; Compress to 600 × 600 px (&le; 600 KB)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {infoMessage && (
        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{infoMessage}</span>
        </div>
      )}

      {savedSuccessMsg && (
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center gap-1.5 font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{savedSuccessMsg}</span>
        </div>
      )}

      {/* Preview & Dimension/Size Metadata */}
      {(readyDataUrl || sourceImg) && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start pt-1">
          {/* Checkerboard Preview Box */}
          <div className="md:col-span-5 space-y-2">
            <div
              style={CHECKERBOARD_BG}
              className="border border-slate-300 rounded-lg p-2 flex items-center justify-center h-36 overflow-hidden relative"
            >
              <img
                src={readyDataUrl || sourceImg?.src}
                alt="Signature Preview"
                className="max-h-32 max-w-full object-contain"
              />
              {isValidReady && (
                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                  600×600 Valid
                </span>
              )}
            </div>

            {/* Live Metadata Table */}
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-1.5 text-center">
                <div className="text-[10px] text-slate-500">Dimensions</div>
                <div
                  className={`font-mono font-bold tabular-nums ${
                    (readyMeta?.width ?? sourceMeta?.width) === 600 &&
                    (readyMeta?.height ?? sourceMeta?.height) === 600
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {readyMeta
                    ? `${readyMeta.width}×${readyMeta.height}`
                    : sourceMeta
                    ? `${sourceMeta.width}×${sourceMeta.height}`
                    : '—'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-1.5 text-center">
                <div className="text-[10px] text-slate-500">File Size</div>
                <div
                  className={`font-mono font-bold tabular-nums ${
                    (readyMeta?.byteSize ?? sourceMeta?.byteSize ?? 0) <= SIGNATURE_MAX_BYTES
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {readyMeta
                    ? formatBytesKb(readyMeta.byteSize)
                    : sourceMeta
                    ? formatBytesKb(sourceMeta.byteSize)
                    : '—'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-1.5 text-center">
                <div className="text-[10px] text-slate-500">Format</div>
                <div className="font-mono font-bold text-slate-800 uppercase">
                  {(readyMeta?.mimeType || sourceMeta?.mimeType || '').includes('png') ? 'PNG' : 'JPG'}
                </div>
              </div>
            </div>

            {sourceImg && (
              <button
                type="button"
                onClick={() => setShowCropper((prev) => !prev)}
                className="w-full py-1.5 px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crop className="w-3.5 h-3.5" />
                <span>{showCropper ? 'Hide Crop / Resize Controls' : 'Crop / Resize to 600 × 600 px'}</span>
              </button>
            )}
          </div>

          {/* Crop/Resize Panel + Inline Library Save Controls */}
          <div className="md:col-span-7 space-y-3">
            {sourceImg && showCropper && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Crop &amp; Resize to 600 × 600 px</span>
                  {sourceFileName && (
                    <span className="text-[10px] text-slate-500 truncate max-w-[180px]">{sourceFileName}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="sig-fit-mode"
                      checked={fitMode === 'contain'}
                      onChange={() => setFitMode('contain')}
                    />
                    <span>Fit Whole Signature</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="sig-fit-mode"
                      checked={fitMode === 'cover'}
                      onChange={() => setFitMode('cover')}
                    />
                    <span>Crop &amp; Fill 600×600</span>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                      Zoom ({zoom.toFixed(1)}x)
                    </label>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                      Horizontal ({offsetX}%)
                    </label>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      step={5}
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                      Vertical ({offsetY}%)
                    </label>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      step={5}
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preserveTransparency}
                      onChange={(e) => setPreserveTransparency(e.target.checked)}
                    />
                    <span>Preserve Transparent PNG</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleApplyCropAndCompress}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B2C83] hover:opacity-95 text-white font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Apply 600 × 600 Crop</span>
                  </button>
                </div>
              </div>
            )}

            {/* Inline Document Save-to-Library Section */}
            {mode === 'inline-document' && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="font-bold text-slate-800">Save to Reusable Signature Library</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Signature Label *</label>
                    <input
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="e.g. Managing Director Signature"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Signer Name</label>
                    <input
                      type="text"
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      placeholder="e.g. Authorised Signatory"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className="font-semibold text-slate-600">Set Default For:</span>
                  {(['invoice', 'quotation', 'challan'] as DocumentKind[]).map((kind) => (
                    <label key={kind} className="flex items-center gap-1 cursor-pointer capitalize">
                      <input
                        type="checkbox"
                        checked={setAsDefault[kind]}
                        onChange={(e) =>
                          setSetAsDefault((prev) => ({ ...prev, [kind]: e.target.checked }))
                        }
                      />
                      <span>{kind}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!isValidReady || savingToLibrary}
                  onClick={handleSaveToLibrary}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savingToLibrary ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {savingToLibrary
                      ? 'Saving Signature...'
                      : 'Save Signature & Apply to Document'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
