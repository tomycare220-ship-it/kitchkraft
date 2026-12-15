import React, { useState, useEffect } from 'react';
import {
  Factory,
  ShieldCheck,
  Award,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  ExternalLink,
  ChevronRight,
  Building2,
  Landmark,
} from 'lucide-react';
import { WebsiteSettings, AboutUsData, ClientReview, WebsitePageContent } from '../types';
import { api } from '../utils/api';
import { initialAboutData } from '../data/initialAboutData';
import { AboutHero } from '../components/about/AboutHero';
import { WorkProcess } from '../components/about/WorkProcess';
import { CertificatesGallery } from '../components/about/CertificatesGallery';
import { VisionMissionSection } from '../components/about/VisionMissionSection';
import { OurApproachSection } from '../components/about/OurApproachSection';
import { ClientReviewsCarousel } from '../components/about/ClientReviewsCarousel';
import { CmsPageSectionsRenderer } from '../components/common/CmsPageSectionsRenderer';
import { CinematicHeading } from '../components/common/CinematicPageHeader';
import { CinematicLogo3D } from '../components/common/CinematicLogo3D';
import { getCompanyOffices, toMailtoHref, toTelHref } from '../utils/companyProfile';

interface AboutViewProps {
  settings: WebsiteSettings;
  pageContent?: WebsitePageContent | null;
  onNavigate: (view: string) => void;
}

export const AboutView: React.FC<AboutViewProps> = ({ settings, pageContent, onNavigate }) => {
  const [aboutData, setAboutData] = useState<AboutUsData>(initialAboutData);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchContent = async () => {
      try {
        const data = await api.getAboutData();
        if (isMounted && data) {
          setAboutData(data);
        }
      } catch (err) {
        console.warn('Using default About Us data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchContent();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleReviewAdded = (newReview: ClientReview) => {
    setAboutData((prev) => ({
      ...prev,
      reviews: {
        ...prev.reviews,
        items: [newReview, ...(prev.reviews.items || [])],
      },
    }));
  };

  const visibility = aboutData.sectionVisibility || {
    hero: true,
    workProcess: true,
    certificates: true,
    vision: true,
    mission: true,
    approach: true,
    reviews: true,
  };

  const mergedHero = {
    ...(aboutData.hero || initialAboutData.hero),
    ...(pageContent?.headline?.trim() ? { mainHeadline: pageContent.headline } : {}),
    ...(pageContent?.subheadline?.trim() ? { subtitle: pageContent.subheadline } : {}),
    ...(pageContent?.companyIntro?.trim() ? { introParagraph: pageContent.companyIntro } : {}),
    ...(pageContent?.heroImageUrl?.trim() ? { bannerImageUrl: pageContent.heroImageUrl } : {}),
  };

  const mergedVision = {
    ...(aboutData.vision || initialAboutData.vision),
    ...(pageContent?.visionBody?.trim() ? { content: pageContent.visionBody } : {}),
  };

  const mergedMission = {
    ...(aboutData.mission || initialAboutData.mission),
    ...(pageContent?.missionBody?.trim() ? { content: pageContent.missionBody } : {}),
  };

  return (
    <div className="bg-white min-h-screen text-slate-900">
      {/* 1. Hero & Introduction Section */}
      {visibility.hero && (
        <AboutHero
          heroData={mergedHero}
          onNavigate={onNavigate}
        />
      )}

      {/* Company History Banner (when configured via Website Management) */}
      {pageContent?.companyHistory?.trim() && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
              Our Heritage &amp; Manufacturing Journey
            </span>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {pageContent.companyHistory}
            </p>
          </div>
        </section>
      )}

      {/* 2. Our Work Process (6 Interactive Steps) */}
      {visibility.workProcess && aboutData.workProcess && (
        <WorkProcess
          heading={aboutData.workProcess.sectionHeading}
          subtitle={aboutData.workProcess.sectionSubtitle}
          steps={aboutData.workProcess.steps || []}
        />
      )}

      {/* 3. Certificates & Registrations (6 Official Cards with Lightbox Preview) */}
      {visibility.certificates && aboutData.certificates && (
        <CertificatesGallery
          heading={aboutData.certificates.sectionHeading}
          subtitle={aboutData.certificates.sectionSubtitle}
          description={aboutData.certificates.description}
          certificates={aboutData.certificates.items || []}
        />
      )}

      {/* 4. Our Vision & 5. Our Mission (Balanced 2-Column Sections with Official Imagery) */}
      {(visibility.vision || visibility.mission) && (
        <VisionMissionSection
          vision={mergedVision}
          mission={mergedMission}
        />
      )}

      {/* 6. Our Approach (3 Strategy Cards) */}
      {visibility.approach && aboutData.approach && (
        <OurApproachSection
          heading={aboutData.approach.heading}
          content={aboutData.approach.content}
          cards={aboutData.approach.cards || []}
        />
      )}

      {/* 7. Client Reviews Carousel (Auto-sliding, Swipe, Hover-pause) */}
      {visibility.reviews && aboutData.reviews && (
        <ClientReviewsCarousel
          heading={aboutData.reviews.heading}
          subtitle={aboutData.reviews.subtitle}
          reviews={aboutData.reviews.items || []}
          autoplaySpeed={aboutData.reviews.autoplaySpeed || 5000}
          autoplayEnabled={aboutData.reviews.autoplayEnabled !== false}
          onReviewAdded={handleReviewAdded}
        />
      )}

      {/* 8. Official Company Information, 3 Offices & Contact Details */}
      <section className="bg-slate-900 text-white py-16 sm:py-20 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-3xl p-8 sm:p-12 border border-slate-700/80 shadow-2xl space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <CinematicLogo3D pageKey="about" sectionKey="footer.logo" size="md" variant="white" />
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-bold uppercase tracking-wider">
                    <Factory className="w-3.5 h-3.5" />
                    Company Information &amp; Locations
                  </div>
                </div>
                <CinematicHeading
                  pageKey="about"
                  sectionKey="about.company_name"
                  as="h3"
                  tone="dark"
                  data-testid="about-company-name-heading"
                  className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight"
                  text={settings.companyName}
                />
                <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                  Schedule a visit with our fabrication engineers and project advisors to review 3D kitchen blueprints, inspect food-grade AISI 304 sheet gauges, and finalize industrial equipment configurations.
                </p>

                <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                  <a
                    href={toTelHref(settings.phone)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/60 border border-slate-700 text-emerald-400 font-mono font-bold hover:border-emerald-400 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{settings.phone}</span>
                  </a>
                  {settings.altPhone && (
                    <a
                      href={toTelHref(settings.altPhone)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/60 border border-slate-700 text-emerald-400 font-mono font-bold hover:border-emerald-400 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{settings.altPhone}</span>
                    </a>
                  )}
                  <a
                    href={toMailtoHref(settings.email)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/60 border border-slate-700 text-blue-300 font-semibold hover:border-blue-400 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{settings.email}</span>
                  </a>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono">
                  <span>GSTIN: <strong className="text-blue-300">{settings.gstin}</strong></span>
                  <span>•</span>
                  <span>PAN: <strong className="text-slate-300">{settings.panNumber}</strong></span>
                </div>
              </div>

              <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="kk-3d-btn w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md cursor-pointer"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Contact Our Offices</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('products')}
                  className="kk-3d-btn w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 font-bold rounded-xl text-xs sm:text-sm cursor-pointer"
                >
                  <span>Browse Machinery Catalog</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            </div>

            {/* 3 Separate Office Addresses */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-slate-700/80">
              {getCompanyOffices(settings).map((office) => {
                const Icon =
                  office.key === 'manufacturing'
                    ? Factory
                    : office.key === 'corporate'
                    ? Building2
                    : Landmark;
                return (
                  <div
                    key={office.key}
                    className="kk-3d-card-dark bg-slate-950/60 border border-slate-700/70 rounded-2xl p-5 space-y-2"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-blue-300 uppercase tracking-wider">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{office.heading}</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                      {office.address}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Factory / Company / Team Photo Gallery (from About Us CMS) */}
      {pageContent?.galleryImages && pageContent.galleryImages.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12 space-y-4">
          <h3 className="text-xl font-black text-slate-900">Factory, Infrastructure &amp; Team Gallery</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pageContent.galleryImages.map((img) => (
              <figure key={img.id} className="rounded-2xl overflow-hidden border border-slate-200 bg-white">
                <img src={img.imageUrl} alt={img.caption || 'KitchKraft Facility'} className="aspect-[4/3] w-full bg-slate-100 object-cover" />
                {img.caption && (
                  <figcaption className="px-4 py-2.5 text-xs font-semibold text-slate-700">
                    {img.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Additional Custom Published Sections */}
      <CmsPageSectionsRenderer sections={pageContent?.sections} onNavigate={onNavigate} className="pb-12" />
    </div>
  );
};
