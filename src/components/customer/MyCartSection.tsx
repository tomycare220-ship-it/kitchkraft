import React, { useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Tag,
  ShieldCheck,
  Truck,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  X,
  Package,
  RefreshCw,
} from 'lucide-react';
import { HydratedCustomerCart, Product } from '../../types';
import { getEffectiveProductUnitPrice } from '../../utils/cartLogic';

interface MyCartSectionProps {
  hydratedCart: HydratedCustomerCart | null;
  loading?: boolean;
  onUpdateQty: (productId: string, quantity: number) => Promise<void> | void;
  onRemoveItem: (productId: string) => Promise<void> | void;
  onApplyCoupon: (code: string) => Promise<void>;
  onRemoveCoupon: () => Promise<void>;
  onCleanupUnavailable: () => Promise<void>;
  onClearCart: () => Promise<void>;
  onContinueShopping: () => void;
  onProceedToCheckout: () => void;
  onViewProduct?: (product: Product) => void;
}

export const MyCartSection: React.FC<MyCartSectionProps> = ({
  hydratedCart,
  loading = false,
  onUpdateQty,
  onRemoveItem,
  onApplyCoupon,
  onRemoveCoupon,
  onCleanupUnavailable,
  onClearCart,
  onContinueShopping,
  onProceedToCheckout,
  onViewProduct,
}) => {
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const items = hydratedCart?.items || [];
  const unavailableItems = hydratedCart?.unavailableItems || [];
  const summary = hydratedCart?.summary || {
    subtotal: 0,
    discountAmount: 0,
    taxableAmount: 0,
    estimatedGst: 0,
    shippingCharge: 0,
    freeShippingThreshold: 150000,
    totalPayable: 0,
    totalUnits: 0,
    appliedCoupon: null,
  };
  const availableCoupons = hydratedCart?.availableCoupons || [];
  const minOrderAmount = hydratedCart?.settings?.minOrderAmount || 0;
  const couponsEnabled = hydratedCart?.settings?.couponsEnabled !== false;

  const belowMinOrder = minOrderAmount > 0 && summary.subtotal < minOrderAmount;
  const freeShippingRemaining = Math.max(0, summary.freeShippingThreshold - summary.taxableAmount);
  const freeShippingProgress =
    summary.freeShippingThreshold > 0
      ? Math.min(100, Math.round((summary.taxableAmount / summary.freeShippingThreshold) * 100))
      : 100;

  const handleApplyCouponSubmit = async (codeOverride?: string) => {
    const codeToUse = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!codeToUse) {
      setCouponFeedback({ type: 'error', text: 'Enter a promo or coupon code to apply.' });
      return;
    }
    setCouponBusy(true);
    setCouponFeedback(null);
    try {
      await onApplyCoupon(codeToUse);
      setCouponInput('');
      setCouponFeedback({ type: 'success', text: `Promo code "${codeToUse}" applied to your cart.` });
    } catch (err: any) {
      setCouponFeedback({ type: 'error', text: err.message || 'Could not apply coupon code.' });
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCouponClick = async () => {
    setCouponBusy(true);
    setCouponFeedback(null);
    try {
      await onRemoveCoupon();
      setCouponFeedback({ type: 'success', text: 'Coupon removed from cart.' });
    } catch (err: any) {
      setCouponFeedback({ type: 'error', text: err.message || 'Failed to remove coupon.' });
    } finally {
      setCouponBusy(false);
    }
  };

  const handleQtyChange = async (productId: string, nextQty: number) => {
    setBusyProductId(productId);
    try {
      await onUpdateQty(productId, nextQty);
    } finally {
      setBusyProductId(null);
    }
  };

  const handleRemoveClick = async (productId: string) => {
    setBusyProductId(productId);
    try {
      await onRemoveItem(productId);
    } finally {
      setBusyProductId(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="my-cart-section">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2.5">
            <ShoppingCart className="w-6 h-6 text-[#D7262E]" />
            My Shopping Cart
            {summary.totalUnits > 0 && (
              <span className="text-xs font-bold bg-[#D7262E] text-white px-2.5 py-0.5 rounded-md">
                {summary.totalUnits} {summary.totalUnits === 1 ? 'Unit' : 'Units'}
              </span>
            )}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Privately saved to your KitchKraft customer account across sessions and devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onContinueShopping}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Continue Shopping
          </button>

          {items.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                <span className="text-xs font-semibold text-red-700">Clear all?</span>
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmClear(false);
                    await onClearCart();
                  }}
                  className="text-xs font-bold text-white bg-red-600 hover:bg-red-700 px-2 py-0.5 rounded"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-800 px-1.5 py-0.5"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Cart
              </button>
            )
          )}
        </div>
      </div>

      {/* Unavailable / Deleted / Out-of-Stock Notice Banner */}
      {unavailableItems.length > 0 && (
        <div
          className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
          data-testid="cart-unavailable-banner"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                {unavailableItems.length} item{unavailableItems.length > 1 ? 's' : ''} in your saved cart require attention
              </p>
              <ul className="mt-1 space-y-0.5 text-xs text-amber-800">
                {unavailableItems.map((notice) => (
                  <li key={notice.productId}>• {notice.message}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            onClick={onCleanupUnavailable}
            className="shrink-0 px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors"
          >
            Dismiss & Clean Up
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <RefreshCw className="w-7 h-7 text-slate-400 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading your saved cart...</p>
        </div>
      ) : items.length === 0 ? (
        /* Empty Cart State */
        <div
          className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4"
          data-testid="empty-cart-state"
        >
          <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto">
            <ShoppingCart className="w-8 h-8 text-slate-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">Your Shopping Cart is Empty</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
              Explore commercial kitchen ranges, refrigeration units, bakery machinery, ice cream machines, industrial machinery, and custom fabrication equipment to add items to your cart.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onContinueShopping}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#D7262E] hover:bg-[#B81E25] text-white font-bold text-sm rounded-lg shadow-sm transition-colors"
            >
              Continue Shopping
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Cart Products */}
          <div className="xl:col-span-7 space-y-4">
            {/* Free Shipping Progress */}
            {summary.freeShippingThreshold > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold mb-2">
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <Truck className="w-4 h-4 text-[#D7262E] shrink-0" />
                    {freeShippingRemaining === 0 ? (
                      <span className="text-emerald-700 font-bold">
                        Congratulations! Your order qualifies for Free Industrial Freight Delivery.
                      </span>
                    ) : (
                      <span>
                        Add <strong className="text-slate-900">₹{freeShippingRemaining.toLocaleString('en-IN')}</strong> more to unlock Free Industrial Freight Delivery
                      </span>
                    )}
                  </span>
                  <span className="text-slate-500 font-mono shrink-0">{freeShippingProgress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      freeShippingRemaining === 0 ? 'bg-emerald-600' : 'bg-[#D7262E]'
                    }`}
                    style={{ width: `${freeShippingProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Product Line Cards */}
            <div className="space-y-3">
              {items.map((item) => {
                const unitPrice = getEffectiveProductUnitPrice(item.product);
                const lineSubtotal = unitPrice * item.quantity;
                const gstRate = Number(item.product.gstRate) || 18;
                const isBusy = busyProductId === item.product.id;
                const imageUrl = item.product.images?.[0];

                return (
                  <div
                    key={item.product.id}
                    data-testid={`cart-item-${item.product.id}`}
                    className={`bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 transition-all ${
                      isBusy ? 'opacity-60 pointer-events-none' : 'hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    {/* Product Thumbnail */}
                    <button
                      type="button"
                      onClick={() => onViewProduct?.(item.product)}
                      className="w-full sm:w-28 h-28 bg-slate-50 border border-slate-200 rounded-lg overflow-hidden shrink-0 flex items-center justify-center p-2"
                    >
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={item.product.name}
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <Package className="w-8 h-8 text-slate-300" />
                      )}
                    </button>

                    {/* Details */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                            <span className="uppercase tracking-wider text-[#D7262E] font-bold">
                              {item.product.categoryName || 'Commercial Equipment'}
                            </span>
                            <span>•</span>
                            <span className="font-mono">SKU: {item.product.sku}</span>
                            {item.product.availability && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-700 font-semibold">{item.product.availability}</span>
                              </>
                            )}
                          </div>
                          <h3
                            onClick={() => onViewProduct?.(item.product)}
                            className="text-base font-bold text-slate-900 mt-0.5 hover:text-[#D7262E] cursor-pointer leading-snug"
                          >
                            {item.product.name}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Unit Price: <strong className="text-slate-800">₹{unitPrice.toLocaleString('en-IN')}</strong>{' '}
                            <span className="text-slate-400">(+{gstRate}% GST)</span>
                          </p>
                        </div>

                        <div className="sm:text-right shrink-0">
                          <div className="text-lg font-extrabold text-slate-900 whitespace-nowrap">
                            ₹{lineSubtotal.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] text-slate-500">Excl. GST</div>
                        </div>
                      </div>

                      {/* Quantity Stepper & Remove */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-500">Qty:</span>
                          <div className="inline-flex items-center border border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.product.name}`}
                              data-testid={`cart-qty-dec-${item.product.id}`}
                              onClick={() => handleQtyChange(item.product.id, item.quantity - 1)}
                              className="px-2.5 py-1.5 text-slate-700 hover:bg-slate-200 transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span
                              data-testid={`cart-qty-val-${item.product.id}`}
                              className="px-3.5 py-1.5 text-sm font-bold text-slate-900 bg-white border-x border-slate-200 min-w-[2.5rem] text-center"
                            >
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.product.name}`}
                              data-testid={`cart-qty-inc-${item.product.id}`}
                              onClick={() => handleQtyChange(item.product.id, item.quantity + 1)}
                              className="px-2.5 py-1.5 text-slate-700 hover:bg-slate-200 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`cart-remove-${item.product.id}`}
                          onClick={() => handleRemoveClick(item.product.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Coupon & Order Summary */}
          <div className="xl:col-span-5 space-y-4">
            {/* Coupon Box */}
            {couponsEnabled && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#D7262E] shrink-0" />
                  Apply Coupon / Promotional Code
                </h3>

                {summary.appliedCoupon ? (
                  <div
                    className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5"
                    data-testid="applied-coupon-banner"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{summary.appliedCoupon.code} Applied</span>
                      </div>
                      <p className="text-[11px] text-emerald-700 mt-0.5 truncate">
                        Saved ₹{summary.appliedCoupon.discountAmount.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={couponBusy}
                      onClick={handleRemoveCouponClick}
                      className="text-xs font-bold text-emerald-800 hover:text-red-600 p-1 rounded"
                      title="Remove coupon"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleApplyCouponSubmit();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter code (e.g. KITCH10)"
                      data-testid="cart-coupon-input"
                      className="flex-1 min-w-0 px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D7262E]/25 focus:border-[#D7262E]"
                    />
                    <button
                      type="submit"
                      disabled={couponBusy}
                      data-testid="cart-coupon-apply"
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors disabled:opacity-50 shrink-0"
                    >
                      {couponBusy ? '...' : 'Apply'}
                    </button>
                  </form>
                )}

                {couponFeedback && (
                  <p
                    className={`text-xs font-semibold ${
                      couponFeedback.type === 'success' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {couponFeedback.text}
                  </p>
                )}

                {summary.couponError && !couponFeedback && (
                  <p className="text-xs font-semibold text-amber-700">{summary.couponError}</p>
                )}

                {availableCoupons.length > 0 && !summary.appliedCoupon && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Available Offers
                    </p>
                    <div className="space-y-1.5">
                      {availableCoupons.slice(0, 3).map((coupon) => (
                        <button
                          key={coupon.code}
                          type="button"
                          onClick={() => handleApplyCouponSubmit(coupon.code)}
                          className="w-full text-left px-2.5 py-2 rounded-lg border border-dashed border-slate-300 hover:border-[#D7262E] hover:bg-red-50/40 transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-xs font-bold text-slate-900">{coupon.code}</span>
                            <p className="text-[11px] text-slate-500 truncate">{coupon.description}</p>
                          </div>
                          <span className="text-[11px] font-bold text-[#D7262E] shrink-0">Apply</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Price & Tax Summary Box */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                Order Summary
              </h3>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-3 text-slate-600">
                  <span>Subtotal ({summary.totalUnits} {summary.totalUnits === 1 ? 'unit' : 'units'})</span>
                  <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0" data-testid="cart-subtotal">
                    ₹{summary.subtotal.toLocaleString('en-IN')}
                  </span>
                </div>

                {summary.discountAmount > 0 && (
                  <div className="flex justify-between gap-3 text-emerald-700 font-semibold" data-testid="cart-discount-row">
                    <span>Coupon ({summary.appliedCoupon?.code})</span>
                    <span className="whitespace-nowrap shrink-0">- ₹{summary.discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {summary.discountAmount > 0 && (
                  <div className="flex justify-between gap-3 text-slate-600">
                    <span>Taxable Value</span>
                    <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                      ₹{summary.taxableAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-3 text-slate-600">
                  <span>Applicable GST</span>
                  <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0" data-testid="cart-gst">
                    ₹{summary.estimatedGst.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-slate-600">
                  <span>Industrial Freight</span>
                  <span className={`font-semibold whitespace-nowrap shrink-0 ${summary.shippingCharge === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                    {summary.shippingCharge === 0
                      ? 'FREE'
                      : `₹${summary.shippingCharge.toLocaleString('en-IN')}`}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline gap-3">
                  <div>
                    <div className="text-base font-bold text-slate-900">Total Payable</div>
                    <div className="text-[11px] text-slate-500">Inclusive of applicable GST</div>
                  </div>
                  <div className="text-2xl font-extrabold text-[#D7262E] whitespace-nowrap shrink-0" data-testid="cart-total-payable">
                    ₹{summary.totalPayable.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {belowMinOrder && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 font-semibold">
                  Minimum order value is ₹{minOrderAmount.toLocaleString('en-IN')} (excl. GST). Please add ₹
                  {(minOrderAmount - summary.subtotal).toLocaleString('en-IN')} more to proceed to checkout.
                </div>
              )}

              <button
                type="button"
                disabled={belowMinOrder}
                onClick={onProceedToCheckout}
                data-testid="proceed-to-checkout-btn"
                className="w-full py-3.5 px-5 bg-[#D7262E] hover:bg-[#B81E25] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                Proceed to Checkout
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onContinueShopping}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-lg transition-colors"
              >
                Continue Shopping
              </button>

              <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Server-verified pricing, live stock check & 100% GST Tax Invoice included.</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
