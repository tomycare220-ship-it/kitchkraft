import React, { useMemo, useState } from 'react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import {
  Wrench,
  CheckCircle2,
  FileCheck,
  Send,
  Phone,
  Mail,
  MapPin,
  Search,
  SlidersHorizontal,
  ArrowDown,
} from 'lucide-react';
import { Product, UserSession, WebsiteSettings } from '../types';
import { Logo } from '../components/brand/Logo';
import { CustomFabricationCard } from '../components/customfab/CustomFabricationCard';
import { CustomFabricationEnquiryModal } from '../components/customfab/CustomFabricationEnquiryModal';
import { api } from '../utils/api';
import { validateInquirySubmission } from '../utils/inquiryValidation';
import { getVisibleCustomFabricationProducts } from '../utils/customFabrication';
import { getCompanyOffices, toMailtoHref, toTelHref } from '../utils/companyProfile';

interface CustomProjectsViewProps {
  products: Product[];
  settings: WebsiteSettings;
  currentUser?: UserSession | null;
  wishlistIds: string[];
  compareIds: string[];
  onNavigateHome: () => void;
  onViewProductDetails: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  onToggleCompare: (product: Product) => void;
}

export const CustomProjectsView: React.FC<CustomProjectsViewProps> = ({
  products,
  settings,
  currentUser,
  wishlistIds,
  compareIds,
  onViewProductDetails,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('all');
  const [enquiryProduct, setEnquiryProduct] = useState<Product | null>(null);

  // Blueprint / Turnkey Fabrication Form State (preserved existing functionality)
  const [formData, setFormData] = useState({
    name: currentUser?.name || '',
    companyName: currentUser?.companyName || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    city: '',
    projectType: 'Custom Food Processing Machine',
    equipmentInterest: 'Custom Fabrication Blueprint & Machinery',
    requirements: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [emailStatus, setEmailStatus] = useState<'sent' | 'failed' | 'disabled' | null>(null);
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const customFabMachines = useMemo(
    () => getVisibleCustomFabricationProducts(products),
    [products]
  );

  const filteredMachines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customFabMachines.filter((machine) => {
      const matchesAvailability =
        availabilityFilter === 'all' ||
        (machine.availability || 'Made to Order') === availabilityFilter;
      if (!matchesAvailability) return false;
      if (!q) return true;
      return (
        machine.name.toLowerCase().includes(q) ||
        machine.sku.toLowerCase().includes(q) ||
        (machine.subcategory || '').toLowerCase().includes(q) ||
        (machine.shortDescription || '').toLowerCase().includes(q) ||
        machine.description.toLowerCase().includes(q)
      );
    });
  }, [customFabMachines, searchQuery, availabilityFilter]);

  const handleBlueprintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError('');

    const validation = validateInquirySubmission({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      city: formData.city,
      companyName: formData.companyName,
      equipmentInterest: formData.projectType,
      requirements: formData.requirements,
      message: formData.requirements,
    });
    if (!validation.valid) {
      setSubmitError(validation.errors[0] || 'Please check the highlighted fields and try again.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.submitProductInquiry({
        name: formData.name.trim(),
        companyName: formData.companyName.trim() || undefined,
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        city: formData.city.trim() || undefined,
        equipmentInterest: formData.projectType,
        productName: formData.projectType,
        source: 'Custom Fabrication Enquiry',
        requirements: formData.requirements.trim(),
        website: websiteHoneypot,
      });
      setEmailStatus(res.emailNotification?.status || 'failed');
      setSubmitted(true);
      // Reset the form after a successful submission.
      setFormData({
        name: currentUser?.name || '',
        companyName: currentUser?.companyName || '',
        email: currentUser?.email || '',
        phone: currentUser?.phone || '',
        city: '',
        projectType: 'Custom Food Processing Machine',
        equipmentInterest: 'Custom Fabrication Blueprint & Machinery',
        requirements: '',
      });
      setWebsiteHoneypot('');
    } catch (err: any) {
      // Preserve the customer's entries; never claim success on a failed request.
      if (err?.duplicate) {
        setSubmitError(err.message || 'This enquiry was already submitted moments ago.');
      } else if (err?.status === 429) {
        setSubmitError('Too many enquiries from this connection. Please wait a moment and try again.');
      } else {
        setSubmitError(err?.message || 'Unable to submit your enquiry. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12">
      {/* Hero Banner */}
      <section className="bg-slate-900 text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-[11px] font-bold uppercase tracking-wider">
              <Wrench className="w-3.5 h-3.5" />
              <span>Custom Fabrication Machinery Range</span>
            </div>
            <CinematicHeading
              pageKey="custom-fabrication"
              as="h1"
              tone="dark"
              data-testid="custom-fab-hero-heading"
              className="text-2xl sm:text-4xl font-black tracking-tight text-white"
              text="Custom Fabrication Machines & Turnkey Engineering"
            />
            <CinematicSubtitle
              pageKey="custom-fabrication"
              tone="dark"
              data-testid="custom-fab-hero-subtitle"
              className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl"
              text="Explore KitchKraft Industries Pvt. Ltd.'s dedicated range of custom-fabricated commercial food processing, snack roasting, milling, dairy plant, and vending machinery. Built to your capacity, layout, and material requirements."
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
              <div className="text-xl font-black text-white">{customFabMachines.length}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-300 font-semibold">
                Machines Available
              </div>
            </div>
            <a
              href="#custom-blueprint-form"
              className="kk-3d-btn px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5"
            >
              <span>Request Custom Blueprint</span>
              <ArrowDown className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-2xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search Custom Fabrication machines"
              placeholder="Search Kart, Pulverizer, Flour Mill, Dairy Plant Setup, Noodles Making Machine..."
              className="w-full pl-10 pr-4 py-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-600 bg-slate-50 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <label htmlFor="cf-availability-filter" className="font-semibold">
                Availability:
              </label>
              <select
                id="cf-availability-filter"
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Statuses</option>
                <option value="Made to Order">Made to Order</option>
                <option value="In Stock">In Stock</option>
                <option value="Available in 7-10 Days">Available in 7-10 Days</option>
              </select>
            </div>

            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-2 rounded-xl">
              Showing {filteredMachines.length} of {customFabMachines.length}
            </span>
          </div>
        </div>

        {/* Machinery Product Grid */}
        {filteredMachines.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <Wrench className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-slate-900">
              No Custom Fabrication machines match your filter
            </h2>
            <p className="text-xs text-slate-500">
              Clear your search term or availability filter to view the complete Custom Fabrication range.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setAvailabilityFilter('all');
              }}
              className="px-4 py-2 bg-[#1e3a8a] text-white text-xs font-bold rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div
            data-testid="custom-fabrication-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {filteredMachines.map((machine) => (
              <CustomFabricationCard
                key={machine.id}
                product={machine}
                isWishlisted={wishlistIds.includes(machine.id)}
                isCompared={compareIds.includes(machine.id)}
                onViewDetails={onViewProductDetails}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
                onSendEnquiry={(prod) => setEnquiryProduct(prod)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Preserved Custom Blueprint / Fabrication Project Inquiry Section */}
      <section id="custom-blueprint-form" className="pt-4 border-t border-slate-200 space-y-6">
        <div className="space-y-1.5">
          <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
            Turnkey Fabrication Desk
          </span>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">
            Need a Bespoke Plant Layout or Custom Machine Specification?
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            Share your floor dimensions, output targets, or custom fabrication drawings. Our factory engineering team will prepare a tailored technical proposal and quotation.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Blueprint Form */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
            {submitted ? (
              <div className="p-8 text-center space-y-3" data-testid="custom-fab-success">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Enquiry sent successfully</h3>
                <p className="text-sm font-semibold text-emerald-800 max-w-sm mx-auto">
                  Thank you for contacting Kitchkraft. Our team will get back to you shortly.
                </p>
                <p className="text-xs text-slate-600 max-w-sm mx-auto">
                  {emailStatus === 'sent'
                    ? 'Your enquiry has been emailed to our fabrication engineering team.'
                    : 'Your enquiry is saved and visible to our team. The automatic email could not be delivered right now — our team will still contact you shortly.'}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg cursor-pointer"
                >
                  Submit Another Specification
                </button>
              </div>
            ) : (
              <form onSubmit={handleBlueprintSubmit} className="space-y-4 text-xs">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-3 flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-blue-700" />
                  <span>Submit Blueprint / Custom Machine Requirements</span>
                </h3>
                {submitError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2"
                  >
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Honeypot field — hidden from real users and skipped by tab order. */}
                <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none">
                  <label htmlFor="bp-website-hp">Website</label>
                  <input
                    id="bp-website-hp"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteHoneypot}
                    onChange={(e) => setWebsiteHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bp-name" className="block font-semibold text-slate-700 mb-1">
                      Contact Person *
                    </label>
                    <input
                      id="bp-name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      placeholder="e.g. Ramesh Patel"
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-company" className="block font-semibold text-slate-700 mb-1">
                      Company / Establishment Name
                    </label>
                    <input
                      id="bp-company"
                      type="text"
                      value={formData.companyName}
                      onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      placeholder="e.g. Agro Food Processing Unit"
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-email" className="block font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      id="bp-email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      placeholder="name@company.com"
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-phone" className="block font-semibold text-slate-700 mb-1">
                      Mobile / WhatsApp Number *
                    </label>
                    <input
                      id="bp-phone"
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      placeholder="+91 94318 XXXXX"
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-city" className="block font-semibold text-slate-700 mb-1">
                      City &amp; State *
                    </label>
                    <input
                      id="bp-city"
                      type="text"
                      required
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      placeholder="Patna, Bihar / New Delhi"
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-type" className="block font-semibold text-slate-700 mb-1">
                      Fabrication Category
                    </label>
                    <select
                      id="bp-type"
                      value={formData.projectType}
                      onChange={(e) => setFormData({ ...formData, projectType: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 font-medium"
                    >
                      <option value="Custom Food Processing Machine">Custom Food Processing Machine</option>
                      <option value="Dairy Plant Setup">Dairy Plant Setup</option>
                      <option value="Milling & Pulverizing Unit">Milling &amp; Pulverizing Unit</option>
                      <option value="Snack & Namkeen Line">Snack &amp; Namkeen Production Line</option>
                      <option value="Mobile Food Kart / Truck">Mobile Food Kart / Food Truck</option>
                      <option value="Commercial Hotel Kitchen">Commercial Hotel &amp; Resort Kitchen</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="bp-req" className="block font-semibold text-slate-700 mb-1">
                    Machine &amp; Fabrication Requirements *
                  </label>
                  <textarea
                    id="bp-req"
                    required
                    rows={4}
                    value={formData.requirements}
                    onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    placeholder="Describe required capacity, dimensions, fuel/power availability, or site details..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="kk-3d-btn w-full py-3 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-800 flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? 'Transmitting Request...' : 'Submit Custom Fabrication Inquiry'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Right Column: Capabilities & Direct Contact */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-4">
              <h3 className="font-bold text-base text-white">Why Fabricate with KitchKraft?</h3>
              <ul className="space-y-3 text-xs text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>In-House Precision Fabrication:</strong> Dedicated sheet metal bending, TIG welding, and assembly built for continuous commercial loads.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Capacity &amp; Layout Customization:</strong> From compact retail units to turnkey processing plants tailored to your space.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Direct Manufacturing Unit:</strong> {settings.manufacturingUnitAddress.replace(/\n+/g, ', ')} with pan-India dispatch support.</span>
                </li>
              </ul>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-blue-900">Direct Engineering Hotline</h4>
                <Logo size="sm" />
              </div>
              <p className="text-blue-800">
                Speak directly with our factory engineering desk for sizing and quotations:
              </p>
              <div className="space-y-1.5 pt-1">
                <div className="flex flex-wrap items-center gap-2 font-mono font-bold text-blue-950 text-sm">
                  <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <a href={toTelHref(settings.phone)} className="hover:text-blue-700 hover:underline">
                    {settings.phone}
                  </a>
                  {settings.altPhone && (
                    <>
                      <span className="text-blue-400">/</span>
                      <a href={toTelHref(settings.altPhone)} className="hover:text-blue-700 hover:underline">
                        {settings.altPhone}
                      </a>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 text-blue-900 font-semibold">
                  <Mail className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <a href={toMailtoHref(settings.email)} className="hover:underline break-all">
                    {settings.email}
                  </a>
                </div>
              </div>
              <div className="pt-2 border-t border-blue-200/80 space-y-2 text-[11px] text-blue-900">
                {getCompanyOffices(settings).map((office) => (
                  <div key={office.key} className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block">{office.heading}:</strong>
                      <span className="text-blue-800 whitespace-pre-line">{office.address}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Send Enquiry Modal */}
      <CustomFabricationEnquiryModal
        product={enquiryProduct}
        settings={settings}
        isOpen={Boolean(enquiryProduct)}
        onClose={() => setEnquiryProduct(null)}
        defaultContact={
          currentUser
            ? {
                name: currentUser.name,
                email: currentUser.email,
                phone: currentUser.phone,
                companyName: currentUser.companyName,
              }
            : undefined
        }
      />
    </div>
  );
};
