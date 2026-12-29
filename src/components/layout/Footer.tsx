import React from 'react';
import {
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  Truck,
  Award,
  Clock,
  Lock,
  Building2,
  Factory,
  Landmark,
  Sparkles,
} from 'lucide-react';
import { Category, WebsiteCmsSectionContent, WebsiteGlobalSettings, WebsiteSettings } from '../../types';
import { getCompanyOffices, toMailtoHref, toTelHref } from '../../utils/companyProfile';
import { CinematicHeading } from '../common/CinematicPageHeader';
import { CinematicLogo3D } from '../common/CinematicLogo3D';
import { DigitalHeaderBar } from './DigitalHeaderBar';

interface FooterProps {
  settings: WebsiteSettings;
  categories: Category[];
  websiteCms?: WebsiteCmsSectionContent | null;
  globalSettings?: WebsiteGlobalSettings | null;
  onNavigate: (view: string, params?: any) => void;
  onOpenAdminLogin: () => void;
  onOpenStaffLogin?: () => void;
  onReplayChefWelcome?: () => void;
  hideBankingInfo?: boolean;
}

export const Footer: React.FC<FooterProps> = ({
  settings,
  categories,
  websiteCms,
  globalSettings,
  onNavigate,
  onOpenAdminLogin,
  onOpenStaffLogin,
  onReplayChefWelcome,
  hideBankingInfo = false,
}) => {
  const offices = getCompanyOffices(settings);
  const effectiveSocials = globalSettings?.socialLinks || websiteCms?.socialLinks;
  const socialEntries = effectiveSocials
    ? ([
        { label: 'Facebook', url: effectiveSocials.facebook },
        { label: 'Instagram', url: effectiveSocials.instagram },
        { label: 'LinkedIn', url: effectiveSocials.linkedin },
        { label: 'YouTube', url: effectiveSocials.youtube },
        { label: 'WhatsApp', url: effectiveSocials.whatsapp },
      ] as const).filter((s) => s.url && /^https?:\/\//i.test(s.url.trim()))
    : [];

  return (
    <footer className="bg-slate-950 text-slate-400 border-t border-slate-800">
      {/* Industrial Trust & Manufacturing Value Badges */}
      <div className="border-b border-slate-800/80 bg-slate-900/60 py-8 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="kk-3d-card-dark flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">Food-Grade AISI 304</h4>
              <p className="text-xs text-slate-400 mt-1">100% prime non-magnetic stainless steel engineered for sanitary compliance.</p>
            </div>
          </div>

          <div className="kk-3d-card-dark flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">Pan-India Freight</h4>
              <p className="text-xs text-slate-400 mt-1">Direct from factory to hotel, restaurant, cloud kitchen or banquet site.</p>
            </div>
          </div>

          <div className="kk-3d-card-dark flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">Manufacturer Warranty</h4>
              <p className="text-xs text-slate-400 mt-1">12 Months comprehensive manufacturer warranty on fabrication &amp; burners.</p>
            </div>
          </div>

          <div className="kk-3d-card-dark flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">Turnkey Engineering</h4>
              <p className="text-xs text-slate-400 mt-1">From architectural kitchen drawings to custom laser fabrication &amp; setup.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links & Company Details */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-col items-start gap-2.5">
              <CinematicLogo3D
                pageKey="footer"
                sectionKey="footer.logo"
                size="md"
                variant="white"
                data-testid="footer-animated-logo"
              />
              <CinematicHeading
                pageKey="footer"
                sectionKey="footer.company_name"
                as="div"
                tone="dark"
                data-testid="footer-company-name"
                className="text-xs sm:text-sm font-black tracking-[0.09em] text-white uppercase"
                text={(settings.companyName || 'KITCHKRAFT INDUSTRIES PVT. LTD.').toUpperCase()}
              />
            </div>
            <p className="text-xs leading-relaxed text-slate-400 max-w-md">
              {globalSettings?.footerAboutText?.trim() || websiteCms?.footerAboutText?.trim() ? (
                globalSettings?.footerAboutText?.trim() || websiteCms?.footerAboutText
              ) : (
                <>
                  <strong className="text-slate-200">{settings.companyName}</strong> is a premier manufacturer and turnkey solutions provider of heavy-duty commercial kitchen equipment, ice cream plant machinery, industrial food processing systems, and custom stainless steel fabrication across India.
                </>
              )}
            </p>
            {socialEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {socialEntries.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-blue-500 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}

            {/* Official Clickable Contact Details */}
            <div className="pt-1 text-xs space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <a
                    href={toTelHref(settings.phone)}
                    className="font-mono font-bold text-white hover:text-emerald-400 transition-colors"
                  >
                    {settings.phone}
                  </a>
                  {settings.altPhone && (
                    <>
                      <span className="text-slate-600">|</span>
                      <a
                        href={toTelHref(settings.altPhone)}
                        className="font-mono font-bold text-white hover:text-emerald-400 transition-colors"
                      >
                        {settings.altPhone}
                      </a>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <a
                  href={toMailtoHref(settings.email)}
                  className="font-semibold text-slate-200 hover:text-blue-400 transition-colors break-all"
                >
                  {settings.email}
                </a>
              </div>

              <div className="text-[11px] text-slate-500 font-mono pt-1">
                GSTIN: <span className="text-slate-300 font-semibold">{settings.gstin}</span> | PAN:{' '}
                <span className="text-slate-300">{settings.panNumber}</span>
              </div>
            </div>
          </div>

          {/* Equipment Categories */}
          <div className="space-y-3">
            <CinematicHeading
              pageKey="footer"
              sectionKey="footer.headings"
              as="h3"
              tone="dark"
              staggerIndex={0}
              data-testid="footer-heading-equipment"
              className="text-xs font-bold text-white uppercase tracking-wider"
              text="Kitchen Equipment"
            />
            <ul className="space-y-2 text-xs">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog', { category: cat.id })}
                    className="kk-footer-link hover:text-white text-left cursor-pointer"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <CinematicHeading
              pageKey="footer"
              sectionKey="footer.headings"
              as="h3"
              tone="dark"
              staggerIndex={1}
              data-testid="footer-heading-company"
              className="text-xs font-bold text-white uppercase tracking-wider"
              text="Company & Support"
            />
            <ul className="space-y-2 text-xs">
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="kk-footer-link hover:text-white cursor-pointer">
                  About KitchKraft
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('ice-cream-machine')} className="kk-footer-link hover:text-white cursor-pointer">
                  Ice Cream Plant Machinery
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('industrial-machinery')} className="kk-footer-link hover:text-white cursor-pointer">
                  Industrial Machinery
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('projects')} className="kk-footer-link hover:text-white cursor-pointer">
                  Commercial Projects
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('3d-showcase')} className="kk-footer-link hover:text-white cursor-pointer">
                  3D Showroom
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('contact')} className="kk-footer-link hover:text-white cursor-pointer">
                  Contact &amp; Offices
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('payments')} className="kk-footer-link hover:text-white cursor-pointer">
                  Payment Methods
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('customer-portal')} className="kk-footer-link hover:text-white cursor-pointer">
                  Track Order &amp; Invoices
                </button>
              </li>
            </ul>
          </div>

          {!hideBankingInfo && <div className="space-y-3">
            <CinematicHeading
              pageKey="footer"
              sectionKey="footer.headings"
              as="h3"
              tone="dark"
              staggerIndex={2}
              data-testid="footer-heading-banking"
              className="text-xs font-bold text-white uppercase tracking-wider"
              text="Authorized Banking"
            />
            <div className="kk-3d-card-dark text-xs text-slate-400 space-y-1.5 bg-slate-900/80 p-3.5 rounded-xl border border-slate-800">
              <p className="font-semibold text-slate-200">{settings.bankName}</p>
              <p className="font-mono text-[11px]">A/C: {settings.accountNumber}</p>
              <p className="font-mono text-[11px]">IFSC: {settings.ifscCode}</p>
              <p className="text-[11px]">
                UPI: <span className="text-emerald-400 font-mono font-medium">{settings.upiId}</span>
              </p>
            </div>
            <p className="text-[11px] text-slate-500">
              For RTGS / NEFT / UPI transfer payments. Independent verification required for dispatch.
            </p>
          </div>}
        </div>

        {/* Official Locations — 3 Separate Structured Sections */}
        <div className="pt-8 border-t border-slate-800/80">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {offices.map((office) => {
              const Icon =
                office.key === 'manufacturing'
                  ? Factory
                  : office.key === 'corporate'
                  ? Building2
                  : Landmark;
              return (
                <div
                  key={office.key}
                  className="kk-3d-card-dark bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wide">
                    <Icon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>{office.heading}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line pl-5">
                    {office.address}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <section aria-labelledby="service-areas-footer" className="pt-8 border-t border-slate-800/80">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl bg-slate-900/70 border border-slate-800 p-4">
            <div>
              <h2 id="service-areas-footer" className="text-sm font-bold text-white">
                City-wise service areas
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                View city coverage and commercial kitchen equipment details for Bihar, Jharkhand and Nepal.
              </p>
            </div>
            <a
              href="/service-areas"
              onClick={(event) => {
                event.preventDefault();
                onNavigate('service-areas');
              }}
              className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white hover:border-emerald-500 transition-colors cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-emerald-400" />
              Browse service areas
            </a>
          </div>
        </section>
      </div>

      {/* Compact Information Strip (moved from the top header): written notice + GSTIN,
          email, dark-theme toggle, live date and live digital clock. Sits immediately
          above the Admin Login / Staff Login section. */}
      <div
        data-testid="footer-info-strip"
        className="border-t border-slate-800/90 bg-[#091220] px-4 py-2.5 sm:px-6"
      >
        <div className="max-w-7xl mx-auto">
          <DigitalHeaderBar
            embedded
            email={settings.email}
            gstin={settings.gstin}
            announcementText={
              globalSettings?.headerAnnouncementEnabled !== false
                ? globalSettings?.headerAnnouncementText?.trim() || undefined
                : undefined
            }
          />
        </div>
      </div>

      {/* Bottom Bar: Copyright, Staff and Admin access on the left; legal links on the right */}
      <div className="border-t border-slate-900 bg-black/60 py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5">
            <div>
              {globalSettings?.footerCopyright?.trim() || websiteCms?.footerCopyright?.trim()
                ? globalSettings?.footerCopyright?.trim() || websiteCms?.footerCopyright
                : `© ${new Date().getFullYear()} ${settings.companyName.replace(/\.+$/, '')}. All rights reserved. ${settings.tagline}.`}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {onOpenStaffLogin && (
                <button
                  type="button"
                  onClick={onOpenStaffLogin}
                  className="text-slate-400 hover:text-emerald-300 text-[11px] font-mono flex items-center gap-1 transition-colors cursor-pointer"
                  title="Authorized Staff Site Login"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Staff Site Login</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="text-slate-500 hover:text-slate-300 text-[11px] font-mono flex items-center gap-1 transition-colors cursor-pointer"
                title="Restricted Staff & Admin Portal"
              >
                <Lock className="w-3 h-3" />
                <span>Admin Login</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <span>Terms &amp; GST Supply Policy</span>
            <span className="text-slate-700">|</span>
            <span>Privacy &amp; Safety</span>
            {onReplayChefWelcome && (
              <button
                type="button"
                data-testid="footer-replay-chef-welcome-btn"
                onClick={onReplayChefWelcome}
                className="text-emerald-400 hover:text-emerald-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                title="Replay 3D Cinematic Chef Welcome Introduction"
              >
                <Sparkles className="w-3 h-3" />
                <span>Replay Welcome</span>
              </button>
            )}
            <button
              type="button"
              data-testid="footer-show-announcement-btn"
              onClick={() => {
                try {
                  window.dispatchEvent(new CustomEvent('kk-open-welcome-popup'));
                } catch {
                  // ignore
                }
              }}
              className="text-emerald-400 hover:text-emerald-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Show latest announcement"
            >
              <Sparkles className="w-3 h-3" />
              <span>Announcement</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
