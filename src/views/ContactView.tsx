import React, { useEffect, useState } from 'react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import { CinematicLogo3D } from '../components/common/CinematicLogo3D';
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  Send,
  CheckCircle2,
  Building2,
  Factory,
  Landmark,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import { WebsitePageContent, WebsiteSettings } from '../types';
import { CmsPageSectionsRenderer } from '../components/common/CmsPageSectionsRenderer';
import { getCompanyOffices, toMailtoHref, toTelHref } from '../utils/companyProfile';
import { CinematicHeroVideoLayer } from '../components/common/CinematicHeroVideoLayer';
import { api } from '../utils/api';
import { validateInquirySubmission } from '../utils/inquiryValidation';

interface ContactViewProps {
  settings: WebsiteSettings;
  pageContent?: WebsitePageContent | null;
  onNavigate?: (view: string, params?: any) => void;
  initialCity?: string;
}

// Official Google Business Profile listing for KitchKraft Industries (Vijay Chowk, Harprasad, Hazrat Jandaha, Bihar 844505).
const COMPANY_MAP_FULL_NAME =
  'KitchKraft Industries- Commercial Kitchen Equipment Manufacturer';
const COMPANY_MAP_ADDRESS =
  'Vijay Chowk, Purbi, Harprasad, Hazrat Jandaha, Bihar 844505';
const COMPANY_MAP_LOCATION = `${COMPANY_MAP_FULL_NAME}, ${COMPANY_MAP_ADDRESS}`;
const COMPANY_MAP_PLACE_ID = 'ChIJg8iFzgR57jkRLpJfBL-tl8w';
const COMPANY_MAP_EMBED_URL = `https://maps.google.com/maps?q=${encodeURIComponent(
  COMPANY_MAP_LOCATION
)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
const COMPANY_MAP_DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
  COMPANY_MAP_LOCATION
)}&destination_place_id=${COMPANY_MAP_PLACE_ID}`;
const COMPANY_MAP_LARGER_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  COMPANY_MAP_LOCATION
)}&query_place_id=${COMPANY_MAP_PLACE_ID}`;
const CORPORATE_OFFICE_MAP_LOCATION = 'Sadhna Sadan, North Sri Krishna Puri, Patna, Bihar 800013';
const CORPORATE_OFFICE_MAP_COORDS = { lat: 25.6207402, lng: 85.1085251 };
const NEW_DELHI_BRANCH_MAP_LOCATION =
  'IKE, 215, Smarak Park, Mundka, New Delhi, Delhi 110041';
const NEW_DELHI_BRANCH_MAP_COORDS = { lat: 28.6819354, lng: 77.0273594 };

export const ContactView: React.FC<ContactViewProps> = ({ settings, pageContent, onNavigate, initialCity }) => {
  const [formData, setFormData] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    city: '',
    equipmentInterest: 'Commercial Kitchen Ranges & Refrigeration',
    quantity: '',
    message: '',
  });
  // Honeypot field: hidden from real users; bots that fill it are rejected server-side.
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailDeliveryStatus, setEmailDeliveryStatus] = useState<'sent' | 'failed' | 'disabled' | null>(null);
  const [enquiryRefId, setEnquiryRefId] = useState<string>('');
  const [emailDeliveryNote, setEmailDeliveryNote] = useState<string>('');
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // In-flight guard: prevents double-submit from rapid clicks / Enter key
  const submitInFlightRef = React.useRef(false);

  useEffect(() => {
    if (initialCity) {
      setFormData((current) => ({ ...current, city: initialCity }));
    }
  }, [initialCity]);

  const offices = getCompanyOffices(settings);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || isSubmitting) return;

    setSubmitError('');
    setFieldErrors({});

    // Client-side validation (mirrors the server rules) so obvious mistakes are caught
    // before a network round-trip and the customer sees exactly which field to fix.
    const validation = validateInquirySubmission({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      city: formData.city,
      companyName: formData.companyName,
      equipmentInterest: formData.equipmentInterest,
      requirements: formData.message,
      message: formData.message,
    });
    if (!validation.valid) {
      const nextFieldErrors: Record<string, string> = {};
      const list = validation.errors;
      for (const err of list) {
        if (/name/i.test(err)) nextFieldErrors.name = err;
        else if (/email/i.test(err)) nextFieldErrors.email = err;
        else if (/mobile|phone/i.test(err)) nextFieldErrors.phone = err;
        else if (/message|long/i.test(err)) nextFieldErrors.message = err;
      }
      setFieldErrors(nextFieldErrors);
      setSubmitError(list[0] || 'Please check the highlighted fields and try again.');
      return;
    }

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await api.submitProductInquiry({
        name: formData.name.trim(),
        companyName: formData.companyName.trim() || undefined,
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        city: formData.city.trim() || undefined,
        equipmentInterest: formData.equipmentInterest,
        quantity: formData.quantity.trim() || undefined,
        source: 'Website Inquiry',
        requirements: formData.message.trim(),
        website: websiteHoneypot,
      });
      setEmailDeliveryStatus(result.emailNotification?.status || 'failed');
      setEnquiryRefId(result.leadId || '');
      setEmailDeliveryNote(result.customerMessage || 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.');
      // Reset the form after a successful submission so duplicate re-sends are avoided.
      setFormData({
        name: '',
        companyName: '',
        email: '',
        phone: '',
        city: '',
        equipmentInterest: 'Commercial Kitchen Ranges & Refrigeration',
        quantity: '',
        message: '',
      });
      setWebsiteHoneypot('');
      setSubmitted(true);
    } catch (err: any) {
      // Preserve the customer's input on failure — the form is NOT reset here.
      if (err?.duplicate) {
        setSubmitError(err.message || 'This enquiry was already submitted moments ago.');
      } else if (err?.status === 429) {
        setSubmitError('Too many enquiries from this connection. Please wait a moment and try again.');
      } else {
        setSubmitError(
          err instanceof Error ? err.message : 'Your enquiry could not be submitted. Please try again.'
        );
      }
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const [hasCinematicBg, setHasCinematicBg] = useState(false);


  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      {/* Header with Official Brand Logo */}
      <div
        className={`relative overflow-hidden text-center max-w-4xl mx-auto space-y-3 ${
          hasCinematicBg ? 'rounded-2xl bg-[#0B162C] px-6 py-12 text-white shadow-lg' : ''
        }`}
      >
        <CinematicHeroVideoLayer pageKey="contact" onActiveChange={setHasCinematicBg} />
        <div className="relative z-10 space-y-3 max-w-2xl mx-auto">
          <div className="flex flex-col items-center gap-3">
            <CinematicLogo3D
              pageKey="contact"
              sectionKey="contact.logo"
              size="lg"
              variant={hasCinematicBg ? 'white' : 'full'}
              data-testid="contact-animated-logo"
            />
            <CinematicHeading
              pageKey="contact"
              sectionKey="contact.company_name"
              as="div"
              tone={hasCinematicBg ? 'dark' : 'light'}
              data-testid="contact-company-name"
              className={`text-lg sm:text-2xl font-black tracking-[0.08em] uppercase ${
                hasCinematicBg ? 'text-emerald-300' : 'text-[#0B2D5C]'
              }`}
              text={(settings.companyName || 'KITCHKRAFT INDUSTRIES PVT. LTD.').toUpperCase()}
            />
          </div>
          <span
            className={`inline-block text-xs font-bold uppercase tracking-widest ${
              hasCinematicBg ? 'text-emerald-300' : 'text-blue-700'
            }`}
          >
            {pageContent?.badge?.trim() || 'Official Offices, Manufacturing Unit & Support'}
          </span>
          <CinematicHeading
            pageKey="contact"
            sectionKey="contact.hero"
            as="h1"
            tone={hasCinematicBg ? 'dark' : 'light'}
            staggerIndex={1}
            data-testid="contact-hero-heading"
            className={`text-3xl sm:text-4xl font-black tracking-tight ${
              hasCinematicBg ? 'text-white' : 'text-slate-900'
            }`}
            text={pageContent?.headline?.trim() || 'Contact Us — Direct Factory & Office Support'}
          />
          <CinematicSubtitle
            pageKey="contact"
            sectionKey="contact.hero"
            tone={hasCinematicBg ? 'dark' : 'light'}
            data-testid="contact-hero-subtitle"
            className={`text-xs sm:text-sm ${hasCinematicBg ? 'text-slate-200' : 'text-slate-500'}`}
            text={
              pageContent?.subheadline?.trim() ||
              'Our senior commercial kitchen consultants, industrial machinery engineers, and sales executives are ready to assist with turnkey blueprints, quotations, and nationwide dispatch.'
            }
          />
        </div>
      </div>

      {/* 3 Separate Official Locations Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {offices.map((office, idx) => {
          const Icon =
            office.key === 'manufacturing'
              ? Factory
              : office.key === 'corporate'
              ? Building2
              : Landmark;
          const badge =
            office.key === 'manufacturing'
              ? 'Factory & Works'
              : office.key === 'corporate'
              ? 'Headquarters'
              : 'North India Office';
          return (
            <div
              key={office.key}
              className="kk-3d-card bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1e3a8a] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                    {badge}
                  </span>
                </div>
                <CinematicHeading
                  pageKey="contact"
                  sectionKey="contact.offices"
                  as="h2"
                  tone="light"
                  staggerIndex={idx}
                  data-testid={`contact-office-heading-${office.key}`}
                  className="text-sm font-black text-slate-900"
                  text={office.heading}
                />
                <div className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p className="whitespace-pre-line">{office.address}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Company Location — Vijay Chowk, Harprasad, Hazrat Jandaha, Bihar 844505 */}
      <section
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
        aria-labelledby="contact-company-location-heading"
        data-testid="contact-company-map-section"
      >
        <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1e3a8a] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                Company Location
              </span>
              <h2
                id="contact-company-location-heading"
                className="text-lg font-black text-slate-900"
              >
                KitchKraft Industries Pvt. Ltd. — Our Offices
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Maps for our Factory &amp; Works, Corporate Office in Patna, and New Delhi Branch.
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <a
              href={COMPANY_MAP_DIRECTIONS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold transition-colors"
              aria-label="Get directions to KitchKraft Industries at Vijay Chowk, Harprasad, Hazrat Jandaha, Bihar 844505 on Google Maps"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Get Directions</span>
            </a>
            <a
              href={COMPANY_MAP_LARGER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold transition-colors"
              aria-label="View a larger Google Map of KitchKraft Industries, Vijay Chowk, Harprasad, Hazrat Jandaha, Bihar 844505"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Larger Map</span>
            </a>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4">
          {[
            {
              key: 'factory',
              name: 'Factory & Works',
              address: COMPANY_MAP_ADDRESS,
              location: COMPANY_MAP_LOCATION,
              coordinates: '25.7113034,85.6105586',
              placeId: COMPANY_MAP_PLACE_ID,
            },
            {
              key: 'corporate',
              name: 'Corporate Office',
              address: CORPORATE_OFFICE_MAP_LOCATION,
              location: `KitchKraft Industries Corporate Office, ${CORPORATE_OFFICE_MAP_LOCATION}`,
              coordinates: `${CORPORATE_OFFICE_MAP_COORDS.lat},${CORPORATE_OFFICE_MAP_COORDS.lng}`,
            },
            {
              key: 'branch',
              name: 'New Delhi Branch',
              address: NEW_DELHI_BRANCH_MAP_LOCATION,
              location: `KitchKraft Industries New Delhi Branch, ${NEW_DELHI_BRANCH_MAP_LOCATION}`,
              coordinates: `${NEW_DELHI_BRANCH_MAP_COORDS.lat},${NEW_DELHI_BRANCH_MAP_COORDS.lng}`,
            },
          ].map((office) => (
            <article
              key={office.key}
              className="overflow-hidden rounded-xl border-slate-200 bg-white"
              data-testid={`contact-office-map-${office.key}`}
            >
              <div className="h-[240px] sm:h-[280px] bg-slate-100">
                <iframe
                  title={`Google Map — KitchKraft Industries ${office.name}, ${office.address}`}
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(
                    office.coordinates
                  )}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                  className="w-full h-full border-0 block"
                  data-testid={`contact-office-map-iframe-${office.key}`}
                />
              </div>
              <div className="p-3 space-y-2">
                <h3 className="text-sm font-bold text-slate-900">{office.name}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{office.address}</p>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    office.location
                  )}${office.placeId ? `&destination_place_id=${office.placeId}` : ''}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e3a8a] hover:underline"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Get Directions</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Direct Contact Details & GST Info */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
            <CinematicHeading
              pageKey="contact"
              sectionKey="contact.enquiries"
              as="h3"
              tone="light"
              data-testid="contact-official-details-heading"
              className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3"
              text="Official Contact Details"
            />

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <span className="text-slate-500 block font-medium">Contact Numbers (Click to Call)</span>
                <div className="flex flex-col gap-1">
                  <a
                    href={toTelHref(settings.phone)}
                    className="font-mono font-bold text-slate-900 hover:text-blue-700 text-sm transition-colors"
                  >
                    {settings.phone}
                  </a>
                  {settings.altPhone && (
                    <a
                      href={toTelHref(settings.altPhone)}
                      className="font-mono font-bold text-slate-800 hover:text-blue-700 text-sm transition-colors"
                    >
                      {settings.altPhone}
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-slate-500 block font-medium">Official Email ID</span>
                <a
                  href={toMailtoHref(settings.email)}
                  className="font-bold text-[#1e3a8a] hover:underline text-sm break-all block"
                >
                  {settings.email}
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <span className="text-slate-500 block font-medium">Operating Hours</span>
                <span className="font-semibold text-slate-800">
                  {pageContent?.businessHours?.trim() ||
                    'Monday – Saturday: 9:00 AM to 7:30 PM IST'}
                </span>
              </div>
            </div>

            {pageContent?.whatsappLink &&
              /^https?:\/\//i.test(pageContent.whatsappLink) && (
                <div className="pt-3 border-t border-slate-100">
                  <a
                    href={pageContent.whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Chat on Official WhatsApp</span>
                  </a>
                </div>
              )}
          </div>

          <div className="bg-slate-900 text-white p-5 rounded-2xl text-xs space-y-2">
            <span className="font-bold text-emerald-400 uppercase tracking-wider block">GST Tax Registered</span>
            <p className="font-mono text-slate-200">GSTIN: {settings.gstin}</p>
            <p className="font-mono text-slate-300 text-[11px]">PAN: {settings.panNumber}</p>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Direct factory billing with eligible Input Tax Credit (ITC) for B2B hospitality, dairy, and industrial food processing businesses across all Indian states.
            </p>
          </div>
        </div>

        {/* Direct Equipment Inquiry Form */}
        <div className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs">
          {submitted ? (
            <div className="p-8 text-center space-y-3" data-testid="contact-enquiry-success">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="font-bold text-slate-900 text-base" data-testid="contact-enquiry-success-heading">
                {emailDeliveryStatus === 'sent'
                  ? 'Enquiry sent successfully'
                  : emailDeliveryStatus === 'disabled'
                  ? 'Enquiry received'
                  : 'Enquiry received — email delivery pending'}
              </h3>
              <p
                className="text-sm font-semibold text-emerald-800"
                data-testid="contact-enquiry-success-message"
              >
                {emailDeliveryNote || 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.'}
              </p>
              {enquiryRefId && (
                <p className="text-xs text-slate-500">
                  Reference: <span className="font-mono font-bold text-slate-800">{enquiryRefId}</span>
                </p>
              )}
              {emailDeliveryStatus === 'sent' ? (
                <p className="text-xs text-slate-500">
                  Your enquiry has been emailed to the KitchKraft sales team. You may also call us directly at{' '}
                  <a href={toTelHref(settings.phone)} className="font-bold text-blue-700 hover:underline">
                    {settings.phone}
                  </a>
                  .
                </p>
              ) : emailDeliveryStatus === 'disabled' ? (
                <p className="text-xs text-slate-500">
                  Your enquiry is saved and visible to our sales team. Automatic email notification is currently turned off,
                  but the team will still see and contact you shortly.
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Your enquiry is saved and visible to our sales team, but the automatic email could not be delivered
                  right now. Our team can still see your enquiry in the dashboard and will contact you shortly. You can
                  also reach us directly at{' '}
                  <a href={toTelHref(settings.phone)} className="font-bold text-blue-700 hover:underline">
                    {settings.phone}
                  </a>
                  .
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <CinematicHeading
                pageKey="contact"
                sectionKey="contact.enquiries"
                as="h3"
                tone="light"
                staggerIndex={1}
                data-testid="contact-inquiry-heading"
                className="text-sm font-bold text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-3"
                text="Send Direct Equipment Inquiry"
              />
              {submitError && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                  {submitError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={formData.name}
                    onChange={(e) => {
                      setFormData({ ...formData, name: e.target.value });
                      if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.name)}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                      fieldErrors.name ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.name && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.name}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Business / Hotel Name</label>
                  <input
                    type="text"
                    value={formData.companyName}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Email Address *</label>
                  <input
                    type="email"
                    required
                    maxLength={254}
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({ ...formData, email: e.target.value });
                      if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                      fieldErrors.email ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.email && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.email}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile / WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={formData.phone}
                    onChange={(e) => {
                      setFormData({ ...formData, phone: e.target.value });
                      if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                      fieldErrors.phone ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.phone && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.phone}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">City / Delivery Location *</label>
                  <input
                    type="text"
                    required
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="Enter your city"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity Required</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={40}
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    placeholder="e.g. 1, 2 units, 5 pcs"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Honeypot field — hidden from real users and skipped by tab order. */}
              <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none">
                <label htmlFor="contact-website-hp">Website</label>
                <input
                  id="contact-website-hp"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHoneypot}
                  onChange={(e) => setWebsiteHoneypot(e.target.value)}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Inquiry Details &amp; Equipment List *</label>
                <textarea
                  required
                  rows={4}
                  maxLength={4000}
                  value={formData.message}
                  onChange={(e) => {
                    setFormData({ ...formData, message: e.target.value });
                    if (fieldErrors.message) setFieldErrors((prev) => ({ ...prev, message: '' }));
                  }}
                  aria-invalid={Boolean(fieldErrors.message)}
                  placeholder="Specify burner requirements, refrigeration capacity, exhaust ducting, or room dimensions..."
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                    fieldErrors.message ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.message && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="contact-enquiry-submit-btn"
                className="kk-3d-btn w-full py-3 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Sending enquiry...' : 'Send Message to Factory'}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Published Contact Page Custom Sections */}
      <CmsPageSectionsRenderer sections={pageContent?.sections} onNavigate={onNavigate} />
    </div>
  );
};
