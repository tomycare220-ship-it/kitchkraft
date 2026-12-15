import React, { useEffect, useState } from 'react';
import {
  ShoppingCart,
  Clock,
  IndianRupee,
  Settings,
  Tag,
  ShieldAlert,
  RefreshCw,
  Eye,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Search,
  Lock,
} from 'lucide-react';
import { AdminCartAnalytics, AdminCustomerCartRow, CartCoupon } from '../../types';
import { api } from '../../utils/api';

interface CustomerCartAdminProps {
  onShowToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CustomerCartAdmin: React.FC<CustomerCartAdminProps> = ({ onShowToast }) => {
  const [analytics, setAnalytics] = useState<AdminCartAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'carts' | 'abandoned' | 'settings'>('carts');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerDataUnlocked, setCustomerDataUnlocked] = useState(false);

  // Settings Form State
  const [abandonedCartHours, setAbandonedCartHours] = useState(24);
  const [maxQuantityPerItem, setMaxQuantityPerItem] = useState(25);
  const [minOrderAmount, setMinOrderAmount] = useState(0);
  const [couponsEnabled, setCouponsEnabled] = useState(true);
  const [requireStockValidation, setRequireStockValidation] = useState(true);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(150000);
  const [standardShippingFee, setStandardShippingFee] = useState(3500);
  const [savingSettings, setSavingSettings] = useState(false);

  // Coupon Form State
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponDesc, setNewCouponDesc] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percentage' | 'flat'>('percentage');
  const [newCouponValue, setNewCouponValue] = useState(10);
  const [newCouponMinOrder, setNewCouponMinOrder] = useState(25000);
  const [newCouponMaxDiscount, setNewCouponMaxDiscount] = useState(25000);
  const [savingCoupon, setSavingCoupon] = useState(false);

  const loadAnalytics = async (auditLog = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminCartAnalytics(auditLog);
      setAnalytics(data);
      setAbandonedCartHours(data.settings.abandonedCartHours);
      setMaxQuantityPerItem(data.settings.maxQuantityPerItem);
      setMinOrderAmount(data.settings.minOrderAmount);
      setCouponsEnabled(data.settings.couponsEnabled);
      setRequireStockValidation(data.settings.requireStockValidation);
      setFreeShippingThreshold(data.shippingSettings.freeShippingThreshold);
      setStandardShippingFee(data.shippingSettings.standardShippingFee);
    } catch (err: any) {
      setError(err.message || 'Failed to load customer cart analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(false);
  }, []);

  const handleAuthorizedInspect = async () => {
    await loadAnalytics(true);
    setCustomerDataUnlocked(true);
    onShowToast?.('Authorized customer cart inspection logged to Audit Trail.', 'info');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.updateAdminCartSettings({
        abandonedCartHours: Number(abandonedCartHours),
        maxQuantityPerItem: Number(maxQuantityPerItem),
        minOrderAmount: Number(minOrderAmount),
        couponsEnabled,
        requireStockValidation,
        freeShippingThreshold: Number(freeShippingThreshold),
        standardShippingFee: Number(standardShippingFee),
      });
      setAnalytics((prev) =>
        prev ? { ...prev, settings: res.settings, shippingSettings: res.shippingSettings } : prev
      );
      onShowToast?.('Cart & checkout settings saved and logged to Audit Trail.', 'success');
      await loadAnalytics(false);
    } catch (err: any) {
      onShowToast?.(err.message || 'Failed to update cart settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;
    setSavingCoupon(true);
    try {
      const res = await api.saveAdminCoupon({
        code: newCouponCode.trim().toUpperCase(),
        description: newCouponDesc.trim(),
        discountType: newCouponType,
        value: Number(newCouponValue),
        minOrderAmount: Number(newCouponMinOrder),
        maxDiscountAmount: newCouponType === 'percentage' ? Number(newCouponMaxDiscount) || undefined : undefined,
        active: true,
      });
      setAnalytics((prev) => (prev ? { ...prev, coupons: res.coupons } : prev));
      setNewCouponCode('');
      setNewCouponDesc('');
      onShowToast?.(`Coupon ${res.coupon.code} saved.`, 'success');
    } catch (err: any) {
      onShowToast?.(err.message || 'Failed to save coupon.', 'error');
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCoupon = async (coupon: CartCoupon) => {
    try {
      const res = await api.saveAdminCoupon({
        ...coupon,
        active: !coupon.active,
      });
      setAnalytics((prev) => (prev ? { ...prev, coupons: res.coupons } : prev));
      onShowToast?.(`Coupon ${coupon.code} ${!coupon.active ? 'activated' : 'paused'}.`, 'info');
    } catch (err: any) {
      onShowToast?.(err.message || 'Failed to update coupon.', 'error');
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    try {
      const res = await api.deleteAdminCoupon(code);
      setAnalytics((prev) => (prev ? { ...prev, coupons: res.coupons } : prev));
      onShowToast?.(`Coupon ${code} deleted.`, 'info');
    } catch (err: any) {
      onShowToast?.(err.message || 'Failed to delete coupon.', 'error');
    }
  };

  const filterRows = (rows: AdminCustomerCartRow[]) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.customerName.toLowerCase().includes(q) ||
        r.customerEmail.toLowerCase().includes(q) ||
        (r.companyName || '').toLowerCase().includes(q) ||
        r.items.some((i) => i.productName.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q))
    );
  };

  const renderCartTable = (rows: AdminCustomerCartRow[], emptyLabel: string) => {
    if (!customerDataUnlocked) {
      return (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="max-w-lg mx-auto">
            <h4 className="text-base font-bold text-slate-900">
              Audit-Logged Customer Cart Access
            </h4>
            <p className="text-xs text-slate-600 mt-1">
              Customer shopping carts are private account records. Inspecting individual customer cart items requires explicit administrator confirmation and is recorded in the Security Audit Trail. Customer carts are strictly read-only from Admin to protect customer integrity.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAuthorizedInspect}
            data-testid="admin-unlock-customer-carts"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
          >
            <Eye className="w-4 h-4" />
            Inspect Customer Carts (Audit Logged)
          </button>
        </div>
      );
    }

    const filtered = filterRows(rows);
    if (filtered.length === 0) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {filtered.map((cart) => (
          <div
            key={cart.customerId}
            data-testid={`admin-cart-row-${cart.customerId}`}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm"
          >
            <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">{cart.customerName}</span>
                  {cart.companyName && (
                    <span className="text-xs text-slate-500 font-medium">({cart.companyName})</span>
                  )}
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                      cart.isAbandoned
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {cart.isAbandoned ? `Abandoned (${cart.idleHours}h idle)` : 'Active Cart'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-4 gap-y-1">
                  <span>{cart.customerEmail}</span>
                  <span>{cart.customerPhone}</span>
                  <span>Created: {new Date(cart.createdAt).toLocaleString('en-IN')}</span>
                  <span>Last Updated: {new Date(cart.updatedAt).toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-xs text-slate-500">
                  {cart.totalUnits} {cart.totalUnits === 1 ? 'Unit' : 'Units'} • {cart.itemCount}{' '}
                  {cart.itemCount === 1 ? 'Product' : 'Products'}
                </div>
                <div className="text-base font-extrabold text-[#D7262E]">
                  ₹{cart.estimatedPayable.toLocaleString('en-IN')}
                </div>
                {cart.couponCode && (
                  <div className="text-[11px] font-mono font-bold text-emerald-700">
                    Coupon: {cart.couponCode}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/60 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-100">
                  <tr>
                    <th className="px-5 py-2.5">Product</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5 text-center">Qty</th>
                    <th className="px-4 py-2.5 text-right">Unit Price</th>
                    <th className="px-4 py-2.5 text-right">Line Subtotal</th>
                    <th className="px-5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cart.items.map((item) => (
                    <tr key={item.productId}>
                      <td className="px-5 py-2.5">
                        <div className="font-semibold text-slate-900">{item.productName}</div>
                        <div className="text-[11px] font-mono text-slate-400">{item.sku}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{item.categoryName}</td>
                      <td className="px-4 py-2.5 text-center font-bold text-slate-900">{item.quantity}</td>
                      <td className="px-4 py-2.5 text-right text-slate-700">
                        ₹{item.unitPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                        ₹{item.lineTotal.toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {item.available ? (
                          <span className="text-emerald-700 font-semibold">Purchasable</span>
                        ) : (
                          <span className="text-amber-700 font-semibold">Unavailable / Quote Only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6" data-testid="admin-customer-cart-module">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <ShoppingCart className="w-6 h-6 text-[#D7262E]" />
            Customer Cart Management
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor customer-wise saved carts, review abandoned cart reports, and manage checkout & coupon settings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAnalytics(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Analytics
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      {analytics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Active Customer Carts</span>
              <ShoppingCart className="w-4 h-4 text-[#D7262E]" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              {analytics.summary.activeCartsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {analytics.summary.totalUnitsInCarts} total equipment units saved
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Abandoned Carts (&ge;{analytics.settings.abandonedCartHours}h)</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-2">
              {analytics.summary.abandonedCartsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              ₹{analytics.summary.abandonedPotentialRevenue.toLocaleString('en-IN')} pending recovery
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Potential Cart Pipeline</span>
              <IndianRupee className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              ₹{analytics.summary.totalPotentialRevenue.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Avg cart: ₹{analytics.summary.averageCartValue.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Active Promo Coupons</span>
              <Tag className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              {analytics.coupons.filter((c) => c.active).length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {analytics.settings.couponsEnabled ? 'Coupons enabled at checkout' : 'Coupons currently paused'}
            </div>
          </div>
        </div>
      )}

      {/* Privacy Notice */}
      <div className="bg-slate-900 text-slate-200 rounded-xl px-4 py-3 flex items-center gap-3 text-xs">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          <strong>Customer Cart Privacy Enforced:</strong> Carts are isolated per authenticated customer account. Admin inspection is read-only and audit-logged; administrators cannot tamper with a customer&apos;s private cart lines.
        </span>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('carts')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'carts'
                ? 'bg-[#D7262E] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Customer-Wise Carts ({analytics?.carts.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('abandoned')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'abandoned'
                ? 'bg-[#D7262E] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Abandoned Cart Reports ({analytics?.abandonedCarts.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'settings'
                ? 'bg-[#D7262E] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            Cart, Checkout & Coupon Settings
          </button>
        </div>

        {(activeTab === 'carts' || activeTab === 'abandoned') && customerDataUnlocked && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, email, SKU..."
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D7262E]/25"
            />
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'carts' &&
        renderCartTable(
          analytics?.carts || [],
          'No customers currently have items in their shopping cart.'
        )}

      {activeTab === 'abandoned' &&
        renderCartTable(
          analytics?.abandonedCarts || [],
          `No carts have been inactive for more than ${analytics?.settings.abandonedCartHours || 24} hours.`
        )}

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Cart & Checkout Policy Form */}
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Settings className="w-4 h-4 text-[#D7262E]" />
              Cart & Checkout Validation Settings
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Abandoned Cart Threshold (Hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={abandonedCartHours}
                  onChange={(e) => setAbandonedCartHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Max Quantity Per Product
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxQuantityPerItem}
                  onChange={(e) => setMaxQuantityPerItem(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Minimum Order Value (₹ Excl. GST)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={minOrderAmount}
                  onChange={(e) => setMinOrderAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Free Freight Threshold (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={freeShippingThreshold}
                  onChange={(e) => setFreeShippingThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Standard Freight Fee (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={standardShippingFee}
                  onChange={(e) => setStandardShippingFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={couponsEnabled}
                  onChange={(e) => setCouponsEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-[#D7262E] focus:ring-[#D7262E]"
                />
                <span>Enable Promotional Coupons in Customer My Cart</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireStockValidation}
                  onChange={(e) => setRequireStockValidation(e.target.checked)}
                  className="rounded border-slate-300 text-[#D7262E] focus:ring-[#D7262E]"
                />
                <span>Enforce Server-Side Ready Stock Validation on In-Stock Items</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 bg-[#D7262E] hover:bg-[#B81E25] text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors disabled:opacity-50"
            >
              {savingSettings ? 'Saving Settings...' : 'Save Cart & Checkout Settings'}
            </button>
          </form>

          {/* Coupons Manager */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Tag className="w-4 h-4 text-[#D7262E]" />
              Promotional Coupons & Discounts
            </h3>

            <form onSubmit={handleSaveCoupon} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g. HOTEL15)"
                  className="px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg bg-white"
                />
                <select
                  value={newCouponType}
                  onChange={(e) => setNewCouponType(e.target.value as 'percentage' | 'flat')}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="flat">Flat Amount (₹)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={newCouponValue}
                  onChange={(e) => setNewCouponValue(Number(e.target.value))}
                  placeholder={newCouponType === 'percentage' ? 'Discount %' : 'Flat ₹ Off'}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
                <input
                  type="number"
                  min={0}
                  value={newCouponMinOrder}
                  onChange={(e) => setNewCouponMinOrder(Number(e.target.value))}
                  placeholder="Min Order (₹)"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              {newCouponType === 'percentage' && (
                <input
                  type="number"
                  min={0}
                  value={newCouponMaxDiscount}
                  onChange={(e) => setNewCouponMaxDiscount(Number(e.target.value))}
                  placeholder="Max Discount Cap (₹)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              )}
              <input
                type="text"
                value={newCouponDesc}
                onChange={(e) => setNewCouponDesc(e.target.value)}
                placeholder="Offer description shown to customers"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="submit"
                disabled={savingCoupon}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingCoupon ? 'Saving...' : 'Create / Update Coupon'}
              </button>
            </form>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(analytics?.coupons || []).map((coupon) => (
                <div
                  key={coupon.code}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-white"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-slate-900">{coupon.code}</span>
                      <span className="text-[11px] font-bold text-[#D7262E]">
                        {coupon.discountType === 'percentage'
                          ? `${coupon.value}% OFF`
                          : `₹${coupon.value.toLocaleString('en-IN')} OFF`}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          coupon.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {coupon.active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">{coupon.description}</p>
                    <p className="text-[10px] text-slate-400">
                      Min order: ₹{coupon.minOrderAmount.toLocaleString('en-IN')}
                      {coupon.maxDiscountAmount
                        ? ` • Max cap: ₹${coupon.maxDiscountAmount.toLocaleString('en-IN')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleCoupon(coupon)}
                      className="px-2.5 py-1 text-[11px] font-bold border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700"
                    >
                      {coupon.active ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCoupon(coupon.code)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                      title="Delete coupon"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
