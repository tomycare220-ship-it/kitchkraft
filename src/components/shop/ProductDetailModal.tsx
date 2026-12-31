import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ShoppingCart,
  Check,
  Shield,
  Truck,
  Wrench,
  Download,
  Share2,
  FileText,
  Flame,
  Zap,
  Heart,
  GitCompare,
  ArrowRight,
  ImageOff,
  Play,
  Loader2,
} from 'lucide-react';
import { Product, UserSession, WebsiteSettings } from '../../types';
import { ProductReviewsSection } from './ProductReviewsSection';
import { getRelatedIndustrialMachines } from '../../utils/industrialMachineryMigration';
import { resolveMediaFitObjectClass } from '../../utils/mediaLibrary';
import { getBrochureProductImage, getProductImageSources } from '../../utils/brochureProductImages';
import { downloadProductSpecSheetPdf } from '../../utils/productSpecPdf';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts?: Product[];
  isOpen: boolean;
  onClose: () => void;
  onSelectProduct?: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onBuyNow: (product: Product, quantity: number) => void;
  onRequestQuote: (product: Product) => void;
  isWishlisted?: boolean;
  isCompared?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
  settings?: Partial<WebsiteSettings>;
  currentUser?: UserSession | null;
  autoOpenReviewForProductId?: string | null;
  onRequestReviewLogin?: (product: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts = [],
  isOpen,
  onClose,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onRequestQuote,
  isWishlisted = false,
  isCompared = false,
  onToggleWishlist,
  onToggleCompare,
  settings,
  currentUser,
  autoOpenReviewForProductId,
  onRequestReviewLogin,
}) => {
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [copied, setCopied] = useState(false);
  const [specDownloaded, setSpecDownloaded] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [specError, setSpecError] = useState('');
  const [imgError, setImgError] = useState(false);
  const [showDemoVideo, setShowDemoVideo] = useState(false);
  const [brokenRelatedIds, setBrokenRelatedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSelectedImageIndex(0);
    setQuantity(1);
    setImgError(false);
    setShowDemoVideo(false);
    setBrokenRelatedIds({});
    setCopied(false);
    setSpecDownloaded(false);
    setExportingPdf(false);
    setSpecError('');
  }, [product?.id]);

  const relatedProducts = useMemo(() => {
    if (!product || !allProducts.length) return [];
    if (product.categoryId === 'industrial-machinery') {
      return getRelatedIndustrialMachines(product, allProducts, 4);
    }
    return allProducts
      .filter(
        (p) =>
          p.id !== product.id &&
          p.categoryId === product.categoryId &&
          p.visibility !== 'Unpublished' &&
          !p.archived
      )
      .slice(0, 4);
  }, [product, allProducts]);

  if (!isOpen || !product) return null;

  const isQuotationMode =
    Boolean(product.isQuotationOnly) ||
    product.purchaseMode === 'price_on_request' ||
    product.purchaseMode === 'request_quote' ||
    !product.price ||
    product.price <= 0;

  const hasDiscountPrice =
    !isQuotationMode &&
    typeof product.discountPrice === 'number' &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price;

  const discountedPrice = hasDiscountPrice
    ? product.discountPrice!
    : product.discountPercent
    ? Math.round(product.price * (1 - product.discountPercent / 100))
    : product.price;

  const brochureProductImage = getBrochureProductImage(product.name, product.categoryId);
  const combinedImages = getProductImageSources(product);

  const mainImageSrc = combinedImages[selectedImageIndex] || brochureProductImage;

  const fitClass = resolveMediaFitObjectClass(product.mediaFitMode || 'contain');

  const powerText = (product.powerFuelType || product.powerSupply || '').toLowerCase();
  const isGas = powerText.includes('gas');
  const isElectric = powerText.includes('electric') || powerText.includes('415v') || powerText.includes('230v');

  const specRows: Array<{ label: string; value: string; icon?: 'gas' | 'electric' }> = [];
  if (product.subcategory?.trim()) {
    specRows.push({ label: 'Machinery Range', value: product.subcategory.trim() });
  }
  if (product.materialGrade?.trim()) {
    specRows.push({ label: 'Material / Fabrication', value: product.materialGrade.trim() });
  }
  if (product.dimensions?.trim()) {
    specRows.push({ label: 'Dimensions', value: product.dimensions.trim() });
  }
  if (product.sheetThickness?.trim()) {
    specRows.push({ label: 'Sheet Gauge', value: product.sheetThickness.trim() });
  }
  if (product.capacity?.trim()) {
    specRows.push({ label: 'Rated Capacity', value: product.capacity.trim() });
  }
  if (product.motorPower?.trim()) {
    specRows.push({ label: 'Motor Power', value: product.motorPower.trim() });
  }
  if (product.powerSupply?.trim()) {
    specRows.push({ label: 'Power Supply', value: product.powerSupply.trim(), icon: isElectric ? 'electric' : undefined });
  } else if (product.powerFuelType?.trim()) {
    specRows.push({
      label: 'Power / Fuel',
      value: product.powerFuelType.trim(),
      icon: isGas ? 'gas' : isElectric ? 'electric' : undefined,
    });
  }
  if (product.weight?.trim()) {
    specRows.push({ label: 'Machine Weight', value: product.weight.trim() });
  }
  if (product.warranty?.trim()) {
    specRows.push({ label: 'Warranty', value: product.warranty.trim() });
  }
  Object.entries(product.specifications || {}).forEach(([key, val]) => {
    if (key.trim() && String(val ?? '').trim()) {
      specRows.push({ label: key.trim(), value: String(val).trim() });
    }
  });

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportSpecPdf = async () => {
    if (!product || exportingPdf) return;
    setExportingPdf(true);
    setSpecError('');
    try {
      await downloadProductSpecSheetPdf(product, {
        imageSrc: mainImageSrc,
        settings,
      });
      setSpecDownloaded(true);
      setTimeout(() => setSpecDownloaded(false), 3000);
    } catch (err) {
      console.error('Failed to generate product specification PDF:', err);
      setSpecError('Could not generate the PDF right now. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 relative flex flex-col"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 text-slate-400 hover:text-slate-700 bg-white/90 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          aria-label="Close details"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          {/* Left Column: Images & Product Demo Video */}
          <div className="space-y-4">
            <div className="aspect-[4/3] w-full bg-slate-50 rounded-xl overflow-hidden border border-slate-200 relative flex items-center justify-center">
              {showDemoVideo && product.demoVideoUrl ? (
                <video
                  src={product.demoVideoUrl}
                  poster={product.demoVideoPosterUrl || product.thumbnailUrl || mainImageSrc}
                  controls
                  playsInline
                  className="w-full h-full object-contain bg-slate-950"
                />
              ) : mainImageSrc && !imgError ? (
                <img
                  src={mainImageSrc}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    const image = event.currentTarget;
                    if (image.dataset.fallbackApplied) {
                      setImgError(true);
                      return;
                    }
                    image.dataset.fallbackApplied = '1';
                    image.src = brochureProductImage;
                  }}
                  onLoad={(event) => {
                    delete event.currentTarget.dataset.fallbackApplied;
                  }}
                  className={`w-full h-full ${fitClass} object-center`}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-6 text-center text-slate-400">
                  <ImageOff className="w-8 h-8 mb-2 text-slate-400" />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Photograph Coming Soon</span>
                  <span className="text-[11px] font-mono text-slate-500 mt-0.5">{product.sku}</span>
                </div>
              )}
              <div className="absolute bottom-3 left-3 bg-slate-900/80 backdrop-blur-xs text-white text-[11px] font-mono px-2.5 py-1 rounded-md">
                SKU: {product.sku}
              </div>
              {product.demoVideoUrl && (
                <button
                  type="button"
                  onClick={() => setShowDemoVideo((prev) => !prev)}
                  className="absolute bottom-3 right-3 bg-[#0B2D5C] hover:bg-[#07834B] text-white text-[11px] font-bold px-3 py-1.5 rounded-md shadow-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  {showDemoVideo ? 'View Photos' : 'Demo Video'}
                </button>
              )}
            </div>

            {/* Thumbnail selector if multiple images or gallery */}
            {combinedImages.length > 1 && (
              <div className="flex gap-2 flex-wrap">
                {combinedImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setShowDemoVideo(false);
                      setSelectedImageIndex(idx);
                      setImgError(false);
                    }}
                    className={`w-16 h-16 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      !showDemoVideo && selectedImageIndex === idx
                        ? 'border-blue-600 scale-95'
                        : 'border-slate-200 opacity-70'
                    }`}
                  >
                    <img
                      src={img}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(event) => {
                        const image = event.currentTarget;
                        if (image.dataset.fallbackApplied) {
                          image.hidden = true;
                          return;
                        }
                        image.dataset.fallbackApplied = '1';
                        image.src = brochureProductImage;
                      }}
                      onLoad={(event) => {
                        delete event.currentTarget.dataset.fallbackApplied;
                      }}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Factory Badges */}
            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold text-slate-800">{product.warrantyMonths || 12} Months Warranty</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-semibold text-slate-800">Pan-India Wooden Crate Dispatch</span>
              </div>
            </div>
          </div>

          {/* Right Column: Specs & Purchasing */}
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs text-blue-700 font-semibold uppercase tracking-wider mb-1">
              <span>{product.categoryName}</span>
              {product.hsnCode && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-500 font-mono">HSN: {product.hsnCode}</span>
                </>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight pr-8">
              {product.name}
            </h1>

            {product.modelNumber && (
              <p className="text-xs font-mono text-slate-500 mt-1">
                Model Number: <strong className="text-slate-800">{product.modelNumber}</strong>
              </p>
            )}

            {/* Price Box */}
            <div className="my-4 p-3.5 bg-blue-50/60 border border-blue-100 rounded-xl">
              {isQuotationMode ? (
                <div>
                  <div className="text-lg font-black text-slate-900">Price on Request / Get Latest Price</div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Configured to your production capacity, power load, and factory floor requirements.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-2xl font-black text-slate-900">
                        ₹{discountedPrice.toLocaleString('en-IN')}
                      </span>
                      {(hasDiscountPrice || product.discountPercent) ? (
                        <span className="text-sm text-slate-400 line-through">
                          ₹{product.price.toLocaleString('en-IN')}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-blue-800 font-medium">
                      + {product.gstRate || 18}% GST Applicable (Input Tax Credit eligible for registered businesses)
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                    <Check className="w-3.5 h-3.5" />
                    {product.availability || 'In Factory Stock'}
                  </span>
                </div>
              )}
            </div>

            {/* Description */}
            <p className="text-xs text-slate-600 leading-relaxed">
              {product.description || product.shortDescription}
            </p>

            {/* Quick Specs Grid */}
            <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden text-xs">
              <div className="bg-slate-100 px-3 py-1.5 font-bold text-slate-700 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-slate-500" />
                  <span>Technical Specifications &amp; Construction</span>
                </span>
                <button
                  type="button"
                  onClick={handleExportSpecPdf}
                  disabled={exportingPdf}
                  data-testid="spec-sheet-header-pdf-btn"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-[#0B2D5C] text-[#0B2D5C] hover:text-white border border-slate-300 hover:border-[#0B2D5C] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {exportingPdf ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Download className="w-3 h-3" />
                  )}
                  <span>{exportingPdf ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
              {specRows.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {specRows.map((row) => (
                    <div key={row.label} className="flex py-1.5 px-3 gap-2">
                      <span className="w-2/5 text-slate-500 font-medium">{row.label}</span>
                      <span className="w-3/5 text-slate-800 font-semibold flex items-center gap-1">
                        {row.icon === 'gas' && <Flame className="w-3 h-3 text-orange-500 shrink-0" />}
                        {row.icon === 'electric' && <Zap className="w-3 h-3 text-amber-500 shrink-0" />}
                        <span>{row.value}</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 text-xs text-slate-600 leading-relaxed">
                  Custom dimensions, material grade (AISI 304 / heavy-duty MS), and production capacity are engineered to your requirement. Click <strong>Get Latest Price / Enquiry Now</strong> for the complete factory specification sheet.
                </div>
              )}
            </div>

            {/* Actions / Quantity */}
            <div className="mt-5 pt-3 border-t border-slate-200 space-y-3">
              {isQuotationMode ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestQuote(product);
                  }}
                  className="w-full py-3 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-800 transition-colors flex items-center justify-center gap-2 text-xs shadow-md cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Get Latest Price / Enquiry Now</span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center border border-slate-300 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-l-lg cursor-pointer"
                      >
                        -
                      </button>
                      <span className="px-3.5 py-2 font-bold text-xs text-slate-800">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity(quantity + 1)}
                        className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-r-lg cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onAddToCart({ ...product, price: discountedPrice }, quantity);
                        onClose();
                      }}
                      className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                    >
                      <ShoppingCart className="w-4 h-4 text-blue-700" />
                      <span>Add to Cart</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onBuyNow({ ...product, price: discountedPrice }, quantity);
                        onClose();
                      }}
                      className="flex-1 py-2.5 px-3 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 text-xs shadow-sm cursor-pointer"
                    >
                      <span>Buy Now</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestQuote(product);
                    }}
                    className="w-full py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold rounded-lg transition-colors flex items-center justify-center gap-2 text-xs cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-700" />
                    <span>Enquiry Now / Request Bulk Quote</span>
                  </button>
                </div>
              )}

              {/* Wishlist & Compare action row */}
              {(onToggleWishlist || onToggleCompare) && (
                <div className="grid grid-cols-2 gap-2.5">
                  {onToggleWishlist && (
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isWishlisted
                          ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-rose-300 hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-600 text-rose-600' : ''}`} />
                      <span>{isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}</span>
                    </button>
                  )}
                  {onToggleCompare && (
                    <button
                      type="button"
                      onClick={() => onToggleCompare(product)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isCompared
                          ? 'bg-blue-50 border-blue-300 text-blue-800 hover:bg-blue-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-700'
                      }`}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      <span>{isCompared ? 'In Compare List' : 'Add to Compare'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Utility buttons */}
              <div className="flex justify-between items-center text-xs text-slate-500 pt-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="hover:text-blue-600 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{copied ? 'Link Copied!' : 'Share Equipment'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSpecPdf}
                  disabled={exportingPdf}
                  data-testid="spec-sheet-download-pdf-btn"
                  className="hover:text-blue-600 flex items-center gap-1.5 font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {exportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                  ) : specDownloaded ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-blue-700" />
                  )}
                  <span>
                    {exportingPdf
                      ? 'Generating Spec Sheet PDF...'
                      : specDownloaded
                      ? `Spec Sheet PDF Downloaded`
                      : 'Download Spec Sheet (PDF)'}
                  </span>
                </button>
              </div>
              {specError && (
                <p className="text-[11px] text-rose-600 font-medium text-right">{specError}</p>
              )}
            </div>
          </div>
        </div>

        {/* Customer Product Reviews Section */}
        <ProductReviewsSection
          productId={product.id}
          productName={product.name}
          currentUser={currentUser}
          autoOpenForm={Boolean(autoOpenReviewForProductId && autoOpenReviewForProductId === product.id)}
          onRequestLogin={() => onRequestReviewLogin?.(product)}
        />

        {/* Related Machinery Products Section */}
        {relatedProducts.length > 0 && (
          <div className="px-5 sm:px-6 pb-6 pt-4 border-t border-slate-200 bg-slate-50/70 rounded-b-2xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wide">
                {product.categoryId === 'industrial-machinery'
                  ? 'Related Machinery Products'
                  : 'Related Equipment'}
              </h2>
              <span className="text-[11px] text-slate-500 font-medium">
                {product.categoryName}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {relatedProducts.map((rel) => {
                const relIsQuote =
                  Boolean(rel.isQuotationOnly) ||
                  rel.purchaseMode === 'price_on_request' ||
                  rel.purchaseMode === 'request_quote' ||
                  !rel.price ||
                  rel.price <= 0;
                const relPrice =
                  rel.discountPrice && rel.discountPrice > 0 ? rel.discountPrice : rel.price;
                const relImageSources = getProductImageSources(rel);
                return (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectProduct?.(rel)}
                    className="group text-left bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-sm overflow-hidden transition-all cursor-pointer flex flex-col"
                  >
                    <div className="aspect-4/3 w-full bg-slate-100 overflow-hidden flex items-center justify-center">
                      {relImageSources.length > 0 && !brokenRelatedIds[rel.id] ? (
                        <img
                          src={relImageSources[0]}
                          alt={rel.name}
                          referrerPolicy="no-referrer"
                          onError={(event) => {
                            const image = event.currentTarget;
                            if (image.dataset.fallbackApplied) {
                              setBrokenRelatedIds((prev) => ({ ...prev, [rel.id]: true }));
                              return;
                            }
                            image.dataset.fallbackApplied = '1';
                            image.src = getBrochureProductImage(rel.name, rel.categoryId);
                          }}
                          onLoad={(event) => {
                            delete event.currentTarget.dataset.fallbackApplied;
                          }}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-2 text-center text-slate-400">
                          <ImageOff className="w-5 h-5 mb-1 text-slate-400" />
                          <span className="text-[10px] font-mono text-slate-500 truncate max-w-full">
                            {rel.sku}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                      <div className="text-xs font-bold text-slate-900 group-hover:text-blue-700 line-clamp-2 leading-snug">
                        {rel.name}
                      </div>
                      <div className="flex items-center justify-between text-[11px] pt-1">
                        <span className="font-bold text-blue-700">
                          {relIsQuote ? 'Price on Request' : `₹${relPrice.toLocaleString('en-IN')}`}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 group-hover:text-blue-700 shrink-0" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
