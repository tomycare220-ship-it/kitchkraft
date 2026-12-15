import React from 'react';
import { ArrowRight } from 'lucide-react';
import { WebsitePageSection } from '../../types';

interface CmsPageSectionsRendererProps {
  sections?: WebsitePageSection[];
  onNavigate?: (view: string, params?: any) => void;
  className?: string;
}

function handleActionLink(
  link: string | undefined,
  onNavigate?: (view: string, params?: any) => void
) {
  const clean = (link || '').trim();
  if (!clean) return;
  if (/^https?:\/\//i.test(clean)) {
    window.location.assign(clean);
    return;
  }
  onNavigate?.(clean.replace(/^\/+/, ''));
}

export const CmsPageSectionsRenderer: React.FC<CmsPageSectionsRendererProps> = ({
  sections,
  onNavigate,
  className = '',
}) => {
  const visible = (sections || [])
    .filter((s) => s.enabled && (s.title?.trim() || s.body?.trim() || s.imageUrl || s.videoUrl))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (visible.length === 0) return null;

  return (
    <div className={`max-w-7xl mx-auto px-4 sm:px-6 space-y-8 ${className}`}>
      {visible.map((sec, idx) => {
        const hasMedia = Boolean(sec.videoUrl || sec.imageUrl);
        const reverseMedia = idx % 2 === 1;

        if (sec.sectionType === 'banner') {
          return (
            <section
              key={sec.id}
              className="rounded-2xl bg-gradient-to-r from-[#0F294D] to-[#1e3a8a] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-slate-800"
            >
              <div className="space-y-2 max-w-2xl">
                {sec.subtitle && (
                  <div className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
                    {sec.subtitle}
                  </div>
                )}
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{sec.title}</h2>
                {sec.body && <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{sec.body}</p>}
              </div>
              {sec.buttonText && (
                <button
                  type="button"
                  onClick={() => handleActionLink(sec.buttonLink || 'contact', onNavigate)}
                  className="px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <span>{sec.buttonText}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </section>
          );
        }

        return (
          <section
            key={sec.id}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
          >
            <div
              className={`${
                hasMedia ? 'lg:col-span-7' : 'lg:col-span-12'
              } space-y-3 ${hasMedia && reverseMedia ? 'lg:order-2' : ''}`}
            >
              {sec.subtitle && (
                <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-orange-600">
                  {sec.subtitle}
                </span>
              )}
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                {sec.title}
              </h2>
              {sec.body && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {sec.body}
                </p>
              )}
              {sec.buttonText && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => handleActionLink(sec.buttonLink || 'catalog', onNavigate)}
                    className="px-4 py-2.5 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{sec.buttonText}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {hasMedia && (
              <div className={`lg:col-span-5 ${reverseMedia ? 'lg:order-1' : ''}`}>
                {sec.videoUrl ? (
                  <video
                    src={sec.videoUrl}
                    controls
                    muted
                    playsInline
                    className="w-full h-56 sm:h-64 object-cover rounded-xl border border-slate-200 bg-black"
                  />
                ) : (
                  <img
                    src={sec.imageUrl}
                    alt={sec.title}
                    className="w-full h-56 sm:h-64 object-cover rounded-xl border border-slate-200 bg-slate-50"
                  />
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
