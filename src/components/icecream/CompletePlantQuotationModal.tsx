import React, { useState, useEffect } from 'react';
import {
  X,
  FileCheck2,
  CheckCircle,
  Building,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  Layers,
  Send,
  AlertCircle,
  Factory,
} from 'lucide-react';
import { IceCreamPlantInquiry, Product, WebsiteSettings } from '../../types';
import { api } from '../../utils/api';
import { Logo } from '../brand/Logo';
import { OFFICIAL_COMPANY_PROFILE, toMailtoHref, toTelHref } from '../../utils/companyProfile';

interface CompletePlantQuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  products?: Product[];
  settings?: WebsiteSettings;
  initialPlantScale?: 'small' | 'medium' | 'custom';
  initialProduct?: Product | null;
}

export const CompletePlantQuotationModal: React.FC<CompletePlantQuotationModalProps> = ({
  isOpen,
  onClose,
  products = [],
  settings,
  initialPlantScale = 'small',
  initialProduct = null,
}) => {
  const [plantScale, setPlantScale] = useState<'small' | 'medium' | 'custom'>(initialPlantScale);
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Bihar');
  const [plannedCapacity, setPlannedCapacity] = useState('500 - 1,000 Litres / Day');
  const [timeline, setTimeline] = useState('Within 1 Month');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    referenceNumber: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPlantScale(initialPlantScale);
      setSubmittedResult(null);
      setErrorMessage('');
      if (initialPlantScale === 'medium') {
        setPlannedCapacity('1,000 - 3,000 Litres / Day');
      } else if (initialPlantScale === 'small') {
        setPlannedCapacity('500 - 1,000 Litres / Day');
      }
      if (initialProduct) {
        setSelectedProductIds([initialProduct.id]);
        setNotes(
          `Requesting quotation for ${initialProduct.name} (${initialProduct.sku})${
            initialProduct.capacity ? ` — Capacity: ${initialProduct.capacity}` : ''
          }.`
        );
      } else {
        setSelectedProductIds([]);
      }
    }
  }, [isOpen, initialPlantScale, initialProduct]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!fullName.trim() || !phone.trim() || !email.trim() || !city.trim()) {
      setErrorMessage('Please fill in your name, contact phone, email, and city.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: IceCreamPlantInquiry = {
        fullName: fullName.trim(),
        companyName: companyName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        city: city.trim(),
        state: state.trim(),
        plantScale,
        plannedCapacity,
        selectedProductIds,
        timeline,
        notes: notes.trim(),
      };

      const result = await api.submitIceCreamInquiry(payload);
      setSubmittedResult({
        referenceNumber: result.referenceNumber,
        message: result.message,
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit quotation request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedResult(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 animate-fade-in relative flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <Logo size="sm" variant="white" className="shrink-0" />
            <div>
              <h3 className="font-black text-base tracking-tight text-white">
                Request Complete Plant Setup Quotation
              </h3>
              <p className="text-xs text-blue-300">
                KitchKraft Industrial Food Machinery &amp; Turnkey Solutions
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close plant quotation modal"
            onClick={handleReset}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Direct Official Company Contact Strip */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 shrink-0">
          <span className="font-bold text-slate-700">Direct Engineering Desk:</span>
          <a
            href={toTelHref(settings?.phone || OFFICIAL_COMPANY_PROFILE.phone)}
            className="inline-flex items-center gap-1 font-mono font-bold text-blue-700 hover:underline"
          >
            <Phone className="w-3 h-3" />
            <span>{settings?.phone || OFFICIAL_COMPANY_PROFILE.phone}</span>
          </a>
          {(settings?.altPhone || OFFICIAL_COMPANY_PROFILE.altPhone) && (
            <a
              href={toTelHref(settings?.altPhone || OFFICIAL_COMPANY_PROFILE.altPhone)}
              className="inline-flex items-center gap-1 font-mono font-bold text-blue-700 hover:underline"
            >
              <Phone className="w-3 h-3" />
              <span>{settings?.altPhone || OFFICIAL_COMPANY_PROFILE.altPhone}</span>
            </a>
          )}
          <a
            href={toMailtoHref(settings?.email || OFFICIAL_COMPANY_PROFILE.email)}
            className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:text-blue-700 hover:underline"
          >
            <Mail className="w-3 h-3" />
            <span>{settings?.email || OFFICIAL_COMPANY_PROFILE.email}</span>
          </a>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto flex-1">
          {submittedResult ? (
            /* Success State */
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-4">
                <CheckCircle className="w-8 h-8" />
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full uppercase tracking-wider">
                Quotation Request Registered
              </span>
              <h4 className="text-xl font-black text-slate-900 mt-2 mb-1">
                Thank You, {fullName}!
              </h4>
              <p className="text-sm font-semibold text-emerald-800 max-w-md mx-auto mb-2">
                Thank you for contacting Kitchkraft. Our team will get back to you shortly.
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
                Your ice cream plant machinery proposal request has been generated and assigned to our Senior Project Engineering Team.
              </p>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-w-md mx-auto mb-6 text-left space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Proposal Reference:</span>
                  <span className="font-mono font-bold text-blue-700 text-sm">
                    {submittedResult.referenceNumber}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Plant Scope:</span>
                  <span className="font-bold text-slate-800 capitalize">
                    {plantScale} Scale Plant Setup
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Planned Capacity:</span>
                  <span className="font-bold text-slate-800">{plannedCapacity}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Target Timeline:</span>
                  <span className="font-bold text-slate-800">{timeline}</span>
                </div>
              </div>

              <p className="text-xs text-slate-500 max-w-md mx-auto mb-6">
                A formal techno-commercial proposal with equipment footprint layout, electrical load requirements, and Ex-Works pricing will be sent to <span className="font-semibold text-slate-700">{email}</span> within 24 hours.
              </p>

              <button
                onClick={handleReset}
                className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Return to Plant Machinery Catalog
              </button>
            </div>
          ) : (
            /* Form State */
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-red-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {initialProduct && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                      Selected Equipment for Quotation
                    </span>
                    <span className="font-bold text-slate-900">{initialProduct.name}</span>
                    <span className="text-slate-500 font-mono ml-2">({initialProduct.sku})</span>
                  </div>
                </div>
              )}

              {/* Plant Scale Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Select Ice Cream Plant Setup Scope:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'small', title: 'Small-Scale Plant', sub: '50 – 200 LPH Output' },
                    { id: 'medium', title: 'Medium-Scale Plant', sub: '300 – 1000+ LPH Output' },
                    { id: 'custom', title: 'Custom Plant Setup', sub: 'Tailored Automation' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setPlantScale(s.id as any)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        plantScale === s.id
                          ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <span className={`block font-bold text-xs ${plantScale === s.id ? 'text-blue-700' : 'text-slate-900'}`}>
                        {s.title}
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-0.5">{s.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Contact Information */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ramesh Patel"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company / Dairy / Brand Name
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Patel Dairy & Ice Creams"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone / WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. ramesh@example.com"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City / Proposed Plant Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Ahmedabad, Patna, Surat, Pune"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="e.g. Gujarat, Maharashtra, Bihar"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Plant Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Daily Production
                  </label>
                  <select
                    value={plannedCapacity}
                    onChange={(e) => setPlannedCapacity(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden bg-white"
                  >
                    <option value="200 - 500 Litres / Day">200 – 500 Litres / Day (Small Venture)</option>
                    <option value="500 - 1,000 Litres / Day">500 – 1,000 Litres / Day (Standard Small)</option>
                    <option value="1,000 - 3,000 Litres / Day">1,000 – 3,000 Litres / Day (Medium Plant)</option>
                    <option value="3,000 - 5,000 Litres / Day">3,000 – 5,000 Litres / Day (Commercial Plant)</option>
                    <option value="5,000+ Litres / Day">5,000+ Litres / Day (Industrial Plant)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Project Timeline
                  </label>
                  <select
                    value={timeline}
                    onChange={(e) => setTimeline(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden bg-white"
                  >
                    <option value="Immediate (1 - 2 Weeks)">Immediate (Ready for Procurement)</option>
                    <option value="Within 1 Month">Within 1 Month</option>
                    <option value="2 - 3 Months">2 – 3 Months (Civil Works in Progress)</option>
                    <option value="3 - 6 Months">3 – 6 Months (Planning & Financing Stage)</option>
                  </select>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Specific Products & Packaging Requirements
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Cups, Cones, Kulfi on sticks, 1-litre family tubs, continuous hardening tunnel requirements..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>Generating Proposal...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Plant Setup Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
