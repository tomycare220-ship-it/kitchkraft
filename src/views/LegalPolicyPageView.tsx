import React from "react";
import {
  ArrowLeft,
  FileText,
  ShieldCheck,
  Truck,
  RotateCcw,
  Scale,
} from "lucide-react";
import { WebsiteSettings } from "../types";
import {
  getCompanyOffices,
  toMailtoHref,
  toTelHref,
} from "../utils/companyProfile";

export type LegalPageKey =
  | "privacy-policy"
  | "terms-conditions"
  | "refund-cancellation-policy"
  | "shipping-delivery-policy";

const PAGE_META: Record<
  LegalPageKey,
  {
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    intro: string;
  }
> = {
  "privacy-policy": {
    title: "Privacy Policy",
    icon: ShieldCheck,
    intro:
      "How KitchKraft Industries Pvt. Ltd. collects, uses, stores and protects your personal and business information.",
  },
  "terms-conditions": {
    title: "Terms & Conditions",
    icon: Scale,
    intro:
      "Terms governing the purchase of commercial kitchen equipment, quotations and use of www.kitchkraft.in.",
  },
  "refund-cancellation-policy": {
    title: "Refund & Cancellation Policy",
    icon: RotateCcw,
    intro:
      "Cancellation eligibility, refund timelines and the complaint-resolution process for delivered orders.",
  },
  "shipping-delivery-policy": {
    title: "Shipping & Delivery Policy",
    icon: Truck,
    intro:
      "Dispatch, freight, installation scheduling and delivery confirmation for commercial kitchen equipment.",
  },
};

interface LegalPolicyPageViewProps {
  pageKey: LegalPageKey;
  settings: WebsiteSettings;
  onNavigate: (view: string, params?: any) => void;
}

export const LegalPolicyPageView: React.FC<LegalPolicyPageViewProps> = ({
  pageKey,
  settings,
  onNavigate,
}) => {
  const meta = PAGE_META[pageKey];
  const Icon = meta.icon;
  const offices = getCompanyOffices(settings);

  return (
    <div className="bg-slate-50 min-h-[70vh] py-8 sm:py-10">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B2D5C] mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home
        </button>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-5 bg-[#0B2D5C] text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-black tracking-tight">
                  {meta.title}
                </h1>
                <p className="text-[11px] text-blue-100 mt-0.5">{meta.intro}</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-7 space-y-5 text-xs text-slate-700 leading-relaxed">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 flex items-start gap-2">
              <FileText className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This page summarises KitchKraft&apos;s customer policies for
                www.kitchkraft.in and is subject to review by legal counsel.
                Where applicable, your statutory rights under Indian consumer
                protection law remain unaffected.
              </span>
            </div>

            {pageKey === "privacy-policy" && (
              <PrivacyPolicyBody settings={settings} />
            )}
            {pageKey === "terms-conditions" && (
              <TermsBody settings={settings} />
            )}
            {pageKey === "refund-cancellation-policy" && (
              <RefundPolicyBody settings={settings} />
            )}
            {pageKey === "shipping-delivery-policy" && (
              <ShippingPolicyBody settings={settings} />
            )}

            <div className="border-t border-slate-100 pt-4 space-y-1.5">
              <div className="font-bold text-slate-900">Contact</div>
              <div>
                <strong>{settings.companyName}</strong>
              </div>
              <div>
                Phone:{" "}
                <a
                  href={toTelHref(settings.phone)}
                  className="text-blue-700 hover:underline font-semibold"
                >
                  {settings.phone}
                </a>{" "}
                | Email:{" "}
                <a
                  href={toMailtoHref(settings.email)}
                  className="text-blue-700 hover:underline font-semibold"
                >
                  {settings.email}
                </a>
              </div>
              {offices[0] && (
                <div className="text-slate-500 whitespace-pre-line">
                  Registered / Manufacturing: {offices[0].address}
                </div>
              )}
              <div className="text-slate-500">Website: www.kitchkraft.in</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const PrivacyPolicyBody: React.FC<{ settings: WebsiteSettings }> = () => (
  <div className="space-y-4">
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        1. Information We Collect
      </h2>
      <p>
        When you create a customer account, place an order, request a quotation
        or register a complaint, we collect the details you provide — name,
        company name, GSTIN, phone number, email, delivery address, order
        details, uploaded complaint images and messages.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        2. How We Use Your Information
      </h2>
      <p>
        We use this information to process orders, issue GST invoices, deliver
        equipment, verify payments, resolve complaints and provide warranty or
        installation services. Complaint images are stored privately and are
        visible only to you and authorised KitchKraft staff.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        3. Payment Data
      </h2>
      <p>
        Online payments are processed by the payment gateway configured on this
        website. We do not store full card numbers or banking credentials.
        Offline payment references (UTR / bank transfer details) are stored for
        reconciliation and statutory accounting.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        4. Data Retention &amp; Security
      </h2>
      <p>
        Order, invoice, payment and complaint records are retained in accordance
        with applicable Indian tax, accounting and consumer-protection
        requirements. Access to internal records is role-based and audited.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        5. Your Choices
      </h2>
      <p>
        You may update your profile details, manage saved addresses, hide orders
        from your Order History (the record is preserved for statutory
        requirements) and raise complaints through the complaint workflow. To
        request access or correction of your data, contact us using the details
        below.
      </p>
    </section>
  </div>
);

const TermsBody: React.FC<{ settings: WebsiteSettings }> = () => (
  <div className="space-y-4">
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        1. Acceptance of Terms
      </h2>
      <p>
        By browsing www.kitchkraft.in, requesting a quotation or placing an
        order, you agree to these terms and to the pricing, delivery and
        warranty terms stated in your quotation, proforma invoice or tax
        invoice.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        2. Products &amp; Specifications
      </h2>
      <p>
        KitchKraft manufactures commercial kitchen equipment in AISI 304 / 202
        food-grade stainless steel and other specified materials.
        Custom-fabricated equipment is made to the approved drawings and
        dimensions. Minor variations in finish, fittings or design may occur as
        part of the manufacturing process.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        3. Pricing &amp; GST
      </h2>
      <p>
        Prices are quoted in Indian Rupees and are exclusive of GST unless
        stated otherwise. GST is charged as per the applicable HSN
        classification and state of supply. Quotations are valid for the
        validity period stated on the quotation.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        4. Payment Terms
      </h2>
      <p>
        Standard terms are 50% advance with purchase order and 50% prior to
        dispatch, or as stated in the quotation. Manufacturing and dispatch are
        scheduled after advance payment verification.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">5. Warranty</h2>
      <p>
        Commercial kitchen equipment carries a 12-month manufacturer warranty on
        fabrication and burners, covering manufacturing defects only.
        Consumables, electrical wear items, misuse, improper installation and
        unauthorised modifications are excluded.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        6. Limitation of Liability
      </h2>
      <p>
        KitchKraft&apos;s liability for any claim is limited to the invoiced
        value of the affected equipment. We are not liable for indirect or
        consequential losses arising from delays, site conditions or third-party
        transport.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        7. Governing Law
      </h2>
      <p>
        These terms are governed by the laws of India. Disputes are subject to
        the jurisdiction of the courts at Patna, Bihar.
      </p>
    </section>
  </div>
);

const RefundPolicyBody: React.FC<{ settings: WebsiteSettings }> = ({
  settings,
}) => (
  <div className="space-y-4">
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        1. Complaint Window After Delivery
      </h2>
      <p>
        After an order is marked Delivered, the customer account shows a{" "}
        <strong>Register Complaint</strong> button for a short operational
        window (10 minutes by default) calculated from the actual recorded
        delivery time. This website workflow helps us capture issues while
        delivery evidence is fresh. It does <strong>not</strong> waive or
        restrict your statutory consumer rights — you can contact our grievance
        desk at any time using the details below.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        2. Complaint Process
      </h2>
      <p>
        Each complaint gets a unique Complaint Ticket ID and moves through the
        following steps:
        <br />
        Submitted → Verification → Approved (Exchange / Service / Refund) →
        Processing → Awaiting Action → Completed → Customer Notified → Closed.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        3. Exchange &amp; Service
      </h2>
      <p>
        Where a manufacturing defect, damage, missing item or wrong-product
        issue is verified, KitchKraft will arrange an exchange (pickup of the
        affected product and replacement dispatch) or an on-site service visit
        as approved.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">4. Refunds</h2>
      <p>
        Refunds are issued only after verification and approval by Super Admin.
        Approved refunds are processed by the Accounts team. Online payments are
        refunded to the original payment method through the configured payment
        gateway where supported; offline payments are refunded via bank transfer
        against a verified UTR. Refunds are marked completed only after the
        gateway confirmation or verified manual payment confirmation. Refunds
        may be partial or full as approved. Original invoices and payment
        records are never deleted.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        5. Cancellation Before Dispatch
      </h2>
      <p>
        Orders cancelled before manufacturing or dispatch may be eligible for a
        refund of amounts paid, less any non-recoverable fabrication or material
        costs already incurred, as communicated in writing. Delivered orders are
        locked historical records and are not cancelled; issues are resolved
        through the complaint workflow.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        6. Grievance Officer
      </h2>
      <p>
        For any unresolved complaint, escalation or consumer grievance, please
        contact the grievance desk at{" "}
        <a
          href={toMailtoHref(settings.email)}
          className="text-blue-700 hover:underline font-semibold"
        >
          {settings.email}
        </a>{" "}
        or{" "}
        <a
          href={toTelHref(settings.phone)}
          className="text-blue-700 hover:underline font-semibold"
        >
          {settings.phone}
        </a>
        . We aim to acknowledge complaints promptly and resolve them within a
        reasonable period consistent with Indian consumer-protection timelines.{" "}
        <strong>Legal review flag:</strong> exact grievance acknowledgement and
        resolution timelines must be confirmed by qualified legal counsel.
      </p>
    </section>
  </div>
);

const ShippingPolicyBody: React.FC<{ settings: WebsiteSettings }> = () => (
  <div className="space-y-4">
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">1. Dispatch</h2>
      <p>
        Standard dispatch is within 10–14 working days Ex-Works after payment
        confirmation, unless a different timeline is stated in your quotation.
        Custom-fabricated items may require additional production time as
        communicated.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        2. Freight &amp; Delivery
      </h2>
      <p>
        Equipment is shipped pan-India directly from our manufacturing unit via
        reputed transporters. Freight may be charged separately or included as
        stated in the quotation / invoice. Tracking / LR numbers are recorded
        against the order and shown in your customer account.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        3. Delivery Confirmation
      </h2>
      <p>
        When an order is marked Delivered, the actual delivery date and time are
        recorded and the order becomes a read-only historical record. Please
        inspect packaging at delivery and upload photos within the complaint
        window if there is visible transit damage or a missing item.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        4. Installation / Commissioning
      </h2>
      <p>
        Installation, commissioning or site handover for commercial kitchen
        range / refrigeration / ice-cream plant equipment is scheduled after
        delivery as agreed in the quotation or separate service request.
      </p>
    </section>
    <section>
      <h2 className="text-sm font-black text-slate-900 mb-1">
        5. Service Areas
      </h2>
      <p>
        City-wise service coverage for Bihar, Jharkhand and Nepal is available
        on the Service Areas page. For areas outside coverage, delivery and
        installation may be arranged by prior arrangement.
      </p>
    </section>
  </div>
);

export default LegalPolicyPageView;
