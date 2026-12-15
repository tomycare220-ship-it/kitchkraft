import React, { useState } from 'react';
import { ShoppingCart, Eye, FileText, Check, Wrench, Sparkles, ImageOff, Heart, GitCompare } from 'lucide-react';
import { Product } from '../../types';
import {
  getBrochureProductImage,
  getExactBrochureProductImage,
  INDUSTRIAL_MACHINERY_FALLBACK_IMAGE,
} from '../../utils/brochureProductImages';

interface IndustrialMachineCardProps {
  product: Product;
  onAddToCart: (product: Product, quantity?: number) => void;
  onViewDetails: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  isWishlisted?: boolean;
  isCompared?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

export const IndustrialMachineCard: React.FC<IndustrialMachineCardProps> = ({
  product,
  onAddToCart,
  onViewDetails,
  onRequestQuote,
  isWishlisted = false,
  isCompared = false,
  onToggleWishlist,
  onToggleCompare,
}) => {
  const [imageStage, setImageStage] = useState(0);
  const [addedAnimation, setAddedAnimation] = useState(false);

  // Pricing calculations
  const effectivePrice = product.discountPrice !== undefined && product.discountPrice > 0
    ? product.discountPrice
    : product.discountPercent
    ? Math.round(product.price * (1 - product.discountPercent / 100))
    : product.price;

  const hasDiscount = (product.discountPrice !== undefined && product.discountPrice < product.price) ||
    Boolean(product.discountPercent && product.discountPercent > 0);

  const isPriceOnRequest = product.purchaseMode === 'price_on_request' ||
    product.purchaseMode === 'request_quote' ||
    product.isQuotationOnly ||
    !product.price ||
    product.price <= 0;

  const availability = product.availability || (product.stockQuantity > 0 ? 'In Stock' : 'Made to Order');

  const handleCartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPriceOnRequest) {
      onRequestQuote(product);
      return;
    }
    onAddToCart(product, 1);
    setAddedAnimation(true);
    setTimeout(() => setAddedAnimation(false), 1200);
  };

  const hasExactPhoto = Boolean(getExactBrochureProductImage(product.name));
  const primaryImage = getBrochureProductImage(product.name, product.categoryId);
  const fallbackImage = INDUSTRIAL_MACHINERY_FALLBACK_IMAGE;
  const imageSource =
    imageStage === 0 ? primaryImage || fallbackImage : imageStage === 1 ? fallbackImage : null;

  const handleImageError = () => {
    if (imageStage === 0 && primaryImage && primaryImage !== fallbackImage) {
      setImageStage(1);
      return;
    }
    setImageStage(2);
  };

  return (
    <div
      onClick={() => onViewDetails(product)}
      className="kk-3d-card group relative bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between overflow-hidden cursor-pointer"
    >
      {/* 1. PRODUCT PHOTOGRAPH AT THE TOP */}
      <div className="relative aspect-4/3 w-full bg-gradient-to-br from-slate-50 via-white to-blue-50/70 overflow-hidden border-b border-slate-100 flex items-center justify-center">
        {imageSource ? (
          <img
            src={imageSource}
            alt={
              hasExactPhoto && imageStage === 0
                ? product.name
                : `${product.name} - representative factory image`
            }
            onError={handleImageError}
            className="kk-3d-img w-full h-full object-contain p-4 transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-6 text-center text-slate-400 select-none">
            <div className="w-12 h-12 rounded-xl bg-white/80 border border-slate-300 flex items-center justify-center shadow-xs mb-2">
              <ImageOff className="w-6 h-6 text-slate-400" />
            </div>
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Photograph Coming Soon
            </span>
            <span className="text-[10px] text-slate-500 font-mono mt-0.5">
              {product.sku}
            </span>
          </div>
        )}

        {imageSource && (!hasExactPhoto || imageStage > 0) && (
          <span className="absolute bottom-3 left-3 z-10 rounded-full border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-600 shadow-xs backdrop-blur-xs">
            Representative factory image
          </span>
        )}

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 right-28 flex flex-col gap-1 items-start z-10">
          {product.subcategory && (
            <span
              title={product.subcategory}
              className="inline-block max-w-full truncate px-2 py-0.5 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-semibold rounded-md uppercase tracking-wider"
            >
              {product.subcategory}
            </span>
          )}
          {product.featured && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-600 text-white text-[10px] font-bold rounded-md shadow-xs">
              <Sparkles className="w-2.5 h-2.5" /> High Demand
            </span>
          )}
        </div>

        {/* Stock / Availability Status Badge (Top Right) */}
        <div className="absolute top-2.5 right-2.5 z-10">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-xs border ${
              availability === 'In Stock'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : availability === 'Made to Order'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${
              availability === 'In Stock' ? 'bg-emerald-500' : 'bg-blue-500'
            }`} />
            {availability}
          </span>
        </div>

        {/* Quick View Overlay on Hover */}
        <div className="absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-slate-900 text-xs font-bold rounded-lg shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform">
            <Eye className="w-3.5 h-3.5 text-blue-600" /> View Specifications
          </span>
        </div>

        {/* Bottom-right Wishlist & Compare quick actions */}
        <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5">
          {onToggleWishlist && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleWishlist(product);
              }}
              aria-label={isWishlisted ? `Remove ${product.name} from Wishlist` : `Add ${product.name} to Wishlist`}
              title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
              className={`kk-3d-icon-btn w-8 h-8 rounded-full flex items-center justify-center shadow-sm border cursor-pointer ${
                isWishlisted
                  ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                  : 'bg-white/95 text-slate-600 border-slate-200 hover:text-rose-600 hover:border-rose-300'
              }`}
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-white' : ''}`} />
            </button>
          )}
          {onToggleCompare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(product);
              }}
              aria-label={isCompared ? `Remove ${product.name} from Compare` : `Compare ${product.name}`}
              title={isCompared ? 'Remove from Compare' : 'Compare Product'}
              className={`kk-3d-icon-btn w-8 h-8 rounded-full flex items-center justify-center shadow-sm border cursor-pointer ${
                isCompared
                  ? 'bg-[#1e3a8a] text-white border-[#1e3a8a] hover:bg-blue-800'
                  : 'bg-white/95 text-slate-600 border-slate-200 hover:text-blue-700 hover:border-blue-300'
              }`}
            >
              <GitCompare className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* CARD BODY */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
        {/* 2. MACHINE NAME DIRECTLY BELOW IMAGE */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mb-1">
            <span>SKU: {product.sku}</span>
            {product.capacity && <span className="text-slate-500 font-sans font-medium truncate max-w-[120px]">{product.capacity}</span>}
          </div>
          <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug group-hover:text-blue-700 transition-colors line-clamp-2">
            {product.name}
          </h3>

          {/* 3. SHORT PRODUCT DESCRIPTION */}
          {(product.shortDescription || product.description) && (
            <p className="text-xs text-slate-500 leading-relaxed mt-1.5 line-clamp-2">
              {product.shortDescription || product.description}
            </p>
          )}

          {/* Key Specs Pills */}
          {(product.motorPower || product.powerFuelType) && (
            <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-slate-600">
              {product.motorPower && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-100 rounded text-slate-700 text-[10px] font-medium">
                  <Wrench className="w-2.5 h-2.5 text-slate-500" /> {product.motorPower}
                </span>
              )}
              {product.powerFuelType && (
                <span className="inline-block px-1.5 py-0.5 bg-slate-100 rounded text-slate-700 text-[10px] font-medium">
                  {product.powerFuelType}
                </span>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM SECTION: PRICE ON LEFT, ADD TO CART / REQUEST QUOTE ON RIGHT */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            {/* 4 & 5. PRICE DISPLAYED ON THE BOTTOM-LEFT */}
            <div className="flex flex-col">
              {isPriceOnRequest ? (
                <div>
                  <span className="text-xs sm:text-sm font-bold text-blue-700 block leading-tight">
                    Price on Request
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    Industrial Custom Quote
                  </span>
                </div>
              ) : (
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="kk-price text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                      ₹{effectivePrice.toLocaleString('en-IN')}
                    </span>
                    {hasDiscount && (
                      <span className="kk-price text-[11px] text-slate-400 line-through">
                        ₹{product.price.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 font-medium block">
                    + {product.gstRate || 18}% GST Applicable
                  </span>
                </div>
              )}
            </div>

            {/* 7. ADD TO CART / REQUEST QUOTE BUTTON DISPLAYED ON BOTTOM-RIGHT */}
            <div>
              {isPriceOnRequest ? (
                <button
                  type="button"
                  onClick={handleCartClick}
                  className="kk-3d-btn inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs whitespace-nowrap cursor-pointer"
                  title="Request Quote for this machine"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                  <span>Request Quote</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCartClick}
                  className={`kk-3d-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl shadow-xs whitespace-nowrap cursor-pointer ${
                    addedAnimation
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#1e3a8a] hover:bg-blue-800 active:bg-blue-900 text-white'
                  }`}
                  title="Add to shopping cart"
                >
                  {addedAnimation ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Added!</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Add to Cart</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Secondary Compact Actions: View Details + Enquire */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100/80">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewDetails(product);
              }}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
            >
              <Eye className="w-3 h-3 text-blue-700" />
              <span>View Details</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestQuote(product);
              }}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-bold border border-blue-100 transition-colors cursor-pointer"
            >
              <FileText className="w-3 h-3 text-blue-700" />
              <span>Enquire Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
