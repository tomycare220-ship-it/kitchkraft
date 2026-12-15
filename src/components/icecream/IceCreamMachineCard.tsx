import React, { useState } from 'react';
import {
  ShoppingCart,
  Eye,
  FileText,
  ShieldCheck,
  Heart,
  GitCompare,
} from 'lucide-react';
import { Product } from '../../types';
import { resolveIceCreamImage } from '../../utils/iceCreamImages';

interface IceCreamMachineCardProps {
  product: Product;
  onAddToCart: (product: Product, quantity?: number) => void;
  onViewDetails: (product: Product) => void;
  onRequestQuote: (product: Product) => void;
  isWishlisted?: boolean;
  isCompared?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
}

export const IceCreamMachineCard: React.FC<IceCreamMachineCardProps> = ({
  product,
  onAddToCart,
  onViewDetails,
  onRequestQuote,
  isWishlisted = false,
  isCompared = false,
  onToggleWishlist,
  onToggleCompare,
}) => {
  const [selectedCapacity, setSelectedCapacity] = useState<string>(
    product.supportedCapacities && product.supportedCapacities.length > 0
      ? product.supportedCapacities[0]
      : ''
  );
  const [imageError, setImageError] = useState(false);

  const displayImage = resolveIceCreamImage(product, 0, imageError);

  const isPriceOnRequest =
    product.purchaseMode === 'price_on_request' ||
    product.purchaseMode === 'request_quote' ||
    !product.price ||
    product.price <= 0;

  const hasDiscount =
    !isPriceOnRequest &&
    typeof product.discountPrice === 'number' &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price;

  const effectivePrice = hasDiscount ? product.discountPrice! : product.price;

  const handleAction = () => {
    if (isPriceOnRequest) {
      onRequestQuote(product);
    } else {
      const itemToAdd: Product = {
        ...product,
        price: effectivePrice,
        ...(selectedCapacity ? { capacity: selectedCapacity } : {}),
      };
      onAddToCart(itemToAdd, 1);
    }
  };

  return (
    <div className="kk-3d-card group bg-white rounded-2xl border border-slate-200/90 flex flex-col h-full overflow-hidden">
      {/* 1. TOP: Machine Photograph */}
      <div className="relative aspect-4/3 bg-slate-100 overflow-hidden shrink-0 border-b border-slate-100">
        <img
          src={displayImage}
          alt={product.name}
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="kk-3d-img w-full h-full object-cover object-center"
          loading="lazy"
        />

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 z-10">
          {product.plantType && (
            <span
              className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-xs ${
                product.plantType === 'small'
                  ? 'bg-blue-600 text-white'
                  : product.plantType === 'medium'
                  ? 'bg-indigo-700 text-white'
                  : product.plantType === 'vending'
                  ? 'bg-pink-600 text-white'
                  : 'bg-slate-700 text-white'
              }`}
            >
              {product.plantType === 'small'
                ? 'Small Plant'
                : product.plantType === 'medium'
                ? 'Medium Plant'
                : product.plantType === 'vending'
                ? 'Mobile / Vending'
                : 'Universal'}
            </span>
          )}

          {product.classification && (
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md backdrop-blur-md shadow-xs ${
                product.classification === 'essential'
                  ? 'bg-amber-100/95 text-amber-800 border border-amber-300'
                  : product.classification === 'optional'
                  ? 'bg-purple-100/95 text-purple-800 border border-purple-300'
                  : 'bg-emerald-100/95 text-emerald-800 border border-emerald-300'
              }`}
            >
              {product.classification === 'essential'
                ? 'Core Essential'
                : product.classification === 'optional'
                ? 'Optional Upgrade'
                : 'Utility & Support'}
            </span>
          )}
        </div>

        {/* Top-right Wishlist & Compare quick actions */}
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

        {/* Material Badge */}
        <div className="absolute bottom-2.5 right-2.5 z-10">
          <span className="text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs px-2 py-0.5 rounded-md flex items-center gap-1 shadow-sm">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>SS 304 Food Grade</span>
          </span>
        </div>
      </div>

      {/* 2. MIDDLE: Machine Name + Short Description + Key Specs */}
      <div className="p-4 flex-1 flex flex-col">
        {/* SKU & Category Tag */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
          <span className="font-mono font-medium">{product.sku}</span>
          <span className="text-slate-400 truncate max-w-[140px] text-right">
            {product.subcategory || product.categoryName}
          </span>
        </div>

        {/* Machine Name */}
        <h3
          onClick={() => onViewDetails(product)}
          className="font-bold text-slate-900 text-sm leading-snug hover:text-blue-600 transition-colors cursor-pointer line-clamp-2 mb-1.5"
          title={product.name}
        >
          {product.name}
        </h3>

        {/* Short Description */}
        <p className="text-xs text-slate-600 line-clamp-2 mb-3 leading-relaxed">
          {product.description}
        </p>

        {/* Configurable Capacity Options (for Continuous Freezers or tanks) */}
        {product.supportedCapacities && product.supportedCapacities.length > 0 && (
          <div className="mb-3 p-2 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
              Select Output Capacity:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
              {product.supportedCapacities.map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setSelectedCapacity(cap)}
                  className={`text-[10px] py-1 px-1.5 rounded font-bold text-center transition-all cursor-pointer ${
                    selectedCapacity === cap
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-blue-400'
                  }`}
                >
                  {cap}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Technical Highlights Grid */}
        <div className="mt-auto pt-2 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 bg-slate-50/70 p-2 rounded-lg border border-slate-100 mb-3">
          {product.capacity && (
            <div className="truncate">
              <span className="text-slate-400 block text-[9px] uppercase font-semibold">Capacity</span>
              <span className="font-semibold text-slate-800">
                {selectedCapacity || product.capacity}
              </span>
            </div>
          )}
          {product.motorPower && (
            <div className="truncate">
              <span className="text-slate-400 block text-[9px] uppercase font-semibold">Drive / Motor</span>
              <span className="font-semibold text-slate-800 truncate block">
                {product.motorPower}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 3. BOTTOM: Price (Bottom-Left) & Action Buttons (Bottom-Right) */}
      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
        {/* Bottom-Left: Price */}
        <div className="min-w-0">
          <span className="text-[10px] uppercase font-bold text-slate-500 block leading-tight">
            Ex-Works Price
          </span>
          {isPriceOnRequest ? (
            <div className="flex items-center gap-1 text-slate-800 font-extrabold text-xs sm:text-sm">
              <span className="text-blue-700">Price on Request</span>
            </div>
          ) : (
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="kk-price font-extrabold text-slate-900 text-base sm:text-lg">
                ₹{effectivePrice.toLocaleString('en-IN')}
              </span>
              {hasDiscount && (
                <span className="kk-price text-[11px] text-slate-400 line-through">
                  ₹{product.price.toLocaleString('en-IN')}
                </span>
              )}
            </div>
          )}
          <span className="text-[9px] text-slate-500 block">+18% GST Applicable</span>
        </div>

        {/* Bottom-Right: Add to Cart / Request Quote + View Details */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onViewDetails(product)}
            className="kk-3d-icon-btn p-2 text-slate-600 hover:text-blue-700 hover:bg-white border border-slate-200 rounded-lg cursor-pointer"
            title="View Technical Specifications"
            aria-label={`View Details for ${product.name}`}
          >
            <Eye className="w-4 h-4" />
          </button>

          {isPriceOnRequest ? (
            <button
              type="button"
              onClick={handleAction}
              aria-label={`Request Quote for ${product.name}`}
              className="kk-3d-btn px-3 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Request Quote</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAction}
              aria-label={`Add ${product.name} to Cart`}
              className="kk-3d-btn px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Add to Cart</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
