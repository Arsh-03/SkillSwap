import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, MapPin, Sparkles, X } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ExpandingRadiusRipple } from '../components/ui/WatermelonLoader';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { FeedShop, RadiusTierKm } from '../types/api';
import { getCategoryLabel } from '../utils/labels';

const CAMPUS_CENTER: [number, number] = [15.8147, 74.4875];

const CATEGORY_EMOJI: Record<string, string> = {
  food_stall: '🍛',
  chai_tapri: '☕',
  tailor: '✂️',
  stationery: '📚',
  bakery: '🧁',
  hardware: '🔧',
  kirana: '🛒',
  pharmacy: '💊',
};

const RADIUS_ZOOM: Record<RadiusTierKm, number> = {
  2: 14,
  5: 13,
  10: 12,
};

export function MapPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isVendor = user?.role === 'vendor';
  const githubHandle = user?.github_handle ?? 'maazkole';
  const studentName = user?.name ?? 'Maaz Kole';

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [radiusKm, setRadiusKm] = useState<RadiusTierKm>(5);
  const [autoExpandSec, setAutoExpandSec] = useState<number>(300);
  const [shops, setShops] = useState<FeedShop[]>([]);
  const [selectedShop, setSelectedShop] = useState<FeedShop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  const loadShops = useCallback(
    async (targetRadius: RadiusTierKm, silent = false) => {
      if (!silent) setLoading(true);
      if (!silent) setError(null);
      try {
        if (isVendor && user) {
          const matched: FeedShop[] = [];
          if (user.shop_slug) {
            try {
              const detail = await api.getShopBySlug(user.shop_slug);
              matched.push(detail.shop);
            } catch {
              // Ignore if shop slug not found
            }
          }

          try {
            const res = await api.getFeed(10, 'maazkole');
            const ownerLower = user.name.trim().toLowerCase();
            const bizLower = user.business_name?.trim().toLowerCase();
            for (const shop of res.shops) {
              if (matched.some((m) => m.id === shop.id)) continue;
              const matchesOwner =
                ownerLower.length > 0 &&
                shop.owner_name.trim().toLowerCase() === ownerLower;
              const matchesBiz =
                Boolean(bizLower) &&
                shop.name.trim().toLowerCase() === bizLower;
              const matchesSlug =
                Boolean(user.shop_slug) && shop.slug === user.shop_slug;
              if (matchesOwner || matchesBiz || matchesSlug) {
                matched.push(shop);
              }
            }
          } catch {
            // Ignore feed fallback errors if slug detail already loaded
          }

          setShops(matched);
          setSelectedShop((prev) =>
            prev && matched.some((m) => m.id === prev.id)
              ? prev
              : matched[0] ?? null
          );
        } else {
          const res = await api.getFeed(targetRadius, githubHandle);
          setShops(res.shops);
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load map');
        }
      } finally {
        setLoading(false);
      }
    },
    [githubHandle, isVendor, user]
  );

  useEffect(() => {
    void loadShops(radiusKm);
    const timer = window.setInterval(() => void loadShops(radiusKm, true), 15000);
    return () => window.clearInterval(timer);
  }, [loadShops, radiusKm]);

  // Automatic 5-minute expansion timer from 5km -> 10km (city-wide)
  useEffect(() => {
    if (radiusKm >= 10) return undefined;
    const tick = window.setInterval(() => {
      setAutoExpandSec((prev) => {
        if (prev <= 1) {
          setRadiusKm(10);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [radiusKm]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: CAMPUS_CENTER,
      zoom: RADIUS_ZOOM[radiusKm],
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  const mapCenter: [number, number] =
    isVendor && shops[0] ? [shops[0].lat, shops[0].lng] : CAMPUS_CENTER;

  // Sync radius ring + business icon markers whenever shops or radius change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Rapido-style expanding radius ring
    L.circle(mapCenter, {
      radius: radiusKm * 1000,
      color: isVendor ? '#10B981' : '#FF4D6D',
      weight: 2,
      dashArray: '6 6',
      fillColor: isVendor ? '#10B981' : '#FF4D6D',
      fillOpacity: 0.08,
    }).addTo(group);

    // KLS GIT Campus marker (student discovery view only)
    if (!isVendor) {
      const campusIcon = L.divIcon({
        className: 'skillswap-campus-pin',
        html: `<div style="background:#1E1B18;color:#fff;padding:4px 10px;border-radius:9999px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.2);border:2px solid #fff;">🎓 KLS GIT</div>`,
        iconSize: [84, 28],
        iconAnchor: [42, 14],
      });
      L.marker(CAMPUS_CENTER, { icon: campusIcon }).addTo(group);
    }

    // Business category icon markers (scoped to vendor's own shop when vendor)
    for (const shop of shops) {
      const emoji = CATEGORY_EMOJI[shop.category] ?? '🏪';
      const isSelected = selectedShop?.id === shop.id;
      const accent = isVendor ? '#10B981' : '#FF4D6D';
      const bg = isSelected ? accent : '#FFFFFF';
      const border = isSelected ? '#1E1B18' : accent;

      const icon = L.divIcon({
        className: 'skillswap-shop-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:9999px;background:${bg};border:2.5px solid ${border};box-shadow:0 4px 12px rgba(16,185,129,0.28);font-size:18px;cursor:pointer;transition:transform 0.15s ease;">${emoji}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      });

      const marker = L.marker([shop.lat, shop.lng], { icon }).addTo(group);
      marker.on('click', () => {
        setSelectedShop(shop);
        map.panTo([shop.lat, shop.lng], { animate: true });
      });
    }

    map.setView(mapCenter, RADIUS_ZOOM[radiusKm], { animate: true });
  }, [shops, radiusKm, selectedShop, isVendor, mapCenter]);

  const handleRecenter = () => {
    mapInstanceRef.current?.setView(mapCenter, RADIUS_ZOOM[radiusKm], {
      animate: true,
    });
  };

  const handleClaimFromMap = async () => {
    if (!selectedShop) return;
    setClaiming(true);
    try {
      const res = await api.swipeShop(selectedShop.id, {
        action: 'right',
        github_handle: githubHandle,
        student_name: studentName,
      });
      if (res.chat_id) {
        navigate(`/works?chat=${encodeURIComponent(res.chat_id)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open chat');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-3 pb-4">
      <SeoHead
        title={
          isVendor
            ? 'My Shop & Discovery Radius | SkillSwap Street'
            : 'Live Campus Map | SkillSwap Street'
        }
        description={
          isVendor
            ? 'View your shop pin and active student discovery radius around KLS GIT Belagavi.'
            : 'Real-time Leaflet neighborhood map of local shops around KLS GIT Belagavi.'
        }
        canonicalPath="/map"
      />

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadShops(radiusKm)}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Clean Full-Height Map Container */}
      <div className="relative h-[68vh] min-h-[420px] w-full overflow-hidden rounded-3xl border border-[#FFE4E9] bg-[#FFFDF9] shadow-sm">
        <div ref={mapContainerRef} className="h-full w-full z-0" />

        {/* Floating Top Controls: Radius Pills + Recenter */}
        <div className="absolute inset-x-3 top-3 z-[400] flex items-center justify-between gap-2 pointer-events-none">
          <h1 className="pointer-events-auto rounded-full bg-white/95 px-3 py-1.5 text-xs font-extrabold text-[#1E1B18] shadow-md backdrop-blur-xs">
            {isVendor
              ? `📍 ${shops.length > 0 ? 'My Shop' : 'No Shop'}`
              : `📍 ${shops.length} Live`}
          </h1>

          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-white/95 p-1 shadow-md backdrop-blur-xs">
            <span className="px-2 text-[11px] font-extrabold text-[#1E1B18]">
              {radiusKm} km
              {radiusKm === 5 &&
                ` (${Math.floor(autoExpandSec / 60)}:${String(autoExpandSec % 60).padStart(2, '0')})`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!isVendor) setSelectedShop(null);
                if (radiusKm === 5) {
                  setRadiusKm(10);
                } else {
                  setAutoExpandSec(300);
                  setRadiusKm(5);
                }
              }}
              className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold text-white cursor-pointer ${
                isVendor
                  ? 'bg-[#10B981] hover:bg-[#059669]'
                  : 'bg-[#FF4D6D] hover:bg-[#E11D48]'
              }`}
            >
              {radiusKm === 10 ? '↺ 5 km' : '⚡ +5m → 10 km'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Recenter map"
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#1E1B18] shadow-md hover:bg-[#FFF5F7] cursor-pointer"
          >
            <Crosshair
              className={`h-4 w-4 ${isVendor ? 'text-[#10B981]' : 'text-[#FF4D6D]'}`}
            />
          </button>
        </div>

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-[450] flex items-center justify-center bg-white/75 backdrop-blur-xs">
            <ExpandingRadiusRipple radiusKm={radiusKm} />
          </div>
        )}

        {/* Vendor Empty State */}
        {isVendor && !loading && shops.length === 0 && (
          <div className="absolute inset-x-3 bottom-3 z-[450] rounded-3xl border border-[#A7F3D0] bg-white/98 p-4 shadow-xl backdrop-blur-md text-center space-y-2">
            <p className="text-sm font-extrabold text-[#1E1B18]">
              No shop posted on the map yet
            </p>
            <p className="text-xs text-[#57534E]">
              Post your shop from Profile to pin your business and broadcast your discovery radius.
            </p>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="rounded-full bg-[#FF4D6D] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
            >
              Post a Shop →
            </button>
          </div>
        )}

        {/* Minimal Bottom Preview Sheet on Pin Tap */}
        {selectedShop && (
          <div className="absolute inset-x-3 bottom-3 z-[450] rounded-3xl border border-[#FFE4E9] bg-white/98 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-center gap-3">
              <img
                src={selectedShop.photo_url}
                alt={selectedShop.name}
                className="h-14 w-14 shrink-0 rounded-2xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#10B981]">
                    {CATEGORY_EMOJI[selectedShop.category] ?? '🏪'}{' '}
                    {getCategoryLabel(selectedShop.category)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedShop(null)}
                    aria-label="Close preview"
                    className="rounded-full p-1 text-[#57534E] hover:bg-[#FFF5F7]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <h2 className="truncate text-sm font-extrabold text-[#1E1B18]">
                  {selectedShop.name}
                </h2>
                <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#57534E]">
                  <MapPin className="h-3 w-3 text-[#FF4D6D]" />
                  {isVendor
                    ? `${selectedShop.location_area} • ${radiusKm} km radius`
                    : `${selectedShop.distance_km.toFixed(1)} km away`}
                </p>
              </div>
            </div>

            {isVendor ? (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/shop/${selectedShop.slug}`)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#10B981] py-2.5 text-xs font-extrabold text-white shadow-sm shadow-[#10B981]/30 hover:bg-[#059669] cursor-pointer"
                >
                  Open Storefront
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/works')}
                  className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-extrabold text-[#047857] hover:bg-[#D1FAE5] cursor-pointer"
                >
                  My Posts
                </button>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleClaimFromMap()}
                  disabled={claiming}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FF4D6D] py-2.5 text-xs font-extrabold text-white shadow-sm shadow-[#FF4D6D]/30 hover:bg-[#E11D48] disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {claiming ? 'Opening…' : 'Claim & Chat →'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/shop/${selectedShop.slug}`)}
                  aria-label="Open storefront"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#FFE4E9] bg-[#FFF5F7] text-[#1E1B18] hover:bg-[#FFE4E9] cursor-pointer"
                >
                  <ExternalLink className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
