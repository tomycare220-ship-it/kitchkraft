import {
  AboutUsData,
  EmployeePermission,
  WebsiteCmsSectionContent,
  WebsiteGlobalSettings,
  WebsitePageContent,
  WebsitePageKey,
  WebsitePageRecord,
  WebsitePageSection,
  WebsiteSettings,
} from '../types';
import { OFFICIAL_COMPANY_PROFILE, OFFICIAL_LOGO_URL, OFFICIAL_SOCIAL_LINKS } from './companyProfile';

export const WEBSITE_PAGE_KEYS: WebsitePageKey[] = [
  'home',
  'about',
  'products',
  'ice-cream-machine',
  'industrial-machinery',
  '3d-showroom',
  'contact',
];

export const WEBSITE_PAGE_META: Record<
  WebsitePageKey,
  {
    label: string;
    navLabel: string;
    viewId: string;
    moduleId: string;
    permission: EmployeePermission;
    description: string;
  }
> = {
  home: {
    label: 'Home Page',
    navLabel: 'Home',
    viewId: 'home',
    moduleId: 'web-home',
    permission: 'cms.home',
    description:
      'Main hero banner, images/videos, headlines, product highlights, services, commercial kitchen & interior sections, testimonials, and SEO.',
  },
  about: {
    label: 'About Us Page',
    navLabel: 'About Us',
    viewId: 'about',
    moduleId: 'web-about',
    permission: 'cms.about',
    description:
      'Company introduction, history, vision, mission, 6-step work process, factory & team gallery, certificates, and customer reviews.',
  },
  products: {
    label: 'Kitchen Equipment Page',
    navLabel: 'Kitchen Equipment',
    viewId: 'catalog',
    moduleId: 'web-products',
    permission: 'cms.products_page',
    description:
      'Catalog header, categories & subcategories, visibility, ordering, and live product management synced with Inventory.',
  },
  'ice-cream-machine': {
    label: 'Ice Cream Machine Page',
    navLabel: 'Ice Cream Machine',
    viewId: 'ice-cream-machine',
    moduleId: 'web-ice-cream',
    permission: 'cms.ice_cream_page',
    description:
      'Ice cream plant banner, videos, plant setup & process descriptions, enquiry CTAs, and live Ice Cream Machinery catalog.',
  },
  'industrial-machinery': {
    label: 'Industrial Machinery Page',
    navLabel: 'Industrial Machinery',
    viewId: 'industrial-machinery',
    moduleId: 'web-industrial',
    permission: 'cms.industrial_page',
    description:
      'Industrial machinery header, media, subcategories, display ordering, and live Industrial Machinery catalog synced with ERP.',
  },
  '3d-showroom': {
    label: '3D Showroom Page',
    navLabel: '3D Showroom',
    viewId: '3d-showcase',
    moduleId: 'web-showroom',
    permission: 'cms.showroom_page',
    description:
      '3D Showroom header, display settings, verified GLB/GLTF 3D model library, dimensions, and 3D Setup Planner visibility.',
  },
  contact: {
    label: 'Contact Us Page',
    navLabel: 'Contact Us',
    viewId: 'contact',
    moduleId: 'web-contact',
    permission: 'cms.contact_page',
    description:
      'Manufacturing Unit, Corporate Office, Branch Office addresses, phone numbers, emails, Google Maps link, business hours, WhatsApp, and contact form.',
  },
};

export function isValidWebsitePageKey(key: string): key is WebsitePageKey {
  return (WEBSITE_PAGE_KEYS as string[]).includes(key);
}

/**
 * Sanitizes URLs stored in CMS fields (links, images, videos) to prevent javascript:/vbscript:/XSS schemes.
 * Allows relative paths ('/...'), http(s) URLs, mailto:, tel:, and strict raster image data URLs.
 */
export function sanitizeCmsUrl(rawUrl?: string): string {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  if (/^https?:\/\//i.test(val)) return val;
  if (/^(mailto:|tel:)/i.test(val)) return val;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) return val;
  // Allow internal navigation view slugs (e.g. 'catalog', 'contact', '3d-showcase')
  if (/^[a-z0-9-]+$/i.test(val)) return val;
  return '';
}

export function sanitizeCmsHexColor(rawColor?: string, fallback = '#1e3a8a'): string {
  const val = String(rawColor || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
}

export function sanitizeWebsitePageContent(
  input: WebsitePageContent
): WebsitePageContent {
  const sections: WebsitePageSection[] = Array.isArray(input.sections)
    ? input.sections.map((s, idx) => ({
        ...s,
        id: String(s.id || `sec-${idx + 1}`),
        title: String(s.title || '').trim(),
        subtitle: s.subtitle ? String(s.subtitle).trim() : '',
        body: String(s.body || ''),
        imageUrl: sanitizeCmsUrl(s.imageUrl),
        videoUrl: sanitizeCmsUrl(s.videoUrl),
        buttonText: s.buttonText ? String(s.buttonText).trim() : '',
        buttonLink: sanitizeCmsUrl(s.buttonLink),
        enabled: s.enabled !== false,
        order: Number.isFinite(Number(s.order)) ? Number(s.order) : idx,
        items: Array.isArray(s.items)
          ? s.items.map((it, iIdx) => ({
              ...it,
              id: String(it.id || `item-${iIdx + 1}`),
              title: String(it.title || '').trim(),
              subtitle: it.subtitle ? String(it.subtitle).trim() : '',
              description: it.description ? String(it.description) : '',
              imageUrl: sanitizeCmsUrl(it.imageUrl),
              meta: it.meta ? String(it.meta).trim() : '',
              link: sanitizeCmsUrl(it.link),
            }))
          : undefined,
      }))
    : [];

  return {
    ...input,
    pageTitle: String(input.pageTitle || '').trim(),
    badge: input.badge ? String(input.badge).trim() : '',
    headline: String(input.headline || '').trim(),
    highlightText: input.highlightText ? String(input.highlightText).trim() : '',
    subheadline: String(input.subheadline || ''),
    description: String(input.description || ''),
    heroImageUrl: sanitizeCmsUrl(input.heroImageUrl),
    heroVideoUrl: sanitizeCmsUrl(input.heroVideoUrl),
    primaryCtaText: input.primaryCtaText ? String(input.primaryCtaText).trim() : '',
    primaryCtaLink: sanitizeCmsUrl(input.primaryCtaLink),
    secondaryCtaText: input.secondaryCtaText ? String(input.secondaryCtaText).trim() : '',
    secondaryCtaLink: sanitizeCmsUrl(input.secondaryCtaLink),
    seoTitle: String(input.seoTitle || '').trim(),
    seoDescription: String(input.seoDescription || '').trim(),
    seoKeywords: input.seoKeywords ? String(input.seoKeywords).trim() : '',
    googleMapsLink: input.googleMapsLink ? sanitizeCmsUrl(input.googleMapsLink) : input.googleMapsLink,
    whatsappLink: input.whatsappLink ? sanitizeCmsUrl(input.whatsappLink) : input.whatsappLink,
    socialLinks: input.socialLinks
      ? {
          facebook: sanitizeCmsUrl(input.socialLinks.facebook),
          instagram: sanitizeCmsUrl(input.socialLinks.instagram),
          linkedin: sanitizeCmsUrl(input.socialLinks.linkedin),
          youtube: sanitizeCmsUrl(input.socialLinks.youtube),
          whatsapp: sanitizeCmsUrl(input.socialLinks.whatsapp),
        }
      : undefined,
    galleryImages: Array.isArray(input.galleryImages)
      ? input.galleryImages.map((g, gIdx) => ({
          ...g,
          id: String(g.id || `gal-${gIdx + 1}`),
          imageUrl: sanitizeCmsUrl(g.imageUrl),
          caption: String(g.caption || '').trim(),
        }))
      : input.galleryImages,
    sections: sections.sort((a, b) => a.order - b.order),
  };
}

export function buildDefaultWebsiteGlobalSettings(
  settings?: Partial<WebsiteSettings>,
  legacyCms?: Partial<WebsiteCmsSectionContent>
): WebsiteGlobalSettings {
  const now = new Date().toISOString();
  return {
    logoUrl: settings?.logoUrl || OFFICIAL_LOGO_URL,
    companyName: settings?.companyName || OFFICIAL_COMPANY_PROFILE.companyName,
    tagline: settings?.tagline || 'Krafting Your Needs',
    headerAnnouncementEnabled: legacyCms?.announcementEnabled ?? true,
    headerAnnouncementText:
      legacyCms?.announcementText ||
      'Direct Commercial Kitchen Equipment Manufacturer | AISI 304 Food Grade | Pan-India Delivery',
    navItems: WEBSITE_PAGE_KEYS.map((key, idx) => ({
      key,
      label: WEBSITE_PAGE_META[key].navLabel,
      view: WEBSITE_PAGE_META[key].viewId,
      visible: true,
      order: idx,
    })),
    footerAboutText:
      legacyCms?.footerAboutText ||
      `${settings?.companyName || OFFICIAL_COMPANY_PROFILE.companyName} is a premier manufacturer and turnkey solutions provider of heavy-duty commercial kitchen equipment, ice cream plant machinery, industrial food processing systems, and custom stainless steel fabrication across India.`,
    footerCopyright:
      legacyCms?.footerCopyright ||
      `© ${new Date().getFullYear()} ${(settings?.companyName || OFFICIAL_COMPANY_PROFILE.companyName).replace(/\.+$/, '')}. All rights reserved. Krafting Your Needs.`,
    footerContactNote: 'For RTGS / NEFT / UPI transfer payments. Independent verification required for dispatch.',
    primaryColor: '#1e3a8a',
    accentColor: '#ea580c',
    fontFamily: 'Plus Jakarta Sans',
    contactPhone: settings?.phone || OFFICIAL_COMPANY_PROFILE.phone,
    contactAltPhone: settings?.altPhone || OFFICIAL_COMPANY_PROFILE.altPhone,
    contactEmail: settings?.email || OFFICIAL_COMPANY_PROFILE.email,
    whatsappLink:
      legacyCms?.socialLinks?.whatsapp ||
      `https://wa.me/${(settings?.phone || OFFICIAL_COMPANY_PROFILE.phone).replace(/[^\d]/g, '')}`,
    socialLinks: {
      facebook: legacyCms?.socialLinks?.facebook || OFFICIAL_SOCIAL_LINKS.facebook,
      instagram: legacyCms?.socialLinks?.instagram || OFFICIAL_SOCIAL_LINKS.instagram,
      linkedin: legacyCms?.socialLinks?.linkedin || '',
      youtube: legacyCms?.socialLinks?.youtube || OFFICIAL_SOCIAL_LINKS.youtube,
      whatsapp: legacyCms?.socialLinks?.whatsapp || '',
    },
    seoDefaultTitle:
      legacyCms?.seoTitle ||
      'KitchKraft Industries Pvt. Ltd. | Commercial Kitchen Equipment & Industrial Machinery',
    seoDefaultDescription:
      legacyCms?.seoMetaDescription ||
      'Heavy-duty AISI 304 commercial kitchen equipment, ice cream plant machinery, industrial food processing systems, and 3D turnkey kitchen design.',
    seoDefaultKeywords:
      legacyCms?.seoKeywords ||
      'commercial kitchen equipment, industrial machinery, ice cream plant machinery, SS 304 kitchen fabrication, KitchKraft Industries',
    commonBannerEnabled: false,
    commonBannerText: 'Factory-Direct Commercial Kitchen & Dairy Machinery Quotations — Request Your Turnkey Layout Today.',
    commonBannerCtaText: 'Request Quotation',
    commonBannerCtaLink: 'contact',
    updatedAt: now,
    updatedBy: 'System',
  };
}

export function buildDefaultWebsitePages(
  settings?: Partial<WebsiteSettings>,
  legacyCms?: Partial<WebsiteCmsSectionContent>,
  aboutData?: Partial<AboutUsData>
): Record<WebsitePageKey, WebsitePageRecord> {
  const now = new Date().toISOString();
  const makeRecord = (content: WebsitePageContent): WebsitePageRecord => ({
    pageKey: content.pageKey,
    published: JSON.parse(JSON.stringify(content)),
    draft: JSON.parse(JSON.stringify(content)),
    hasUnpublishedChanges: false,
    isPublished: true,
    lastPublishedAt: now,
    lastPublishedBy: 'System',
    revisions: [],
  });

  const homeContent: WebsitePageContent = {
    pageKey: 'home',
    pageTitle: 'Home',
    badge: legacyCms?.heroBadge || 'Certified AISI 304 Food-Grade Commercial Kitchen Manufacturer',
    headline: legacyCms?.heroHeadline || 'Engineered Commercial Kitchen Equipment',
    highlightText: legacyCms?.heroHighlightText || 'Krafting Your Needs.',
    subheadline:
      legacyCms?.heroSubheadline ||
      'KitchKraft Industries manufactures heavy-duty cooking ranges, industrial refrigeration, bakery systems, and custom turnkey stainless steel kitchen layouts for premier hotels, restaurants, banquets, and cloud kitchens across India.',
    description:
      'Direct factory manufacturing in AISI 304 stainless steel with precision TIG welding, turnkey MEP coordination, and PAN-India dispatch.',
    heroImageUrl: legacyCms?.heroImageUrl || '',
    heroVideoUrl: '',
    primaryCtaText: legacyCms?.heroPrimaryCta || 'Browse Equipment Catalog',
    primaryCtaLink: 'catalog',
    secondaryCtaText: legacyCms?.heroSecondaryCta || 'Request Custom Layout Quote',
    secondaryCtaLink: 'contact',
    seoTitle:
      legacyCms?.seoTitle ||
      'KitchKraft Industries Pvt. Ltd. | Commercial Kitchen Equipment & Industrial Machinery',
    seoDescription:
      legacyCms?.seoMetaDescription ||
      'Direct manufacturer of heavy-duty commercial kitchen equipment, ice cream plant machinery, and industrial food processing systems.',
    seoKeywords: legacyCms?.seoKeywords || 'commercial kitchen equipment, industrial machinery, KitchKraft',
    isPublished: true,
    heroStats:
      legacyCms?.heroStats && legacyCms.heroStats.length > 0
        ? legacyCms.heroStats
        : [
            { value: '15+ Years', label: 'Engineering Excellence' },
            { value: '500+ Kitchens', label: 'Delivered Across India' },
            { value: 'SS 304 Prime', label: '100% Food-Grade Guarantee' },
          ],
    featuredProductIds: [],
    featuredCategoryIds: [],
    testimonials: (aboutData?.reviews?.items || []).slice(0, 3).map((r, i) => ({
      id: r.id || `rev-${i + 1}`,
      clientName: r.customerName,
      roleOrCompany: r.companyName || r.designation || 'Hospitality Partner',
      city: r.city || '',
      rating: r.rating || 5,
      quote: r.reviewText,
    })),
    sections: [
      {
        id: 'home-sec-commercial-kitchen',
        sectionType: 'commercial_kitchen',
        title: 'Commercial Kitchen Equipment',
        subtitle: 'Heavy-Duty Cooking, Refrigeration, Bakery & Display Systems',
        body: 'Built from certified food-grade AISI 304 stainless steel with high-efficiency brass burners, PUF-insulated chillers, and hygienic rounded corners for restaurants, hotels, cloud kitchens, and canteens.',
        buttonText: 'Explore Kitchen Equipment',
        buttonLink: 'catalog',
        enabled: true,
        order: 0,
      },
      {
        id: 'home-sec-industrial-setup',
        sectionType: 'industrial_setup',
        title: 'Industrial Kitchen Setup & Turnkey Engineering',
        subtitle: 'End-to-End CAD Planning, Exhaust Ducting, LPG Manifold & Commissioning',
        body: 'Our project engineering team handles complete site measurement, 2D/3D workflow planning, fabrication, exhaust hood ducting, gas pipeline integration, and on-site chef commissioning.',
        buttonText: 'Launch 3D Showroom',
        buttonLink: '3d-showcase',
        enabled: true,
        order: 1,
      },
      {
        id: 'home-sec-restaurant-interior',
        sectionType: 'restaurant_interior',
        title: 'Restaurant Interior & Theme Counters',
        subtitle: 'Train-Theme Restaurants, Food Trucks, Live Chat & Display Counters',
        body: 'Custom-crafted front-of-house service counters, themed dining fabrication, mobile food trucks, and heated/chilled display showcases designed to elevate guest experience.',
        buttonText: 'Request Theme Consultation',
        buttonLink: 'contact',
        enabled: true,
        order: 2,
      },
      {
        id: 'home-sec-services',
        sectionType: 'services',
        title: 'Factory Services & Lifecycle Support',
        subtitle: 'Consultation • Fabrication • Installation • After-Sales Support',
        body: 'From initial kitchen layout advisory to preventive maintenance and genuine spare parts supply across India, KitchKraft supports your kitchen long after handover.',
        buttonText: 'Contact Engineering Desk',
        buttonLink: 'contact',
        enabled: true,
        order: 3,
      },
    ],
  };

  const aboutContent: WebsitePageContent = {
    pageKey: 'about',
    pageTitle: 'About Us',
    badge: aboutData?.hero?.badge || 'ISO 9001:2015 Certified Manufacturing Excellence',
    headline: aboutData?.hero?.heading || 'About KitchKraft Industries Pvt. Ltd.',
    highlightText: aboutData?.hero?.tagline || 'Krafting Your Needs',
    subheadline:
      aboutData?.hero?.paragraphs?.[0] ||
      'KitchKraft Industries Pvt. Ltd. is a trusted Indian manufacturer of heavy-duty commercial kitchen equipment, ice cream plant machinery, and industrial food processing systems.',
    description:
      aboutData?.hero?.paragraphs?.[1] ||
      'From turnkey hotel & restaurant kitchens to dairy plants and themed dining concepts, our fabrication plant combines precision laser engineering with food-grade AISI 304 steel craftsmanship.',
    heroImageUrl: aboutData?.hero?.imageUrl || '',
    heroVideoUrl: '',
    primaryCtaText: 'Explore Equipment Catalog',
    primaryCtaLink: 'catalog',
    secondaryCtaText: 'Contact Our Engineers',
    secondaryCtaLink: 'contact',
    seoTitle: 'About Us | KitchKraft Industries Pvt. Ltd.',
    seoDescription:
      'Learn about KitchKraft Industries, our vision, mission, 6-step turnkey work process, certifications, and nationwide manufacturing footprint.',
    seoKeywords: 'about KitchKraft Industries, commercial kitchen manufacturer India',
    isPublished: true,
    companyIntro: aboutData?.hero?.paragraphs?.[0] || '',
    companyHistory: aboutData?.hero?.paragraphs?.[1] || '',
    visionTitle: aboutData?.vision?.heading || 'Our Vision',
    visionBody:
      aboutData?.vision?.content ||
      'To be India’s most dependable engineering partner for commercial kitchens, dairy processing plants, and industrial food machinery.',
    missionTitle: aboutData?.mission?.heading || 'Our Mission',
    missionBody:
      aboutData?.mission?.content ||
      'Deliver precision-fabricated, energy-efficient, and food-safe stainless steel equipment backed by transparent pricing and responsive technical support.',
    workProcessSteps: (aboutData?.workProcess?.steps || []).map((st, idx) => ({
      id: st.id || `step-${idx + 1}`,
      title: st.title,
      subtitle: st.stepNumber ? `Step ${st.stepNumber}` : `Step ${idx + 1}`,
      description: st.description,
    })),
    galleryImages: [],
    testimonials: (aboutData?.reviews?.items || []).map((r, i) => ({
      id: r.id || `about-rev-${i + 1}`,
      clientName: r.customerName,
      roleOrCompany: r.companyName || r.designation || '',
      city: r.city || '',
      rating: r.rating || 5,
      quote: r.reviewText,
    })),
    sections: [],
  };

  const productsContent: WebsitePageContent = {
    pageKey: 'products',
    pageTitle: 'Kitchen Equipment',
    badge: 'Direct Factory Product Catalog',
    headline: 'Commercial Kitchen Equipment & Machinery Catalog',
    highlightText: 'AISI 304 Food-Grade Steel',
    subheadline:
      'Browse our full factory catalog of cooking ranges, refrigeration units, display counters, bakery machinery, worktables, exhaust systems, and turnkey equipment.',
    description:
      'Every product record is directly synchronized with our central Inventory & ERP system for accurate pricing, GST/HSN classification, and availability.',
    heroImageUrl: '',
    heroVideoUrl: '',
    primaryCtaText: 'Request Bulk Quotation',
    primaryCtaLink: 'contact',
    secondaryCtaText: 'Explore 3D Showroom',
    secondaryCtaLink: '3d-showcase',
    seoTitle: 'Kitchen Equipment Catalog | KitchKraft Industries Pvt. Ltd.',
    seoDescription:
      'Complete catalog of commercial kitchen equipment, cooking ranges, chillers, display counters, bakery ovens, and SS fabrication.',
    seoKeywords: 'commercial kitchen catalog, cooking range, commercial refrigerator, SS worktable',
    isPublished: true,
    showPricesPublicly: true,
    sections: [],
  };

  const iceCreamContent: WebsitePageContent = {
    pageKey: 'ice-cream-machine',
    pageTitle: 'Ice Cream Machine',
    badge: 'Commercial Dairy & Food Processing Line',
    headline: 'ICE CREAM PLANT MACHINERY & COMPLETE PLANT SETUP',
    highlightText: 'Turnkey Dairy & Frozen Dessert Engineering',
    subheadline:
      'Complete Ice Cream Manufacturing Solutions — From Mix Preparation and Processing to Freezing, Filling, Packaging, Hardening and Cold Storage.',
    description:
      'KitchKraft Industries Pvt. Ltd. delivers end-to-end ice cream processing and manufacturing plant machinery engineered for artisanal producers, dairy cooperatives, and commercial frozen dessert factories.',
    heroImageUrl: '',
    heroVideoUrl: '',
    primaryCtaText: 'Request Complete Plant Quotation',
    primaryCtaLink: 'contact',
    secondaryCtaText: 'Browse All Products',
    secondaryCtaLink: 'catalog',
    seoTitle: 'Ice Cream Plant Machinery & Complete Setup | KitchKraft Industries',
    seoDescription:
      'Small and medium ice cream manufacturing plant machinery, pasteurizers, homogenizers, continuous freezers, aging vats, and mobile vending carts.',
    seoKeywords: 'ice cream plant machinery, continuous freezer, homogenizer, aging vat, ice cream factory setup',
    isPublished: true,
    plantSetupIntro:
      'Select individual machines or configure a complete Small or Medium scale ice cream plant using verified factory product specifications.',
    processIntro:
      'Standardized hygienic dairy process flow from raw mix blending and pasteurization through homogenization, aging, freezing, filling, and hardening.',
    enquiryHeadline: 'Need a Custom Ice Cream Plant Layout & Project Quotation?',
    enquiryButtonText: 'Request Plant Setup Quote',
    showPricesPublicly: true,
    sections: [],
  };

  const industrialContent: WebsitePageContent = {
    pageKey: 'industrial-machinery',
    pageTitle: 'Industrial Machinery',
    badge: 'Heavy-Duty Food Processing & Custom Fabrication',
    headline: 'Industrial Food Processing & Custom Machinery',
    highlightText: 'Engineered for High-Output Production',
    subheadline:
      'Explore high-capacity pulverizers, commercial fryers, dough kneaders, namkeen & snack lines, hydraulic presses, and custom stainless steel industrial equipment.',
    description:
      'All machinery specifications, dimensions, GST/HSN codes, and stock levels are centrally managed and synchronized across catalog, inventory, and billing.',
    heroImageUrl: '',
    heroVideoUrl: '',
    primaryCtaText: 'Request Machinery Quotation',
    primaryCtaLink: 'contact',
    secondaryCtaText: 'Open 3D Showroom',
    secondaryCtaLink: '3d-showcase',
    seoTitle: 'Industrial Machinery | KitchKraft Industries Pvt. Ltd.',
    seoDescription:
      'Heavy-duty industrial food processing machinery and custom stainless steel fabrication direct from KitchKraft Industries.',
    seoKeywords: 'industrial food machinery, namkeen machinery, commercial pulverizer, custom SS fabrication',
    isPublished: true,
    enquiryHeadline: 'Require Custom Capacity or Turnkey Machinery Line Engineering?',
    enquiryButtonText: 'Send Machinery Enquiry',
    showPricesPublicly: true,
    sections: [],
  };

  const showroomContent: WebsitePageContent = {
    pageKey: '3d-showroom',
    pageTitle: '3D Showroom',
    badge: 'Interactive 3D Equipment & Kitchen Layout Studio',
    headline: 'KitchKraft 3D Equipment Showroom & Kitchen Setup Planner',
    highlightText: 'Inspect Real Scale & Plan Your Kitchen',
    subheadline:
      'Inspect commercial kitchen equipment in interactive 3D and arrange verified-dimension machinery inside your custom kitchen room layout.',
    description:
      'Products with uploaded GLB/GLTF 3D files render with full geometry; models awaiting 3D CAD upload are transparently labeled as Pending 3D Model.',
    heroImageUrl: '',
    heroVideoUrl: '',
    primaryCtaText: 'Launch 3D Kitchen Planner',
    primaryCtaLink: '3d-planner',
    secondaryCtaText: 'Request Layout Quote',
    secondaryCtaLink: 'contact',
    seoTitle: '3D Showroom & Kitchen Setup Planner | KitchKraft Industries',
    seoDescription:
      'Explore commercial kitchen equipment in interactive 3D and plan your restaurant or hotel kitchen floor layout.',
    seoKeywords: '3D kitchen showroom, commercial kitchen planner, 3D restaurant layout',
    isPublished: true,
    showroomIntroNote:
      'All equipment dimensions are synced directly from the central Product & Inventory database.',
    showroomDefaultUnit: 'mm',
    showroomShowUnverifiedBadge: true,
    showroomEnablePlannerTab: true,
    sections: [],
  };

  const contactContent: WebsitePageContent = {
    pageKey: 'contact',
    pageTitle: 'Contact Us',
    badge: 'Official Offices, Manufacturing Unit & Support',
    headline: `Connect with ${settings?.companyName || OFFICIAL_COMPANY_PROFILE.companyName}`,
    highlightText: 'Factory Direct Engineering & Dispatch',
    subheadline:
      'Our senior commercial kitchen consultants, industrial machinery engineers, and sales executives are ready to assist with turnkey blueprints, quotations, and nationwide dispatch.',
    description:
      'Visit our Manufacturing Unit, Corporate Office, or Branch Office, or send us your project equipment list for a detailed GST quotation.',
    heroImageUrl: '',
    heroVideoUrl: '',
    primaryCtaText: 'Send Direct Inquiry',
    primaryCtaLink: 'contact',
    secondaryCtaText: 'Explore Catalog',
    secondaryCtaLink: 'catalog',
    seoTitle: 'Contact Us | KitchKraft Industries Pvt. Ltd.',
    seoDescription:
      'Reach KitchKraft Industries Manufacturing Unit, Corporate Office, and Branch Office for commercial kitchen equipment quotations and turnkey support.',
    seoKeywords: 'contact KitchKraft Industries, commercial kitchen supplier Patna Vaishali',
    isPublished: true,
    contactCompanyName: settings?.companyName || OFFICIAL_COMPANY_PROFILE.companyName,
    manufacturingAddress:
      settings?.manufacturingUnitAddress || OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress,
    corporateAddress:
      settings?.corporateOfficeAddress || OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress,
    branchAddress:
      settings?.branchOfficeAddress || OFFICIAL_COMPANY_PROFILE.branchOfficeAddress,
    contactPhone: settings?.phone || OFFICIAL_COMPANY_PROFILE.phone,
    contactAltPhone: settings?.altPhone || OFFICIAL_COMPANY_PROFILE.altPhone,
    contactEmail: settings?.email || OFFICIAL_COMPANY_PROFILE.email,
    contactSupportEmail: settings?.email || OFFICIAL_COMPANY_PROFILE.email,
    googleMapsLink:
      'https://www.google.com/maps/search/?api=1&query=KitchKraft+Industries+-+Commercial+Kitchen+Equipment+Manufacturer%2C+Vijay+Chowk%2C+Purbi%2C+Harprasad%2C+Hazrat+Jandaha%2C+Bihar+844505',
    businessHours: 'Monday – Saturday: 9:00 AM to 7:30 PM IST',
    whatsappLink:
      legacyCms?.socialLinks?.whatsapp ||
      `https://wa.me/${(settings?.phone || OFFICIAL_COMPANY_PROFILE.phone).replace(/[^\d]/g, '')}`,
    socialLinks: {
      facebook: legacyCms?.socialLinks?.facebook || OFFICIAL_SOCIAL_LINKS.facebook,
      instagram: legacyCms?.socialLinks?.instagram || OFFICIAL_SOCIAL_LINKS.instagram,
      linkedin: legacyCms?.socialLinks?.linkedin || '',
      youtube: legacyCms?.socialLinks?.youtube || OFFICIAL_SOCIAL_LINKS.youtube,
      whatsapp: legacyCms?.socialLinks?.whatsapp || '',
    },
    contactFormFields: [
      { id: 'name', label: 'Your Full Name', placeholder: 'Enter your full name', required: true, enabled: true },
      { id: 'companyName', label: 'Business / Hotel Name', placeholder: 'Hotel, Restaurant or Company name', required: false, enabled: true },
      { id: 'email', label: 'Official Email Address', placeholder: 'name@company.com', required: true, enabled: true },
      { id: 'phone', label: 'Mobile / WhatsApp Number', placeholder: '+91 98XXX XXXXX', required: true, enabled: true },
      { id: 'city', label: 'City / Project Location', placeholder: 'City & State', required: false, enabled: true },
      { id: 'message', label: 'Inquiry Details & Equipment List', placeholder: 'Specify burner requirements, refrigeration capacity, exhaust ducting, or room dimensions...', required: true, enabled: true },
    ],
    sections: [],
  };

  return {
    home: makeRecord(homeContent),
    about: makeRecord(aboutContent),
    products: makeRecord(productsContent),
    'ice-cream-machine': makeRecord(iceCreamContent),
    'industrial-machinery': makeRecord(industrialContent),
    '3d-showroom': makeRecord(showroomContent),
    contact: makeRecord(contactContent),
  };
}
