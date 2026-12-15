import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Building2,
  MapPin,
  CreditCard,
  ArrowRight,
  AlertCircle,
  Lock,
  Tag,
} from 'lucide-react';
import { CartItem, WebsiteSettings, Address, HydratedCustomerCart, UserSession } from '../types';
import { calculateTax } from '../utils/tax';
import { Logo } from '../components/brand/Logo';
import { isPriceOnRequest } from '../utils/customFabrication';
import { getEffectiveProductUnitPrice } from '../utils/cartLogic';
import { getCheckoutDetailsError } from '../utils/checkoutValidation';
import { INDIAN_STATES } from '../utils/erpRbac';
import { api } from '../utils/api';

interface CheckoutViewProps {
  items: CartItem[];
  hydratedCart?: HydratedCustomerCart | null;
  currentUser: UserSession | null;
  settings: WebsiteSettings;
  onOrderPlaced: (order: any) => void;
  onBackToCart: () => void;
  onRequireLogin?: () => void;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  items,
  hydratedCart,
  currentUser,
  settings,
  onOrderPlaced,
  onBackToCart,
  onRequireLogin,
}) => {
  const [formData, setFormData] = useState<Address>({
    fullName: currentUser?.name || '',
    companyName: currentUser?.companyName || '',
    gstin: currentUser?.gstin || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    street: '',
    city: '',
    state: 'Bihar',
    pinCode: '',
  });

  const [orderNotes, setOrderNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Prefill from logged-in customer's saved profile & default address
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    api
      .getCustomerProfile()
      .then((profile) => {
        if (!active || !profile) return;
        const defaultAddr =
          profile.addresses?.find((a) => a.isDefault) || profile.addresses?.[0];
        setFormData((prev) => ({
          fullName: prev.fullName || defaultAddr?.fullName || profile.name || currentUser.name || '',
          companyName:
            prev.companyName || defaultAddr?.companyName || profile.companyName || currentUser.companyName || '',
          gstin: prev.gstin || defaultAddr?.gstin || profile.gstin || currentUser.gstin || '',
          phone: prev.phone || defaultAddr?.phone || profile.phone || currentUser.phone || '',
          email: prev.email || defaultAddr?.email || profile.email || currentUser.email || '',
          street: prev.street || defaultAddr?.street || '',
          city: prev.city || defaultAddr?.city || '',
          state: defaultAddr?.state || prev.state || 'Bihar',
          pinCode: prev.pinCode || defaultAddr?.pinCode || '',
        }));
      })
      .catch(() => {
        if (!active) return;
        setFormData((prev) => ({
          ...prev,
          fullName: prev.fullName || currentUser.name || '',
          companyName: prev.companyName || currentUser.companyName || '',
          gstin: prev.gstin || currentUser.gstin || '',
          phone: prev.phone || currentUser.phone || '',
          email: prev.email || currentUser.email || '',
        }));
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Require login for checkout
  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7 text-[#D7262E]" />
        </div>
        <h1 className="text-2xl font-black text-slate-900">Sign In Required for Checkout</h1>
        <p className="text-sm text-slate-600">
          Your shopping cart and commercial checkout are protected inside your KitchKraft customer account. Sign in to complete your order.
        </p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="px-6 py-3 bg-[#D7262E] hover:bg-[#B81E25] text-white font-bold text-sm rounded-xl cursor-pointer"
        >
          Sign In / Register Customer Account
        </button>
      </div>
    );
  }

  // Tax calculations based on items, coupon discount, and state
  const isInterState =
    formData.state.trim().toLowerCase() !== 'bihar' && formData.state.trim().toLowerCase() !== 'gujarat';

  const rawSubtotal = items.reduce(
    (sum, { product, quantity }) => sum + getEffectiveProductUnitPrice(product) * quantity,
    0
  );
  const appliedCoupon = hydratedCart?.summary.appliedCoupon || null;
  const discountAmount = hydratedCart?.summary.discountAmount || 0;
  const discountRatio = rawSubtotal > 0 ? Math.max(0, rawSubtotal - discountAmount) / rawSubtotal : 1;

  const taxItems = items.map(({ product, quantity }) => {
    const baseUnit = getEffectiveProductUnitPrice(product);
    const discountedUnit = Math.round(baseUnit * discountRatio);
    return {
      id: product.id,
      name: product.name,
      quantity,
      unitPrice: discountedUnit,
      gstRate: product.gstRate,
    };
  });

  const netTaxableSubtotal = Math.max(0, rawSubtotal - discountAmount);
  const shippingCharge =
    netTaxableSubtotal >= settings.freeShippingThreshold ? 0 : settings.standardShippingFee;

  const taxBreakdown = calculateTax(taxItems, {
    isInterState,
    shippingCharge,
  });

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const checkoutError = getCheckoutDetailsError(formData);
    if (checkoutError) {
      setErrorMsg(checkoutError);
      return;
    }

    if (items.length === 0) {
      setErrorMsg('Your cart is empty. Add equipment before checking out.');
      return;
    }

    setIsSubmitting(true);
    try {
      const orderPayload = {
        customer: {
          ...formData,
          fullName: formData.fullName.trim(),
          companyName: formData.companyName?.trim(),
          gstin: formData.gstin?.trim().toUpperCase(),
          phone: formData.phone.trim(),
          email: formData.email.trim().toLowerCase(),
          street: formData.street.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          pinCode: formData.pinCode.trim(),
        },
        items: items.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
        })),
        couponCode: appliedCoupon?.code,
        notes: orderNotes,
      };

      const createdOrder = await api.createOrder(orderPayload);
      onOrderPlaced(createdOrder);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error creating order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Title */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Commercial Equipment Checkout
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Provide your institutional or business address for GST tax invoicing and freight dispatch.
          </p>
        </div>
        <Logo size="md" className="shrink-0" />
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Customer & Delivery Details */}
        <div className="lg:col-span-7 space-y-6">
          {/* Business & Contact Information */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-2 border-b border-slate-100 pb-3">
              <Building2 className="w-4 h-4 text-blue-700" />
              <span>1. Business & Contact Information</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Full Name / Contact Person *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="e.g. Vikram Rajput"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Company / Hotel / Restaurant Name
                </label>
                <input
                  type="text"
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="e.g. Royal Spice Fine Dine & Banquets"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email Address (for GST Invoices & Updates) *
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="orders@yourhotel.com"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mobile / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="+91 98765 43210"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1 flex justify-between">
                  <span>Customer GSTIN (for Input Tax Credit - ITC)</span>
                  <span className="text-[11px] text-blue-600 font-normal">Optional for B2B</span>
                </label>
                <input
                  type="text"
                  value={formData.gstin}
                  onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 font-mono uppercase border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="e.g. 24AAACR1234F1Z8"
                />
              </div>
            </div>
          </div>

          {/* Shipping & Delivery Address */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-2 border-b border-slate-100 pb-3">
              <MapPin className="w-4 h-4 text-blue-700" />
              <span>2. Delivery Site / Shipping Address</span>
            </h2>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Street Address & Kitchen Installation Site *
                </label>
                <textarea
                  required
                  minLength={5}
                  maxLength={200}
                  rows={2}
                  value={formData.street}
                  onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="Street, Floor, Landmark, Plot/Survey Number..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    City / Town *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    State (Determines GST: CGST/SGST vs IGST) *
                  </label>
                  <select
                    required
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden font-medium"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.name}>
                        {st.name} {st.name === 'Gujarat' ? '(Intra-State CGST+SGST)' : '(Inter-State IGST)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    PIN Code *
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={formData.pinCode}
                    onChange={(e) =>
                      setFormData({ ...formData, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })
                    }
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                    placeholder="380015"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Installation / Site Delivery Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  placeholder="e.g. Unloading bay at rear gate; required before next Monday"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary & Real Tax Breakdown */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-3 flex justify-between items-center">
              <span>Order Summary</span>
              <span className="text-xs font-normal text-slate-500">
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </span>
            </h2>

            {/* Line items list */}
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {items.map(({ product, quantity }) => {
                const por = isPriceOnRequest(product);
                const unit = product.discountPercent
                  ? Math.round(product.price * (1 - product.discountPercent / 100))
                  : product.price;

                return (
                  <div key={product.id} className="flex gap-3 text-xs">
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-md object-cover bg-slate-100 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-slate-900 truncate">{product.name}</h4>
                      <p className="text-[11px] text-slate-500">
                        {por ? `Qty: ${quantity} • Factory Quote Item` : `Qty: ${quantity} × ₹${unit.toLocaleString('en-IN')}`}
                      </p>
                      <span className="text-[10px] text-slate-400 font-mono">HSN: {product.hsnCode}</span>
                    </div>
                    <div className="font-bold text-slate-900">
                      {por ? (
                        <span className="text-[11px] text-[#1e3a8a]">Price on Request</span>
                      ) : (
                        `₹${(unit * quantity).toLocaleString('en-IN')}`
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Authoritative GST breakdown */}
            <div className="border-t border-slate-200 pt-4 space-y-2 text-xs">
              {discountAmount > 0 && appliedCoupon && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>Cart Subtotal:</span>
                    <span className="font-semibold text-slate-900">
                      ₹{rawSubtotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" />
                      Promo ({appliedCoupon.code}):
                    </span>
                    <span>- ₹{discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Taxable Value:</span>
                <span className="font-semibold text-slate-900">
                  ₹{taxBreakdown.taxableAmount.toLocaleString('en-IN')}
                </span>
              </div>

              {/* Show CGST + SGST or IGST */}
              {!isInterState ? (
                <>
                  <div className="flex justify-between text-slate-600 pl-2 border-l-2 border-blue-200">
                    <span>Central GST (CGST 9%):</span>
                    <span className="font-medium text-slate-800">
                      ₹{taxBreakdown.cgstAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 pl-2 border-l-2 border-blue-200">
                    <span>State GST (SGST 9%):</span>
                    <span className="font-medium text-slate-800">
                      ₹{taxBreakdown.sgstAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-slate-600 pl-2 border-l-2 border-indigo-300">
                  <span>Integrated GST (IGST 18%):</span>
                  <span className="font-medium text-slate-800">
                    ₹{taxBreakdown.igstAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-slate-600">
                <span>Industrial Freight & Crate Packing:</span>
                <span className="font-semibold text-emerald-700">
                  {shippingCharge === 0 ? 'FREE (Factory Promotion)' : `₹${shippingCharge.toLocaleString('en-IN')}`}
                </span>
              </div>

              {taxBreakdown.roundOff !== 0 && (
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>Round Off:</span>
                  <span>{taxBreakdown.roundOff > 0 ? `+₹${taxBreakdown.roundOff}` : `-₹${Math.abs(taxBreakdown.roundOff)}`}</span>
                </div>
              )}

              <div className="border-t border-slate-300 pt-3 flex justify-between items-baseline text-base font-black text-slate-900">
                <span>Total Payable:</span>
                <span className="text-[#1e3a8a] text-xl">
                  ₹{taxBreakdown.netPayable.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="text-[11px] text-slate-500 italic pt-1 leading-snug">
                In Words: {taxBreakdown.amountInWords}
              </div>
            </div>

            {/* Payment Method Notice */}
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                <span>Next Step: Verified Bank / UPI Transfer</span>
              </div>
              <p>
                After clicking Place Order, the official KitchKraft ICICI Bank details, UPI ID, and QR code will be presented to submit your payment reference/UTR for fast verification.
              </p>
            </div>

            {/* Action buttons */}
            <div className="space-y-2 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-[#1e3a8a] hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer"
              >
                <span>{isSubmitting ? 'Generating Order & Invoice...' : 'Confirm Order & Proceed to Payment'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onBackToCart}
                className="w-full py-2 text-xs text-slate-500 hover:text-slate-800 font-semibold"
              >
                Modify Cart Items
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
