import React, { useState } from 'react';
import { CheckCircle2, Mail, Phone, Send, X } from 'lucide-react';
import {
  KitchenType,
  PlacedEquipmentItem,
  PlannerUnit,
  RoomConfig,
  UserSession,
  WebsiteSettings,
} from '../../types';
import { formatLength } from '../../utils/plannerMath';
import { toMailtoHref, toTelHref } from '../../utils/companyProfile';
import { api } from '../../utils/api';

interface PlannerQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  designId?: string;
  designName: string;
  kitchenType: KitchenType;
  unit: PlannerUnit;
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  wallFinishId: string;
  floorFinishId: string;
  layout2dImage?: string;
  preview3dImage?: string;
  currentUser: UserSession | null;
  settings: WebsiteSettings;
  onSuccess?: (enquiryNumber: string) => void;
}

export const PlannerQuoteModal: React.FC<PlannerQuoteModalProps> = ({
  isOpen,
  onClose,
  designId,
  designName,
  kitchenType,
  unit,
  room,
  items,
  wallFinishId,
  floorFinishId,
  layout2dImage,
  preview3dImage,
  currentUser,
  settings,
  onSuccess,
}) => {
  const [customerName, setCustomerName] = useState(currentUser?.name || '');
  const [companyName, setCompanyName] = useState(currentUser?.companyName || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEnquiryNo, setSubmittedEnquiryNo] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!customerName.trim() || !phone.trim() || !email.trim()) {
      setError('Please enter your Name, Mobile Number, and Email Address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitPlannerQuotation({
        designId,
        customerName: customerName.trim(),
        companyName: companyName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        city: city.trim(),
        state: stateName.trim(),
        kitchenType,
        unit,
        room,
        items,
        wallFinishId,
        floorFinishId,
        layout2dImage,
        preview3dImage,
        additionalRequirements: additionalRequirements.trim(),
      });
      setSubmittedEnquiryNo(res.enquiryNumber);
      onSuccess?.(res.enquiryNumber);
    } catch (err: any) {
      setError(err?.message || 'Could not submit quotation request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white text-slate-900 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 my-auto">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold">Request Commercial Kitchen Quotation</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              {designName} · {kitchenType} · {formatLength(room.lengthM, unit)} × {formatLength(room.widthM, unit)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedEnquiryNo ? (
          <div className="p-6 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <div>
              <h4 className="text-lg font-extrabold text-slate-900">
                Design Sent &amp; Quotation Request Registered
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                Unique Enquiry ID:{' '}
                <span className="font-mono font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded border border-blue-200">
                  {submittedEnquiryNo}
                </span>
              </p>
              <p className="text-sm font-semibold text-emerald-800 mt-2 max-w-md mx-auto">
                Thank you for contacting Kitchkraft. Our team will get back to you shortly.
              </p>
              <p className="text-xs text-slate-600 mt-3 max-w-md mx-auto">
                Your 2D layout, 3D preview snapshot, room dimensions, and selected equipment list ({items.length} units) have been saved to our KitchKraft Engineering &amp; Sales CRM. Our team will inspect your layout and share a formal GST quotation.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 text-xs">
              <a
                href={toTelHref(settings.phone)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-50"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Call {settings.phone}</span>
              </a>
              <a
                href={toMailtoHref(settings.email)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-50"
              >
                <Mail className="w-3.5 h-3.5 text-blue-600" />
                <span>Email {settings.email}</span>
              </a>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Back to 3D Setup Planner
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-lg font-semibold">
                {error}
              </div>
            )}

            {/* Attached Layout Previews */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <p className="text-[11px] font-bold text-slate-600 mb-1">Attached 2D Blueprint</p>
                {layout2dImage ? (
                  <img
                    src={layout2dImage}
                    alt="2D Kitchen Layout"
                    className="w-full h-24 object-contain bg-white rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="h-24 flex items-center justify-center bg-white rounded-lg border border-dashed border-slate-300 text-[11px] text-slate-400">
                    2D dimensions included
                  </div>
                )}
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-600 mb-1">Attached 3D Preview</p>
                {preview3dImage ? (
                  <img
                    src={preview3dImage}
                    alt="3D Kitchen Preview"
                    className="w-full h-24 object-cover bg-slate-200 rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="h-24 flex items-center justify-center bg-white rounded-lg border border-dashed border-slate-300 text-[11px] text-slate-400">
                    3D model data included
                  </div>
                )}
              </div>
              <div className="col-span-2 flex flex-wrap items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-200">
                <span>
                  <strong>Room:</strong> {formatLength(room.lengthM, unit)} × {formatLength(room.widthM, unit)} ×{' '}
                  {formatLength(room.heightM, unit)}
                </span>
                <span>
                  <strong>Selected Equipment:</strong> {items.length} {items.length === 1 ? 'unit' : 'units'}
                </span>
              </div>
            </div>

            {/* Customer Contact Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="Full name"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company / Hotel / Restaurant Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="Business name"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="name@company.com"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="e.g., Patna / New Delhi"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">State</label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="e.g., Bihar / Delhi"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Additional Requirements</label>
              <textarea
                rows={3}
                value={additionalRequirements}
                onChange={(e) => setAdditionalRequirements(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                placeholder="LPG gas bank line, fresh air ducting, target opening date, site inspection preference..."
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Submitting Design...' : 'Submit & Request Quotation'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
