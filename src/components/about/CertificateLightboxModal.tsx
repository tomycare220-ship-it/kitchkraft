import React, { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, Download, ShieldCheck, Award, ExternalLink } from 'lucide-react';
import { CertificateItem } from '../../types';

interface CertificateLightboxModalProps {
  certificate: CertificateItem | null;
  onClose: () => void;
}

export const CertificateLightboxModal: React.FC<CertificateLightboxModalProps> = ({
  certificate,
  onClose,
}) => {
  const [scale, setScale] = useState(1);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    // Reset zoom and error on new certificate
    setScale(1);
    setImageFailed(false);

    // Escape key closes modal
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [certificate, onClose]);

  if (!certificate) return null;

  const handleZoomIn = () => setScale((prev) => Math.min(prev + 0.25, 2.5));
  const handleZoomOut = () => setScale((prev) => Math.max(prev - 0.25, 0.75));
  const handleResetZoom = () => setScale(1);

  const handleDownload = () => {
    // Open in new tab or trigger direct download
    const link = document.createElement('a');
    link.href = certificate.imageUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.download = `${certificate.title.replace(/\s+/g, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-3 pr-4">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                  Verified Official Document
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" /> Government Accredited
                </span>
              </div>
              <h3 id="certificate-modal-title" className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {certificate.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors"
              title="Close (Esc)"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Viewer Area */}
        <div className="relative flex-1 overflow-auto bg-slate-900/5 p-4 sm:p-8 flex items-center justify-center min-h-[360px] max-h-[65vh]">
          {imageFailed ? (
            <div className="text-center p-8 bg-white rounded-xl border border-slate-200 shadow-sm max-w-md">
              <Award className="w-16 h-16 text-blue-600 mx-auto mb-3" />
              <h4 className="font-bold text-slate-900 mb-1">{certificate.title}</h4>
              <p className="text-xs text-slate-500 mb-3">{certificate.authority}</p>
              <p className="text-xs font-mono text-blue-700 bg-blue-50 py-1.5 px-3 rounded-lg inline-block border border-blue-100">
                Reg No: {certificate.registrationNumber || 'Official Record'}
              </p>
              <div className="mt-4">
                <a
                  href={certificate.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View original document link
                </a>
              </div>
            </div>
          ) : (
            <div
              className="transition-transform duration-200 ease-out origin-center flex items-center justify-center shadow-lg rounded-lg overflow-hidden bg-white"
              style={{ transform: `scale(${scale})` }}
            >
              <img
                src={certificate.imageUrl}
                alt={certificate.altText || certificate.title}
                onError={() => setImageFailed(true)}
                className="max-h-[58vh] max-w-full object-contain select-none"
                loading="eager"
              />
            </div>
          )}
        </div>

        {/* Footer with Metadata & Zoom Controls */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="text-slate-600 font-medium">
              <span className="text-slate-400">Authority:</span> {certificate.authority}
            </p>
            {certificate.registrationNumber && (
              <p className="text-slate-600 font-mono text-[11px]">
                <span className="text-slate-400 font-sans">Identifier:</span> {certificate.registrationNumber}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Zoom Controls */}
            <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
              <button
                onClick={handleZoomOut}
                disabled={scale <= 0.75}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg disabled:opacity-40 transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono text-[11px] text-slate-600 select-none">
                {Math.round(scale * 100)}%
              </span>
              <button
                onClick={handleZoomIn}
                disabled={scale >= 2.5}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg disabled:opacity-40 transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                onClick={handleResetZoom}
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-white rounded-lg ml-0.5 transition-colors"
                title="Reset Zoom"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Download Button */}
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-xl shadow-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
