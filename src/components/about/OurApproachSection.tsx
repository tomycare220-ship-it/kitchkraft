import React from 'react';
import {
  DraftingCompass,
  ShieldCheck,
  Headphones,
  Compass,
  LucideIcon,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { ApproachCard } from '../../types';
import { CinematicHeading } from '../common/CinematicPageHeader';

interface OurApproachProps {
  heading: string;
  content: string;
  cards: ApproachCard[];
}

const iconMap: Record<string, LucideIcon> = {
  DraftingCompass,
  ShieldCheck,
  Headphones,
  Compass,
  Sliders,
};

export const OurApproachSection: React.FC<OurApproachProps> = ({
  heading,
  content,
  cards,
}) => {
  const activeCards = cards
    .filter((c) => c.enabled)
    .sort((a, b) => a.order - b.order);

  return (
    <section className="py-16 sm:py-24 bg-white border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-bold uppercase tracking-wider border border-blue-200">
            <Sliders className="w-3.5 h-3.5 text-blue-600" />
            Engineering Philosophy
          </div>

          <CinematicHeading
            pageKey="about"
            sectionKey="about.approach"
            as="h2"
            tone="light"
            data-testid="about-approach-heading"
            className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
            text={heading || 'Our Approach'}
          />

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
            {content ||
              'We approach every commercial kitchen project with attention to detail, workflow efficiency, and equipment durability. Rather than offering one-size-fits-all products, we help clients choose the right equipment configuration for their menu, space, and operational scale.'}
          </p>
        </div>

        {/* 3 Approach Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {activeCards.map((card, idx) => {
            const Icon = iconMap[card.iconName] || ShieldCheck;
            // Subtle color themes for the 3 cards
            const borderAccents = [
              'hover:border-blue-500',
              'hover:border-indigo-500',
              'hover:border-purple-500',
            ][idx % 3];
            const iconBgs = [
              'bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white',
              'bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white',
              'bg-purple-50 text-purple-700 group-hover:bg-purple-600 group-hover:text-white',
            ][idx % 3];

            return (
              <div
                key={card.id || idx}
                className={`group bg-white rounded-2xl p-7 sm:p-8 border border-slate-200 shadow-xs hover:shadow-xl ${borderAccents} transition-all duration-300 flex flex-col justify-between`}
              >
                <div>
                  <div
                    className={`w-14 h-14 rounded-2xl ${iconBgs} flex items-center justify-center mb-6 transition-colors duration-300 shadow-xs`}
                  >
                    <Icon className="w-7 h-7" />
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 mb-3 group-hover:text-blue-700 transition-colors">
                    {card.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
                    {card.description}
                  </p>
                </div>

                <div className="mt-8 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-slate-600 font-medium">Standard Operating Protocol</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
