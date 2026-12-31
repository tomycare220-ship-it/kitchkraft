import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ShoppingCart,
  Heart,
  GitCompare,
  CheckCircle2,
  Wrench,
  Layers,
  Send,
  Phone,
  Mail,
  MapPin,
  AlertCircle,
  Plus,
  Minus,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { Product, ProductModelOption, UserSession, WebsiteSettings } from '../types';
import { Logo } from '../components/brand/Logo';
import { api } from '../utils/api';
import {
  formatMachinePrice,
  getEnteredSpecifications,
  getVisibleCustomFabricationProducts,
  isPriceOnRequest,
} from '../utils/customFabrication';
import { getCompanyOffices, toMailtoHref, toTelHref } from '../utils/companyProfile';

interface CustomFabricationDetailViewProps {
  product: Product;
  allProducts: Product[];
  settings: WebsiteSettings;
  currentUser: UserSession | null;
  wishlistIds: string[];
  compareIds: string[];
  onBackToList: () => void;
  onNavigateHome: () => void;
  onSelectRelatedProduct: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onToggleWishlist: (product: Product) => void;
  onToggleCompare: (product: Product) => void;
}

export const CustomFabricationDetailView: React.FC<CustomFabricationDetailViewProps> = ({
  product,
  allProducts,
  settings,
  currentUser,
  wishlistIds,
  compareIds,
  onBackToList,
  onNavigateHome,
  onSelectRelatedProduct,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}) => {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedModelId, setSelectedModelId] = useState<string>('');

  // Embedded Product Enquiry Form State
  const [enqName, setEnqName] = useState(currentUser?.name || '');
  const [enqCompany, setEnqCompany] = useState(currentUser?.companyName || '');
  const [enqEmail, setEnqEmail] = useState(currentUser?.email || '');
  const [enqPhone, setEnqPhone] = useState(currentUser?.phone || '');
  const [enqCity, setEnqCity] = useState('');
  const [enqRequirements, setEnqRequirements] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [enqError, setEnqError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');
  const [enqEmailStatus, setEnqEmailStatus] = useState<'sent' | 'failed' | 'disabled' | null>(null);

  useEffect(() => {
    setActiveImageIdx(0);
    setQuantity(1);
    setSelectedModelId(product.models && product.models.length > 0 ? product.models[0].id : '');
    setSubmittedRef('');
    setEnqEmailStatus(null);
    setEnqError('');
  }, [product.id]);

  const isWishlisted = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const images = product.images && product.images.length > 0 ? product.images : [];
  const activeImage = images[activeImageIdx] || images[0] || '';

  const models: ProductModelOption[] = Array.isArray(product.models) ? product.models : [];
  const selectedModel = models.find((m) => m.id === selectedModelId) || null;

  const effectiveProductForPricing = selectedModel
    ? {
        ...product,
        price: selectedModel.priceOnRequest ? 0 : selectedModel.price || 0,
        isQuotationOnly: Boolean(selectedModel.priceOnRequest || !selectedModel.price || selectedModel.price <= 0),
        purchaseMode:
          selectedModel.priceOnRequest || !selectedModel.price || selectedModel.price <= 0
            ? ('price_on_request' as const)
            : ('add_to_cart' as const),
      }
    : product;

  const priceOnRequest = isPriceOnRequest(effectiveProductForPricing);
  const formattedPrice = formatMachinePrice(effectiveProductForPricing);
  const enteredSpecs = getEnteredSpecifications(product);

  const constructionDetails = [
    { label: 'Material Grade', value: product.materialGrade },
    { label: 'Sheet / Frame Thickness', value: product.sheetThickness },
    { label: 'Overall Dimensions', value: product.dimensions },
    { label: 'Rated Capacity', value: product.capacity },
    { label: 'Power / Fuel Type', value: product.powerFuelType },
    { label: 'Motor Power', value: product.motorPower },
    { label: 'Power Supply', value: product.powerSupply },
    { label: 'Machine Weight', value: product.weight },
    { label: 'Warranty Coverage', value: product.warranty },
  ].filter((item) => typeof item.value === 'string' && item.value.trim().length > 0);

  const relatedMachines = getVisibleCustomFabricationProducts(allProducts)
    .filter((p) => p.id !== product.id)
    .slice(0, 4);

  const handleAddConfiguredToCart = () => {
    if (selectedModel) {
      const configuredProduct: Product = {
        ...product,
        name: `${product.name} (${selectedModel.name})`,
        price: selectedModel.priceOnRequest ? 0 : selectedModel.price || product.price,
        isQuotationOnly: Boolean(selectedModel.priceOnRequest || !selectedModel.price || selectedModel.price <= 0),
      };
      onAddToCart(configuredProduct, quantity);
    } else {
      onAddToCart(product, quantity);
    }
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqError('');

    if (!enqName.trim() || !enqPhone.trim() || !enqEmail.trim()) {
      setEnqError('Please enter your name, mobile number, and email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const details = [
        `Machine: ${product.name} (${product.sku})`,
        selectedModel ? `Selected Model/Capacity: ${selectedModel.name}${selectedModel.capacity ? ` (${selectedModel.capacity})` : ''}` : '',
        `Quantity: ${quantity}`,
        enqRequirements.trim() ? `Requirements: ${enqRequirements.trim()}` : 'Requested machine specifications and factory quote.',
      ]
        .filter(Boolean)
        .join(' | ');

      const res = await api.submitProductInquiry({
        name: enqName.trim(),
        companyName: enqCompany.trim(),
        email: enqEmail.trim(),
        phone: enqPhone.trim(),
        city: enqCity.trim(),
        equipmentInterest: product.name,
        productId: product.id,
        productName: product.name,
        source: 'Custom Fabrication Enquiry',
        requirements: details,
      });

      setEnqEmailStatus(res.emailNotification?.status || 'failed');
      setSubmittedRef(res.leadId || 'ENQ-LOGGED');
    } catch (err: any) {
      setEnqError(err.message || 'Failed to submit enquiry. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <li>
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-[#1e3a8a] font-medium cursor-pointer"
            >
              Home
            </button>
          </li>
          <li>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </li>
          <li>
            <button
              type="button"
              onClick={onBackToList}
              className="hover:text-[#1e3a8a] font-medium cursor-pointer"
            >
              Custom Fabrication
            </button>
          </li>
          <li>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </li>
          <li className="font-bold text-slate-900">{product.name}</li>
        </ol>

        <button
          type="button"
          onClick={onBackToList}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Custom Fabrication Machines</span>
        </button>
      </nav>

      {/* Main Product Showcase */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-8">
          {/* Left: Large Product Image Gallery */}
          <div className="lg:col-span-6 space-y-3">
            <div className="aspect-[4/3] rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
              {activeImage ? (
                <img
                  src={activeImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${
                    product.categoryId === 'food-truck' ? 'object-contain p-2' : 'object-cover'
                  }`}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-8 text-center">
                  <Wrench className="w-12 h-12 text-slate-300" />
                  <span className="text-xs font-semibold text-slate-500">
                    Official machine photography can be uploaded via Admin Dashboard.
                  </span>
                </div>
              )}
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`View image ${idx + 1} of ${product.name}`}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      activeImageIdx === idx
                        ? 'border-[#1e3a8a] ring-2 ring-blue-100'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Product Overview, Models/Capacities & Commerce Controls */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                  Custom Fabrication
                </span>
                {product.subcategory && (
                  <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                    {product.subcategory}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{product.availability || 'Made to Order'}</span>
                </span>
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {product.name}
                </h1>
                <p className="text-xs text-slate-500 font-mono mt-1">
                  SKU: {product.sku} • Model: {product.modelNumber} • HSN: {product.hsnCode}
                </p>
              </div>

              {/* Price Display */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                    {priceOnRequest ? 'Commercial Quotation' : 'Ex-Factory Price'}
                  </div>
                  <div className="text-2xl font-black text-[#1e3a8a] mt-0.5">
                    {formattedPrice}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {priceOnRequest
                      ? 'Pricing depends on required capacity, model configuration, and site fabrication details.'
                      : `Excluding ${product.gstRate || 18}% GST • GST Tax Invoice with ITC provided`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Direct Factory Dispatch</span>
                </div>
              </div>

              {/* Product Overview */}
              <div className="space-y-1.5">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Product Overview
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {product.description}
                </p>
              </div>

              {/* Machine Capacity & Model Options */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-700" />
                  <span>Machine Capacity &amp; Model Options</span>
                </h2>

                {models.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {models.map((mod) => {
                      const active = selectedModelId === mod.id;
                      const modPriceLabel =
                        mod.priceOnRequest || !mod.price || mod.price <= 0
                          ? 'Price on Request'
                          : `₹${mod.price.toLocaleString('en-IN')}`;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => setSelectedModelId(mod.id)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#1e3a8a] bg-blue-50/70 ring-2 ring-blue-100'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="font-bold text-xs text-slate-900">{mod.name}</div>
                          {mod.capacity && (
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              Capacity: {mod.capacity}
                            </div>
                          )}
                          <div className="text-xs font-black text-[#1e3a8a] mt-1">
                            {modPriceLabel}
                          </div>
                          {mod.notes && (
                            <div className="text-[10px] text-slate-500 mt-0.5">{mod.notes}</div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : product.supportedCapacities && product.supportedCapacities.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {product.supportedCapacities.map((cap) => (
                      <span
                        key={cap}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3">
                    Custom capacities and model variants are fabricated according to client production requirements. Submit an enquiry below for recommended capacity sizing.
                  </p>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              {priceOnRequest ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('product-enquiry-form');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="flex-1 py-3 px-5 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Request Factory Quotation / Enquiry</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center border border-slate-300 rounded-xl bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="p-2.5 text-slate-600 hover:bg-slate-100 rounded-l-xl cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-black text-slate-900">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + 1)}
                      aria-label="Increase quantity"
                      className="p-2.5 text-slate-600 hover:bg-slate-100 rounded-r-xl cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddConfiguredToCart}
                    className="flex-1 py-3 px-5 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>Add to Cart</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product)}
                  aria-pressed={isWishlisted}
                  className={`py-2.5 px-4 rounded-xl border text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    isWishlisted
                      ? 'bg-rose-50 text-rose-700 border-rose-300'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-600 text-rose-600' : ''}`} />
                  <span>{isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleCompare(product)}
                  aria-pressed={isCompared}
                  className={`py-2.5 px-4 rounded-xl border text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    isCompared
                      ? 'bg-blue-50 text-[#1e3a8a] border-blue-300'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <GitCompare className="w-4 h-4" />
                  <span>{isCompared ? 'Added to Compare' : 'Compare Products'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Technical Specifications & Material / Construction Details */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Technical Specifications */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Wrench className="w-4 h-4 text-[#1e3a8a]" />
              <span>Technical Specifications</span>
            </h2>

            {enteredSpecs.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <tbody className="divide-y divide-slate-100">
                    {enteredSpecs.map(([key, value]) => (
                      <tr key={key} className="hover:bg-slate-50/70">
                        <th className="py-2.5 pr-4 font-bold text-slate-700 w-2/5">{key}</th>
                        <td className="py-2.5 text-slate-900 font-medium">{value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">
                  Technical specifications are customized per capacity and plant setup.
                </p>
                <p>
                  Detailed dimensional drawings, motor ratings, and output specifications are shared upon enquiry or configured directly by the KitchKraft engineering team.
                </p>
              </div>
            )}
          </div>

          {/* Material & Construction Details */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Layers className="w-4 h-4 text-[#1e3a8a]" />
              <span>Material &amp; Construction Details</span>
            </h2>

            {constructionDetails.length > 0 ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {constructionDetails.map((item) => (
                  <div
                    key={item.label}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <dt className="text-[11px] font-semibold text-slate-500">{item.label}</dt>
                    <dd className="font-bold text-slate-900 mt-0.5">{item.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">
                  Custom-fabricated at KitchKraft Industries Pvt. Ltd.
                </p>
                <p>
                  Material grade, gauge thickness, and frame finish are configured based on application hygiene standards and operating load. Contact our factory desk for full construction sheets.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Embedded Product Enquiry Form */}
        <div className="lg:col-span-5 space-y-6">
          <div
            id="product-enquiry-form"
            className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900">Product Enquiry Form</h2>
                <p className="text-[11px] text-slate-500">
                  Request pricing, CAD layout &amp; specifications for {product.name}
                </p>
              </div>
              <Logo size="sm" />
            </div>

            {submittedRef ? (
              <div className="py-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-black text-slate-900">
                  {enqEmailStatus === 'sent' ? 'Enquiry sent successfully' : 'Enquiry received'}
                </h3>
                <p className="text-sm font-semibold text-emerald-800" data-testid="detail-enquiry-success-message">
                  Thank you for contacting Kitchkraft. Our team will get back to you shortly.
                </p>
                <p className="text-xs text-slate-600">
                  Your enquiry for <strong>{product.name}</strong> has been saved (Ref:{' '}
                  <span className="font-mono font-bold text-slate-800">{submittedRef}</span>) and is visible to our sales team. Our sales engineer will contact you shortly.
                </p>
                <p className="text-[11px] text-slate-500">
                  {enqEmailStatus === 'sent'
                    ? 'Email notification: sent to the KitchKraft sales team.'
                    : enqEmailStatus === 'disabled'
                    ? 'Email notification: automatic alerts are currently turned off; our team will still see your enquiry in the dashboard.'
                    : 'Email notification: not delivered yet — our team can still see your enquiry in the dashboard and will contact you shortly.'}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedRef('')}
                  className="px-4 py-2 text-xs font-bold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                >
                  Send Another Enquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnquirySubmit} className="space-y-3 text-xs">
                {enqError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{enqError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="detail-enq-name" className="block font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="detail-enq-name"
                    type="text"
                    required
                    value={enqName}
                    onChange={(e) => setEnqName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="detail-enq-phone" className="block font-semibold text-slate-700 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      id="detail-enq-phone"
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 94318 XXXXX"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="detail-enq-email" className="block font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      id="detail-enq-email"
                      type="email"
                      required
                      value={enqEmail}
                      onChange={(e) => setEnqEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="detail-enq-company" className="block font-semibold text-slate-700 mb-1">
                      Company / Unit Name
                    </label>
                    <input
                      id="detail-enq-company"
                      type="text"
                      value={enqCompany}
                      onChange={(e) => setEnqCompany(e.target.value)}
                      placeholder="Business name"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="detail-enq-city" className="block font-semibold text-slate-700 mb-1">
                      City &amp; State
                    </label>
                    <input
                      id="detail-enq-city"
                      type="text"
                      value={enqCity}
                      onChange={(e) => setEnqCity(e.target.value)}
                      placeholder="Patna, Bihar"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="detail-enq-req" className="block font-semibold text-slate-700 mb-1">
                    Capacity, Customization &amp; Delivery Notes *
                  </label>
                  <textarea
                    id="detail-enq-req"
                    rows={3}
                    required
                    value={enqRequirements}
                    onChange={(e) => setEnqRequirements(e.target.value)}
                    placeholder={`Tell us your required output, power availability, or customization needs for ${product.name}...`}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 bg-[#1e3a8a] hover:bg-blue-800 disabled:opacity-60 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? 'Submitting Enquiry...' : 'Submit Product Enquiry'}</span>
                </button>
              </form>
            )}

            {/* Direct Factory Desk Info */}
            <div className="pt-4 border-t border-slate-100 space-y-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-2 font-mono font-bold text-slate-900">
                <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <a href={toTelHref(settings.phone)} className="hover:text-blue-700 hover:underline">
                  {settings.phone}
                </a>
                {settings.altPhone && (
                  <>
                    <span className="text-slate-400">/</span>
                    <a href={toTelHref(settings.altPhone)} className="hover:text-blue-700 hover:underline">
                      {settings.altPhone}
                    </a>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <a href={toMailtoHref(settings.email)} className="font-semibold text-blue-700 hover:underline">
                  {settings.email}
                </a>
              </div>
              <div className="flex items-start gap-2 text-slate-500">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {getCompanyOffices(settings)[0]?.heading}:{' '}
                  {getCompanyOffices(settings)[0]?.address.replace(/\n+/g, ', ')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* More Custom Fabrication Machines */}
      {relatedMachines.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-900">
              More Custom Fabrication Machines
            </h2>
            <button
              type="button"
              onClick={onBackToList}
              className="text-xs font-bold text-[#1e3a8a] hover:underline cursor-pointer"
            >
              View All Machines →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedMachines.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onSelectRelatedProduct(rel)}
                className="group bg-white rounded-xl border border-slate-200 hover:border-blue-300 overflow-hidden text-left shadow-2xs hover:shadow-md transition-all cursor-pointer"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  {rel.images[0] && (
                    <img
                      src={rel.images[0]}
                      alt={rel.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-103 transition-transform"
                    />
                  )}
                </div>
                <div className="p-3 space-y-1">
                  <div className="text-xs font-black text-slate-900 group-hover:text-[#1e3a8a] line-clamp-1">
                    {rel.name}
                  </div>
                  <div className="text-[11px] font-bold text-blue-800">
                    {formatMachinePrice(rel)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
