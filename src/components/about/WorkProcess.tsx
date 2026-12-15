import React from 'react';
import {
  MessageSquare,
  DraftingCompass,
  Hammer,
  Truck,
  Headphones,
  TrendingUp,
  LucideIcon,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { WorkProcessStep } from '../../types';
import { CinematicHeading, CinematicSubtitle } from '../common/CinematicPageHeader';

interface WorkProcessProps {
  heading: string;
  subtitle: string;
  steps: WorkProcessStep[];
}

const iconMap: Record<string, LucideIcon> = {
  MessageSquare,
  DraftingCompass,
  Hammer,
  Truck,
  Headphones,
  TrendingUp,
};

export const WorkProcess: React.FC<WorkProcessProps> = ({
  heading,
  subtitle,
  steps,
}) => {
  const activeSteps = steps
    .filter((s) => s.enabled)
    .sort((a, b) => a.order - b.order);

  return (
    <section className="py-16 sm:py-24 bg-slate-50/70 border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-14">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase tracking-wider">
            Industrial Engineering Standard
          </div>
          <CinematicHeading
            pageKey="about"
            sectionKey="about.work_process"
            as="h2"
            tone="light"
            data-testid="about-work-process-heading"
            className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
            text={heading || 'Our Work Process'}
          />
          <CinematicSubtitle
            pageKey="about"
            sectionKey="about.work_process"
            tone="light"
            className="text-sm sm:text-base text-slate-600 leading-relaxed"
            text={
              subtitle ||
              'From initial consultation to lifelong operational support, our structured workflow ensures seamless execution and durable kitchen performance.'
            }
          />
        </div>

        {/* 6 Steps Grid: 3-col desktop / 2-col tablet / 1-col mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {activeSteps.map((step, idx) => {
            const Icon = iconMap[step.iconName] || DraftingCompass;
            const stepNum = step.stepNumber || String(idx + 1).padStart(2, '0');

            return (
              <div
                key={step.id || idx}
                className="group relative bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-xs hover:shadow-xl hover:border-blue-300 transition-all duration-300 flex flex-col justify-between"
              >
                {/* Step Top Bar: Icon and Step Number */}
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors duration-300 shadow-xs">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-3xl font-black text-slate-200 group-hover:text-blue-100 transition-colors font-mono">
                      {stepNum}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <CinematicHeading
                    pageKey="about"
                    sectionKey="about.work_process_steps"
                    as="h3"
                    tone="light"
                    staggerIndex={idx + 1}
                    data-testid={`work-process-step-title-${idx + 1}`}
                    className="text-base sm:text-lg font-bold text-slate-900 mb-2.5 group-hover:text-blue-700 transition-colors"
                    text={step.title}
                  />
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {step.description}
                  </p>
                </div>

                {/* Bottom Step Indicator Bar */}
                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 font-semibold">
                  <span className="uppercase tracking-wider text-[11px] text-blue-600 group-hover:font-bold">
                    Phase {stepNum}
                  </span>
                  <div className="w-2 h-2 rounded-full bg-blue-200 group-hover:bg-blue-600 transition-colors" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
