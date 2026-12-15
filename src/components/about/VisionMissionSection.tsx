import React, { useState } from 'react';
import { Target, Compass, CheckCircle2, Shield, Eye, Flame, Award } from 'lucide-react';
import { AboutUsData } from '../../types';
import { CinematicHeading, CinematicSubtitle } from '../common/CinematicPageHeader';

interface VisionMissionProps {
  vision: AboutUsData['vision'];
  mission: AboutUsData['mission'];
}

export const VisionMissionSection: React.FC<VisionMissionProps> = ({
  vision,
  mission,
}) => {
  const [visionImgFailed, setVisionImgFailed] = useState(false);
  const [missionImgFailed, setMissionImgFailed] = useState(false);

  return (
    <div className="py-16 sm:py-24 space-y-16 sm:space-y-24 bg-slate-50/50">
      {/* 1. OUR VISION (Text Left, Image Right) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Vision Content */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase tracking-wider">
              <Eye className="w-3.5 h-3.5 text-blue-600" />
              Strategic Direction
            </div>

            <CinematicHeading
              pageKey="about"
              sectionKey="about.vision"
              as="h2"
              tone="light"
              data-testid="about-vision-heading"
              className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
              text={vision.heading || 'Our Vision'}
            />

            <CinematicSubtitle
              pageKey="about"
              sectionKey="about.vision"
              tone="light"
              className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium"
              text={
                vision.content ||
                'To become a trusted and preferred commercial kitchen equipment brand recognized for reliable manufacturing, practical kitchen design, and strong customer relationships across regional and national markets.'
              }
            />

            {/* Vision Strategic Anchors */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                'National Brand Recognition & Trust',
                'Reliable In-House Manufacturing',
                'Ergonomic, Chef-Centric Design',
                'Long-Term Customer Partnerships',
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Vision Image */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl overflow-hidden bg-white shadow-xl border border-slate-200/90 group">
              {visionImgFailed ? (
                <div className="h-72 sm:h-80 bg-gradient-to-br from-blue-900 to-indigo-950 flex flex-col items-center justify-center text-white p-6 text-center">
                  <Eye className="w-16 h-16 text-blue-300 mb-3" />
                  <h4 className="font-bold text-lg mb-1">{vision.heading}</h4>
                  <p className="text-xs text-blue-200 max-w-xs">
                    Engineering India's most dependable commercial kitchen infrastructure.
                  </p>
                </div>
              ) : (
                <img
                  src={vision.imageUrl}
                  alt={vision.imageAlt || 'KitchKraft Vision - Commercial Kitchen Excellence'}
                  onError={() => setVisionImgFailed(true)}
                  className="w-full h-72 sm:h-80 object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
              )}
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-4 text-white">
                <span className="text-xs font-semibold text-blue-300 uppercase tracking-wider block">
                  Vision In Action
                </span>
                <span className="text-xs text-slate-200">
                  Precision fabrication crafted for high-output hospitality operations
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OUR MISSION (Image Left, Text Right - Alternating Layout) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Mission Image (Left on Desktop) */}
          <div className="lg:col-span-5 order-2 lg:order-1">
            <div className="relative rounded-2xl overflow-hidden bg-white shadow-xl border border-slate-200/90 group">
              {missionImgFailed ? (
                <div className="h-72 sm:h-80 bg-gradient-to-br from-indigo-900 to-slate-950 flex flex-col items-center justify-center text-white p-6 text-center">
                  <Target className="w-16 h-16 text-indigo-300 mb-3" />
                  <h4 className="font-bold text-lg mb-1">{mission.heading}</h4>
                  <p className="text-xs text-indigo-200 max-w-xs">
                    Quality fabrication, transparent pricing, and responsive service.
                  </p>
                </div>
              ) : (
                <img
                  src={mission.imageUrl}
                  alt={mission.imageAlt || 'KitchKraft Mission - Factory Engineering and Equipment Fabrication'}
                  onError={() => setMissionImgFailed(true)}
                  className="w-full h-72 sm:h-80 object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
              )}
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-4 text-white">
                <span className="text-xs font-semibold text-indigo-300 uppercase tracking-wider block">
                  Mission In Practice
                </span>
                <span className="text-xs text-slate-200">
                  Heavy gauge fabrication engineered for rigorous commercial usage
                </span>
              </div>
            </div>
          </div>

          {/* Mission Content (Right on Desktop) */}
          <div className="lg:col-span-7 space-y-5 order-1 lg:order-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-800 text-xs font-bold uppercase tracking-wider">
              <Target className="w-3.5 h-3.5 text-purple-600" />
              Core Commitment
            </div>

            <CinematicHeading
              pageKey="about"
              sectionKey="about.mission"
              as="h2"
              tone="light"
              data-testid="about-mission-heading"
              className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
              text={mission.heading || 'Our Mission'}
            />

            <CinematicSubtitle
              pageKey="about"
              sectionKey="about.mission"
              tone="light"
              className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium"
              text={
                mission.content ||
                'Our mission is to deliver dependable, high-performance commercial kitchen equipment by combining quality fabrication, functional design, transparent pricing, and responsive service, enabling food businesses to operate smoothly and successfully.'
              }
            />

            {/* Mission Strategic Anchors */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                'High-Performance Fabrication Standards',
                'Functional CAD Space Optimization',
                'Transparent GST-Compliant Pricing',
                'Responsive On-Site Commissioning',
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
