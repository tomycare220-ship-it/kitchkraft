import React from 'react';
import {
  Heart,
  GitCompare,
  ShoppingCart,
  Eye,
  MessageSquare,
  CheckCircle2,
  Wrench,
} from 'lucide-react';
import { Product } from '../../types';
import {
  formatMachinePrice,
  getEnteredSpecifications,
  isPriceOnRequest,
} from '../../utils/customFabrication';

interface CustomFabricationCardProps {
  product: Product;
  isWishlisted: boolean;
  isCompared: boolean;
  onViewDetails: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  onToggleCompare: (product: Product) => void;
  onSendEnquiry: (product: Product) => void;
}

export const CustomFabricationCard: React.FC<CustomFabricationCardProps> = ({
  product,
  isWishlisted,
  isCompared,
  onViewDetails,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onSendEnquiry,
}) => {
  const priceOnRequest = isPriceOnRequest(product);
  const formattedPrice = formatMachinePrice(product);
  const enteredSpecs = getEnteredSpecifications(product).slice(0, 3);
  const primaryImage = product.images && product.images.length > 0 ? product.images[0] : '';
  const summaryText = product.shortDescription?.trim() || product.description;

  const availabilityLabel = product.availability || 'Made to Order';
  const availabilityClasses =
    availabilityLabel === 'In Stock'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : availabilityLabel === 'Out of Stock'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-blue-50 text-blue-800 border-blue-200';

  return (
    <article
      data-testid={`cf-card-${product.id}`}
      className="kk-3d-card group bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden"
    >
      {/* Image & Quick Floating Wishlist/Compare Actions */}
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden border-b border-slate-100">
        {primaryImage ? (
          <img
            src={primaryImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onClick={() => onViewDetails(product)}
            className="kk-3d-img w-full h-full object-contain bg-slate-50 p-2 cursor-pointer"
          />
        ) : (
          <div
            onClick={() => onViewDetails(product)}
            className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center cursor-pointer"
          >
            <Wrench className="w-10 h-10 text-slate-300" />
            <span className="text-xs font-semibold text-slate-500">
              Machine Photograph Pending Admin Upload
            </span>
          </div>
        )}

        {/* Top Left Availability Tag */}
        <div className="absolute top-3 left-3 z-10">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold border shadow-2xs backdrop-blur-xs ${availabilityClasses}`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>{availabilityLabel}</span>
          </span>
        </div>

        {/* Top Right Wishlist & Compare Controls */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleWishlist(product)}
            aria-label={
              isWishlisted
                ? `Remove ${product.name} from wishlist`
                : `Add ${product.name} to wishlist`
            }
            aria-pressed={isWishlisted}
            title={isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}
            className={`kk-3d-icon-btn w-8 h-8 rounded-lg flex items-center justify-center border shadow-xs cursor-pointer ${
              isWishlisted
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white/95 text-slate-600 border-slate-200 hover:text-rose-600 hover:border-rose-300'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-white' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onToggleCompare(product)}
            aria-label={
              isCompared
                ? `Remove ${product.name} from compare`
                : `Compare ${product.name}`
            }
            aria-pressed={isCompared}
            title={isCompared ? 'Added to Compare' : 'Compare Machine'}
            className={`kk-3d-icon-btn w-8 h-8 rounded-lg flex items-center justify-center border shadow-xs cursor-pointer ${
              isCompared
                ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]'
                : 'bg-white/95 text-slate-600 border-slate-200 hover:text-[#1e3a8a] hover:border-blue-300'
            }`}
          >
            <GitCompare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
            <span className="truncate">{product.subcategory || 'Custom Fabrication'}</span>
            <span className="font-mono text-slate-400 shrink-0">{product.sku}</span>
          </div>

          <h3 className="text-base font-black text-slate-900 leading-snug group-hover:text-[#1e3a8a] transition-colors">
            <button
              type="button"
              onClick={() => onViewDetails(product)}
              className="text-left hover:underline cursor-pointer"
            >
              {product.name}
            </button>
          </h3>

          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
            {summaryText}
          </p>

          {/* Specifications Preview (strictly admin-entered only; never fabricated) */}
          {enteredSpecs.length > 0 ? (
            <dl className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
              {enteredSpecs.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-slate-500 font-medium truncate">{label}:</dt>
                  <dd className="text-slate-800 font-semibold text-right truncate">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>Capacity &amp; Specs</span>
              <span className="font-semibold text-slate-700">Custom-built to order</span>
            </div>
          )}
        </div>

        {/* Price & Actions Footer */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              {priceOnRequest ? (
                <div className="text-sm font-extrabold text-[#1e3a8a]">Price on Request</div>
              ) : (
                <div className="flex items-baseline gap-2">
                  <span className="kk-price text-lg font-extrabold text-slate-900">{formattedPrice}</span>
                  {product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price && (
                    <span className="kk-price text-xs text-slate-400 line-through font-mono">
                      ₹{product.price.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              )}
              <span className="text-[10px] text-slate-500">
                {priceOnRequest ? 'Factory quotation on capacity' : `+ ${product.gstRate || 18}% GST extra`}
              </span>
            </div>

            {product.models && product.models.length > 0 && (
              <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                {product.models.length} {product.models.length === 1 ? 'Model' : 'Models'}
              </span>
            )}
          </div>

          {/* Primary E-Commerce Action Row */}
          <div className="grid grid-cols-2 gap-2">
            {priceOnRequest ? (
              <button
                type="button"
                onClick={() => onSendEnquiry(product)}
                aria-label={`Request quote for ${product.name}`}
                className="kk-3d-btn py-2 px-3 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Request Quote</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onAddToCart(product)}
                aria-label={`Add ${product.name} to cart`}
                className="kk-3d-btn py-2 px-3 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span>Add to Cart</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onViewDetails(product)}
              aria-label={`View details for ${product.name}`}
              className="kk-3d-btn py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>View Details</span>
            </button>
          </div>

          {/* Secondary Enquiry + Explicit Compare Button Row */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSendEnquiry(product)}
              aria-label={`Send enquiry for ${product.name}`}
              className="kk-3d-btn py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Send Enquiry</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleCompare(product)}
              aria-label={
                isCompared
                  ? `Remove ${product.name} from comparison`
                  : `Add ${product.name} to compare`
              }
              className={`kk-3d-btn py-2 px-3 text-xs font-bold rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer ${
                isCompared
                  ? 'bg-blue-50 text-[#1e3a8a] border-blue-300'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5 shrink-0" />
              <span>{isCompared ? 'Compared' : 'Compare'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
