import React from 'react';
import { Building, MapPin, CheckCircle, ArrowRight } from 'lucide-react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';

interface ProjectsViewProps {
  onNavigateCustom: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({ onNavigateCustom }) => {
  const projects = [
    {
      title: 'Grand Palace Hotel & Banquets Commercial Kitchen Line',
      client: 'Royal Orchid Hospitality Group',
      location: 'Ahmedabad, Gujarat',
      scope: '40-Burner Cooking Range Line, Exhaust Hood with 10,000 CFM Air Scrubber, Walk-In Chiller, and Custom SS 304 Dishwashing Scullery.',
      image: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=900&q=80',
      completionYear: '2026',
    },
    {
      title: 'Cloud Kitchen Hub with 12 Dedicated Food Preparation Pods',
      client: 'Metro Gourmet Cloud Kitchens',
      location: 'Mumbai, Maharashtra',
      scope: 'Modular stainless steel preparation worktables, undercounter refrigerated counters, high-pressure twin wok burners, and fire suppression integration.',
      image: 'https://images.unsplash.com/photo-1574096079513-d8259312b785?auto=format&fit=crop&w=900&q=80',
      completionYear: '2025',
    },
    {
      title: 'Luxury Resort & Spa Live Buffet & Continental Kitchen',
      client: 'Silver Oaks Resorts',
      location: 'Udaipur, Rajasthan',
      scope: 'Custom curved glass Bain-Maries, cold food salad wells, live tandoor and dosa stations, and heavy gauge bakery spiral kneaders.',
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80',
      completionYear: '2026',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
          Portfolio & Track Record
        </span>
        <CinematicHeading
          pageKey="projects"
          as="h1"
          tone="light"
          data-testid="projects-hero-heading"
          className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
          text="Commercial Kitchen Projects Delivered"
        />
        <CinematicSubtitle
          pageKey="projects"
          tone="light"
          data-testid="projects-hero-subtitle"
          className="text-xs sm:text-sm text-slate-500"
          text="Over 500 turnkey industrial commercial kitchens engineered, fabricated, and commissioned across India."
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {projects.map((proj, idx) => (
          <div
            key={idx}
            className="kk-3d-card group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs flex flex-col"
          >
            <div className="h-48 bg-slate-100 overflow-hidden relative">
              <img
                src={proj.image}
                alt={proj.title}
                className="kk-3d-img w-full h-full object-cover"
              />
              <span className="absolute top-3 left-3 bg-slate-950/80 text-white font-mono text-[10px] font-bold px-2 py-0.5 rounded">
                Completed {proj.completionYear}
              </span>
            </div>

            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-blue-700 font-semibold mb-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{proj.location}</span>
                </div>
                <h3 className="font-bold text-slate-900 text-sm leading-snug">{proj.title}</h3>
                <p className="text-xs text-slate-500 font-medium mt-1">Client: {proj.client}</p>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  {proj.scope}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-emerald-700 font-semibold">
                <span className="flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Fully Operational</span>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center pt-4">
        <button
          onClick={onNavigateCustom}
          className="kk-3d-btn px-6 py-3 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-800 inline-flex items-center gap-2 text-xs cursor-pointer"
        >
          <span>Request Custom Engineering for Your Facility</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
