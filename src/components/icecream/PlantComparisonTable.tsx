import React from 'react';
import { Check, CheckCircle2, Info, ArrowRight, Sparkles, Building2, Store } from 'lucide-react';
import { IceCreamComparisonData } from '../../types';

interface PlantComparisonTableProps {
  data: IceCreamComparisonData;
  onRequestQuote: () => void;
}

export const PlantComparisonTable: React.FC<PlantComparisonTableProps> = ({
  data,
  onRequestQuote,
}) => {
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden p-6 sm:p-8 lg:p-10 my-12">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto mb-8">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold uppercase tracking-wider mb-2 border border-blue-200">
          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
          Technical Plant Comparison Matrix
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-2">
          Small-Scale vs Medium-Scale Ice Cream Plant
        </h2>
        <p className="text-sm text-slate-600">
          Compare key equipment specifications, capacity ratings, automation levels, and layout profiles to choose the right plant setup for your production targets.
        </p>
      </div>

      {/* Comparison Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="py-4 px-4 sm:px-6 font-bold uppercase tracking-wider text-[11px] w-1/4 sm:w-1/5">
                Plant Feature
              </th>
              <th className="py-4 px-4 sm:px-6 font-bold w-3/8 sm:w-2/5 bg-slate-800 border-x border-slate-700">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-blue-600 flex items-center justify-center text-white shrink-0">
                    <Store className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block font-black text-white text-sm">Small-Scale Plant</span>
                    <span className="text-[10px] text-blue-300 font-normal block">
                      Target: 50 – 200 LPH / 300 – 1,000 LPD
                    </span>
                  </div>
                </div>
              </th>
              <th className="py-4 px-4 sm:px-6 font-bold w-3/8 sm:w-2/5 bg-slate-900">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-indigo-600 flex items-center justify-center text-white shrink-0">
                    <Building2 className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block font-black text-white text-sm">Medium-Scale Plant</span>
                    <span className="text-[10px] text-indigo-300 font-normal block">
                      Target: 300 – 1,000+ LPH / 2,000 – 10,000 LPD
                    </span>
                  </div>
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.rows.map((row, idx) => (
              <tr
                key={row.id || idx}
                className={idx % 2 === 0 ? 'bg-white hover:bg-blue-50/40 transition-colors' : 'bg-slate-50/80 hover:bg-blue-50/40 transition-colors'}
              >
                <td className="py-3.5 px-4 sm:px-6 font-bold text-slate-900 border-r border-slate-200/80">
                  {row.feature}
                </td>
                <td className="py-3.5 px-4 sm:px-6 text-slate-700 border-r border-slate-200/80 leading-relaxed">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>{row.smallPlant}</span>
                  </div>
                </td>
                <td className="py-3.5 px-4 sm:px-6 text-slate-700 leading-relaxed font-medium">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{row.mediumPlant}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Note & CTA Footer */}
      <div className="mt-6 p-4 rounded-xl bg-blue-50 border border-blue-200 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          <p className="text-xs text-blue-900 leading-relaxed">
            <span className="font-bold">Engineering Note: </span>
            {data.note}
          </p>
        </div>
        <button
          onClick={onRequestQuote}
          className="shrink-0 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <span>Request Custom Plant Layout</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};
