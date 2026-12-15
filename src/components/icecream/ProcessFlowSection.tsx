import React, { useState } from 'react';
import {
  ArrowRight,
  Info,
  CheckCircle2,
  Clock,
  Thermometer,
  Gauge,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Layers,
  Factory,
} from 'lucide-react';
import { IceCreamProcessStage } from '../../types';

interface ProcessFlowSectionProps {
  stages: IceCreamProcessStage[];
}

export const ProcessFlowSection: React.FC<ProcessFlowSectionProps> = ({ stages }) => {
  const [selectedStage, setSelectedStage] = useState<IceCreamProcessStage | null>(null);

  return (
    <section className="bg-slate-900 text-white py-16 px-4 sm:px-6 lg:px-8 rounded-3xl overflow-hidden relative shadow-2xl">
      {/* Background Subtle Gradient Accents */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-blue-600/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-purple-600/10 blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold uppercase tracking-wider mb-3 border border-blue-400/30">
            <Factory className="w-3.5 h-3.5 text-blue-400" />
            <span>Industrial Food Engineering</span>
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight mb-3">
            Ice Cream Production Process Flow
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            The complete 13-stage manufacturing process engineered by KitchKraft Industries — from raw dairy intake through pasteurization, homogenization, continuous overrun aeration, packaging, and deep blast hardening.
          </p>
        </div>

        {/* 13 Stages Cards: Desktop Horizontal Flow / Mobile Staggered Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {stages.map((stage, idx) => {
            const isLast = idx === stages.length - 1;
            return (
              <div
                key={stage.id}
                onClick={() => setSelectedStage(stage)}
                className="group bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 hover:border-blue-500 rounded-2xl p-5 transition-all duration-200 cursor-pointer flex flex-col justify-between shadow-md relative"
              >
                {/* Step Number & Connector Badge */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-blue-600 group-hover:bg-blue-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                      {String(stage.stageNumber).padStart(2, '0')}
                    </span>
                    <span className="text-[11px] font-bold text-blue-300 uppercase tracking-wider">
                      Stage {stage.stageNumber}
                    </span>
                  </div>
                  {!isLast && (
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-transform" />
                  )}
                </div>

                {/* Stage Title */}
                <h4 className="text-sm sm:text-base font-bold text-white group-hover:text-blue-200 transition-colors mb-2 leading-snug">
                  {stage.title}
                </h4>

                {/* Short Description */}
                <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed mb-4">
                  {stage.description}
                </p>

                {/* Parameters Badge (Temp, Pressure, Time) */}
                <div className="mt-auto pt-3 border-t border-slate-700/60 flex flex-wrap gap-2 text-[10px]">
                  {stage.temperature && (
                    <span className="inline-flex items-center gap-1 bg-red-950/60 text-red-300 border border-red-800/60 px-2 py-0.5 rounded-md font-semibold">
                      <Thermometer className="w-3 h-3 text-red-400" />
                      {stage.temperature}
                    </span>
                  )}
                  {stage.pressure && (
                    <span className="inline-flex items-center gap-1 bg-amber-950/60 text-amber-300 border border-amber-800/60 px-2 py-0.5 rounded-md font-semibold">
                      <Gauge className="w-3 h-3 text-amber-400" />
                      {stage.pressure}
                    </span>
                  )}
                  {stage.duration && (
                    <span className="inline-flex items-center gap-1 bg-blue-950/60 text-blue-300 border border-blue-800/60 px-2 py-0.5 rounded-md font-semibold">
                      <Clock className="w-3 h-3 text-blue-400" />
                      {stage.duration}
                    </span>
                  )}
                  {stage.equipmentUsed && (
                    <span className="inline-flex items-center gap-1 text-slate-400 truncate max-w-full">
                      <Layers className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="truncate">{stage.equipmentUsed}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Process Flow Interactive Modal */}
        {selectedStage && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 text-white shadow-2xl animate-fade-in relative">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center">
                    {selectedStage.stageNumber}
                  </span>
                  <div>
                    <h3 className="font-bold text-base text-white">{selectedStage.title}</h3>
                    <span className="text-xs text-blue-300">Technical Plant Stage Details</span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedStage(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
                <div>
                  <h5 className="font-bold text-white text-xs mb-1 uppercase tracking-wider text-blue-400">
                    Process Description
                  </h5>
                  <p>{selectedStage.description}</p>
                </div>

                {selectedStage.equipmentUsed && (
                  <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/80">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      KitchKraft Recommended Equipment:
                    </span>
                    <span className="text-white font-semibold">{selectedStage.equipmentUsed}</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-slate-800 p-2.5 rounded-lg border border-slate-700 text-center">
                    <span className="text-[10px] text-slate-400 block mb-0.5">Operating Temp</span>
                    <span className="font-bold text-red-300 text-xs">
                      {selectedStage.temperature || 'Ambient'}
                    </span>
                  </div>
                  <div className="bg-slate-800 p-2.5 rounded-lg border border-slate-700 text-center">
                    <span className="text-[10px] text-slate-400 block mb-0.5">System Pressure</span>
                    <span className="font-bold text-amber-300 text-xs">
                      {selectedStage.pressure || 'Atmospheric'}
                    </span>
                  </div>
                  <div className="bg-slate-800 p-2.5 rounded-lg border border-slate-700 text-center">
                    <span className="text-[10px] text-slate-400 block mb-0.5">Holding Time</span>
                    <span className="font-bold text-blue-300 text-xs">
                      {selectedStage.duration || 'Continuous'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => setSelectedStage(null)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors"
                >
                  Close Stage Overview
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
