import React, { useState } from 'react';
import { Award, ShieldCheck, Eye, Download, FileCheck, CheckCircle2 } from 'lucide-react';
import { CertificateItem } from '../../types';
import { CertificateLightboxModal } from './CertificateLightboxModal';
import { CinematicHeading } from '../common/CinematicPageHeader';

interface CertificatesGalleryProps {
  heading: string;
  subtitle: string;
  description: string;
  certificates: CertificateItem[];
}

export const CertificatesGallery: React.FC<CertificatesGalleryProps> = ({
  heading,
  subtitle,
  description,
  certificates,
}) => {
  const [selectedCert, setSelectedCert] = useState<CertificateItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeCerts = certificates
    .filter((c) => c.enabled)
    .sort((a, b) => a.order - b.order);

  const handleImageError = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <section className="py-16 sm:py-24 bg-white border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-bold uppercase tracking-wider border border-blue-200">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            Accreditations & Legal Compliance
          </div>
          <CinematicHeading
            pageKey="about"
            sectionKey="about.certificates"
            as="h2"
            tone="light"
            data-testid="about-certificates-heading"
            className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
            text={heading || 'Certificates & Registrations'}
          />
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {subtitle ||
              'Government recognized, standards-certified manufacturing and industrial excellence.'}
          </p>
          {description && (
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mx-auto pt-1">
              {description}
            </p>
          )}
        </div>

        {/* 6 Certificate Cards Grid: 3 cols on desktop, 2 on tablet, 1 on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {activeCerts.map((cert) => {
            const hasFailed = failedImages[cert.id];

            return (
              <div
                key={cert.id}
                onClick={() => setSelectedCert(cert)}
                className="group cursor-pointer bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-xl hover:border-blue-400 transition-all duration-300 flex flex-col overflow-hidden"
              >
                {/* Certificate Frame Preview */}
                <div className="relative bg-slate-50 border-b border-slate-100 p-4 sm:p-5 flex items-center justify-center h-64 overflow-hidden">
                  {/* Subtle corner document accents */}
                  <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-slate-300 group-hover:border-blue-500 transition-colors" />
                  <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-slate-300 group-hover:border-blue-500 transition-colors" />
                  <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-slate-300 group-hover:border-blue-500 transition-colors" />
                  <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-slate-300 group-hover:border-blue-500 transition-colors" />

                  {hasFailed ? (
                    <div className="text-center p-4">
                      <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-700 mx-auto flex items-center justify-center mb-2">
                        <Award className="w-7 h-7" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 block">
                        Official Government Certificate
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {cert.authority}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={cert.imageUrl}
                      alt={cert.altText || cert.title}
                      onError={() => handleImageError(cert.id)}
                      className="max-h-full max-w-full object-contain drop-shadow-sm group-hover:scale-105 transition-transform duration-300 rounded"
                      loading="lazy"
                    />
                  )}

                  {/* Hover Overlay Button */}
                  <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white text-slate-900 text-xs font-bold rounded-lg shadow-lg">
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                      View Certificate
                    </span>
                  </div>

                  {/* Certified badge top right */}
                  <div className="absolute top-3 right-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                      <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                    </span>
                  </div>
                </div>

                {/* Certificate Meta Details */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-2">
                      {cert.title}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-1">
                      {cert.authority}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    {cert.registrationNumber ? (
                      <span className="text-[11px] font-mono text-slate-600 truncate max-w-[200px]" title={cert.registrationNumber}>
                        {cert.registrationNumber}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Certified Body</span>
                    )}

                    <span className="text-blue-600 font-bold group-hover:underline inline-flex items-center gap-1 text-[11px]">
                      Full Preview <Eye className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lightbox Modal */}
      {selectedCert && (
        <CertificateLightboxModal
          certificate={selectedCert}
          onClose={() => setSelectedCert(null)}
        />
      )}
    </section>
  );
};
