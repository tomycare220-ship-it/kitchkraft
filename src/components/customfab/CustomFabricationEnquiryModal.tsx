import React, { useState, useEffect, useRef } from 'react';
import { X, Send, CheckCircle2, Phone, Mail, AlertCircle } from 'lucide-react';
import { Product, WebsiteSettings } from '../../types';
import { Logo } from '../brand/Logo';
import { api } from '../../utils/api';
import { formatMachinePrice } from '../../utils/customFabrication';
import { toMailtoHref, toTelHref } from '../../utils/companyProfile';
import { validateInquirySubmission } from '../../utils/inquiryValidation';

interface CustomFabricationEnquiryModalProps {
  product: Product | null;
  settings: WebsiteSettings;
  isOpen: boolean;
  onClose: () => void;
  defaultContact?: {
    name?: string;
    email?: string;
    phone?: string;
    companyName?: string;
  };
}

export const CustomFabricationEnquiryModal: React.FC<CustomFabricationEnquiryModalProps> = ({
  product,
  settings,
  isOpen,
  onClose,
  defaultContact,
}) => {
  const [name, setName] = useState(defaultContact?.name || '');
  const [companyName, setCompanyName] = useState(defaultContact?.companyName || '');
  const [email, setEmail] = useState(defaultContact?.email || '');
  const [phone, setPhone] = useState(defaultContact?.phone || '');
  const [city, setCity] = useState('');
  const [capacityNeeded, setCapacityNeeded] = useState('');
  const [quantity, setQuantity] = useState('');
  const [requirements, setRequirements] = useState('');
  // Honeypot: visually hidden field real users never fill; bots often do.
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');
  const [emailDeliveryStatus, setEmailDeliveryStatus] = useState<'sent' | 'failed' | 'disabled' | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState('');
  // In-flight guard: prevents double-submit from rapid clicks / Enter key
  const submitInFlightRef = useRef(false);

  const resetFormFields = () => {
    setName(defaultContact?.name || '');
    setCompanyName(defaultContact?.companyName || '');
    setEmail(defaultContact?.email || '');
    setPhone(defaultContact?.phone || '');
    setCity('');
    setCapacityNeeded('');
    setQuantity('');
    setRequirements('');
    setWebsiteHoneypot('');
    setErrorMsg('');
    setFieldErrors({});
  };

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setFieldErrors({});
      setSubmittedRef('');
      setEmailDeliveryStatus(null);
      setSuccessMessage('');
      setWebsiteHoneypot('');
      if (defaultContact) {
        setName((prev) => prev || defaultContact.name || '');
        setCompanyName((prev) => prev || defaultContact.companyName || '');
        setEmail((prev) => prev || defaultContact.email || '');
        setPhone((prev) => prev || defaultContact.phone || '');
      }
    }
  }, [isOpen, product?.id, defaultContact]);

  if (!isOpen || !product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || isSubmitting) return;
    setErrorMsg('');
    setFieldErrors({});

    const validation = validateInquirySubmission({
      name,
      email,
      phone,
      city,
      companyName,
      productName: product.name,
      productId: product.id,
      message: requirements || `Interested in ${product.name}`,
      requirements: requirements || `Interested in ${product.name}`,
    });
    if (!validation.valid) {
      const nextFieldErrors: Record<string, string> = {};
      for (const err of validation.errors) {
        if (/name/i.test(err)) nextFieldErrors.name = err;
        else if (/email/i.test(err)) nextFieldErrors.email = err;
        else if (/mobile|phone/i.test(err)) nextFieldErrors.phone = err;
      }
      setFieldErrors(nextFieldErrors);
      setErrorMsg(validation.errors[0] || 'Please check the highlighted fields and try again.');
      return;
    }

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const combinedRequirements = [
        `Machine: ${product.name} (${product.sku})`,
        capacityNeeded.trim() ? `Preferred Capacity / Model: ${capacityNeeded.trim()}` : '',
        requirements.trim() ? `Notes: ${requirements.trim()}` : 'Requested technical specifications and factory quotation.',
      ]
        .filter(Boolean)
        .join(' | ');

      const res = await api.submitProductInquiry({
        name: name.trim(),
        companyName: companyName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim(),
        equipmentInterest: product.name,
        productId: product.id,
        productName: product.name,
        quantity: quantity.trim() || undefined,
        source: product.categoryId === 'industrial-machinery' ? 'Industrial Machinery Enquiry' : 'Product Enquiry',
        requirements: combinedRequirements,
        website: websiteHoneypot,
      });

      setEmailDeliveryStatus(res.emailNotification?.status || 'failed');
      setSubmittedRef(res.leadId || 'ENQ-CONFIRMED');
      setSuccessMessage(
        res.customerMessage || 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.'
      );
      // Reset the form so a follow-up enquiry starts clean (customer details are kept
      // only via defaultContact on reopen).
      resetFormFields();
    } catch (err: any) {
      // On failure preserve everything the customer typed so they can simply retry.
      setErrorMsg(
        err?.duplicate
          ? err.message || 'This enquiry was already submitted moments ago.'
          : err?.status === 429
          ? 'Too many enquiries from this connection. Please wait a moment and try again.'
          : err.message || 'Could not submit your enquiry. Please try again.'
      );
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cf-enquiry-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <div>
              <h2 id="cf-enquiry-modal-title" className="text-sm font-black text-slate-900">
                Send Product Enquiry
              </h2>
              <p className="text-[11px] text-slate-500">KitchKraft Engineering &amp; Sales Desk</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close enquiry dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Selected Machine Banner */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-50/70 border border-blue-100">
            {product.images[0] && (
              <img
                src={product.images[0]}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="text-xs font-black text-slate-900 truncate">{product.name}</div>
              <div className="text-[11px] text-slate-600 font-mono">
                SKU: {product.sku} • {formatMachinePrice(product)}
              </div>
            </div>
          </div>

          {submittedRef ? (
            <div className="py-6 text-center space-y-3" data-testid="product-enquiry-success">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-base font-black text-slate-900" data-testid="product-enquiry-success-heading">
                {emailDeliveryStatus === 'sent'
                  ? 'Enquiry sent successfully'
                  : emailDeliveryStatus === 'disabled'
                  ? 'Enquiry received'
                  : 'Enquiry received — email delivery pending'}
              </h3>
              <p className="text-sm font-semibold text-emerald-800 max-w-sm mx-auto leading-relaxed" data-testid="product-enquiry-success-message">
                {successMessage || 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.'}
              </p>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Reference: <span className="font-mono font-bold text-slate-800">{submittedRef}</span>
              </p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto leading-relaxed">
                {emailDeliveryStatus === 'sent'
                  ? 'Your enquiry has been emailed to the KitchKraft sales team.'
                  : emailDeliveryStatus === 'disabled'
                  ? 'Automatic email alerts are currently turned off; our sales team can still see your enquiry in the dashboard and will contact you shortly.'
                  : 'Your enquiry is saved and visible to our sales team. The automatic email could not be delivered right now — our team will still contact you shortly.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cf-enq-name" className="block font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="cf-enq-name"
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.name)}
                    placeholder="Your full name"
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                      fieldErrors.name ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.name && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.name}</p>}
                </div>
                <div>
                  <label htmlFor="cf-enq-company" className="block font-semibold text-slate-700 mb-1">
                    Business / Company Name
                  </label>
                  <input
                    id="cf-enq-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Optional business name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="cf-enq-phone" className="block font-semibold text-slate-700 mb-1">
                    Mobile / WhatsApp Number *
                  </label>
                  <input
                    id="cf-enq-phone"
                    type="tel"
                    required
                    maxLength={20}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    placeholder="+91 94318 XXXXX"
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                      fieldErrors.phone ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.phone && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.phone}</p>}
                </div>
                <div>
                  <label htmlFor="cf-enq-email" className="block font-semibold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    id="cf-enq-email"
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    placeholder="name@company.com"
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-600 ${
                      fieldErrors.email ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                    }`}
                  />
                  {fieldErrors.email && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.email}</p>}
                </div>
                <div>
                  <label htmlFor="cf-enq-city" className="block font-semibold text-slate-700 mb-1">
                    City &amp; State
                  </label>
                  <input
                    id="cf-enq-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Patna, Bihar"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="cf-enq-cap" className="block font-semibold text-slate-700 mb-1">
                    Required Capacity / Model
                  </label>
                  <input
                    id="cf-enq-cap"
                    type="text"
                    value={capacityNeeded}
                    onChange={(e) => setCapacityNeeded(e.target.value)}
                    placeholder="e.g. Output per hour or batch size"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="cf-enq-qty" className="block font-semibold text-slate-700 mb-1">
                    Quantity Required
                  </label>
                  <input
                    id="cf-enq-qty"
                    type="text"
                    inputMode="numeric"
                    maxLength={40}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="e.g. 1, 2 units, 5 pcs"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Honeypot field — visually hidden and skipped by keyboard/tab order. */}
              <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none">
                <label htmlFor="cf-enq-website-hp">Website</label>
                <input
                  id="cf-enq-website-hp"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHoneypot}
                  onChange={(e) => setWebsiteHoneypot(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="cf-enq-req" className="block font-semibold text-slate-700 mb-1">
                  Machine Requirements &amp; Questions *
                </label>
                <textarea
                  id="cf-enq-req"
                  rows={3}
                  required
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder={`Share your production needs, power supply, or delivery location for ${product.name}...`}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="product-enquiry-submit-btn"
                className="w-full py-2.5 bg-[#1e3a8a] hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Sending Enquiry...' : 'Submit Product Enquiry'}</span>
              </button>

              {/* Direct Contact Footer */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <a href={toTelHref(settings.phone)} className="font-mono font-bold text-slate-800 hover:text-blue-700">
                    {settings.phone}
                  </a>
                </div>
                <div className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  <a href={toMailtoHref(settings.email)} className="font-semibold text-blue-700 hover:underline">
                    {settings.email}
                  </a>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
