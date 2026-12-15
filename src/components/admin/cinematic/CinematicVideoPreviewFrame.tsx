import React from 'react';
import { Monitor, Smartphone, Tablet, Columns2 } from 'lucide-react';
import type {
  CinematicVideoPageConfig,
  CinematicVideoPublicPagePayload,
} from '../../../types';
import { CinematicHeroVideoLayer } from '../../common/CinematicHeroVideoLayer';

export type PreviewViewportMode = 'desktop' | 'tablet' | 'mobile';

interface CinematicVideoPreviewFrameProps {
  page: CinematicVideoPageConfig;
  draftPayload: CinematicVideoPublicPagePayload;
  publishedPayload: CinematicVideoPublicPagePayload | null;
  viewport: PreviewViewportMode;
  onViewportChange: (mode: PreviewViewportMode) => void;
  compareMode: boolean;
  onCompareModeChange: (compare: boolean) => void;
}

const HeroOverlayMock: React.FC<{
  page: CinematicVideoPageConfig;
  payload: CinematicVideoPublicPagePayload | null;
  viewport: PreviewViewportMode;
  badgeLabel: string;
}> = ({ page, payload, viewport, badgeLabel }) => {
  const isMobile = viewport === 'mobile';
  const hasVideo = Boolean(payload?.enabled && payload.videos.length > 0);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-slate-300 bg-[#0B162C] text-white shadow-inner ${
        isMobile ? 'mx-auto w-[300px] min-h-[430px]' : viewport === 'tablet' ? 'mx-auto max-w-[680px] min-h-[340px]' : 'w-full min-h-[340px]'
      }`}
    >
      <CinematicHeroVideoLayer
        pageKey={page.pageKey}
        previewPayload={payload}
        forceMobile={isMobile}
      />

      {/* Top label showing which version is rendered */}
      <div className="relative z-10 flex items-center justify-between border-b border-white/10 bg-slate-950/35 px-4 py-2 text-[11px] font-medium text-slate-200">
        <span>{badgeLabel}</span>
        <span className="tabular-nums text-slate-300">
          {page.pageLabel} · {viewport.toUpperCase()}
        </span>
      </div>

      {/* Realistic Hero Foreground Content matching live KitchKraft pages */}
      <div
        className={`relative z-10 flex flex-col justify-center ${
          isMobile ? 'px-5 py-9 text-left' : 'px-8 py-12 max-w-2xl'
        }`}
      >
        <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
          KitchKraft Industries Pvt. Ltd. · AISI 304 Certified
        </p>
        <h3
          className={`mt-2 font-bold tracking-tight text-white ${
            isMobile ? 'text-xl leading-snug' : 'text-2xl sm:text-3xl leading-tight'
          }`}
        >
          {page.heroPreviewHeading}
        </h3>
        <p
          className={`mt-3 text-slate-200/95 leading-relaxed ${
            isMobile ? 'text-xs line-clamp-4' : 'text-sm line-clamp-3'
          }`}
        >
          {page.heroPreviewSubheading}
        </p>

        <div className={`mt-5 flex flex-wrap gap-2.5 ${isMobile ? 'flex-col' : 'items-center'}`}>
          <span className="inline-flex items-center justify-center rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm">
            {page.heroPreviewPrimaryCta}
          </span>
          {page.heroPreviewSecondaryCta && (
            <span className="inline-flex items-center justify-center rounded-md border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-white">
              {page.heroPreviewSecondaryCta}
            </span>
          )}
        </div>

        {!hasVideo && (
          <p className="mt-4 text-xs text-amber-300">
            Background video is currently disabled or empty for this state — standard static page header will display.
          </p>
        )}
      </div>
    </div>
  );
};

export const CinematicVideoPreviewFrame: React.FC<CinematicVideoPreviewFrameProps> = ({
  page,
  draftPayload,
  publishedPayload,
  viewport,
  onViewportChange,
  compareMode,
  onCompareModeChange,
}) => {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[#0B162C]">Live Hero Background Preview</h4>
          <p className="text-xs text-slate-500">
            Verify text legibility, overlay contrast, and video framing behind live page headings and CTA buttons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onViewportChange('desktop')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition ${
                viewport === 'desktop'
                  ? 'bg-[#0B162C] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => onViewportChange('tablet')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition ${
                viewport === 'tablet'
                  ? 'bg-[#0B162C] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Tablet className="h-3.5 w-3.5" />
              Tablet
            </button>
            <button
              type="button"
              onClick={() => onViewportChange('mobile')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition ${
                viewport === 'mobile'
                  ? 'bg-[#0B162C] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile
            </button>
          </div>

          <button
            type="button"
            onClick={() => onCompareModeChange(!compareMode)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              compareMode
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            {compareMode ? 'Comparing Live vs Draft' : 'Compare Live vs Draft'}
          </button>
        </div>
      </div>

      {compareMode ? (
        <div className="grid grid-cols-1 gap-4">
          <HeroOverlayMock
            page={page}
            payload={publishedPayload}
            viewport={viewport}
            badgeLabel="Current Published Live Version"
          />
          <HeroOverlayMock
            page={page}
            payload={draftPayload}
            viewport={viewport}
            badgeLabel="Working Draft Preview"
          />
        </div>
      ) : (
        <HeroOverlayMock
          page={page}
          payload={draftPayload}
          viewport={viewport}
          badgeLabel="Working Editor Preview"
        />
      )}
    </div>
  );
};
