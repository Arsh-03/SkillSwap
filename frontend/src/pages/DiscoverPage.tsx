import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  Check,
  ExternalLink,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { LottieVisual } from '../components/ui/LottieVisual';
import {
  ExpandingRadiusRipple,
  FlowingWaveShimmer,
  WatermelonSeedPulse,
} from '../components/ui/WatermelonLoader';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  AwardedContract,
  ChatThreadSummary,
  FeedShop,
  RadiusTierKm,
  SwipeAction,
} from '../types/api';
import {
  getCategoryLabel,
  getContractStatusBadge,
  getShopStatusBadge,
  LANGUAGE_LABELS,
} from '../utils/labels';

function VendorClientsView() {
  const { user } = useAuth();
  const githubHandle =
    user?.github_handle && user.github_handle !== 'vendor-verified'
      ? user.github_handle
      : 'maazkole';

  const [activeChats, setActiveChats] = useState<ChatThreadSummary[]>([]);
  const [awardedContracts, setAwardedContracts] = useState<AwardedContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClients = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      if (!silent) setError(null);
      try {
        const works = await api.getWorks(githubHandle);
        let chats = works.active_chats;
        let contracts = works.awarded_contracts;

        // If the vendor has specific posted shops, scope to those shops when available
        if (user) {
          const vendorShopIds = new Set<string>();
          const vendorShopSlugs = new Set<string>();
          if (user.shop_slug) vendorShopSlugs.add(user.shop_slug);

          try {
            const feed = await api.getFeed(10, 'maazkole');
            const ownerLower = user.name.trim().toLowerCase();
            const bizLower = user.business_name?.trim().toLowerCase();
            for (const shop of feed.shops) {
              const matchesOwner =
                ownerLower.length > 0 &&
                shop.owner_name.trim().toLowerCase() === ownerLower;
              const matchesBiz =
                Boolean(bizLower) &&
                shop.name.trim().toLowerCase() === bizLower;
              const matchesSlug =
                Boolean(user.shop_slug) && shop.slug === user.shop_slug;
              if (matchesOwner || matchesBiz || matchesSlug) {
                vendorShopIds.add(shop.id);
                vendorShopSlugs.add(shop.slug);
              }
            }
          } catch {
            // Fall back to works list if feed lookup fails
          }

          if (vendorShopIds.size > 0 || vendorShopSlugs.size > 0) {
            const scopedChats = chats.filter(
              (c) =>
                vendorShopIds.has(c.shop_id) || vendorShopSlugs.has(c.shop_slug)
            );
            const scopedContracts = contracts.filter(
              (c) =>
                vendorShopIds.has(c.shop_id) || vendorShopSlugs.has(c.shop_slug)
            );
            if (scopedChats.length > 0 || scopedContracts.length > 0) {
              chats = scopedChats;
              contracts = scopedContracts;
            }
          }
        }

        setActiveChats(chats);
        setAwardedContracts(contracts);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load current clients');
        }
      } finally {
        setLoading(false);
      }
    },
    [githubHandle, user]
  );

  useEffect(() => {
    void loadClients();
    const timer = window.setInterval(() => void loadClients(true), 15000);
    return () => window.clearInterval(timer);
  }, [loadClients]);

  const totalClients = activeChats.reduce(
    (acc, chat) => acc + Math.max(1, chat.candidates.length),
    0
  );

  return (
    <div className="space-y-4 pb-4">
      <SeoHead
        title="Current Clients & Active Builders | SkillSwap Street"
        description="View student builders and clients currently working on your neighborhood shop storefronts."
        canonicalPath="/"
      />

      <section className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-[#1E1B18]">
            Current Clients
          </h1>
          <p className="text-xs text-[#57534E]">
            Builders &amp; active sprints you’re working with
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1 text-xs font-extrabold text-[#047857]">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          {totalClients} Active
        </span>
      </section>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadClients()}
          onDismiss={() => setError(null)}
        />
      )}

      {loading ? (
        <WatermelonSeedPulse label="Loading your current clients…" />
      ) : activeChats.length === 0 && awardedContracts.length === 0 ? (
        <div className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/50 p-6 text-center space-y-2.5">
          <Users className="mx-auto h-7 w-7 text-[#10B981]" aria-hidden="true" />
          <h2 className="text-sm font-extrabold text-[#1E1B18]">
            No active clients yet
          </h2>
          <p className="text-xs text-[#57534E]">
            Once a student builder swipes right on your shop post, they’ll appear here as an active client.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <Link
              to="/works"
              className="rounded-full bg-[#10B981] px-4 py-2 text-xs font-extrabold text-white"
            >
              View My Posts
            </Link>
            <Link
              to="/profile"
              className="rounded-full border border-[#FFE4E9] bg-[#FFF5F7] px-4 py-2 text-xs font-bold text-[#FF4D6D]"
            >
              Post a Shop
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {activeChats.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
                Active Sprint Clients
              </h2>
              {activeChats.map((chat) => {
                const badge = getContractStatusBadge(chat.contract_status);
                return (
                  <div
                    key={chat.chat_id}
                    className="rounded-3xl border border-[#FFE4E9] bg-white p-3.5 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={chat.shop_photo_url}
                          alt={chat.shop_name}
                          width={44}
                          height={44}
                          className="h-11 w-11 shrink-0 rounded-2xl object-cover border border-[#FFE4E9]"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-[#1E1B18] truncate">
                            {chat.shop_name}
                          </h3>
                          <p className="text-[11px] text-[#57534E] truncate">
                            {chat.location_area} • {chat.candidate_count}/{chat.max_candidates} slots
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Client / Builder Cards */}
                    <div className="space-y-1.5">
                      {chat.candidates.map((cand) => (
                        <div
                          key={cand.github_handle}
                          className="flex items-center justify-between rounded-2xl bg-[#ECFDF5]/60 border border-[#A7F3D0] px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-xs font-extrabold text-white">
                              {cand.avatar_initials}
                            </span>
                            <div className="min-w-0">
                              <span className="block text-xs font-extrabold text-[#1E1B18] truncate">
                                {cand.student_name}
                              </span>
                              <span className="block text-[10px] font-semibold text-[#047857] truncate">
                                @{cand.github_handle} • {cand.shipped_count} shipped •{' '}
                                {cand.distance_km.toFixed(1)} km away
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#047857] border border-[#A7F3D0]">
                            Working
                          </span>
                        </div>
                      ))}
                    </div>

                    {chat.last_message && (
                      <p className="line-clamp-1 rounded-2xl bg-[#FFF5F7] px-3 py-1.5 text-xs text-[#57534E]">
                        {chat.last_message}
                      </p>
                    )}

                    <div className="flex gap-2">
                      <Link
                        to={`/works?chat=${encodeURIComponent(chat.chat_id)}`}
                        className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FF4D6D] py-2 text-xs font-extrabold text-white hover:bg-[#E11D48]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Chat
                      </Link>
                      <Link
                        to={`/shop/${chat.shop_slug}`}
                        className="flex items-center justify-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-bold text-[#047857] hover:bg-[#D1FAE5]"
                      >
                        Storefront
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {awardedContracts.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
                Locked Sprint Contracts
              </h2>
              {awardedContracts.map((contract) => (
                <div
                  key={contract.id}
                  className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/40 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#1E1B18]">
                        {contract.shop_name}
                      </h3>
                      <p className="text-xs font-semibold text-[#047857]">
                        Client: @{contract.student_github} • ₹{contract.price_inr} •{' '}
                        {contract.deadline_hours}h sprint
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#A7F3D0] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Locked
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/works?chat=${encodeURIComponent(contract.chat_id)}`}
                      className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[#10B981] py-2 text-xs font-extrabold text-white hover:bg-[#059669]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      View Contract Chat
                    </Link>
                    <Link
                      to={`/shop/${contract.shop_slug}`}
                      className="flex items-center justify-center gap-1 rounded-full border border-[#A7F3D0] bg-white px-3.5 py-2 text-xs font-bold text-[#047857]"
                    >
                      Storefront
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export function DiscoverPage() {
  const { user } = useAuth();
  if (user?.role === 'vendor') {
    return <VendorClientsView />;
  }
  return <StudentDiscoverView />;
}

function StudentDiscoverView() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const githubHandle = user?.github_handle ?? 'maazkole';
  const studentName = user?.name ?? 'Maaz Kole';

  const [radiusKm, setRadiusKm] = useState<RadiusTierKm>(5);
  const [autoExpandSec, setAutoExpandSec] = useState<number>(300);
  const [shops, setShops] = useState<FeedShop[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanding, setExpanding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [historyStack, setHistoryStack] = useState<number[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('Live');

  // Voice waveform playback state
  const [playingVoice, setPlayingVoice] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const voiceTimerRef = useRef<number | null>(null);

  // Touch/Pointer swipe gesture state (axis-locked to prevent mis-swipes)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const isHorizontalSwipeRef = useRef(false);

  const fetchFeed = useCallback(
    async (targetRadius: RadiusTierKm, silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await api.getFeed(targetRadius, githubHandle);
        setShops(res.shops);
        setRadiusKm(res.radius_km);
        if (!silent) {
          setCurrentIndex(0);
          setHistoryStack([]);
        }
        setLastSyncedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load nearby shops');
        }
      } finally {
        setLoading(false);
        setExpanding(false);
      }
    },
    [githubHandle]
  );

  useEffect(() => {
    void fetchFeed(5);
  }, [fetchFeed]);

  // Automatic 5-minute expansion timer from 5km -> 10km (city-wide)
  useEffect(() => {
    if (radiusKm >= 10) return undefined;
    const tick = window.setInterval(() => {
      setAutoExpandSec((prev) => {
        if (prev <= 1) {
          setExpanding(true);
          void fetchFeed(10);
          showToast('5m elapsed! Auto-expanded to 10 km city-wide ring.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [radiusKm, fetchFeed]);

  // Real-time feed polling every 15 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchFeed(radiusKm, true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [fetchFeed, radiusKm]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) window.clearTimeout(voiceTimerRef.current);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [currentIndex]);

  const currentShop = shops[currentIndex] ?? null;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const handleToggleVoice = () => {
    if (!currentShop) return;
    if (playingVoice) {
      setPlayingVoice(false);
      if (voiceTimerRef.current) window.clearTimeout(voiceTimerRef.current);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      return;
    }

    setPlayingVoice(true);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(currentShop.voice_transcript);
      utter.rate = 0.98;
      utter.onend = () => setPlayingVoice(false);
      window.speechSynthesis.speak(utter);
    }
    voiceTimerRef.current = window.setTimeout(() => {
      setPlayingVoice(false);
    }, 8000);
  };

  const handleSwipe = async (action: SwipeAction) => {
    if (action === 'undo') {
      if (historyStack.length === 0) return;
      const prevIdx = historyStack[historyStack.length - 1];
      const prevShop = shops[prevIdx];
      setHistoryStack((prev) => prev.slice(0, -1));
      setCurrentIndex(prevIdx);
      setPlayingVoice(false);
      if (prevShop) {
        try {
          await api.swipeShop(prevShop.id, {
            action: 'undo',
            github_handle: githubHandle,
            student_name: studentName,
          });
          showToast('Undid last swipe');
        } catch {
          // Local undo still works cleanly
        }
      }
      return;
    }

    if (!currentShop) return;
    const swipedShop = currentShop;
    setPlayingVoice(false);
    setShowTranscript(false);
    setHistoryStack((prev) => [...prev, currentIndex]);
    setCurrentIndex((prev) => prev + 1);

    try {
      const res = await api.swipeShop(swipedShop.id, {
        action,
        github_handle: githubHandle,
        student_name: studentName,
      });

      if (action === 'right' && res.chat_id) {
        showToast(`Sprint chat opened for ${swipedShop.name}!`);
        window.setTimeout(() => {
          navigate(`/works?chat=${encodeURIComponent(res.chat_id ?? '')}`);
        }, 450);
      } else if (action === 'down') {
        showToast(`Saved ${swipedShop.name} to Bucket`);
      } else {
        showToast(`Skipped ${swipedShop.name}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Swipe failed');
    }
  };

  const handleExpandRadius = () => {
    const next: RadiusTierKm = radiusKm === 5 ? 10 : 5;
    setExpanding(true);
    if (next === 5) setAutoExpandSec(300);
    void fetchFeed(next);
    if (next === 10) {
      showToast('⚡ Expanded to 10 km! City-wide shops now visible to KLS GIT.');
    } else {
      showToast('Reset to 5 km KLS GIT entry ring.');
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a')) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    isHorizontalSwipeRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;

    if (!isHorizontalSwipeRef.current) {
      if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        isHorizontalSwipeRef.current = true;
      } else {
        return;
      }
    }

    setDragOffset({ x: dx, y: 0 });
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current) return;
    const { x } = dragOffset;
    const wasSwipe = isHorizontalSwipeRef.current;
    dragStartRef.current = null;
    isHorizontalSwipeRef.current = false;
    setDragOffset({ x: 0, y: 0 });

    if (!wasSwipe) return;
    if (x > 105) {
      void handleSwipe('right');
    } else if (x < -105) {
      void handleSwipe('left');
    }
  };

  return (
    <div className="space-y-3 pb-4">
      <SeoHead
        title="Discover Nearby Shops | SkillSwap Street"
        description="Swipe local Belagavi shops within 2km–10km, listen to voice notes, and join 48-hour student sprint chats."
        canonicalPath="/"
      />

      {/* Top Radius & Live Strip */}
      <section className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-extrabold tracking-tight text-[#1E1B18]">
              Nearby Shops
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#047857]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
              {lastSyncedAt}
            </span>
          </div>
          <p className="text-[11px] font-semibold text-[#57534E]">
            ← Skip &nbsp;•&nbsp; 🔖 Bucket &nbsp;•&nbsp; → Chat
          </p>
        </div>

        <button
          type="button"
          onClick={handleExpandRadius}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold text-[#047857] hover:bg-[#D1FAE5] transition-colors cursor-pointer"
        >
          <MapPin className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
          <span>
            {radiusKm} km{' '}
            {radiusKm === 5 &&
              `(${Math.floor(autoExpandSec / 60)}:${String(autoExpandSec % 60).padStart(2, '0')})`}
          </span>
          <span className="rounded-full bg-[#FF4D6D] px-2 py-0.5 text-[10px] font-extrabold text-white">
            {radiusKm === 10 ? '↺ 5 km' : '⚡ +5m → 10 km'}
          </span>
        </button>
      </section>

      {toast && (
        <div
          role="status"
          className="rounded-full bg-[#1E1B18] px-4 py-2 text-center text-xs font-semibold text-white shadow-md"
        >
          {toast}
        </div>
      )}

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void fetchFeed(radiusKm)}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Loading / Expanding States */}
      {expanding ? (
        <div className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7]/60 p-6">
          <ExpandingRadiusRipple radiusKm={radiusKm} />
        </div>
      ) : loading ? (
        <FlowingWaveShimmer lines={4} />
      ) : !currentShop ? (
        /* Empty Deck State */
        <div className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7] p-6 text-center space-y-4">
          <div className="mx-auto flex items-center justify-center">
            <LottieVisual preset="spark" className="h-20 w-20" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#1E1B18]">
              You’ve seen all shops in {radiusKm} km!
            </h2>
            <p className="text-xs text-[#57534E]">
              Expand your Rapido campus ring to discover more neighborhood vendors.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {radiusKm < 10 && (
              <button
                type="button"
                onClick={handleExpandRadius}
                className="rounded-full bg-[#FF4D6D] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] transition-colors cursor-pointer"
              >
                Expand to {radiusKm === 2 ? '5 km' : '10 km'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchFeed(radiusKm)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FECDD3] bg-white px-4 py-2.5 text-xs font-bold text-[#1E1B18] hover:bg-[#FFF5F7] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Replay Deck
            </button>
          </div>
        </div>
      ) : (
        /* Active Swipe Card */
        <div className="space-y-4">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              transform: `translate(${dragOffset.x}px, 0px) rotate(${dragOffset.x * 0.04}deg)`,
              transition: dragStartRef.current ? 'none' : 'transform 0.22s ease-out',
            }}
            className="touch-pan-y select-none overflow-hidden rounded-3xl border border-[#FFE4E9] bg-white shadow-lg shadow-[#FF4D6D]/10"
          >
            {/* Shop Hero Photo */}
            <div className="relative h-52 w-full bg-[#FFF5F7]">
              <img
                src={currentShop.photo_url}
                alt={currentShop.name}
                width={720}
                height={480}
                className="h-full w-full object-cover"
              />

              {/* Top Overlay Pills */}
              <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-[11px] font-extrabold text-[#1E1B18] shadow-xs">
                  <MapPin className="h-3 w-3 text-[#FF4D6D]" aria-hidden="true" />
                  {currentShop.distance_km.toFixed(1)} km
                </span>

                <span
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-xs ${
                    getShopStatusBadge(currentShop.status).classes
                  }`}
                >
                  {getShopStatusBadge(currentShop.status).label}
                </span>
              </div>

              {/* Swipe Direction Hint Badge */}
              {Math.abs(dragOffset.x) > 35 && (
                <div
                  className={`absolute top-1/2 -translate-y-1/2 rounded-full px-4 py-1.5 text-xs font-extrabold text-white shadow-lg ${
                    dragOffset.x > 0
                      ? 'left-4 bg-[#10B981]'
                      : 'right-4 bg-[#1E1B18]'
                  }`}
                >
                  {dragOffset.x > 0 ? 'INTERESTED ♥' : 'SKIP ✕'}
                </div>
              )}

              {/* Bottom Overlay Title */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1E1B18]/80 via-[#1E1B18]/35 to-transparent p-4 pt-10 text-white">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-full bg-[#FF4D6D] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {getCategoryLabel(currentShop.category)}
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold leading-tight">
                      {currentShop.name}
                    </h2>
                    <p className="text-xs text-white/90">
                      {currentShop.owner_name} • {currentShop.location_area}
                    </p>
                  </div>
                  <Link
                    to={`/shop/${currentShop.slug}`}
                    aria-label={`Open ${currentShop.name} storefront`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#1E1B18] hover:bg-white transition-colors"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Card Body */}
            <div className="space-y-3.5 p-4">
              {/* 30s Voice Note Player */}
              <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/45 p-3">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-label={playingVoice ? 'Pause voice note' : 'Play voice note'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] text-white shadow-xs hover:bg-[#D97706] transition-colors cursor-pointer"
                  >
                    {playingVoice ? (
                      <Pause className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4 ml-0.5" aria-hidden="true" />
                    )}
                  </button>

                  {/* Animated Waveform Bars */}
                  <div className="flex flex-1 items-center gap-1 h-6" aria-hidden="true">
                    {[40, 75, 55, 95, 65, 85, 45, 90, 60, 80, 50, 70, 95, 55, 65].map(
                      (h, idx) => (
                        <span
                          key={idx}
                          style={{
                            height: `${h}%`,
                            animationDelay: `${idx * 70}ms`,
                          }}
                          className={`w-1 flex-1 rounded-full ${
                            playingVoice
                              ? 'bg-[#FF4D6D] animate-voice-bar'
                              : 'bg-[#F59E0B]/60'
                          }`}
                        />
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowTranscript((v) => !v)}
                    className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E1B18] border border-[#FDE68A] cursor-pointer"
                  >
                    {LANGUAGE_LABELS[currentShop.language]?.native ?? 'Voice'} •{' '}
                    {currentShop.voice_note_duration_sec}s
                  </button>
                </div>

                {showTranscript && (
                  <p className="mt-2 rounded-xl bg-white/85 p-2.5 text-xs leading-relaxed text-[#1E1B18]">
                    “{currentShop.voice_transcript}”
                  </p>
                )}
              </div>

              {/* Compact Highlights + Direct CTA */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {currentShop.requirements_highlights.slice(0, 2).map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FFF5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1E1B18]"
                    >
                      <Check className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                      {item}
                    </span>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#57534E]">
                  <Users className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                  {currentShop.active_chat_count}/{currentShop.max_chat_slots} open
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleSwipe('right')}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF4D6D] py-3 text-sm font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] active:scale-98 transition-all cursor-pointer"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Claim &amp; Chat with {currentShop.owner_name.split(' ')[0]} →
              </button>
            </div>
          </div>

          {/* Swipe Action Controls */}
          <div className="flex items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => void handleSwipe('undo')}
              disabled={historyStack.length === 0}
              aria-label="Undo last swipe"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#FFE4E9] bg-white text-[#57534E] shadow-sm hover:bg-[#FFF5F7] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void handleSwipe('left')}
              aria-label="Skip shop"
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#FECDD3] bg-white text-[#1E1B18] shadow-md hover:bg-[#FFF5F7] active:scale-95 transition-all cursor-pointer"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void handleSwipe('down')}
              aria-label="Save to Bucket"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] shadow-md hover:bg-[#FDE68A]/70 active:scale-95 transition-all cursor-pointer"
            >
              <Bookmark className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void handleSwipe('right')}
              aria-label="Interested and start sprint chat"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FF4D6D] text-white shadow-lg shadow-[#FF4D6D]/35 hover:bg-[#E11D48] active:scale-95 transition-all cursor-pointer"
            >
              <Heart className="h-6 w-6 fill-current" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
