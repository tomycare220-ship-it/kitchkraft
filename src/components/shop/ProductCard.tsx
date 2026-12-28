import React from 'react';
import { ShoppingCart, Eye, FileText, Flame, Zap, Heart, GitCompare } from 'lucide-react';
import { Product } from '../../types';
import { resolveMediaFitObjectClass } from '../../utils/mediaLibrary';
import { getBrochureProductImage, getProductImageSources } from '../../utils/brochureProductImages';

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product) => void;
  onViewDetails: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  isWishlisted?: boolean;
  isCompared?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onAddToCart,
  onViewDetails,
  onRequestQuote,
  isWishlisted = false,
  isCompared = false,
  onToggleWishlist,
  onToggleCompare,
}) => {
  const discountedPrice = product.discountPercent
    ? Math.round(product.price * (1 - product.discountPercent / 100))
    : product.price;

  const isGas = product.powerFuelType.toLowerCase().includes('gas');
  const isElectric = product.powerFuelType.toLowerCase().includes('electric');
  const productImageSources = getProductImageSources(product);

  return (
    <div className="kk-3d-card group bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden relative">
      {/* Top badges */}
      <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5">
        <span className="bg-slate-900/85 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-sm">
          {product.materialGrade.split(' ')[0]} {product.materialGrade.split(' ')[1]}
        </span>
        {product.discountPercent ? (
          <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-sm">
            {product.discountPercent}% OFF
          </span>
        ) : null}
      </div>

      {/* Top-right Wishlist & Compare quick action icons */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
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

      {/* Product Image */}
      <div
        onClick={() => onViewDetails(product)}
        className="relative aspect-square w-full bg-slate-50 overflow-hidden cursor-pointer"
      >
        <img
          src={productImageSources[0]}
          alt={product.name}
          className={`w-full h-full ${resolveMediaFitObjectClass(product.mediaFitMode || 'contain')} object-center`}
          loading="lazy"
          decoding="async"
          width={400}
          height={400}
          onError={(event) => {
            const image = event.currentTarget;
            if (image.dataset.fallbackApplied) {
              image.hidden = true;
              return;
            }
            image.dataset.fallbackApplied = '1';
            image.src = getBrochureProductImage(product.name, product.categoryId);
          }}
        />
        <div className="absolute inset-0 bg-slate-950/15 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <span className="bg-white/90 backdrop-blur-md text-slate-900 text-xs font-bold px-3.5 py-1.5 rounded-xl shadow-lg border border-white/60 flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-blue-700" />
            View Specifications
          </span>
        </div>
      </div>

      {/* Product Details */}
      <div className="p-4 flex-1 flex flex-col">
        {/* Category & Model # */}
        <div className="flex justify-between items-baseline text-[11px] text-slate-500 mb-1">
          <span className="truncate uppercase font-semibold text-blue-700">{product.categoryName}</span>
          <span className="font-mono text-slate-400 shrink-0 ml-2">MOD: {product.modelNumber}</span>
        </div>

        {/* Title */}
        <h3
          onClick={() => onViewDetails(product)}
          className="font-bold text-slate-900 text-sm line-clamp-2 hover:text-blue-600 cursor-pointer min-h-[2.5rem] leading-snug"
          title={product.name}
        >
          {product.name}
        </h3>

        {/* Tech Specs Highlights */}
        <div className="mt-2.5 py-2 border-y border-slate-100 text-[11px] text-slate-600 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Dimensions:</span>
            <span className="font-medium text-slate-700 truncate max-w-[150px]">{product.dimensions}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Fuel / Power:</span>
            <span className="font-medium flex items-center gap-1">
              {isGas && <Flame className="w-3 h-3 text-orange-500" />}
              {isElectric && <Zap className="w-3 h-3 text-amber-500" />}
              <span className="truncate max-w-[140px]">{product.powerFuelType}</span>
            </span>
          </div>
        </div>

        {/* Price & GST */}
        <div className="mt-3 pt-1 flex items-baseline justify-between">
          {product.isQuotationOnly ? (
            <div>
              <span className="text-sm font-bold text-slate-900">Custom Quotation</span>
              <p className="text-[10px] text-slate-500">Fabricated to site dimensions</p>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline gap-2">
                <span className="kk-price text-lg font-extrabold text-slate-900">
                  ₹{discountedPrice.toLocaleString('en-IN')}
                </span>
                {product.discountPercent ? (
                  <span className="kk-price text-xs text-slate-400 line-through">
                    ₹{product.price.toLocaleString('en-IN')}
                  </span>
                ) : null}
              </div>
              <p className="text-[10px] text-slate-500 font-medium">
                + 18% GST Applicable (HSN: {product.hsnCode})
              </p>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="mt-4 pt-2 flex items-center gap-2">
          {product.isQuotationOnly ? (
            <button
              onClick={() => onRequestQuote(product)}
              className="kk-3d-btn w-full py-2 px-3 text-xs font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Request Custom Quote</span>
            </button>
          ) : (
            <>
              <button
                onClick={() => onViewDetails(product)}
                className="kk-3d-btn py-2 px-3 text-xs font-bold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="View Full Specifications"
              >
                Specs
              </button>
              <button
                onClick={() => onAddToCart(product)}
                className="kk-3d-btn flex-1 py-2 px-3 text-xs font-bold rounded-lg bg-[#1e3a8a] text-white hover:bg-blue-800 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>Add to Cart</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
