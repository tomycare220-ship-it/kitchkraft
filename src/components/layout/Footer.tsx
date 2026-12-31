import React from "react";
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
  ChevronRight,
  Globe,
} from "lucide-react";
import {
  Category,
  WebsiteCmsSectionContent,
  WebsiteGlobalSettings,
  WebsiteSettings,
} from "../../types";
import {
  OFFICIAL_SOCIAL_LINKS,
  getCompanyOffices,
  resolveSocialLinks,
  toMailtoHref,
  toTelHref,
} from "../../utils/companyProfile";
import { CinematicHeading } from "../common/CinematicPageHeader";
import { CinematicLogo3D } from "../common/CinematicLogo3D";
import { DigitalHeaderBar } from "./DigitalHeaderBar";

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

// Official, recognisable platform icons rendered inline (single-row social bar).
const InstagramIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);
const FacebookIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M13.6 22v-8.2h2.8l.42-3.25h-3.22V8.47c0-.94.26-1.58 1.61-1.58h1.72V3.98c-.3-.04-1.32-.13-2.5-.13-2.48 0-4.18 1.51-4.18 4.29v2.39H7.46v3.25h2.79V22h3.35Z" />
  </svg>
);
const YoutubeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8ZM10 15.2V8.8L15.5 12 10 15.2Z" />
  </svg>
);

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
  const social = resolveSocialLinks(
    globalSettings?.socialLinks || websiteCms?.socialLinks || null,
  );

  // Official social media — ALWAYS rendered in this order: Instagram | Facebook | YouTube
  const socialItems = [
    {
      key: "instagram",
      label: "Instagram",
      href: social.instagram || OFFICIAL_SOCIAL_LINKS.instagram,
      Icon: InstagramIcon,
      hoverClass:
        "hover:border-pink-400 hover:bg-gradient-to-br hover:from-[#f9ce34]/20 hover:via-[#ee2a7b]/20 hover:to-[#6228d7]/20 hover:text-pink-300",
    },
    {
      key: "facebook",
      label: "Facebook",
      href: social.facebook || OFFICIAL_SOCIAL_LINKS.facebook,
      Icon: FacebookIcon,
      hoverClass:
        "hover:border-[#1877F2] hover:bg-[#1877F2]/15 hover:text-[#8ab4f8]",
    },
    {
      key: "youtube",
      label: "YouTube",
      href: social.youtube || OFFICIAL_SOCIAL_LINKS.youtube,
      Icon: YoutubeIcon,
      hoverClass:
        "hover:border-[#FF0000] hover:bg-[#FF0000]/15 hover:text-red-400",
    },
  ] as const;

  // Actual product categories (matched to existing catalogue categories; fallback cleanly)
  const productLinks: Array<{ label: string; onClick: () => void }> = (() => {
    const desired: Array<{
      label: string;
      match: RegExp;
      fallbackView?: string;
    }> = [
      {
        label: "Commercial Kitchen Equipment",
        match: /commercial kitchen|kitchen equipment|cooking range/i,
      },
      { label: "Bakery Equipment", match: /bakery/i },
      { label: "Refrigeration Equipment", match: /refrigerat/i },
      {
        label: "Ice Cream Equipment",
        match: /ice cream/i,
        fallbackView: "ice-cream-machine",
      },
      {
        label: "Custom Fabrication",
        match: /custom fabrication|fabrication/i,
        fallbackView: "industrial-machinery",
      },
      {
        label: "Industrial Kitchen Equipment",
        match: /industrial/i,
        fallbackView: "industrial-machinery",
      },
    ];
    const used = new Set<string>();
    const links = desired.map((d) => {
      const cat = categories.find(
        (c) => d.match.test(c.name) && !used.has(c.id),
      );
      if (cat) {
        used.add(cat.id);
        return {
          label: d.label,
          catId: cat.id as string | null,
          view: null as string | null,
        };
      }
      return {
        label: d.label,
        catId: null as string | null,
        view: d.fallbackView || null,
      };
    });
    const realCategories = categories.slice(0, 6);
    return links.map((l, idx) => {
      if (l.catId)
        return {
          label: l.label,
          onClick: () => onNavigate("catalog", { category: l.catId }),
        };
      if (l.view)
        return { label: l.label, onClick: () => onNavigate(l.view as string) };
      const fallbackCat =
        realCategories.find((c) => !used.has(c.id)) || realCategories[idx];
      if (fallbackCat) {
        used.add(fallbackCat.id);
        return {
          label: fallbackCat.name,
          onClick: () => onNavigate("catalog", { category: fallbackCat.id }),
        };
      }
      return {
        label: l.label,
        onClick: () => onNavigate("catalog", { category: "all" }),
      };
    });
  })();

  const quickLinks: Array<{ label: string; onClick: () => void }> = [
    { label: "Home", onClick: () => onNavigate("home") },
    { label: "About Us", onClick: () => onNavigate("about") },
    {
      label: "Products",
      onClick: () => onNavigate("catalog", { category: "all" }),
    },
    { label: "Projects", onClick: () => onNavigate("projects") },
    { label: "Contact Us", onClick: () => onNavigate("contact") },
    { label: "Service Areas", onClick: () => onNavigate("service-areas") },
    { label: "Showroom", onClick: () => onNavigate("3d-showcase") },
  ];

  const policyLinks: Array<{ label: string; view: string }> = [
    { label: "Privacy Policy", view: "privacy-policy" },
    { label: "Terms & Conditions", view: "terms-conditions" },
    {
      label: "Refund & Cancellation Policy",
      view: "refund-cancellation-policy",
    },
    { label: "Shipping & Delivery Policy", view: "shipping-delivery-policy" },
  ];

  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#0a1424] text-slate-400 border-t border-slate-800/80">
      {/* ================================================================
          INDUSTRIAL TRUST & MANUFACTURING VALUE BADGES
         ================================================================ */}
      <div className="border-b border-slate-800/70 bg-[#0c1a2e]/70 py-7 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">
                Food-Grade AISI 304
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                100% prime non-magnetic stainless steel engineered for sanitary
                compliance.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">
                Pan-India Freight
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Direct from factory to hotel, restaurant, cloud kitchen or
                banquet site.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">
                Manufacturer Warranty
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                12 Months comprehensive manufacturer warranty on fabrication
                &amp; burners.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/80">
            <div className="w-10 h-10 rounded-lg bg-blue-900/40 border border-blue-700/50 flex items-center justify-center shrink-0 text-blue-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs uppercase tracking-wide">
                Turnkey Engineering
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                From architectural kitchen drawings to custom laser fabrication
                &amp; setup.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================
          PROFESSIONAL FOUR-COLUMN FOOTER
         ================================================================ */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* COLUMN 1 — COMPANY INFORMATION */}
          <div className="lg:col-span-4 space-y-4">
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
                text={(
                  settings.companyName || "KITCHKRAFT INDUSTRIES PVT. LTD."
                ).toUpperCase()}
              />
            </div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-300">
              <Factory className="w-3.5 h-3.5" />
              <span>Commercial Kitchen Equipment Manufacturer</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400 max-w-md">
              {globalSettings?.footerAboutText?.trim() ||
              websiteCms?.footerAboutText?.trim() ? (
                globalSettings?.footerAboutText?.trim() ||
                websiteCms?.footerAboutText
              ) : (
                <>
                  <strong className="text-slate-200">
                    {settings.companyName}
                  </strong>{" "}
                  is a premier manufacturer and turnkey solutions provider of
                  heavy-duty commercial kitchen equipment, ice cream plant
                  machinery, industrial food processing systems, and custom
                  stainless steel fabrication across India.
                </>
              )}
            </p>

            {/* OFFICIAL SOCIAL MEDIA — single horizontal row: Instagram | Facebook | YouTube */}
            <div className="pt-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 mb-2">
                Follow KitchKraft
              </div>
              <div
                data-testid="footer-social-row"
                className="flex flex-row flex-nowrap items-center gap-3"
              >
                {socialItems.map((s) => {
                  const Icon = s.Icon;
                  return (
                    <a
                      key={s.key}
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`KitchKraft on ${s.label}`}
                      title={`KitchKraft on ${s.label}`}
                      data-testid={`footer-social-${s.key}`}
                      className={`group inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg shrink-0 ${s.hoverClass}`}
                    >
                      <Icon className="w-[18px] h-[18px] transition-transform duration-200 group-hover:scale-110" />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>

          {/* COLUMN 2 — QUICK LINKS */}
          <div className="lg:col-span-2 space-y-3">
            <CinematicHeading
              pageKey="footer"
              sectionKey="footer.headings"
              as="h3"
              tone="dark"
              staggerIndex={0}
              data-testid="footer-heading-quick-links"
              className="text-xs font-bold text-white uppercase tracking-[0.12em]"
              text="Quick Links"
            />
            <ul className="space-y-2.5 text-xs">
              {quickLinks.map((link) => (
                <li key={link.label}>
                  <button
                    type="button"
                    onClick={link.onClick}
                    className="group inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <ChevronRight className="w-3 h-3 text-blue-500/70 group-hover:text-blue-400 transition-colors" />
                    <span>{link.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* COLUMN 3 — OUR PRODUCTS */}
          <div className="lg:col-span-3 space-y-3">
            <CinematicHeading
              pageKey="footer"
              sectionKey="footer.headings"
              as="h3"
              tone="dark"
              staggerIndex={1}
              data-testid="footer-heading-products"
              className="text-xs font-bold text-white uppercase tracking-[0.12em]"
              text="Our Products"
            />
            <ul className="space-y-2.5 text-xs">
              {productLinks.map((link) => (
                <li key={link.label}>
                  <button
                    type="button"
                    onClick={link.onClick}
                    className="group inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <ChevronRight className="w-3 h-3 text-blue-500/70 group-hover:text-blue-400 transition-colors" />
                    <span>{link.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate("industrial-machinery")}
                className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>View Industrial Machinery</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* COLUMN 4 — CONTACT INFORMATION */}
          <div className="lg:col-span-3 space-y-3">
            <CinematicHeading
              pageKey="footer"
              sectionKey="footer.headings"
              as="h3"
              tone="dark"
              staggerIndex={2}
              data-testid="footer-heading-contact"
              className="text-xs font-bold text-white uppercase tracking-[0.12em]"
              text="Contact Information"
            />
            <ul className="space-y-3 text-xs">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-slate-400 leading-relaxed whitespace-pre-line">
                  {offices[0]?.address ||
                    settings.manufacturingUnitAddress ||
                    "KitchKraft Industries Pvt. Ltd., Bihar, India"}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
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
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <a
                  href={toMailtoHref(settings.email)}
                  className="font-semibold text-slate-200 hover:text-blue-400 transition-colors break-all"
                >
                  {settings.email}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span className="text-slate-300 font-semibold">
                  www.kitchkraft.in
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="text-slate-400">
                  <strong className="text-slate-300">Business Hours:</strong>{" "}
                  Mon – Sat, 10:00 AM – 6:00 PM (IST)
                </span>
              </li>
            </ul>
            <div className="text-[11px] text-slate-500 font-mono pt-1">
              GSTIN:{" "}
              <span className="text-slate-300 font-semibold">
                {settings.gstin}
              </span>{" "}
              | PAN:{" "}
              <span className="text-slate-300">{settings.panNumber}</span>
            </div>
          </div>
        </div>

        {/* Authorized Banking (preserved from existing footer) */}
        {!hideBankingInfo && (
          <div className="mt-8 pt-6 border-t border-slate-800/70">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="text-xs text-slate-400 space-y-1.5 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
                <div className="flex items-center gap-2 text-[10px] font-bold text-white uppercase tracking-[0.12em]">
                  <Landmark className="w-3.5 h-3.5 text-blue-400" />
                  <span>Authorized Banking</span>
                </div>
                <p className="font-semibold text-slate-200">
                  {settings.bankName}
                </p>
                <p className="font-mono text-[11px]">
                  A/C: {settings.accountNumber}
                </p>
                <p className="font-mono text-[11px]">
                  IFSC: {settings.ifscCode}
                </p>
                <p className="text-[11px]">
                  UPI:{" "}
                  <span className="text-emerald-400 font-mono font-medium">
                    {settings.upiId}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500">
                  For RTGS / NEFT / UPI transfer payments. Independent
                  verification required for dispatch.
                </p>
              </div>

              {/* Official Locations */}
              {offices.map((office, idx) => {
                const Icon =
                  office.key === "manufacturing"
                    ? Factory
                    : office.key === "corporate"
                      ? Building2
                      : Landmark;
                if (idx === 0) return null; // manufacturing shown in contact column above
                return (
                  <div
                    key={office.key}
                    className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-1.5"
                  >
                    <div className="flex items-center gap-2 text-[10px] font-bold text-white uppercase tracking-[0.12em]">
                      <Icon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>{office.heading}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-line pl-5">
                      {office.address}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Service Areas strip (preserved) */}
        <section
          aria-labelledby="service-areas-footer"
          className="mt-8 pt-6 border-t border-slate-800/70"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-slate-900/50 border border-slate-800 p-4">
            <div>
              <h2
                id="service-areas-footer"
                className="text-sm font-bold text-white"
              >
                City-wise service areas
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                View city coverage and commercial kitchen equipment details for
                Bihar, Jharkhand and Nepal.
              </p>
            </div>
            <a
              href="/service-areas"
              onClick={(event) => {
                event.preventDefault();
                onNavigate("service-areas");
              }}
              className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white hover:border-emerald-500 transition-colors cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-emerald-400" />
              Browse service areas
            </a>
          </div>
        </section>
      </div>

      {/* Compact information strip: written notice + GSTIN, email, theme toggle, live date & clock */}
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

      {/* ================================================================
          FOOTER BOTTOM BAR — copyright, policy links, staff/admin access
         ================================================================ */}
      <div className="border-t border-slate-900 bg-[#060d18] py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5">
            <div data-testid="footer-copyright">
              © {currentYear} {settings.companyName.replace(/\.+$/, "")}. All
              Rights Reserved.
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

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {policyLinks.map((p, idx) => (
              <React.Fragment key={p.view}>
                {idx > 0 && (
                  <span className="text-slate-700 hidden sm:inline">|</span>
                )}
                <a
                  href={`/${p.view}`}
                  data-testid={`footer-policy-${p.view}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate(p.view);
                  }}
                  className="text-slate-400 hover:text-blue-300 transition-colors cursor-pointer"
                >
                  {p.label}
                </a>
              </React.Fragment>
            ))}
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
                  window.dispatchEvent(
                    new CustomEvent("kk-open-welcome-popup"),
                  );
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
