import React, { useMemo } from "react";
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
  FooterBottomBarItem,
  FooterSettings,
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
import { buildDefaultFooterSettings } from "../../utils/websitePages";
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
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="kk-instagram-gradient" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#FEDA75" />
        <stop offset="25%" stopColor="#FA7E1E" />
        <stop offset="50%" stopColor="#D62976" />
        <stop offset="75%" stopColor="#962FBF" />
        <stop offset="100%" stopColor="#4F5BD5" />
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="22" height="22" rx="6.2" fill="url(#kk-instagram-gradient)" />
    <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="4.7" fill="none" stroke="#ffffff" strokeWidth="1.7" />
    <circle cx="12" cy="12" r="4.25" fill="none" stroke="#ffffff" strokeWidth="1.7" />
    <circle cx="17.35" cy="6.65" r="1.15" fill="#ffffff" />
  </svg>
);
const FacebookIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="#1877F2" />
    <path
      d="M13.55 22v-8.1h2.72l.41-3.16h-3.13V8.72c0-.91.25-1.54 1.56-1.54h1.67V4.35c-.29-.04-1.28-.13-2.43-.13-2.4 0-4.05 1.47-4.05 4.16v2.32H7.58v3.16h2.72V22h3.25Z"
      fill="#ffffff"
    />
  </svg>
);
const YoutubeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="1" y="4.2" width="22" height="15.6" rx="4.6" fill="#FF0000" />
    <path d="M9.6 8.4v7.2l6.2-3.6-6.2-3.6Z" fill="#ffffff" />
  </svg>
);
const LinkedinIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="5" fill="#0A66C2" />
    <path
      d="M6.9 9.3H10V19H6.9V9.3ZM6.9 5.9a1.8 1.8 0 0 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM12.4 9.3h2.9v1.32h.04c.41-.78 1.41-1.6 2.9-1.6 3.1 0 3.67 2.04 3.67 4.7V19h-3.1v-4.68c0-1.12-.02-2.56-1.56-2.56-1.56 0-1.8 1.22-1.8 2.48V19h-3.1V9.3Z"
      fill="#ffffff"
    />
  </svg>
);
const WhatsappIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="#25D366" />
    <path
      d="M12.04 4.3a7.7 7.7 0 0 0-6.65 11.6L4.3 19.6l3.8-1a7.7 7.7 0 1 0 3.94-14.3Zm0 13.95a6.3 6.3 0 0 1-3.2-.87l-.24-.14-2.35.62.63-2.3-.15-.24a6.35 6.35 0 1 1 5.31 2.93Zm3.52-4.7c-.19-.1-1.13-.56-1.3-.62-.17-.06-.29-.1-.42.1-.12.18-.47.62-.58.75-.1.12-.22.14-.4.05-.56-.28-1.16-.62-1.66-1.17-.42-.45-.7-.78-.98-1.3-.1-.18 0-.33.08-.43.1-.1.22-.26.33-.4.1-.13.06-.24 0-.4-.08-.15-.42-1.02-.58-1.4-.15-.36-.3-.3-.42-.3h-.4c-.13 0-.33.06-.5.26-.17.2-.72.7-.72 1.68 0 1 .73 1.96.83 2.1.1.12 1.42 2.17 3.44 3.04 1.3.54 1.8.58 2.44.48.4-.06 1.1-.45 1.25-.88.15-.43.15-.8.1-.88-.04-.08-.16-.13-.35-.23Z"
      fill="#ffffff"
    />
  </svg>
);

const SOCIAL_ICON_MAP: Record<
  string,
  { Icon: React.FC<{ className?: string }>; hoverClass: string }
> = {
  instagram: {
    Icon: InstagramIcon,
    hoverClass:
      "hover:border-[#E1306C] hover:shadow-[0_10px_28px_-6px_rgba(225,48,108,0.7)] hover:ring-2 hover:ring-[#E1306C]/40",
  },
  facebook: {
    Icon: FacebookIcon,
    hoverClass:
      "hover:border-[#1877F2] hover:shadow-[0_10px_28px_-6px_rgba(24,119,242,0.7)] hover:ring-2 hover:ring-[#1877F2]/40",
  },
  youtube: {
    Icon: YoutubeIcon,
    hoverClass:
      "hover:border-[#FF0000] hover:shadow-[0_10px_28px_-6px_rgba(255,0,0,0.65)] hover:ring-2 hover:ring-[#FF0000]/40",
  },
  linkedin: {
    Icon: LinkedinIcon,
    hoverClass:
      "hover:border-[#0A66C2] hover:shadow-[0_10px_28px_-6px_rgba(10,102,194,0.7)] hover:ring-2 hover:ring-[#0A66C2]/40",
  },
  whatsapp: {
    Icon: WhatsappIcon,
    hoverClass:
      "hover:border-[#25D366] hover:shadow-[0_10px_28px_-6px_rgba(37,211,102,0.7)] hover:ring-2 hover:ring-[#25D366]/40",
  },
};

const BOTTOM_ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  shield: ShieldCheck,
  lock: Lock,
  sparkles: Sparkles,
  map: MapPin,
  phone: Phone,
  mail: Mail,
  globe: Globe,
  clock: Clock,
  award: Award,
  truck: Truck,
};

function resolveFooterTemplate(
  template: string,
  opts: { year: number | string; company: string }
): string {
  return String(template || "")
    .replace(/\{year\}/g, String(opts.year))
    .replace(/\{company\}/g, opts.company);
}

function isExternalUrl(href: string): boolean {
  return /^https?:\/\//i.test(href) || /^mailto:/i.test(href) || /^tel:/i.test(href);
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
  const fs: FooterSettings = useMemo(
    () =>
      globalSettings?.footerSettings ||
      buildDefaultFooterSettings(settings, websiteCms || undefined),
    [globalSettings?.footerSettings, settings, websiteCms],
  );

  const social = resolveSocialLinks(
    globalSettings?.socialLinks || websiteCms?.socialLinks || null,
  );

  // The official KitchKraft profile for a platform (verified URLs in companyProfile.ts).
  // Any admin-configured link that is blank or points at a generic platform root
  // (e.g. "https://facebook.com") is replaced by the official profile so the colourful
  // brand icons never lead to a dead page.
  const officialSocialForKey = (key: string, label: string, configuredUrl?: string): string => {
    const platform = /instagram/i.test(key + " " + label)
      ? "instagram"
      : /facebook/i.test(key + " " + label)
      ? "facebook"
      : /you\s*tube|yt/i.test(key + " " + label)
      ? "youtube"
      : null;
    if (!platform) return configuredUrl || "";
    const official = (social as any)[platform] || OFFICIAL_SOCIAL_LINKS[platform];
    const url = (configuredUrl || "").trim();
    const isPlaceholder =
      !url ||
      !/^https?:\/\//i.test(url) ||
      /^https?:\/\/(www\.)?(instagram|facebook|youtube)\.com\/?$/i.test(url) ||
      /^https?:\/\/(www\.)?youtu\.be\/?$/i.test(url);
    return isPlaceholder ? official : url;
  };

  // Social media items — from admin-managed footerSettings.socialLinks (fallback official order)
  const socialItems = useMemo(() => {
    const configured = (fs.socialLinks || [])
      .filter((s) => s.visible !== false && String(s.url || "").trim())
      .sort((a, b) => a.order - b.order);
    if (configured.length > 0) {
      return configured.map((s) => {
        const iconKey = (s.icon || "").toLowerCase();
        const mapped =
          SOCIAL_ICON_MAP[iconKey] ||
          SOCIAL_ICON_MAP[s.label.toLowerCase().replace(/\s+/g, "")] ||
          {
            Icon: Globe,
            hoverClass: "hover:border-blue-400 hover:text-blue-300",
          };
        return {
          key: s.id,
          label: s.label,
          href: officialSocialForKey(iconKey, s.label, s.url),
          Icon: mapped.Icon,
          hoverClass: mapped.hoverClass,
        };
      });
    }
    return [
      {
        key: "instagram",
        label: "Instagram",
        href: social.instagram || OFFICIAL_SOCIAL_LINKS.instagram,
        ...SOCIAL_ICON_MAP.instagram,
      },
      {
        key: "facebook",
        label: "Facebook",
        href: social.facebook || OFFICIAL_SOCIAL_LINKS.facebook,
        ...SOCIAL_ICON_MAP.facebook,
      },
      {
        key: "youtube",
        label: "YouTube",
        href: social.youtube || OFFICIAL_SOCIAL_LINKS.youtube,
        ...SOCIAL_ICON_MAP.youtube,
      },
    ];
  }, [fs.socialLinks, social]);

  // Product links: prefer admin-configured footerSettings.productLinks; fallback to category matching
  const productLinks: Array<{ label: string; onClick: () => void }> = useMemo(() => {
    const configured = (fs.productLinks || [])
      .filter((l) => l.visible !== false)
      .sort((a, b) => a.order - b.order);
    if (configured.length > 0) {
      return configured.map((l) => ({
        label: l.label,
        onClick: () => {
          const href = String(l.href || "").trim();
          if (/^https?:\/\//i.test(href)) {
            window.open(href, "_blank", "noopener,noreferrer");
            return;
          }
          const [view, qs] = href.split("?");
          if (qs) {
            const params = new URLSearchParams(qs);
            const category = params.get("category");
            if (view === "catalog" && category) {
              onNavigate("catalog", { category });
              return;
            }
          }
          onNavigate(view || "catalog", { category: "all" });
        },
      }));
    }
    // Fallback: match existing catalogue categories
    const desired: Array<{ label: string; match: RegExp; fallbackView?: string }> = [
      { label: "Commercial Kitchen Equipment", match: /commercial kitchen|kitchen equipment|cooking range/i },
      { label: "Bakery Equipment", match: /bakery/i },
      { label: "Refrigeration Equipment", match: /refrigerat/i },
      { label: "Ice Cream Equipment", match: /ice cream/i, fallbackView: "ice-cream-machine" },
      { label: "Custom Fabrication", match: /custom fabrication|fabrication/i, fallbackView: "industrial-machinery" },
      { label: "Industrial Kitchen Equipment", match: /industrial/i, fallbackView: "industrial-machinery" },
    ];
    const used = new Set<string>();
    const realCategories = categories.slice(0, 6);
    return desired.map((d, idx) => {
      const cat = categories.find((c) => d.match.test(c.name) && !used.has(c.id));
      if (cat) {
        used.add(cat.id);
        return { label: d.label, onClick: () => onNavigate("catalog", { category: cat.id }) };
      }
      if (d.fallbackView) {
        return { label: d.label, onClick: () => onNavigate(d.fallbackView as string) };
      }
      const fallbackCat = realCategories.find((c) => !used.has(c.id)) || realCategories[idx];
      if (fallbackCat) {
        used.add(fallbackCat.id);
        return { label: fallbackCat.name, onClick: () => onNavigate("catalog", { category: fallbackCat.id }) };
      }
      return { label: d.label, onClick: () => onNavigate("catalog", { category: "all" }) };
    });
  }, [fs.productLinks, categories, onNavigate]);

  const quickLinks: Array<{ label: string; onClick: () => void }> = useMemo(() => {
    const configured = (fs.quickLinks || [])
      .filter((l) => l.visible !== false)
      .sort((a, b) => a.order - b.order);
    if (configured.length > 0) {
      return configured.map((l) => ({
        label: l.label,
        onClick: () => {
          const href = String(l.href || "").trim();
          if (/^https?:\/\//i.test(href)) {
            window.open(href, "_blank", "noopener,noreferrer");
            return;
          }
          const [view, qs] = href.split("?");
          if (qs) {
            const params = new URLSearchParams(qs);
            const category = params.get("category");
            if (view === "catalog" && category) {
              onNavigate("catalog", { category });
              return;
            }
          }
          onNavigate(view || "home");
        },
      }));
    }
    return [
      { label: "Home", onClick: () => onNavigate("home") },
      { label: "About Us", onClick: () => onNavigate("about") },
      { label: "Products", onClick: () => onNavigate("catalog", { category: "all" }) },
      { label: "Projects", onClick: () => onNavigate("projects") },
      { label: "Contact Us", onClick: () => onNavigate("contact") },
      { label: "Service Areas", onClick: () => onNavigate("service-areas") },
      { label: "Showroom", onClick: () => onNavigate("3d-showcase") },
    ];
  }, [fs.quickLinks, onNavigate]);

  // Policy links (from footerSettings.policies with visibility/order)
  const policyLinks = useMemo(
    () =>
      (fs.policies || [])
        .filter((p) => p.visible !== false)
        .sort((a, b) => a.order - b.order)
        .map((p) => ({ id: p.id, label: p.label, view: p.view })),
    [fs.policies],
  );

  // Section visibility & ordering
  const sectionEnabled = (key: FooterSettings["sections"][number]["key"]) => {
    const sec = fs.sections?.find((s) => s.key === key);
    return sec ? sec.enabled !== false : true;
  };
  const sectionOrder = (key: FooterSettings["sections"][number]["key"]) => {
    const sec = fs.sections?.find((s) => s.key === key);
    return sec ? sec.order : 99;
  };

  const currentYear = new Date().getFullYear();
  const yearValue = fs.copyrightYear === "auto" ? currentYear : fs.copyrightYear;
  const companyName = (fs.companyName || settings.companyName || "KITCHKRAFT INDUSTRIES PVT. LTD.").trim();
  const aboutText =
    fs.aboutText?.trim() ||
    globalSettings?.footerAboutText?.trim() ||
    websiteCms?.footerAboutText?.trim() ||
    "";

  const contact = fs.contact || ({} as FooterSettings["contact"]);
  const contactPhone = contact.phone || settings.phone;
  const contactAltPhone = contact.altPhone || settings.altPhone;
  const contactEmail = contact.email || settings.email;
  const contactAddress =
    contact.address || offices[0]?.address || settings.manufacturingUnitAddress || "KitchKraft Industries Pvt. Ltd., Bihar, India";
  const contactWebsite = contact.website || "www.kitchkraft.in";
  const contactHours = contact.businessHours || "Mon – Sat, 10:00 AM – 6:00 PM (IST)";
  const contactGstin = contact.gstin || settings.gstin;
  const contactPan = contact.panNumber || settings.panNumber;

  const textStyle: React.CSSProperties = {
    color: fs.textColor || "#94a3b8",
    fontFamily: "inherit",
  };
  const accent = fs.accentColor || "#3b82f6";
  const borderColor = fs.borderColor || "#1e293b";
  const fontSize = fs.fontSizePx || 12;
  const fontWeight = fs.fontWeight || 400;

  // Bottom bar items (sorted, visible)
  const bottomItems: FooterBottomBarItem[] = useMemo(() => {
    const items = (fs.bottomBarItems || [])
      .filter((it) => it.visible !== false)
      .sort((a, b) => a.order - b.order);
    if (items.length > 0) return items;
    // fallback when none configured
    return [
      { id: "bb-copyright", kind: "text", label: "© {year} {company}. All Rights Reserved.", visible: true, order: 0 },
    ];
  }, [fs.bottomBarItems]);

  const bottomTextColor = fs.bottomTextColor || "#94a3b8";
  const bottomBg = fs.bottomBackgroundColor || "#060d18";
  const bottomFontPx = fs.bottomFontSizePx || 11;
  const bottomSeparator = fs.bottomSeparator || "|";

  const renderBottomAction = (item: FooterBottomBarItem) => {
    if (item.actionKey === "staffLogin") {
      if (!onOpenStaffLogin) return null;
      return (
        <button
          key={item.id}
          type="button"
          onClick={onOpenStaffLogin}
          className="inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded"
          title="Authorized Staff Site Login"
        >
          <ShieldCheck className="w-3 h-3 shrink-0" style={{ color: "#34d399" }} />
          <span>{item.label}</span>
        </button>
      );
    }
    if (item.actionKey === "adminLogin") {
      return (
        <button
          key={item.id}
          type="button"
          onClick={onOpenAdminLogin}
          className="inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded"
          title="Restricted Staff & Admin Portal"
        >
          <Lock className="w-3 h-3 shrink-0" />
          <span>{item.label}</span>
        </button>
      );
    }
    if (item.actionKey === "replayWelcome") {
      if (!onReplayChefWelcome) return null;
      return (
        <button
          key={item.id}
          type="button"
          data-testid="footer-replay-chef-welcome-btn"
          onClick={onReplayChefWelcome}
          className="inline-flex items-center gap-1 whitespace-nowrap font-semibold transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
          style={{ color: "#34d399" }}
          title="Replay 3D Cinematic Chef Welcome Introduction"
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>{item.label}</span>
        </button>
      );
    }
    if (item.actionKey === "announcement") {
      return (
        <button
          key={item.id}
          type="button"
          data-testid="footer-show-announcement-btn"
          onClick={() => {
            try {
              window.dispatchEvent(new CustomEvent("kk-open-welcome-popup"));
            } catch {
              // ignore
            }
          }}
          className="inline-flex items-center gap-1 whitespace-nowrap font-semibold transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
          style={{ color: "#34d399" }}
          title="Show latest announcement"
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>{item.label}</span>
        </button>
      );
    }
    return (
      <span key={item.id} className="whitespace-nowrap">
        {item.label}
      </span>
    );
  };

  const renderBottomItem = (item: FooterBottomBarItem, idx: number) => {
    const Icon = item.icon ? BOTTOM_ICON_MAP[item.icon] : undefined;
    let node: React.ReactNode = null;
    if (item.kind === "text") {
      const text = resolveFooterTemplate(item.label, { year: yearValue, company: companyName.replace(/\.+$/, "") });
      node = (
        <span
          key={item.id}
          data-testid={idx === 0 ? "footer-copyright" : undefined}
          className="inline-flex items-center gap-1 whitespace-nowrap"
        >
          {Icon && <Icon className="w-3 h-3 shrink-0" />}
          <span>{text}</span>
        </span>
      );
    } else if (item.kind === "link") {
      const href = String(item.href || "");
      const external = isExternalUrl(href);
      node = (
        <a
          key={item.id}
          href={external ? href : `/${href}`}
          data-testid={`footer-policy-${href}`}
          onClick={(event) => {
            if (external) return;
            event.preventDefault();
            const [view, qs] = href.split("?");
            if (qs) {
              const params = new URLSearchParams(qs);
              const category = params.get("category");
              if (view === "catalog" && category) {
                onNavigate("catalog", { category });
                return;
              }
            }
            onNavigate(view);
          }}
          className="inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded"
        >
          {Icon && <Icon className="w-3 h-3 shrink-0" />}
          <span>{item.label}</span>
        </a>
      );
    } else if (item.kind === "action") {
      node = renderBottomAction(item);
    }
    if (!node) return null;
    return (
      <React.Fragment key={item.id}>
        {idx > 0 && (
          <span className="select-none opacity-50 shrink-0" aria-hidden="true">
            {bottomSeparator}
          </span>
        )}
        {node}
      </React.Fragment>
    );
  };

  const bottomStripBody = (
    <div
      data-testid="footer-bottom-strip"
      className="w-full max-h-[40px] overflow-x-auto overflow-y-hidden kk-footer-scroll"
      style={{ scrollbarWidth: "thin", WebkitOverflowScrolling: "touch" }}
      role="navigation"
      aria-label="Footer bottom links"
    >
      <div
        className="inline-flex items-center gap-4 whitespace-nowrap min-w-max px-4 sm:px-6 py-2"
        style={{
          fontSize: `${bottomFontPx}px`,
          color: bottomTextColor,
          lineHeight: 1.2,
        }}
      >
        {bottomItems.map((it, idx) => renderBottomItem(it, idx))}
      </div>
    </div>
  );

  return (
    <footer
      className="text-slate-400 border-t border-slate-800/80"
      style={{ backgroundColor: fs.backgroundColor || "#0a1424", color: fs.textColor || "#94a3b8", borderColor }}
    >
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
          PROFESSIONAL FOUR-COLUMN FOOTER (admin-manageable)
         ================================================================ */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10"
          style={{ fontSize: `${fontSize}px`, fontWeight }}
        >
          {/* COLUMN 1 — COMPANY INFORMATION */}
          {sectionEnabled("brand") && (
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
                  text={companyName.toUpperCase()}
                />
              </div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                <Factory className="w-3.5 h-3.5" />
                <span>Commercial Kitchen Equipment Manufacturer</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400 max-w-md">
                {aboutText ? (
                  aboutText
                ) : (
                  <>
                    <strong className="text-slate-200">{companyName}</strong>{" "}
                    is a premier manufacturer and turnkey solutions provider of
                    heavy-duty commercial kitchen equipment, ice cream plant
                    machinery, industrial food processing systems, and custom
                    stainless steel fabrication across India.
                  </>
                )}
              </p>

              {/* OFFICIAL SOCIAL MEDIA — single horizontal row */}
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
                        className={`group inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-lg shrink-0 ${s.hoverClass}`}
                      >
                        <Icon className="w-5 h-5 sm:w-[19px] sm:h-[19px] transition-transform duration-300 ease-out group-hover:scale-110 group-active:scale-95" />
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* COLUMN 2 — QUICK LINKS */}
          {sectionEnabled("quickLinks") && (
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
                {quickLinks.map((link, i) => (
                  <li key={`${link.label}-${i}`}>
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
          )}

          {/* COLUMN 3 — OUR PRODUCTS */}
          {sectionEnabled("products") && (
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
                {productLinks.map((link, i) => (
                  <li key={`${link.label}-${i}`}>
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
          )}

          {/* COLUMN 4 — CONTACT INFORMATION */}
          {sectionEnabled("contact") && contact.enabled !== false && (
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
                {contact.showAddress && (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span className="text-slate-400 leading-relaxed whitespace-pre-line">
                      {contactAddress}
                    </span>
                  </li>
                )}
                {contact.showPhone && (
                  <li className="flex items-start gap-2.5">
                    <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <a
                        href={toTelHref(contactPhone)}
                        className="font-mono font-bold text-white hover:text-emerald-400 transition-colors"
                      >
                        {contactPhone}
                      </a>
                      {contactAltPhone && (
                        <>
                          <span className="text-slate-600">|</span>
                          <a
                            href={toTelHref(contactAltPhone)}
                            className="font-mono font-bold text-white hover:text-emerald-400 transition-colors"
                          >
                            {contactAltPhone}
                          </a>
                        </>
                      )}
                    </div>
                  </li>
                )}
                {contact.showEmail && (
                  <li className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <a
                      href={toMailtoHref(contactEmail)}
                      className="font-semibold text-slate-200 hover:text-blue-400 transition-colors break-all"
                    >
                      {contactEmail}
                    </a>
                  </li>
                )}
                {contact.showWebsite && (
                  <li className="flex items-start gap-2.5">
                    <Globe className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <span className="text-slate-300 font-semibold">
                      {contactWebsite}
                    </span>
                  </li>
                )}
                {contact.showHours && (
                  <li className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span className="text-slate-400">
                      <strong className="text-slate-300">Business Hours:</strong>{" "}
                      {contactHours}
                    </span>
                  </li>
                )}
              </ul>
              {(contact.showGstin || contact.showPan) && (
                <div className="text-[11px] text-slate-500 font-mono pt-1">
                  {contact.showGstin && (
                    <>
                      GSTIN:{" "}
                      <span className="text-slate-300 font-semibold">
                        {contactGstin}
                      </span>
                    </>
                  )}
                  {contact.showGstin && contact.showPan && " | "}
                  {contact.showPan && (
                    <>
                      PAN: <span className="text-slate-300">{contactPan}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Authorized Banking (preserved from existing footer) */}
        {!hideBankingInfo && sectionEnabled("banking") && fs.bankingEnabled !== false && (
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
        {sectionEnabled("serviceAreas") && fs.serviceAreasEnabled !== false && (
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
                  {fs.serviceAreasTitle || "City-wise service areas"}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {fs.serviceAreasDescription ||
                    "View city coverage and commercial kitchen equipment details for Bihar, Jharkhand and Nepal."}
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
        )}
      </div>

      {/* Compact information strip: written notice + GSTIN, email, theme toggle, live date & clock */}
      <div
        data-testid="footer-info-strip"
        className="border-t border-slate-800/90 bg-[#091220] px-4 py-2.5 sm:px-6"
      >
        <div className="max-w-7xl mx-auto">
          <DigitalHeaderBar
            embedded
            email={contactEmail}
            gstin={contactGstin}
            announcementText={
              globalSettings?.headerAnnouncementEnabled !== false
                ? globalSettings?.headerAnnouncementText?.trim() || undefined
                : undefined
            }
          />
        </div>
      </div>

      {/* ================================================================
          BOTTOM BAR — single-line, responsive, horizontally scrollable
         ================================================================ */}
      {sectionEnabled("bottom") && (
        <div
          className="border-t border-slate-900"
          style={{ backgroundColor: bottomBg }}
        >
          {bottomStripBody}
        </div>
      )}
    </footer>
  );
};