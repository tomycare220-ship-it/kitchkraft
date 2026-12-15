import React, { useState, useEffect } from 'react';
import {
  Heart,
  GitCompare,
  Users,
  Sliders,
  Save,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Search,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { WishlistCompareAnalytics, UserSession } from '../../types';
import { api } from '../../utils/api';

interface WishlistCompareAdminProps {
  currentUser: UserSession;
  onSettingsUpdated?: (maxCompareItems: number) => void;
}

export const WishlistCompareAdmin: React.FC<WishlistCompareAdminProps> = ({
  currentUser,
  onSettingsUpdated,
}) => {
  const [analytics, setAnalytics] = useState<WishlistCompareAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Editable comparison settings
  const [maxCompareItems, setMaxCompareItems] = useState<number>(4);
  const [allowCrossCategory, setAllowCrossCategory] = useState<boolean>(true);
  const [savingSettings, setSavingSettings] = useState(false);

  // Filters
  const [productSearch, setProductSearch] = useState('');
  const [showCustomerInspector, setShowCustomerInspector] = useState(false);

  const loadAnalytics = async (auditLog = false) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await api.getAdminWishlistCompareAnalytics(auditLog);
      setAnalytics(data);
      setMaxCompareItems(data.settings.maxCompareItems);
      setAllowCrossCategory(data.settings.allowCrossCategory);
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load Wishlist & Compare analytics. Ensure you are logged in as an authorized administrator.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(false);
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const updated = await api.updateAdminCompareSettings({
        maxCompareItems,
        allowCrossCategory,
      });
      setMaxCompareItems(updated.maxCompareItems);
      setAllowCrossCategory(updated.allowCrossCategory);
      if (onSettingsUpdated) onSettingsUpdated(updated.maxCompareItems);
      setSuccessMsg(`Comparison settings saved: maximum ${updated.maxCompareItems} products per comparison (logged in Audit Trail).`);
      await loadAnalytics(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update comparison settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleInspectCustomers = async () => {
    if (!showCustomerInspector) {
      setShowCustomerInspector(true);
      await loadAnalytics(true);
    } else {
      setShowCustomerInspector(false);
    }
  };

  const filteredPopularity = (analytics?.popularityReport || []).filter((row) => {
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      row.productName.toLowerCase().includes(q) ||
      row.sku.toLowerCase().includes(q) ||
      row.categoryName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 mb-0.5">
            Customer Management &rsaquo; Wishlist &amp; Compare Management
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Wishlist &amp; Product Comparison Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track product demand signals from customer wishlists, inspect side-by-side comparison trends, and configure comparison limits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAnalytics(false)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shadow-2xs cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Report</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="text-emerald-700 font-bold hover:text-emerald-900"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Total Wishlist Additions</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-rose-100" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {analytics?.summary.totalWishlistAdditions ?? 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Across {analytics?.summary.uniqueWishlistedProducts ?? 0} unique equipment models
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Active Wishlist Customers</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {analytics?.summary.activeWishlistCustomers ?? 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Authenticated customer accounts</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Active Compare Selections</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <GitCompare className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {analytics?.summary.totalCompareEntries ?? 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            From {analytics?.summary.activeCompareCustomers ?? 0} comparing buyers
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Configured Compare Limit</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {analytics?.summary.maxCompareItems ?? maxCompareItems} Products
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Updated by {analytics?.settings.updatedBy || 'System'}
          </p>
        </div>
      </div>

      {/* Comparison Settings Panel + Privacy Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#1e3a8a]" />
              <h2 className="text-sm font-black text-slate-900">Comparison Engine Settings</h2>
            </div>
            <span className="text-[10px] font-bold uppercase text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
              Audit Logged
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label
                htmlFor="admin-max-compare-limit"
                className="block font-bold text-slate-700 mb-1.5"
              >
                Maximum Products Per Comparison
              </label>
              <select
                id="admin-max-compare-limit"
                value={maxCompareItems}
                onChange={(e) => setMaxCompareItems(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 focus:ring-2 focus:ring-blue-600"
              >
                <option value={2}>2 Products (Compact)</option>
                <option value={3}>3 Products (Standard)</option>
                <option value={4}>4 Products (Recommended Default)</option>
                <option value={5}>5 Products (Extended)</option>
                <option value={6}>6 Products (Maximum Matrix)</option>
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                Enforced on backend API and customer profile compare table.
              </p>
            </div>

            <div className="flex flex-col justify-center">
              <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowCrossCategory}
                  onChange={(e) => setAllowCrossCategory(e.target.checked)}
                  className="mt-0.5 rounded text-blue-700 w-4 h-4"
                />
                <span>
                  <span className="block font-bold text-slate-800">Allow Cross-Category Comparison</span>
                  <span className="block text-[11px] text-slate-500">
                    Let buyers compare equipment across commercial kitchen, ice cream, and industrial machinery lines.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              Signed in as: <strong className="text-slate-700">{currentUser.name}</strong> ({currentUser.role})
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingSettings ? 'Saving...' : 'Save Comparison Settings'}</span>
            </button>
          </div>
        </form>

        {/* Data Privacy & Ownership Governance Card */}
        <div className="lg:col-span-5 bg-slate-900 text-white rounded-2xl p-6 shadow-2xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              Customer Privacy Governance
            </div>
            <h3 className="text-sm font-black">Private Customer Wishlists Are Protected</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every wishlist and comparison record is bound to the authenticated customer&apos;s server-verified session token. Administrators can view aggregated demand reports and perform audited read-only inspections, but cannot arbitrarily alter a customer&apos;s private wishlist.
            </p>
          </div>

          <button
            type="button"
            onClick={handleInspectCustomers}
            className="w-full py-2.5 px-4 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {showCustomerInspector
                ? 'Hide Customer-Specific Activity'
                : 'Inspect Customer Wishlist Activity (Audit Logged)'}
            </span>
          </button>
        </div>
      </div>

      {/* Product Popularity Report Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#1e3a8a]" />
              <span>Product Popularity Report (Wishlist &amp; Compare Demand)</span>
            </h2>
            <p className="text-[11px] text-slate-500">
              Ranked by total customer wishlist additions and active product comparison counts.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="text"
              placeholder="Filter by product, SKU, category..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-600"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Product &amp; SKU</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-center">Wishlist Additions</th>
                <th className="py-3 px-4 text-center">Active Comparisons</th>
                <th className="py-3 px-4 text-center">Demand Score</th>
                <th className="py-3 px-4 text-right">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPopularity.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No customer wishlist or comparison activity recorded yet. Once logged-in customers shortlist or compare products, popularity metrics appear here automatically.
                  </td>
                </tr>
              ) : (
                filteredPopularity.map((row) => (
                  <tr key={row.productId} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{row.productName}</div>
                      <div className="text-[10px] font-mono text-slate-400">{row.sku}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{row.categoryName}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {row.price > 0 ? `₹${row.price.toLocaleString('en-IN')}` : 'Quote'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold">
                        <Heart className="w-3 h-3 fill-rose-500" />
                        {row.wishlistCount}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold">
                        <GitCompare className="w-3 h-3" />
                        {row.compareCount}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-black text-slate-900">
                      {row.totalInterestScore}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {row.availability}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audited Customer-Specific Activity Inspector (Read-Only) */}
      {showCustomerInspector && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Customer-Specific Wishlist &amp; Comparison Activity (Read-Only)
              </h2>
              <p className="text-[11px] text-slate-500">
                Access recorded in System Audit Logs for administrator {currentUser.name}.
              </p>
            </div>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              Read-Only • Privacy Protected
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Wishlisted Equipment</th>
                  <th className="py-3 px-4">Compared Equipment</th>
                  <th className="py-3 px-4 text-right">Last Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(analytics?.customerActivities || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No customer-specific wishlist or comparison records exist yet.
                    </td>
                  </tr>
                ) : (
                  analytics!.customerActivities.map((cust) => (
                    <tr key={cust.customerId} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{cust.customerName}</div>
                        <div className="text-[11px] text-slate-500">{cust.companyName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{cust.customerEmail}</div>
                        <div className="text-[11px] text-slate-400">{cust.customerPhone}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-rose-700 block mb-1">
                          {cust.wishlistCount} saved
                        </span>
                        <div className="text-[11px] text-slate-600 space-y-0.5">
                          {cust.wishlistProductNames.slice(0, 4).map((name, i) => (
                            <div key={i} className="truncate max-w-[220px]">• {name}</div>
                          ))}
                          {cust.wishlistProductNames.length > 4 && (
                            <div className="text-slate-400">+{cust.wishlistProductNames.length - 4} more</div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-blue-700 block mb-1">
                          {cust.compareCount} comparing
                        </span>
                        <div className="text-[11px] text-slate-600 space-y-0.5">
                          {cust.compareProductNames.map((name, i) => (
                            <div key={i} className="truncate max-w-[220px]">• {name}</div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(cust.lastActivityAt).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
