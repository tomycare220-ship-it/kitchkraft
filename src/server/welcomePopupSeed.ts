import fs from 'fs';
import path from 'path';
import {
  WelcomePopupAnnouncement,
  WelcomePopupAnnouncementSnapshot,
  WelcomePopupImageAsset,
} from '../types/index.ts';
import {
  computeAspectRatioLabel,
  inferFileTypeFromUrl,
  parseImageBinaryDimensions,
} from '../utils/mediaLibrary.ts';

function buildMeasuredSeedImage(
  assetUrl: string,
  objectPosition = '50% 50%',
  fitMode: 'cover' | 'contain' = 'cover'
): WelcomePopupImageAsset {
  const relPath = assetUrl.replace(/^\/+/, '');
  const absPath = path.resolve(process.cwd(), relPath);
  let actualWidth: number | null = null;
  let actualHeight: number | null = null;
  let fileSizeBytes: number | null = null;
  let fileType = inferFileTypeFromUrl(assetUrl);

  try {
    if (fs.existsSync(absPath)) {
      const buf = fs.readFileSync(absPath);
      fileSizeBytes = buf.length;
      const ext = path.extname(absPath).toLowerCase();
      const parsed = parseImageBinaryDimensions(buf, ext);
      if (parsed) {
        actualWidth = parsed.width;
        actualHeight = parsed.height;
        fileType = parsed.format;
      }
    }
  } catch {
    // Keep graceful nulls if file cannot be read
  }

  return {
    url: assetUrl,
    actualWidth,
    actualHeight,
    aspectRatio: computeAspectRatioLabel(actualWidth, actualHeight),
    fileSizeBytes,
    fileType,
    objectPosition,
    fitMode,
  };
}

export function createAnnouncementSnapshot(
  item: Omit<WelcomePopupAnnouncement, 'versions'>,
  versionNumber: number,
  savedBy: string,
  note?: string
): WelcomePopupAnnouncementSnapshot {
  return {
    versionNumber,
    savedAt: item.updatedAt,
    savedBy,
    note,
    title: item.title,
    categoryTag: item.categoryTag,
    mainHeading: item.mainHeading,
    subheading: item.subheading,
    detailedMessage: item.detailedMessage,
    offerTitle: item.offerTitle,
    discountDetails: item.discountDetails,
    offerStartDate: item.offerStartDate,
    offerExpiryDate: item.offerExpiryDate,
    ctaText: item.ctaText,
    ctaActionType: item.ctaActionType,
    ctaDestination: item.ctaDestination,
    whatsappCtaEnabled: item.whatsappCtaEnabled,
    whatsappCtaText: item.whatsappCtaText,
    whatsappMessage: item.whatsappMessage,
    useSingleImage: item.useSingleImage,
    desktopImage: { ...item.desktopImage },
    mobileImage: item.mobileImage ? { ...item.mobileImage } : null,
    status: item.status,
  };
}

export function buildDefaultWelcomePopupAnnouncements(): WelcomePopupAnnouncement[] {
  const createdAt = '2026-03-01T10:00:00.000Z';

  const slide1Img = buildMeasuredSeedImage(
    '/src/assets/images/popup_commercial_kitchen_offer_1796551076242.jpg'
  );
  const slide2Img = buildMeasuredSeedImage(
    '/src/assets/images/popup_ice_cream_plant_launch_1796551075013.jpg'
  );
  const slide3Img = buildMeasuredSeedImage(
    '/images/food-truck/too-much-indian.jpg',
    '50% 50%',
    'contain'
  );

  const rawSlides: Array<Omit<WelcomePopupAnnouncement, 'versions'>> = [
    {
      id: 'wpop-kitchen-setup-2026',
      title: 'Turnkey Commercial Kitchen Setup Offer',
      categoryTag: 'Restaurant & Hotel Kitchen Setup Offers',
      mainHeading: 'Factory-Direct Turnkey Commercial Kitchen Setup',
      subheading: 'Heavy-Duty SS 304 Cooking Lines, Exhaust Hoods & Free 3D Kitchen Layout Consultation',
      detailedMessage:
        'Upgrade your restaurant, hotel, cloud kitchen, or industrial canteen with ISO-certified KitchKraft stainless steel kitchen equipment engineered at our Bihar manufacturing plant & delivered pan-India. Book a turnkey setup this quarter for complimentary 3D layout planning and priority factory dispatch.',
      offerTitle: 'Complimentary 3D Kitchen CAD & Priority Dispatch',
      discountDetails: 'Direct Factory Pricing · GST Invoice & 12-Month Commercial Warranty',
      offerStartDate: '2026-01-01',
      offerExpiryDate: '',
      ctaText: 'Explore Kitchen Equipment',
      ctaActionType: 'view',
      ctaDestination: 'catalog',
      whatsappCtaEnabled: true,
      whatsappCtaText: 'WhatsApp Engineering Desk',
      whatsappMessage:
        'Hello KitchKraft Industries, I saw your Turnkey Commercial Kitchen Setup offer on the website and would like a quotation.',
      useSingleImage: true,
      desktopImage: slide1Img,
      mobileImage: null,
      status: 'Published',
      sortOrder: 1,
      createdAt,
      createdBy: 'Super Admin',
      updatedAt: createdAt,
      updatedBy: 'Super Admin',
      publishedAt: createdAt,
    },
    {
      id: 'wpop-ice-cream-plant-2026',
      title: 'New Ice Cream Plant Machinery Series',
      categoryTag: 'New Machinery Launch',
      mainHeading: '2026 Commercial Ice Cream Plant & Batch Freezer Line',
      subheading: 'Pasteurizers, Ageing Vats, Continuous Freezers & Hardening Cabinets Ready for Dispatch',
      detailedMessage:
        'Launch or scale your dairy and ice cream manufacturing plant from 50 LPH to 1,000+ LPH. Complete food-grade AISI 304 turnkey machinery engineered for high overrun consistency, rapid freezing efficiency, and low power draw.',
      offerTitle: 'Complete Dairy & Ice Cream Plant Consultation',
      discountDetails: 'Custom Capacity Sizing · Installation & Operator Training Included',
      offerStartDate: '2026-01-01',
      offerExpiryDate: '',
      ctaText: 'View Ice Cream Machinery',
      ctaActionType: 'view',
      ctaDestination: 'ice-cream-machine',
      whatsappCtaEnabled: true,
      whatsappCtaText: 'Request Plant Quote',
      whatsappMessage:
        'Hello KitchKraft Industries, please share specifications and pricing for the 2026 Commercial Ice Cream Plant machinery.',
      useSingleImage: true,
      desktopImage: slide2Img,
      mobileImage: null,
      status: 'Published',
      sortOrder: 2,
      createdAt,
      createdBy: 'Super Admin',
      updatedAt: createdAt,
      updatedBy: 'Super Admin',
      publishedAt: createdAt,
    },
    {
      id: 'wpop-food-truck-dealer-2026',
      title: 'Custom Food Truck & Pan-India Dealer Program',
      categoryTag: 'Food Truck Launch',
      mainHeading: 'Custom Stainless Steel Food Trucks & Dealer Partnerships',
      subheading: 'Bespoke Mobile Kitchen Fabrication Built to Layout, Counter & Utility Requirements',
      detailedMessage:
        'Start your branded street-food venture or expand across India with KitchKraft custom-fabricated food trucks, mobile vending carts, and regional dealership opportunities. Connect directly with our manufacturing plant for drawings and custom fabrication estimates.',
      offerTitle: 'Custom Fabrication & Regional Dealership Enquiries Open',
      discountDetails: 'Pan-India Delivery · End-to-End Interior, Gas & Exhaust Integration',
      offerStartDate: '2026-01-01',
      offerExpiryDate: '',
      ctaText: 'Contact Manufacturing Desk',
      ctaActionType: 'contact',
      ctaDestination: 'contact',
      whatsappCtaEnabled: true,
      whatsappCtaText: 'Chat on WhatsApp',
      whatsappMessage:
        'Hello KitchKraft Industries, I would like details on Custom Food Truck Fabrication and dealership opportunities.',
      useSingleImage: true,
      desktopImage: slide3Img,
      mobileImage: null,
      status: 'Published',
      sortOrder: 3,
      createdAt,
      createdBy: 'Super Admin',
      updatedAt: createdAt,
      updatedBy: 'Super Admin',
      publishedAt: createdAt,
    },
  ];

  return rawSlides.map((slide) => ({
    ...slide,
    versions: [createAnnouncementSnapshot(slide, 1, 'Super Admin', 'Initial published announcement')],
  }));
}
