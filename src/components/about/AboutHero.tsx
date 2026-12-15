import React, { useState } from 'react';
import { ArrowRight, Sparkles, CheckCircle2, ShieldCheck, Factory, Layers, Award } from 'lucide-react';
import { AboutUsData } from '../../types';
import { CinematicHeroVideoLayer } from '../common/CinematicHeroVideoLayer';
import { CinematicHeading, CinematicSubtitle } from '../common/CinematicPageHeader';

interface AboutHeroProps {
  heroData: AboutUsData['hero'];
  onNavigate: (view: string) => void;
}

export const AboutHero: React.FC<AboutHeroProps> = ({ heroData, onNavigate }) => {
  const [hasCinematicBg, setHasCinematicBg] = useState(false);

  return (
    <section
      className={`relative overflow-hidden pt-8 pb-16 sm:py-20 border-b border-slate-100 ${
        hasCinematicBg ? 'bg-[#0B162C] text-white' : 'bg-white'
      }`}
    >
      <CinematicHeroVideoLayer pageKey="about" onActiveChange={setHasCinematicBg} />
      {/* Subtle Background Accents */}
      {!hasCinematicBg && (
        <>
          <div className="absolute top-0 right-0 -mr-24 -mt-24 w-96 h-96 rounded-full bg-blue-50/70 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 -mb-20 w-80 h-80 rounded-full bg-purple-50/50 blur-3xl pointer-events-none" />
        </>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left Column: Story & CTAs */}
          <div className="lg:col-span-7 space-y-6">
            {/* Badge */}
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold tracking-wide uppercase ${
                hasCinematicBg
                  ? 'bg-white/10 text-emerald-300 border-white/20'
                  : 'bg-blue-50 text-blue-800 border-blue-200/80'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${hasCinematicBg ? 'text-emerald-300' : 'text-blue-600'}`} />
              <span>{heroData.badge || 'ABOUT KITCHKRAFT INDUSTRIES PVT. LTD.'}</span>
            </div>

            {/* Main Heading */}
            <CinematicHeading
              pageKey="about"
              sectionKey="about.hero"
              as="h1"
              tone={hasCinematicBg ? 'dark' : 'light'}
              data-testid="about-hero-heading"
              className={`text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.15] ${
                hasCinematicBg ? 'text-white' : 'text-slate-900'
              }`}
              text={heroData.heading || 'About KitchKraft Industries Pvt. Ltd.'}
            />

            {/* Paragraphs */}
            <div
              className={`space-y-4 text-base sm:text-lg leading-relaxed ${
                hasCinematicBg ? 'text-slate-200' : 'text-slate-600'
              }`}
            >
              {heroData.paragraphs && heroData.paragraphs.length > 0 ? (
                heroData.paragraphs.map((p, idx) =>
                  idx === 0 ? (
                    <CinematicSubtitle
                      key={idx}
                      pageKey="about"
                      sectionKey="about.hero"
                      tone={hasCinematicBg ? 'dark' : 'light'}
                      data-testid="about-hero-subtitle"
                      className={`font-normal ${hasCinematicBg ? 'text-slate-200' : 'text-slate-700'}`}
                      text={p}
                    />
                  ) : (
                    <p key={idx} className={`font-normal ${hasCinematicBg ? 'text-slate-200' : 'text-slate-700'}`}>
                      {p}
                    </p>
                  )
                )
              ) : (
                <>
                  <CinematicSubtitle
                    pageKey="about"
                    sectionKey="about.hero"
                    tone={hasCinematicBg ? 'dark' : 'light'}
                    data-testid="about-hero-subtitle"
                    className={`font-normal ${hasCinematicBg ? 'text-slate-200' : 'text-slate-700'}`}
                    text="KitchKraft Industries Pvt. Ltd. specializes in commercial kitchen equipment solutions for restaurants, hotels, cafés, food service businesses, and institutional kitchens. We focus on designing, manufacturing, and supplying equipment tailored to our clients' operational requirements."
                  />
                  <p className={hasCinematicBg ? 'text-slate-300' : 'text-slate-600'}>
                    From kitchen planning and equipment fabrication to installation and after-sales support, we work closely with our clients to create kitchens that are practical, efficient, and built for heavy daily use.
                  </p>
                </>
              )}
            </div>

            {/* Key Pillars Checklist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {[
                { title: 'AISI 304 Prime Food Grade Stainless Steel', icon: ShieldCheck },
                { title: 'Turnkey Layout Engineering & CAD Design', icon: Layers },
                { title: 'Heavy-Duty Burners & Refrigeration Systems', icon: Factory },
                { title: 'ISO 9001:2015 Certified Quality Assurance', icon: Award },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div key={idx} className="flex items-start gap-2.5">
                    <div className="w-5 h-5 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                      {item.title}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Call to Actions */}
            <div className="pt-4 flex flex-wrap items-center gap-4">
              <button
                onClick={() => onNavigate(heroData.primaryCtaLink || 'products')}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-bold rounded-xl text-sm shadow-md hover:shadow-lg transition-all duration-200 group"
              >
                <span>{heroData.primaryCtaText || 'Explore Our Products'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>

              <button
                onClick={() => onNavigate('contact')}
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-sm transition-colors border border-slate-200"
              >
                Schedule Facility Visit
              </button>
            </div>
          </div>

          {/* Right Column: High-Res Commercial Kitchen Image */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              {/* Frame glow & shadow */}
              <div className="absolute -inset-1.5 bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-600 rounded-2xl opacity-20 blur-lg transition duration-500 group-hover:opacity-30" />

              <div className="relative rounded-2xl overflow-hidden bg-slate-900 shadow-2xl border border-slate-200">
                <img
                  src={heroData.imageUrl || 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1200&q=80'}
                  alt="AI-generated stainless steel commercial kitchen interior"
                  className="w-full h-[360px] sm:h-[440px] object-cover hover:scale-105 transition-transform duration-700"
                  loading="lazy"
                />

                {/* Overlay card / Industrial badge */}
                <div className="absolute bottom-4 left-4 right-4 bg-slate-950/85 backdrop-blur-md p-4 rounded-xl border border-white/10 text-white shadow-xl">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-blue-400 text-xs font-bold uppercase tracking-wider">
                        <Factory className="w-3.5 h-3.5" />
                        Vaishali, Bihar Manufacturing Unit
                      </div>
                      <p className="text-xs text-slate-200 font-medium mt-0.5">
                        15,000+ sq. ft. CNC Laser Cutting & Heavy Sheet Fabrication
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-block px-2.5 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-lg text-[11px] font-bold">
                        100% AISI 304
                      </span>
                    </div>
                  </div>
                  <a
                    href="https://www.vecteezy.com/photo/68828785-stainless-steel-commercial-kitchen-interior-with-stove-oven-range-hood-sink-and-appliances"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-[9px] font-medium text-slate-400 underline underline-offset-2 hover:text-white"
                  >
                    AI-generated image by Diluwar Nusen / Vecteezy
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
