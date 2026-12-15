import React from 'react';
import {
  Heart,
  ShoppingCart,
  GitCompare,
  Trash2,
  Eye,
  FileText,
  ArrowRight,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { Product } from '../../types';
import { resolveIceCreamImage } from '../../utils/iceCreamImages';

interface WishlistItemRecord {
  id: string;
  productId: string;
  addedAt: string;
  product: Product;
}

interface WishlistSectionProps {
  items: WishlistItemRecord[];
  compareIds: string[];
  loading?: boolean;
  onAddToCart: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  onViewProductDetails: (product: Product) => void;
  onRemoveFromWishlist: (productId: string) => void;
  onToggleCompare: (product: Product) => void;
  onBrowseCatalog: () => void;
}

export const WishlistSection: React.FC<WishlistSectionProps> = ({
  items,
  compareIds,
  loading = false,
  onAddToCart,
  onRequestQuote,
  onViewProductDetails,
  onRemoveFromWishlist,
  onToggleCompare,
  onBrowseCatalog,
}) => {
  if (loading) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Loading your saved Wishlist equipment...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-600 fill-rose-600" />
            <span>My Wishlist</span>
            <span className="text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
              {items.length} {items.length === 1 ? 'Item' : 'Items'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Your saved commercial kitchen equipment and industrial machinery synced to your account.
          </p>
        </div>

        <button
          type="button"
          onClick={onBrowseCatalog}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
        >
          <span>Browse More Equipment</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="py-14 px-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto border border-rose-200">
            <Heart className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">Your Wishlist is Empty</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click the Heart icon on any commercial kitchen machine, ice cream plant unit, or industrial equipment card to shortlist it for later purchase or quotation.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            <span>Explore Equipment Catalog</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {items.map(({ id, product, addedAt }) => {
            const isCompared = compareIds.includes(product.id);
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

            const availability =
              product.availability || (product.stockQuantity > 0 ? 'In Stock' : 'Made to Order');

            const imageSrc =
              product.categoryId === 'ice-cream-machine'
                ? resolveIceCreamImage(product, 0)
                : product.images?.[0] || '';

            return (
              <div
                key={id}
                className="bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all flex flex-col overflow-hidden"
              >
                {/* Product Image */}
                <div
                  onClick={() => onViewProductDetails(product)}
                  className="relative h-44 bg-slate-100 overflow-hidden cursor-pointer border-b border-slate-100"
                >
                  {imageSrc ? (
                    <img
                      src={imageSrc}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                      <Package className="w-8 h-8 mb-1" />
                      <span className="text-[11px] font-semibold">No Photo Available</span>
                    </div>
                  )}

                  <span
                    className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-2xs ${
                      availability === 'In Stock'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {availability}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFromWishlist(product.id);
                    }}
                    title="Remove from Wishlist"
                    aria-label={`Remove ${product.name} from Wishlist`}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 hover:bg-rose-600 text-slate-500 hover:text-white border border-slate-200 hover:border-rose-600 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Details */}
                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                    <span className="font-bold uppercase text-blue-700 truncate">{product.categoryName}</span>
                    <span className="font-mono text-slate-400 shrink-0 ml-2">{product.sku}</span>
                  </div>

                  <h3
                    onClick={() => onViewProductDetails(product)}
                    className="font-bold text-slate-900 text-sm line-clamp-2 hover:text-blue-700 cursor-pointer leading-snug"
                  >
                    {product.name}
                  </h3>

                  <div className="mt-2 flex items-baseline justify-between">
                    {isPriceOnRequest ? (
                      <div>
                        <span className="text-sm font-black text-blue-700">Price on Request</span>
                        <span className="block text-[10px] text-slate-400">Custom Engineering Quote</span>
                      </div>
                    ) : (
                      <div>
                        <span className="text-lg font-black text-slate-900">
                          ₹{effectivePrice.toLocaleString('en-IN')}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          + {product.gstRate || 18}% GST Applicable
                        </span>
                      </div>
                    )}
                    <span className="text-[10px] text-slate-400">
                      Saved {new Date(addedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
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

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleCompare(product)}
                        className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          isCompared
                            ? 'bg-blue-50 border-blue-300 text-blue-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-700'
                        }`}
                      >
                        <GitCompare className="w-3.5 h-3.5" />
                        <span>{isCompared ? 'Comparing' : 'Compare'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onViewProductDetails(product)}
                        className="py-1.5 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
