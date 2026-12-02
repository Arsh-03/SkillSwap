import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  MapPin,
  MessageCircle,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  Printer,
  QrCode,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { MarkdownText } from '../components/ui/MarkdownText';
import { Modal } from '../components/ui/Modal';
import { WatermelonSeedPulse } from '../components/ui/WatermelonLoader';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  CreateOrderResponse,
  LanguageCode,
  PaymentMethod,
  ShopDetailResponse,
} from '../types/api';
import { getCategoryLabel, getShopStatusBadge, LANGUAGE_LABELS } from '../utils/labels';

export function ShopDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { user, openAuthModal } = useAuth();
  const [detail, setDetail] = useState<ShopDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'deliverables' | 'storefront'>('deliverables');
  const [playingVoice, setPlayingVoice] = useState(false);
  const [claiming, setClaiming] = useState(false);

  // Cart & Order State
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState('Maaz');
  const [customerPhone, setCustomerPhone] = useState('+919845099887');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderResult, setOrderResult] = useState<CreateOrderResponse | null>(null);

  // QR Poster & Voice Update Modals
  const [qrOpen, setQrOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceCmd, setVoiceCmd] = useState('Benne Dosa 55 rupees');
  const [voiceLang, setVoiceLang] = useState<LanguageCode>('en');
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);

  const loadShop = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getShopBySlug(slug);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load storefront');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadShop();
  }, [loadShop]);

  const cartItems = useMemo(() => {
    if (!detail) return [];
    return detail.menu_items
      .filter((item) => (cart[item.id] ?? 0) > 0)
      .map((item) => ({ item, quantity: cart[item.id] ?? 0 }));
  }, [detail, cart]);

  const totalInr = useMemo(
    () =>
      cartItems.reduce(
        (sum, entry) => sum + entry.item.price_inr * entry.quantity,
        0
      ),
    [cartItems]
  );

  const updateQty = (itemId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[itemId] ?? 0) + delta);
      return { ...prev, [itemId]: nextQty };
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || cartItems.length === 0) return;

    setPlacingOrder(true);
    setError(null);
    try {
      const res = await api.placeOrder(detail.shop.id, {
        customer_name: customerName.trim() || 'Student Customer',
        customer_phone: customerPhone.trim() || '+919845000000',
        items: cartItems.map((c) => ({
          menu_item_id: c.item.id,
          quantity: c.quantity,
        })),
        payment_method: paymentMethod,
      });
      setOrderResult(res);
      setCart({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleVoiceUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !voiceCmd.trim()) return;
    setVoiceStatus(null);
    try {
      const res = await api.applyVoiceUpdate(detail.shop.id, {
        voice_command: voiceCmd.trim(),
        language: voiceLang,
      });
      setDetail((prev) =>
        prev ? { ...prev, menu_items: res.updated_items } : prev
      );
      setVoiceStatus(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice update failed');
    }
  };

  const storeUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/shop/${slug}`
      : `https://skillswapstreet.in/shop/${slug}`;

  const downloadTextFile = (filename: string, content: string, mime = 'text/markdown') => {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleToggleVoice = () => {
    if (!detail) return;
    if (playingVoice) {
      setPlayingVoice(false);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      return;
    }
    setPlayingVoice(true);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(detail.shop.voice_transcript);
      utter.rate = 0.98;
      utter.onend = () => setPlayingVoice(false);
      window.speechSynthesis.speak(utter);
    }
    window.setTimeout(() => setPlayingVoice(false), 8000);
  };

  const handleClaimFromDetail = async () => {
    if (!detail) return;
    if (!user || user.role !== 'student') {
      openAuthModal();
      return;
    }
    setClaiming(true);
    try {
      const res = await api.swipeShop(detail.shop.id, {
        action: 'right',
        github_handle: user?.github_handle ?? 'maazkole',
        student_name: user?.name ?? 'Student Builder',
      });
      if (res.chat_id) {
        navigate(`/works?chat=${encodeURIComponent(res.chat_id)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open sprint chat');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <SeoHead
        title={`${detail?.shop.name ?? 'Storefront'} | SkillSwap Street`}
        description={`Order directly from ${detail?.shop.name ?? 'this neighborhood shop'} via WhatsApp and zero-commission UPI QR.`}
        canonicalPath={`/shop/${slug}`}
      />

      <div className="no-print flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#FFE4E9] bg-white px-3 py-1.5 text-xs font-bold text-[#1E1B18] hover:bg-[#FFF5F7]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back
        </Link>

        <div className="flex items-center gap-1.5">
          {user?.role === 'vendor' && (
            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-3 py-1.5 text-xs font-bold text-[#B45309] cursor-pointer"
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              Voice Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 text-xs font-bold text-[#047857] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            QR Poster
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadShop()}
          onDismiss={() => setError(null)}
        />
      )}

      {loading || !detail ? (
        <WatermelonSeedPulse label="Loading live storefront…" />
      ) : (
        <>
          {/* Hero Storefront Card */}
          <section className="overflow-hidden rounded-3xl border border-[#FFE4E9] bg-white shadow-sm">
            <div className="relative h-44 w-full bg-[#FFF5F7]">
              <img
                src={detail.shop.photo_url}
                alt={detail.shop.name}
                width={720}
                height={480}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-3 top-3 flex items-center justify-between">
                <span className="rounded-full bg-white/95 px-3 py-1 text-[11px] font-extrabold text-[#1E1B18]">
                  {getCategoryLabel(detail.shop.category)}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    getShopStatusBadge(detail.shop.status).classes
                  }`}
                >
                  {getShopStatusBadge(detail.shop.status).label}
                </span>
              </div>
            </div>

            <div className="p-4 space-y-2">
              <h1 className="text-xl font-extrabold text-[#1E1B18]">
                {detail.shop.name}
              </h1>
              <p className="text-xs text-[#57534E] flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#FF4D6D]" aria-hidden="true" />
                {detail.shop.location_area} • {detail.shop.timings}
              </p>

              {/* Crafted & Shipped Endorsement Card */}
              {detail.endorsement && (
                <Link
                  to="/profile"
                  className="mt-2 flex items-center justify-between rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                    <span className="font-bold text-[#047857]">
                      Crafted & Shipped by @{detail.endorsement.github_handle}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#047857]">
                    {detail.endorsement.badge_hash}
                  </span>
                </Link>
              )}
            </div>
          </section>

          {/* Deliverables vs Storefront Tabs */}
          <div className="no-print grid grid-cols-2 gap-1.5 rounded-full border border-[#FFE4E9] bg-[#FFF5F7] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('deliverables')}
              className={`rounded-full py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'deliverables'
                  ? 'bg-[#FF4D6D] text-white shadow-xs'
                  : 'text-[#57534E]'
              }`}
            >
              📄 Deliverables &amp; Docs
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('storefront')}
              className={`rounded-full py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'storefront'
                  ? 'bg-[#10B981] text-white shadow-xs'
                  : 'text-[#57534E]'
              }`}
            >
              🛍️ Live Storefront
            </button>
          </div>

          {activeTab === 'deliverables' ? (
            <div className="space-y-3">
              {/* Vendor Voice Note Card */}
              <section className="rounded-3xl border border-[#FDE68A] bg-[#FEF3C7]/45 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#B45309]">
                    🎙️ Vendor Voice Note ({LANGUAGE_LABELS[detail.shop.language]?.native ?? 'Local'})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${detail.shop.slug}-voice-transcript.txt`,
                        detail.shop.voice_transcript,
                        'text/plain'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#B45309] border border-[#FDE68A] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    Transcript
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-label={playingVoice ? 'Pause voice note' : 'Play voice note'}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] text-white shadow-xs cursor-pointer"
                  >
                    {playingVoice ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                  </button>
                  <p className="text-xs leading-relaxed text-[#1E1B18]">
                    “{detail.shop.voice_transcript}”
                  </p>
                </div>
              </section>

              {/* Generated requirements.md Card */}
              <section className="rounded-3xl border border-[#FFE4E9] bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FF4D6D]">
                    <Sparkles className="h-4 w-4" />
                    AI Generated requirements.md
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${detail.shop.slug}-requirements.md`,
                        detail.shop.requirements_md
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#FF4D6D] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#E11D48] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download .md
                  </button>
                </div>

                <div className="rounded-2xl bg-[#FFFDF9] border border-[#FFE4E9] p-3 text-xs leading-relaxed text-[#1E1B18]">
                  <MarkdownText content={detail.shop.requirements_md} />
                </div>
              </section>

              {/* Uploaded Vendor Documents & Assets */}
              <section className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4 space-y-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#047857]">
                  Uploaded Vendor Documents
                </h2>
                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-2xl bg-white px-3.5 py-2.5 border border-[#D1FAE5]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 text-[#10B981] shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#1E1B18]">
                          {detail.shop.slug}-brochure-assets.md
                        </p>
                        <p className="text-[10px] text-[#57534E]">
                          Vendor catalog, pricing &amp; UPI details
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const catalogLines = detail.menu_items
                          .map(
                            (m) =>
                              `- **${m.name}** (${m.local_name}) [${m.category}]: ₹${m.price_inr}`
                          )
                          .join('\n');
                        const doc = [
                          `# ${detail.shop.name} — Vendor Catalog & AI Brief`,
                          ``,
                          `- **Owner:** ${detail.shop.owner_name}`,
                          `- **Category:** ${getCategoryLabel(detail.shop.category)}`,
                          `- **Address:** ${detail.shop.location_area}`,
                          `- **Timings:** ${detail.shop.timings}`,
                          `- **WhatsApp:** ${detail.shop.whatsapp_number}`,
                          `- **UPI:** ${detail.shop.upi_id}`,
                          ``,
                          `## Catalog & Service Pricing`,
                          catalogLines || '- No items listed yet',
                          ``,
                          `## Vendor Voice Prompt / Brief`,
                          detail.shop.voice_transcript || 'N/A',
                          ``,
                          `---`,
                          ``,
                          detail.shop.requirements_md,
                        ].join('\n');
                        downloadTextFile(`${detail.shop.slug}-brochure-assets.md`, doc);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857] hover:bg-[#D1FAE5] cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </button>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl bg-white px-3.5 py-2.5 border border-[#D1FAE5]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 text-[#FF4D6D] shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#1E1B18]">
                          {detail.shop.slug}-storefront-photo.jpg
                        </p>
                        <p className="text-[10px] text-[#57534E]">Original shop photo</p>
                      </div>
                    </div>
                    <a
                      href={detail.shop.photo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={`${detail.shop.slug}-photo.jpg`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FFF5F7] px-2.5 py-1 text-[11px] font-bold text-[#FF4D6D] hover:bg-[#FFE4E9]"
                    >
                      <Download className="h-3 w-3" />
                      Open
                    </a>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleClaimFromDetail()}
                  disabled={claiming}
                  className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-[#FF4D6D] py-3 text-xs font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  {claiming ? 'Opening Chat…' : `Claim & Chat with ${detail.shop.owner_name} →`}
                </button>
              </section>
            </div>
          ) : (
            <>
              {/* Menu List (Live Storefront View) */}
              <section className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
                Live Menu ({LANGUAGE_LABELS[detail.shop.language]?.native ?? 'Local'})
              </h2>
            <div className="space-y-2">
              {detail.menu_items.map((item) => {
                const qty = cart[item.id] ?? 0;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-3xl border p-3.5 transition-colors ${
                      item.in_stock
                        ? 'border-[#FFE4E9] bg-white'
                        : 'border-[#E7E5E4] bg-[#F5F5F4] opacity-60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-[#1E1B18]">
                          {item.name}
                        </h3>
                        {item.is_popular && (
                          <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                            Popular
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#57534E]">
                        {item.local_name} •{' '}
                        <span className="font-extrabold text-[#FF4D6D]">
                          ₹{item.price_inr}
                        </span>
                      </p>
                    </div>

                    {item.in_stock ? (
                      <div className="flex items-center gap-2">
                        {qty > 0 && (
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, -1)}
                            aria-label={`Remove ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#FECDD3] bg-[#FFF5F7] text-[#FF4D6D] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                        {qty > 0 && (
                          <span className="w-4 text-center text-xs font-extrabold text-[#1E1B18]">
                            {qty}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          aria-label={`Add ${item.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF4D6D] text-white shadow-xs hover:bg-[#E11D48] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#57534E]">
                        Sold Out
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Checkout / Order Confirmation */}
          {orderResult ? (
            <section className="rounded-3xl border-2 border-[#10B981] bg-[#ECFDF5] p-4 space-y-3 text-center">
              <CheckCircle2
                className="mx-auto h-10 w-10 text-[#10B981]"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-extrabold text-[#1E1B18]">
                  Order {orderResult.order_id} Ready!
                </h2>
                <p className="text-xs text-[#047857]">
                  Total: ₹{orderResult.total_inr} • Zero commission
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={orderResult.whatsapp_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#10B981] py-2.5 text-xs font-bold text-white"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Send WhatsApp
                </a>
                <a
                  href={orderResult.upi_url}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF4D6D] py-2.5 text-xs font-bold text-white"
                >
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  Pay UPI ₹{orderResult.total_inr}
                </a>
              </div>
            </section>
          ) : (
            cartItems.length > 0 && (
              <form
                onSubmit={(e) => void handlePlaceOrder(e)}
                className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1E1B18]">
                    <ShoppingBag className="h-4 w-4 text-[#FF4D6D]" aria-hidden="true" />
                    Your Basket ({cartItems.reduce((s, c) => s + c.quantity, 0)} items)
                  </span>
                  <span className="text-sm font-extrabold text-[#FF4D6D]">
                    ₹{totalInr}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your Name"
                    className="rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:outline-none"
                  />
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="WhatsApp No."
                    className="rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {(['upi', 'cash'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`flex-1 rounded-full py-1.5 text-xs font-bold cursor-pointer ${
                        paymentMethod === method
                          ? 'bg-[#10B981] text-white'
                          : 'bg-white text-[#57534E] border border-[#FFE4E9]'
                      }`}
                    >
                      {method === 'upi' ? 'UPI Instant Pay' : 'Pay at Counter'}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={placingOrder}
                  className="w-full rounded-full bg-[#FF4D6D] py-3 text-xs font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] disabled:opacity-60 cursor-pointer"
                >
                  {placingOrder
                    ? 'Creating WhatsApp + UPI Link…'
                    : `Order via WhatsApp & UPI • ₹${totalInr}`}
                </button>
              </form>
            )
          )}
            </>
          )}
        </>
      )}

      {/* Printable QR Counter Poster Modal */}
      <Modal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Printable QR Counter Poster"
      >
        {detail && (
          <div className="print-poster space-y-4 text-center">
            <div className="rounded-3xl border-2 border-dashed border-[#FF4D6D] bg-[#FFF5F7] p-5 space-y-3">
              <span className="inline-block rounded-full bg-[#10B981] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                Scan to Order • Zero Fees
              </span>
              <h3 className="text-lg font-extrabold text-[#1E1B18]">
                {detail.shop.name}
              </h3>
              <div className="mx-auto inline-block rounded-2xl bg-white p-3 shadow-sm">
                <QRCodeSVG value={storeUrl} size={160} fgColor="#1E1B18" />
              </div>
              <p className="text-xs font-bold text-[#57534E]">
                UPI: {detail.shop.upi_id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF4D6D] py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print Counter Poster
            </button>
          </div>
        )}
      </Modal>

      {/* Voice Price/Stock Update Modal */}
      <Modal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        title="Vendor Voice Price / Stock Update"
      >
        <form onSubmit={(e) => void handleVoiceUpdate(e)} className="space-y-3">
          <div className="flex gap-1.5">
            {(['en', 'kn', 'hi', 'mr'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setVoiceLang(lang)}
                className={`rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                  voiceLang === lang
                    ? 'bg-[#F59E0B] text-white'
                    : 'bg-[#FFF5F7] text-[#57534E]'
                }`}
              >
                {LANGUAGE_LABELS[lang].native}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            value={voiceCmd}
            onChange={(e) => setVoiceCmd(e.target.value)}
            placeholder="e.g. Benne Dosa 55 rupees or Filter Coffee sold out"
            className="w-full rounded-2xl border border-[#FFE4E9] bg-white p-3 text-xs focus:border-[#FF4D6D] focus:outline-none"
          />
          {voiceStatus && (
            <p className="rounded-2xl bg-[#ECFDF5] px-3 py-2 text-xs font-bold text-[#047857]">
              ✓ {voiceStatus}
            </p>
          )}
          <button
            type="submit"
            className="w-full rounded-full bg-[#FF4D6D] py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            Apply Voice Update
          </button>
        </form>
      </Modal>
    </div>
  );
}
