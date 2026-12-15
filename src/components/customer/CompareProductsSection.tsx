import React, { useMemo } from 'react';
import {
  GitCompare,
  Trash2,
  ShoppingCart,
  Eye,
  Heart,
  FileText,
  ArrowRight,
  X,
  Package,
  AlertCircle,
} from 'lucide-react';
import { Product } from '../../types';
import { buildStrictComparisonRows } from '../../utils/wishlistCompare';
import { resolveIceCreamImage } from '../../utils/iceCreamImages';

interface CompareProductsSectionProps {
  products: Product[];
  maxCompareItems: number;
  wishlistIds: string[];
  loading?: boolean;
  onRemoveFromCompare: (productId: string) => void;
  onClearCompare: () => void;
  onAddToCart: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  onViewProductDetails: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  onBrowseCatalog: () => void;
}

export const CompareProductsSection: React.FC<CompareProductsSectionProps> = ({
  products,
  maxCompareItems,
  wishlistIds,
  loading = false,
  onRemoveFromCompare,
  onClearCompare,
  onAddToCart,
  onRequestQuote,
  onViewProductDetails,
  onToggleWishlist,
  onBrowseCatalog,
}) => {
  // Strictly build rows ONLY from actual admin-entered fields present on the compared products
  const comparisonRows = useMemo(() => buildStrictComparisonRows(products), [products]);

  if (loading) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Loading your product comparison matrix...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2 flex-wrap">
            <GitCompare className="w-5 h-5 text-[#1e3a8a]" />
            <span>Compare Products</span>
            <span className="text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-0.5 rounded-full">
              {products.length} / {maxCompareItems} Selected
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Side-by-side comparison of verified technical specifications, pricing, and availability.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {products.length > 0 && (
            <button
              type="button"
              onClick={onClearCompare}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All Comparisons</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
          >
            <span>Add Equipment</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="py-14 px-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-3">
          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center mx-auto border border-blue-200">
            <GitCompare className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">No Products Selected for Comparison</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click the Compare icon on up to {maxCompareItems} products across Commercial Kitchen Equipment, Ice Cream Plant Machinery, or Industrial Machinery to inspect specifications side by side.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <span>Browse Equipment to Compare</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <>
          {products.length === 1 && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-blue-700 shrink-0" />
                <span>
                  Add 1 to {maxCompareItems - 1} more products from the catalog to compare dimensions, capacity, motor power, and pricing side-by-side.
                </span>
              </div>
              <button
                type="button"
                onClick={onBrowseCatalog}
                className="text-xs font-bold text-blue-800 underline shrink-0 cursor-pointer"
              >
                Add More
              </button>
            </div>
          )}

          {/* Mobile Horizontal Scroll Hint */}
          {products.length > 1 && (
            <div className="sm:hidden flex items-center justify-between text-[11px] font-semibold text-blue-800 bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2">
              <span>Comparing {products.length} products side-by-side</span>
              <span className="inline-flex items-center gap-1 text-blue-700">
                Swipe table <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          )}

          {/* Horizontally Scrollable Side-by-Side Comparison Matrix */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] sm:min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70">
                    <th className="w-28 min-w-[112px] sm:w-44 sm:min-w-[160px] p-2.5 sm:p-4 align-bottom font-bold text-slate-500 uppercase tracking-wider text-[10px] border-r border-slate-200 bg-slate-50 sticky left-0 z-10">
                      Specification / Attribute
                    </th>
                    {products.map((product) => {
                      const isWishlisted = wishlistIds.includes(product.id);
                      const isPriceOnRequest =
                        Boolean(product.isQuotationOnly) ||
                        product.purchaseMode === 'price_on_request' ||
                        product.purchaseMode === 'request_quote' ||
                        !product.price ||
                        product.price <= 0;

                      const effectivePrice =
                        !isPriceOnRequest && product.discountPrice && product.discountPrice > 0
                          ? product.discountPrice
                          : product.discountPercent
                          ? Math.round(product.price * (1 - product.discountPercent / 100))
                          : product.price;

                      const imageSrc =
                        product.categoryId === 'ice-cream-machine'
                          ? resolveIceCreamImage(product, 0)
                          : product.images?.[0] || '';

                      return (
                        <th
                          key={product.id}
                          className="p-3 sm:p-4 align-top min-w-[196px] sm:min-w-[230px] max-w-[280px] border-r last:border-r-0 border-slate-200 bg-white font-normal"
                        >
                          <div className="relative space-y-3">
                            {/* Remove button */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase text-blue-700 truncate">
                                {product.categoryName}
                              </span>
                              <button
                                type="button"
                                onClick={() => onRemoveFromCompare(product.id)}
                                title="Remove from Compare"
                                aria-label={`Remove ${product.name} from Compare`}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Photo */}
                            <div
                              onClick={() => onViewProductDetails(product)}
                              className="h-36 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden cursor-pointer"
                            >
                              {imageSrc ? (
                                <img
                                  src={imageSrc}
                                  alt={product.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover object-center hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400">
                                  <Package className="w-7 h-7" />
                                </div>
                              )}
                            </div>

                            {/* Title */}
                            <h3
                              onClick={() => onViewProductDetails(product)}
                              className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 hover:text-blue-700 cursor-pointer min-h-[2.5rem]"
                            >
                              {product.name}
                            </h3>

                            {/* Price */}
                            <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-100">
                              {isPriceOnRequest ? (
                                <div className="text-xs font-black text-blue-800">Price on Request</div>
                              ) : (
                                <>
                                  <div className="text-base font-black text-slate-900">
                                    ₹{effectivePrice.toLocaleString('en-IN')}
                                  </div>
                                  {product.gstRate > 0 && (
                                    <div className="text-[10px] text-slate-500">
                                      + {product.gstRate}% GST
                                    </div>
                                  )}
                                </>
                              )}
                            </div>

                            {/* Primary Action + Utility Row */}
                            <div className="space-y-1.5">
                              {isPriceOnRequest ? (
                                <button
                                  type="button"
                                  onClick={() => onRequestQuote(product)}
                                  className="w-full py-2 px-3 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Request Quote</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onAddToCart({ ...product, price: effectivePrice })}
                                  className="w-full py-2 px-3 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <ShoppingCart className="w-3.5 h-3.5" />
                                  <span>Add to Cart</span>
                                </button>
                              )}

                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onViewProductDetails(product)}
                                  className="py-1.5 px-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Details</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onToggleWishlist(product)}
                                  className={`py-1.5 px-2 border rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                                    isWishlisted
                                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                                      : 'bg-white border-slate-200 text-slate-600 hover:text-rose-600'
                                  }`}
                                >
                                  <Heart className={`w-3 h-3 ${isWishlisted ? 'fill-rose-600 text-rose-600' : ''}`} />
                                  <span>{isWishlisted ? 'Saved' : 'Save'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {comparisonRows.map((row, rowIdx) => (
                    <tr
                      key={row.key}
                      className={rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                    >
                      <td className="p-2.5 sm:p-3.5 font-bold text-slate-700 border-r border-slate-200 align-top bg-slate-50/90 sticky left-0 z-10 text-[11px] sm:text-xs">
                        {row.label}
                      </td>
                      {row.values.map((val, colIdx) => (
                        <td
                          key={`${row.key}-${colIdx}`}
                          className="p-2.5 sm:p-3.5 text-slate-700 border-r last:border-r-0 border-slate-100 align-top leading-relaxed"
                        >
                          {val !== null ? (
                            <span className={row.key === 'availability' ? 'font-bold text-emerald-700' : ''}>
                              {val}
                            </span>
                          ) : (
                            <span className="text-slate-300 select-none">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Showing only verified specifications entered in the KitchKraft product database. Cells marked &ldquo;—&rdquo; indicate an optional attribute not specified for that machine.
          </p>
        </>
      )}
    </div>
  );
};
