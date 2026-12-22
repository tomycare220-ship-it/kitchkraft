import React, { useEffect, useState, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  Factory,
  Landmark,
  MapPin,
  Search,
  ExternalLink,
  Compass,
  Navigation,
  Loader2,
} from 'lucide-react';
import { WebsiteSettings } from '../../types';
import { getCompanyOffices } from '../../utils/companyProfile';

interface OfficeLocation {
  key: 'manufacturing' | 'corporate' | 'branch';
  heading: string;
  badge: string;
  address: string;
  position: { lat: number; lng: number };
  pinBg: string;
  pinBorder: string;
  zoom: number;
}

interface NearbyPlaceItem {
  id: string;
  name: string;
  address: string;
  position: { lat: number; lng: number };
  rating?: number;
  uri?: string;
}

const OFFICE_COORDS: Record<
  'manufacturing' | 'corporate' | 'branch',
  { position: { lat: number; lng: number }; badge: string; pinBg: string; pinBorder: string; zoom: number }
> = {
  manufacturing: {
    // Official Google Business Profile listing: Vijay Chowk, Purbi, Harprasad, Hazrat Jandaha, Bihar 844505
    position: { lat: 25.7113034, lng: 85.6105586 },
    badge: 'Factory & Works',
    pinBg: '#1e3a8a',
    pinBorder: '#0f172a',
    zoom: 13,
  },
  corporate: {
    position: { lat: 25.5877, lng: 85.0955 },
    badge: 'Corporate HQ',
    pinBg: '#0f766e',
    pinBorder: '#134e4a',
    zoom: 14,
  },
  branch: {
    position: { lat: 28.6828, lng: 77.0315 },
    badge: 'New Delhi Branch',
    pinBg: '#c2410c',
    pinBorder: '#7c2d12',
    zoom: 14,
  },
};

function MapCameraController({
  target,
  fitAllSignal,
  offices,
}: {
  target: { center: { lat: number; lng: number }; zoom: number } | null;
  fitAllSignal: number;
  offices: OfficeLocation[];
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target.center);
    map.setZoom(target.zoom);
  }, [map, target]);

  useEffect(() => {
    if (!map || fitAllSignal === 0 || offices.length === 0) return;
    const g = (window as any).google;
    if (!g?.maps?.LatLngBounds) return;
    const bounds = new g.maps.LatLngBounds();
    offices.forEach((o) => bounds.extend(o.position));
    map.fitBounds(bounds, 72);
  }, [map, fitAllSignal, offices]);

  return null;
}

function NearbyPlacesSearchBar({
  selectedOffice,
  onResults,
}: {
  selectedOffice: OfficeLocation;
  onResults: (places: NearbyPlaceItem[], errorMsg: string | null) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [queryText, setQueryText] = useState('transport logistics hub');
  const [searching, setSearching] = useState(false);

  const runSearch = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!placesLib || !(placesLib as any).Place?.searchByText) {
        onResults([], 'Places library is still loading. Try again in a moment.');
        return;
      }
      setSearching(true);
      try {
        const { places } = await (placesLib as any).Place.searchByText({
          textQuery: `${queryText.trim() || 'transport logistics'} near ${selectedOffice.heading}`,
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'googleMapsURI'],
          locationBias: {
            center: selectedOffice.position,
            radius: 15000,
          },
          maxResultCount: 6,
        });

        const mapped: NearbyPlaceItem[] = (places || [])
          .filter((p: any) => p.location)
          .map((p: any, idx: number) => ({
            id: p.id || `place-${idx}`,
            name: typeof p.displayName === 'string' ? p.displayName : p.displayName?.text || 'Nearby Location',
            address: p.formattedAddress || '',
            position: {
              lat: typeof p.location.lat === 'function' ? p.location.lat() : p.location.lat,
              lng: typeof p.location.lng === 'function' ? p.location.lng() : p.location.lng,
            },
            rating: typeof p.rating === 'number' ? p.rating : undefined,
            uri: p.googleMapsURI || undefined,
          }));
        onResults(mapped, mapped.length === 0 ? 'No nearby places matched your search.' : null);
      } catch (err: any) {
        onResults([], err?.message || 'Nearby places search could not be completed.');
      } finally {
        setSearching(false);
      }
    },
    [placesLib, queryText, selectedOffice, onResults]
  );

  return (
    <form onSubmit={runSearch} className="flex flex-wrap sm:flex-nowrap gap-2">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search nearby logistics, hotels, hardware, metro..."
          className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-600"
        />
      </div>
      <button
        type="submit"
        disabled={searching || !placesLib}
        className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
      >
        {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
        <span>Search Near {selectedOffice.badge}</span>
      </button>
    </form>
  );
}

export const KitchKraftLocatorMap: React.FC<{ settings: WebsiteSettings }> = ({ settings }) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const rawOffices = getCompanyOffices(settings);

  const offices: OfficeLocation[] = rawOffices.map((o) => {
    const meta = OFFICE_COORDS[o.key];
    return {
      key: o.key,
      heading: o.heading,
      address: o.address,
      badge: meta.badge,
      position: meta.position,
      pinBg: meta.pinBg,
      pinBorder: meta.pinBorder,
      zoom: meta.zoom,
    };
  });

  const [selectedKey, setSelectedKey] = useState<'manufacturing' | 'corporate' | 'branch'>('manufacturing');
  const [cameraTarget, setCameraTarget] = useState<{ center: { lat: number; lng: number }; zoom: number } | null>(
    null
  );
  const [fitAllSignal, setFitAllSignal] = useState(0);
  const [openInfoKey, setOpenInfoKey] = useState<string | null>('manufacturing');
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlaceItem[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlaceItem | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const selectedOffice = offices.find((o) => o.key === selectedKey) || offices[0];

  const handleSelectOffice = (office: OfficeLocation) => {
    setSelectedKey(office.key);
    setOpenInfoKey(office.key);
    setSelectedPlace(null);
    setCameraTarget({ center: office.position, zoom: office.zoom });
  };

  const handleFitAll = () => {
    setOpenInfoKey(null);
    setSelectedPlace(null);
    setFitAllSignal((c) => c + 1);
  };

  const handlePlacesResult = useCallback((places: NearbyPlaceItem[], err: string | null) => {
    setNearbyPlaces(places);
    setSearchError(err);
    setSelectedPlace(null);
  }, []);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/70 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Interactive Google Maps Locator
            </span>
            <h2 className="text-lg font-black text-slate-900">
              Factory, Corporate HQ &amp; New Delhi Branch Map
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {offices.map((office) => {
              const Icon =
                office.key === 'manufacturing'
                  ? Factory
                  : office.key === 'corporate'
                  ? Building2
                  : Landmark;
              const isSelected = selectedKey === office.key;
              return (
                <button
                  key={office.key}
                  type="button"
                  onClick={() => handleSelectOffice(office)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-blue-500 hover:text-blue-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{office.badge}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleFitAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>All 3 Sites</span>
            </button>
          </div>
        </div>

        {apiKey ? (
          <APIProvider apiKey={apiKey} language="en" region="IN">
            <div className="space-y-4">
              <NearbyPlacesSearchBar selectedOffice={selectedOffice} onResults={handlePlacesResult} />

              {searchError && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                  {searchError}
                </p>
              )}

              <div className="w-full h-[460px] rounded-xl overflow-hidden border border-slate-200 relative bg-slate-100">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  defaultCenter={{ lat: 26.9, lng: 81.2 }}
                  defaultZoom={6}
                  gestureHandling="greedy"
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapCameraController
                    target={cameraTarget}
                    fitAllSignal={fitAllSignal}
                    offices={offices}
                  />

                  {offices.map((office) => (
                    <AdvancedMarker
                      key={office.key}
                      position={office.position}
                      title={office.heading}
                      onClick={() => {
                        setSelectedKey(office.key);
                        setOpenInfoKey(office.key);
                        setSelectedPlace(null);
                      }}
                    >
                      <Pin
                        background={office.pinBg}
                        borderColor={office.pinBorder}
                        glyphColor="#ffffff"
                      />
                    </AdvancedMarker>
                  ))}

                  {nearbyPlaces.map((place) => (
                    <AdvancedMarker
                      key={place.id}
                      position={place.position}
                      title={place.name}
                      onClick={() => {
                        setSelectedPlace(place);
                        setOpenInfoKey(null);
                      }}
                    >
                      <Pin background="#0284c7" borderColor="#0369a1" glyphColor="#ffffff" scale={0.85} />
                    </AdvancedMarker>
                  ))}

                  {openInfoKey &&
                    (() => {
                      const infoOffice = offices.find((o) => o.key === openInfoKey);
                      if (!infoOffice) return null;
                      const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${infoOffice.position.lat},${infoOffice.position.lng}`;
                      return (
                        <InfoWindow
                          position={infoOffice.position}
                          onCloseClick={() => setOpenInfoKey(null)}
                        >
                          <div className="max-w-[240px] p-1 space-y-1.5 text-slate-900">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                              {infoOffice.badge}
                            </div>
                            <div className="font-bold text-xs">{infoOffice.heading}</div>
                            <p className="text-[11px] text-slate-600 leading-snug">{infoOffice.address}</p>
                            <a
                              href={directionsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline pt-1"
                            >
                              <span>Open Directions in Google Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </InfoWindow>
                      );
                    })()}

                  {selectedPlace && (
                    <InfoWindow
                      position={selectedPlace.position}
                      onCloseClick={() => setSelectedPlace(null)}
                    >
                      <div className="max-w-[230px] p-1 space-y-1 text-slate-900">
                        <div className="font-bold text-xs">{selectedPlace.name}</div>
                        {selectedPlace.address && (
                          <p className="text-[11px] text-slate-600">{selectedPlace.address}</p>
                        )}
                        {selectedPlace.rating && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            Rating: {selectedPlace.rating.toFixed(1)} / 5
                          </div>
                        )}
                        {selectedPlace.uri && (
                          <a
                            href={selectedPlace.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline pt-0.5"
                          >
                            <span>View on Google Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </div>

              {nearbyPlaces.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {nearbyPlaces.map((place) => (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlace(place);
                        setOpenInfoKey(null);
                        setCameraTarget({ center: place.position, zoom: 14 });
                      }}
                      className="text-left p-3 rounded-xl border border-slate-200 bg-white hover:border-blue-400 transition-colors space-y-1 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 line-clamp-1">
                          {place.name}
                        </span>
                        {place.rating && (
                          <span className="text-[10px] font-bold text-amber-700 shrink-0">
                            ★ {place.rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2">{place.address}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </APIProvider>
        ) : (
          <div className="space-y-3">
            <div className="w-full h-[340px] sm:h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <iframe
                title="Google Map — KitchKraft Industries, Vijay Chowk, Purbi, Harprasad, Hazrat Jandaha, Bihar 844505"
                src={`https://maps.google.com/maps?q=${encodeURIComponent(
                  'KitchKraft Industries- Commercial Kitchen Equipment Manufacturer, Vijay Chowk, Purbi, Harprasad, Hazrat Jandaha, Bihar 844505'
                )}&t=&z=16&ie=UTF8&iwloc=&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
                className="w-full h-full border-0 block"
                data-testid="contact-locator-map-iframe"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                <span className="font-bold text-slate-900">Factory &amp; Works:</span> Vijay Chowk, Purbi, Harprasad, Hazrat&nbsp;Jandaha, Bihar 844505
              </p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                  'KitchKraft Industries- Commercial Kitchen Equipment Manufacturer, Vijay Chowk, Purbi, Harprasad, Hazrat Jandaha, Bihar 844505'
                )}&destination_place_id=ChIJg8iFzgR57jkRLpJfBL-tl8w`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1e3a8a] hover:bg-blue-800 text-white text-xs font-bold transition-colors shrink-0"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Get Directions to Factory</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
