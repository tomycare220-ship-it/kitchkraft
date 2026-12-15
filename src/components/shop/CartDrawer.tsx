import React from 'react';
import { X, Trash2, Plus, Minus, ArrowRight, ShieldCheck, ShoppingBag } from 'lucide-react';
import { CartItem } from '../../types';
import { Logo } from '../brand/Logo';
import { isPriceOnRequest } from '../../utils/customFabrication';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}) => {
  if (!isOpen) return null;

  const hasPriceOnRequestItems = items.some(({ product }) => isPriceOnRequest(product));

  const rawSubtotal = items.reduce((sum, item) => {
    if (isPriceOnRequest(item.product)) return sum;
    const unit = item.product.discountPercent
      ? Math.round(item.product.price * (1 - item.product.discountPercent / 100))
      : item.product.price;
    return sum + unit * item.quantity;
  }, 0);

  const estimatedGst = Math.round(rawSubtotal * 0.18);
  const estimatedTotal = rawSubtotal + estimatedGst;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-2.5">
              <Logo size="sm" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Equipment Cart</h2>
                <span className="text-[11px] text-blue-800 font-semibold">
                  {items.length} {items.length === 1 ? 'item' : 'items'} selected
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
              aria-label="Close cart drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cart Item List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">Your Cart is Empty</h3>
                <p className="text-xs text-slate-500 max-w-xs">
                  Browse our heavy-duty commercial cooking ranges, refrigerators, and food preparation machinery.
                </p>
                <button
                  onClick={onClose}
                  className="mt-2 px-4 py-2 text-xs font-semibold bg-[#1e3a8a] text-white rounded-lg hover:bg-blue-800 transition-colors"
                >
                  Browse Equipment Catalog
                </button>
              </div>
            ) : (
              items.map(({ product, quantity }) => {
                const por = isPriceOnRequest(product);
                const unit = product.discountPercent
                  ? Math.round(product.price * (1 - product.discountPercent / 100))
                  : product.price;

                return (
                  <div
                    key={product.id}
                    className="flex gap-3 p-3 border border-slate-200 rounded-lg bg-white hover:border-slate-300 transition-all"
                  >
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-md object-cover bg-slate-100 shrink-0"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-1">
                        <h4 className="text-xs font-bold text-slate-900 line-clamp-1">
                          {product.name}
                        </h4>
                        <button
                          onClick={() => onRemoveItem(product.id)}
                          className="text-slate-400 hover:text-red-500 transition-colors p-0.5"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                        MOD: {product.modelNumber} | HSN: {product.hsnCode}
                      </p>

                      <div className="mt-2 flex items-center justify-between">
                        {/* Quantity Selector */}
                        <div className="flex items-center border border-slate-200 rounded-md">
                          <button
                            onClick={() => onUpdateQuantity(product.id, quantity - 1)}
                            className="p-1 hover:bg-slate-100 text-slate-600 transition-colors"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 text-xs font-bold text-slate-800">
                            {quantity}
                          </span>
                          <button
                            onClick={() => onUpdateQuantity(product.id, quantity + 1)}
                            className="p-1 hover:bg-slate-100 text-slate-600 transition-colors"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Line Total */}
                        <div className="text-right">
                          {por ? (
                            <span className="text-[11px] font-black text-[#1e3a8a] bg-blue-50 px-2 py-0.5 rounded">
                              Price on Request
                            </span>
                          ) : (
                            <span className="text-xs font-black text-slate-900">
                              ₹{(unit * quantity).toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Cart Footer */}
          {items.length > 0 && (
            <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Subtotal:</span>
                  <span className="font-semibold text-slate-900">
                    ₹{rawSubtotal.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Applicable GST (18%):</span>
                  <span className="font-semibold text-slate-900">
                    ₹{estimatedGst.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Factory Freight:</span>
                  <span className="text-emerald-700 font-semibold">
                    {rawSubtotal >= 50000 ? 'FREE Pan-India' : 'Calculated at checkout'}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between text-sm">
                  <span className="font-bold text-slate-900">Estimated Total:</span>
                  <span className="font-black text-[#1e3a8a] text-base">
                    {hasPriceOnRequestItems && rawSubtotal === 0
                      ? 'Price on Request'
                      : `₹${estimatedTotal.toLocaleString('en-IN')}${hasPriceOnRequestItems ? ' + Quote Items' : ''}`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2 bg-blue-50 border border-blue-100 rounded-md text-[11px] text-blue-800">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>GST Tax Invoice with Input Tax Credit (ITC) provided.</span>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onProceedToCheckout();
                }}
                className="w-full py-3 px-4 bg-[#1e3a8a] text-white font-bold rounded-lg hover:bg-blue-800 transition-colors shadow-sm flex items-center justify-center gap-2 text-xs"
              >
                <span>Proceed to Commercial Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
