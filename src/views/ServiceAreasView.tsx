import React, { useState } from 'react';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { equipmentServiceCities } from '../data/equipmentServiceCities';
import type { Product } from '../types';

interface ServiceAreasViewProps {
  products: Product[];
  onNavigate: (view: string, params?: any) => void;
}

export const ServiceAreasView: React.FC<ServiceAreasViewProps> = ({ products, onNavigate }) => {
  const [citySearch, setCitySearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const normalizedSearch = citySearch.trim().toLowerCase();
  const normalizedProductSearch = productSearch.trim().toLowerCase();
  const hasCityMatch = equipmentServiceCities.some(({ region, cities }) =>
    cities.some((city) => `${city} ${region}`.toLowerCase().includes(normalizedSearch))
  );
  const matchingProducts = normalizedProductSearch
    ? products
        .filter((product) =>
          [
            product.name,
            product.sku,
            product.modelNumber,
            product.description,
            product.categoryName,
          ]
            .filter((value): value is string => typeof value === 'string' && value.length > 0)
            .some((value) => value.toLowerCase().includes(normalizedProductSearch))
        )
        .slice(0, 6)
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <header className="max-w-4xl mx-auto text-center space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-blue-800">
          <MapPin className="w-4 h-4" />
          Service Areas
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
          Commercial Kitchen Equipment in Delhi, Bihar, Jharkhand &amp; Nepal
        </h1>
        <p className="text-sm sm:text-base leading-relaxed text-slate-600">
          KitchKraft Industries supplies commercial kitchen equipment and provides custom stainless-steel
          fabrication and turnkey kitchen project enquiries for hotels, restaurants, caterers and food businesses.
          Find your city below to ask about suitable products, delivery and project requirements.
        </p>
        <p className="text-xs text-slate-500">
          Availability, transport, installation and service options depend on the product and destination. Contact our
          team for a location-specific quotation.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1e3a8a] px-5 py-3 text-xs font-bold text-white hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Browse equipment
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-xs font-bold text-slate-700 hover:border-blue-500 hover:text-blue-800 transition-colors cursor-pointer"
          >
            Request a quotation
          </button>
        </div>
      </header>

      <section aria-labelledby="product-search-heading" className="max-w-3xl mx-auto w-full rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <h2 id="product-search-heading" className="text-lg font-bold text-slate-900">
          Search all commercial kitchen products
        </h2>
        <p className="text-xs text-slate-500 mt-1 mb-4">
          Search by product name, model, SKU or equipment category.
        </p>
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (productSearch.trim()) {
              onNavigate('catalog', { search: productSearch.trim() });
            }
          }}
        >
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={productSearch}
              onChange={(event) => setProductSearch(event.target.value)}
              placeholder="Try fryer, burner, refrigerator, work table..."
              aria-label="Search all commercial kitchen products"
              className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </label>
          <button
            type="submit"
            disabled={!productSearch.trim()}
            className="rounded-lg bg-[#1e3a8a] px-5 py-3 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Search products
          </button>
        </form>
        {normalizedProductSearch && matchingProducts.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-semibold text-slate-500 mb-2">
              Matching products — select one or search to view all results
            </p>
            <ul className="divide-y divide-slate-100">
              {matchingProducts.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog', { search: product.name })}
                    className="w-full flex items-center justify-between gap-3 py-2 text-left text-xs text-slate-700 hover:text-blue-800 cursor-pointer"
                  >
                    <span className="font-medium">{product.name}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {product.categoryName || product.modelNumber || product.sku}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {normalizedProductSearch && matchingProducts.length === 0 && (
          <p role="status" className="mt-3 text-xs text-slate-500">
            No exact suggestions found. Search the catalog to check all product details and matching terms.
          </p>
        )}
      </section>

      <section aria-labelledby="city-directory-heading" className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="city-directory-heading" className="text-xl font-bold text-slate-900">
              Find equipment by city
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Choose a city to send an enquiry with your location already filled in.
            </p>
          </div>
          <label className="relative block w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={citySearch}
              onChange={(event) => setCitySearch(event.target.value)}
              placeholder="Search city or region"
              aria-label="Search service cities"
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {equipmentServiceCities.map(({ region, description, cities }) => {
            const matchingCities = cities.filter((city) =>
              `${city} ${region}`.toLowerCase().includes(normalizedSearch)
            );
            if (matchingCities.length === 0) return null;

            return (
              <section key={region} aria-labelledby={`service-area-${region.toLowerCase()}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 id={`service-area-${region.toLowerCase()}`} className="text-base font-bold text-slate-900">
                  Commercial kitchen equipment in {region}
                </h3>
                <p className="mt-1 mb-4 text-xs text-slate-500">{description}</p>
                <ul className="flex flex-wrap gap-2">
                  {matchingCities.map((city) => (
                    <li key={city}>
                      <button
                        type="button"
                        onClick={() => onNavigate('contact', { city: `${city}, ${region}` })}
                        className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer"
                        aria-label={`Enquire about commercial kitchen equipment in ${city}, ${region}`}
                      >
                        {city}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        {normalizedSearch && !hasCityMatch && (
          <p role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            No matching city found. Contact us and we can check equipment availability for your location.
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="ml-1 font-semibold text-blue-800 hover:underline cursor-pointer"
            >
              Contact our team.
            </button>
          </p>
        )}
      </section>
    </div>
  );
};
