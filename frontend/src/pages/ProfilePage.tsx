import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  MapPin,
  MessageSquare,
  Mic,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Store,
  Zap,
} from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Modal } from '../components/ui/Modal';
import { HumanCaptcha } from '../components/ui/HumanCaptcha';
import { WatermelonSeedPulse } from '../components/ui/WatermelonLoader';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  FeedShop,
  LanguageCode,
  ShopCategory,
  ShopDetailResponse,
  StudentProfileResponse,
} from '../types/api';
import { getCategoryLabel, LANGUAGE_LABELS } from '../utils/labels';

const GPS_PRESETS = [
  { label: 'KLS GIT Gate', lat: 15.8145, lng: 74.4879 },
  { label: 'RPD College Road', lat: 15.8316, lng: 74.5067 },
  { label: 'Tilakwadi 1st Gate', lat: 15.8392, lng: 74.5041 },
] as const;

const VOICE_PRESETS: Record<LanguageCode, string> = {
  kn: 'ನಮ್ಮಲ್ಲಿ ಬಿಸಿ ಮಸಾಲೆ ದೋಸೆ 50 ರೂಪಾಯಿ, ಇಡ್ಲಿ ವಡೆ 40 ರೂಪಾಯಿ, ಫಿಲ್ಟರ್ ಕಾಫಿ 20 ರೂಪಾಯಿ.',
  hi: 'हमारे यहाँ गरमागरम समोसा 20 रुपये, चाय 15 रुपये और वडा पाव 25 रुपये में मिलता है।',
  mr: 'आमच्याकडे गरमागरम कांदा पोहे ३० रुपये, मिसळ पाव ६० रुपये आणि चहा १५ रुपये.',
  en: 'Fresh masala dosa 50 rupees, filter coffee 20 rupees, quick hostel parcel via WhatsApp.',
};

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, openAuthModal, setAuthenticatedUser, logout } = useAuth();
  const isVendor = user?.role === 'vendor';
  const activeHandle =
    user?.github_handle && user.github_handle !== 'vendor-verified'
      ? user.github_handle
      : 'maazkole';

  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [vendorShops, setVendorShops] = useState<FeedShop[]>([]);
  const [vendorShopDetail, setVendorShopDetail] =
    useState<ShopDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intakeCaptchaOk, setIntakeCaptchaOk] = useState(false);

  // Vendor Intake Modal State
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [category, setCategory] = useState<ShopCategory>('food_stall');
  const [whatsappNumber, setWhatsappNumber] = useState('+919845011223');
  const [upiId, setUpiId] = useState('myshop@okaxis');
  const [language, setLanguage] = useState<LanguageCode>('kn');
  const [gpsIndex, setGpsIndex] = useState(0);
  const [photoHint, setPhotoHint] = useState('Storefront board & counter');
  const [brochureHint, setBrochureHint] = useState('Printed laminated menu');
  const [voiceTranscript, setVoiceTranscript] = useState(VOICE_PRESETS.kn);
  const [dictationLang, setDictationLang] = useState<'en-IN' | 'kn-IN' | 'hi-IN' | 'mr-IN'>('en-IN');
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const baseTranscriptRef = useRef<string>('');
  const committedTranscriptRef = useRef<string>('');
  const latestTranscriptRef = useRef<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [scaffoldSuccessSlug, setScaffoldSuccessSlug] = useState<string | null>(null);

  const stopVoiceRecording = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore MediaRecorder stop errors
      }
    } else if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => stopVoiceRecording();
  }, [stopVoiceRecording]);

  const toggleVoiceRecording = async () => {
    if (isRecording) {
      stopVoiceRecording();
      return;
    }

    setVoiceHint(null);
    const isPresetText = Object.values(VOICE_PRESETS).includes(voiceTranscript.trim());
    baseTranscriptRef.current = isPresetText ? '' : voiceTranscript.trim();
    committedTranscriptRef.current = '';
    latestTranscriptRef.current = baseTranscriptRef.current;
    if (isPresetText) {
      setVoiceTranscript('');
    }

    type SpeechRecognitionResultItem = { transcript: string };
    type SpeechRecognitionResult = ArrayLike<SpeechRecognitionResultItem> & {
      isFinal?: boolean;
    };
    type SpeechRecognitionInstance = {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      maxAlternatives: number;
      onresult:
        | ((e: {
            resultIndex?: number;
            results: ArrayLike<SpeechRecognitionResult>;
          }) => void)
        | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecognitionCtor =
      win.SpeechRecognition ?? win.webkitSpeechRecognition;

    let startedAny = false;

    // 1. Start MediaRecorder for verbatim Gemini audio transcription (when backend Gemini key is active)
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
          const chunks = audioChunksRef.current;
          if (chunks.length > 0) {
            const audioBlob = new Blob(chunks, {
              type: recorder.mimeType || 'audio/webm',
            });
            const effectiveLang = dictationLang.split('-')[0] as LanguageCode;
            setTranscribing(true);
            void api
              .transcribeVoice({
                audio: audioBlob,
                language: effectiveLang,
                shop_name: shopName,
                owner_name: ownerName,
                draft_transcript: latestTranscriptRef.current,
              })
              .then((res) => {
                if (res.source.startsWith('gemini') && res.transcript.trim()) {
                  const combined = [baseTranscriptRef.current, res.transcript.trim()]
                    .filter(Boolean)
                    .join(' ');
                  setVoiceTranscript(combined);
                  latestTranscriptRef.current = combined;
                  setVoiceHint(null);
                }
              })
              .catch(() => {
                // Keep live SpeechRecognition transcript on error
              })
              .finally(() => {
                setTranscribing(false);
              });
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start(500);
        startedAny = true;
      } catch {
        // Continue with SpeechRecognition if MediaRecorder fails
      }
    }

    // 2. Start live browser SpeechRecognition for English & Hindi (skip for Kannada/Marathi where browser STT emits dash noise)
    const useBrowserStt = dictationLang === 'en-IN' || dictationLang === 'hi-IN';
    if (!useBrowserStt) {
      setVoiceHint(
        dictationLang === 'kn-IN'
          ? 'Recording Kannada audio… tap Stop to transcribe in ಕನ್ನಡ.'
          : 'Recording Marathi audio… tap Stop to transcribe in मराठी.'
      );
    }
    if (SpeechRecognitionCtor && useBrowserStt) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = dictationLang;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 3;
        recognition.onresult = (event) => {
          if (recognitionRef.current !== recognition) return;
          let interim = '';
          const startIdx = event.resultIndex ?? 0;
          for (let i = startIdx; i < event.results.length; i += 1) {
            const res = event.results[i];
            const text = res?.[0]?.transcript?.trim() ?? '';
            if (!text) continue;
            if (res.isFinal) {
              committedTranscriptRef.current = [
                committedTranscriptRef.current,
                text,
              ]
                .filter(Boolean)
                .join(' ');
            } else {
              interim = [interim, text].filter(Boolean).join(' ');
            }
          }
          const combined = [
            baseTranscriptRef.current,
            committedTranscriptRef.current,
            interim,
          ]
            .filter(Boolean)
            .join(' ');
          latestTranscriptRef.current = combined;
          setVoiceTranscript(combined);
        };
        recognition.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setVoiceHint('Microphone permission denied — please allow mic access.');
            stopVoiceRecording();
          }
        };
        recognition.onend = () => {
          if (recognitionRef.current === recognition) {
            stopVoiceRecording();
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        startedAny = true;
      } catch {
        // Ignore if SpeechRecognition fails to start when MediaRecorder is running
      }
    }

    if (!startedAny) {
      setVoiceHint('Voice recording unavailable in this browser — type your note below.');
      return;
    }

    setIsRecording(true);
    setRecordingSec(0);
    recordTimerRef.current = window.setInterval(() => {
      setRecordingSec((prev) => {
        if (prev + 1 >= 30) {
          stopVoiceRecording();
          return 30;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isVendor && user) {
        const matched: FeedShop[] = [];
        let detail: ShopDetailResponse | null = null;

        if (user.shop_slug) {
          try {
            detail = await api.getShopBySlug(user.shop_slug);
            matched.push(detail.shop);
          } catch {
            // Shop may not exist yet; fall back to feed lookup
          }
        }

        try {
          const feed = await api.getFeed(10, 'maazkole');
          const ownerLower = user.name.trim().toLowerCase();
          const bizLower = user.business_name?.trim().toLowerCase();
          for (const shop of feed.shops) {
            const alreadyAdded = matched.some((m) => m.id === shop.id);
            if (alreadyAdded) continue;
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

        setVendorShops(matched);
        setVendorShopDetail(detail);
        setProfile(null);
      } else {
        const data = await api.getProfile(activeHandle);
        setProfile(data);
        setVendorShops([]);
        setVendorShopDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile');
    } finally {
      setLoading(false);
    }
  }, [activeHandle, isVendor, user]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleLanguageChange = (lang: LanguageCode) => {
    setLanguage(lang);
    const micMap: Record<LanguageCode, 'en-IN' | 'kn-IN' | 'hi-IN' | 'mr-IN'> = {
      kn: 'kn-IN',
      hi: 'hi-IN',
      mr: 'mr-IN',
      en: 'en-IN',
    };
    setDictationLang(micMap[lang]);
    setVoiceTranscript(VOICE_PRESETS[lang]);
  };

  const handleSubmitVendorIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !ownerName.trim()) return;

    setSubmitting(true);
    setError(null);
    const gps = GPS_PRESETS[gpsIndex];
    try {
      const res = await api.scaffoldShop({
        shop_name: shopName.trim(),
        category,
        owner_name: ownerName.trim(),
        whatsapp_number: whatsappNumber.trim(),
        upi_id: upiId.trim(),
        language,
        location_area: gps.label,
        lat: gps.lat,
        lng: gps.lng,
        photo_hint: photoHint.trim() || 'Shopfront photo',
        brochure_hint: brochureHint.trim() || undefined,
        voice_transcript: voiceTranscript.trim(),
        voice_duration_sec: 26,
      });
      setScaffoldSuccessSlug(res.shop.slug);
      setShopName('');
      setOwnerName('');
      if (isVendor && user) {
        setAuthenticatedUser({
          ...user,
          business_name: res.shop.name,
          business_address: res.shop.location_area,
          shop_slug: res.shop.slug,
        });
      }
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scaffold shop');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-4">
      <SeoHead
        title={
          isVendor
            ? 'Vendor Business Profile & Shop Intake | SkillSwap Street'
            : 'Student GitHub Profile & Vendor Intake | SkillSwap Street'
        }
        description={
          isVendor
            ? 'Manage your neighborhood business details, UPI & WhatsApp storefront settings, and post a shop via voice AI.'
            : 'View @maazkole GitHub sprint contributions, shipped shop endorsements, or post a new neighborhood shop via voice AI.'
        }
        canonicalPath="/profile"
      />

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadProfile()}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Prominent Post a Shop CTA (Vendors Only) */}
      {user?.role === 'vendor' && (
        <button
          type="button"
          onClick={() => {
            setScaffoldSuccessSlug(null);
            setIntakeOpen(true);
          }}
          className="w-full flex items-center justify-between rounded-3xl bg-gradient-to-r from-[#FF4D6D] to-[#FB7185] p-4 text-left text-white shadow-lg shadow-[#FF4D6D]/25 hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20">
              <Store className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-extrabold">
                Post a Shop (Vendor Intake)
              </span>
              <span className="block text-[11px] text-white/90">
                Photo + 30s voice note → AI requirements.md
              </span>
            </div>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#FF4D6D]">
            <Plus className="h-5 w-5" aria-hidden="true" />
          </span>
        </button>
      )}

      {loading ? (
        <WatermelonSeedPulse
          label={isVendor ? 'Loading business profile…' : 'Loading GitHub profile…'}
        />
      ) : isVendor && user ? (
        (() => {
          const primaryShop = vendorShops[0] ?? vendorShopDetail?.shop ?? null;
          const businessName =
            primaryShop?.name || user.business_name || `${user.name}'s Shop`;
          const businessAddress =
            primaryShop?.location_area ||
            user.business_address ||
            'Belagavi, Karnataka';
          const contactPhone =
            primaryShop?.whatsapp_number || user.phone || 'Not linked yet';
          const whatsappDigits = contactPhone.replace(/\D/g, '');
          const whatsappHref =
            whatsappDigits.length >= 10
              ? `https://wa.me/${whatsappDigits}`
              : null;
          const mapsHref = primaryShop
            ? `https://www.google.com/maps/search/?api=1&query=${primaryShop.lat},${primaryShop.lng}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(businessAddress)}`;
          const menuCount =
            vendorShopDetail?.menu_items.length ??
            primaryShop?.menu_preview.length ??
            0;

          return (
            <>
              {/* Vendor Business Profile Card */}
              <section className="rounded-3xl border border-[#A7F3D0] bg-white p-4 shadow-sm space-y-4">
                <div className="flex items-center gap-3.5">
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.name}
                      className="h-14 w-14 shrink-0 rounded-full border-2 border-[#10B981] object-cover shadow-md shadow-[#10B981]/20"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-lg font-extrabold text-white shadow-md shadow-[#10B981]/25">
                      {user.avatar_initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-base font-extrabold text-[#1E1B18]">
                        {user.name}
                      </h1>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        Verified Vendor
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openAuthModal}
                        className="rounded-full bg-[#FFF5F7] border border-[#FECDD3] px-2.5 py-0.5 text-[11px] font-bold text-[#FF4D6D] hover:bg-[#FFE4E9] cursor-pointer"
                      >
                        Switch Account
                      </button>
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="rounded-full bg-[#F5F5F4] px-2.5 py-0.5 text-[11px] font-bold text-[#57534E] hover:bg-[#E7E5E4] cursor-pointer"
                      >
                        Sign Out / Onboarding
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs font-extrabold text-[#047857]">
                      {businessName}
                    </p>
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#57534E] hover:text-[#FF4D6D] hover:underline"
                    >
                      <MapPin className="h-3 w-3 text-[#FF4D6D] shrink-0" aria-hidden="true" />
                      <span>{businessAddress}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {/* Business Contact & Operations Details */}
                <div className="grid grid-cols-1 gap-2.5 rounded-2xl bg-[#FFFDF9] border border-[#F5F5F4] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[#57534E] shrink-0">
                      <Store className="h-3.5 w-3.5 text-[#FF4D6D]" aria-hidden="true" />
                      Category
                    </span>
                    <span className="font-bold text-[#1E1B18] text-right">
                      {primaryShop
                        ? getCategoryLabel(primaryShop.category)
                        : 'Neighborhood Business'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[#57534E] shrink-0">
                      <Phone className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                      WhatsApp
                    </span>
                    {whatsappHref ? (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#047857] hover:underline text-right"
                      >
                        <span>{contactPhone}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="font-bold text-[#1E1B18] text-right">
                        {contactPhone}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[#57534E] shrink-0">
                      <CreditCard className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                      UPI ID
                    </span>
                    <span className="font-mono font-bold text-[#1E1B18] text-right break-all">
                      {primaryShop?.upi_id || 'Set in shop intake'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[#57534E] shrink-0">
                      <Clock className="h-3.5 w-3.5 text-[#FF4D6D]" aria-hidden="true" />
                      Timings
                    </span>
                    <span className="font-bold text-[#1E1B18] text-right">
                      {primaryShop?.timings || '8:00 AM – 9:00 PM'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[#57534E] shrink-0">
                      <Globe className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                      Language
                    </span>
                    <span className="font-bold text-[#1E1B18] text-right">
                      {primaryShop
                        ? `${LANGUAGE_LABELS[primaryShop.language].native} (${LANGUAGE_LABELS[primaryShop.language].name})`
                        : 'Local + English'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[#57534E] shrink-0">
                      <MapPin className="h-3.5 w-3.5 text-[#FF4D6D]" aria-hidden="true" />
                      Location
                    </span>
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#FF4D6D] hover:underline text-right"
                    >
                      <span>{businessAddress}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                  {user.email && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#57534E] shrink-0">Email</span>
                      <span className="font-semibold text-[#1E1B18] text-right break-all">
                        {user.email}
                      </span>
                    </div>
                  )}
                </div>

                {/* Vendor Stats Grid */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-[#ECFDF5] p-3 text-center">
                    <span className="block text-lg font-extrabold text-[#10B981]">
                      {vendorShops.length}
                    </span>
                    <span className="text-[10px] font-bold text-[#57534E]">
                      Listed Shops
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FFF5F7] p-3 text-center">
                    <span className="block text-lg font-extrabold text-[#FF4D6D]">
                      {primaryShop
                        ? `${primaryShop.active_chat_count}/${primaryShop.max_chat_slots}`
                        : '0/3'}
                    </span>
                    <span className="text-[10px] font-bold text-[#57534E]">
                      Builder Slots
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FEF3C7]/60 p-3 text-center">
                    <span className="block text-lg font-extrabold text-[#B45309]">
                      {menuCount}
                    </span>
                    <span className="text-[10px] font-bold text-[#57534E]">
                      Menu Items
                    </span>
                  </div>
                </div>
              </section>

              {/* Business Verification & Payout Readiness */}
              <section className="space-y-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
                  Business Verification & Payouts
                </h2>
                <div className="grid grid-cols-1 gap-2">
                  <div className="flex items-center justify-between rounded-3xl border border-[#A7F3D0] bg-white px-4 py-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#10B981]">
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-xs font-extrabold text-[#1E1B18]">
                          Vendor Account ({user.provider === 'phone' ? 'Phone OTP' : 'Google'})
                        </h3>
                        {whatsappHref ? (
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857] hover:underline"
                          >
                            <span>{contactPhone}</span>
                            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <p className="text-[11px] text-[#57534E]">
                            {contactPhone}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]">
                      Verified
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-3xl border border-[#FFE4E9] bg-white px-4 py-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FEF3C7]/70 text-[#B45309]">
                        <CreditCard className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-xs font-extrabold text-[#1E1B18]">
                          Zero-Fee UPI Checkout
                        </h3>
                        <p className="text-[11px] text-[#57534E]">
                          {primaryShop?.upi_id
                            ? `Direct payouts to ${primaryShop.upi_id}`
                            : 'Add UPI ID when posting your shop'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        primaryShop?.upi_id
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#F5F5F4] text-[#57534E]'
                      }`}
                    >
                      {primaryShop?.upi_id ? 'Ready' : 'Pending'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Vendor Storefronts */}
              <section className="space-y-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
                  My Business Storefronts
                </h2>
                {vendorShops.length === 0 ? (
                  <div className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7]/60 p-4 text-center space-y-2">
                    <p className="text-xs font-semibold text-[#57534E]">
                      No shop storefront posted yet for {businessName}.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setScaffoldSuccessSlug(null);
                        setIntakeOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FF4D6D] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                    >
                      Post Your First Shop →
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {vendorShops.map((shop) => (
                      <div
                        key={shop.id}
                        className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/40 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold uppercase text-[#10B981]">
                              <span>{getCategoryLabel(shop.category)}</span>
                              <span>•</span>
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${shop.lat},${shop.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 hover:underline"
                              >
                                <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                                {shop.location_area}
                              </a>
                            </div>
                            <h3 className="text-sm font-extrabold text-[#1E1B18]">
                              {shop.name}
                            </h3>
                            <span className="text-[11px] text-[#57534E]">
                              Owner: {shop.owner_name} • UPI: {shop.upi_id}
                            </span>
                          </div>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#047857] border border-[#A7F3D0] capitalize">
                            {shop.status}
                          </span>
                        </div>

                        {shop.menu_preview.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {shop.menu_preview.slice(0, 4).map((item, idx) => (
                              <span
                                key={`${shop.id}-item-${idx}`}
                                className="rounded-full bg-white border border-[#E7E5E4] px-2.5 py-0.5 text-[10px] font-semibold text-[#1E1B18]"
                              >
                                {item.name} · ₹{item.price_inr}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <Link
                            to={`/shop/${shop.slug}`}
                            className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[#10B981] py-2 text-xs font-extrabold text-white hover:bg-[#059669]"
                          >
                            Open Storefront
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                          <Link
                            to="/works"
                            className="flex items-center justify-center gap-1 rounded-full border border-[#A7F3D0] bg-white px-3.5 py-2 text-xs font-bold text-[#047857] hover:bg-[#ECFDF5]"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            Builder Chats
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          );
        })()
      ) : !profile ? (
        <WatermelonSeedPulse label="Loading GitHub profile…" />
      ) : (
        <>
          {/* Student GitHub Profile Card */}
          <section className="rounded-3xl border border-[#FFE4E9] bg-white p-4 shadow-sm space-y-4">
            <div className="flex items-center gap-3.5">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name}
                  className="h-14 w-14 shrink-0 rounded-full border-2 border-[#FF4D6D] object-cover shadow-md shadow-[#FF4D6D]/20"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#FF4D6D] text-lg font-extrabold text-white shadow-md shadow-[#FF4D6D]/25">
                  {profile.avatar_initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-extrabold text-[#1E1B18] truncate">
                    {user?.name || profile.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                    <GitBranch className="h-3 w-3" aria-hidden="true" />@
                    {profile.github_handle}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="rounded-full bg-[#FFF5F7] border border-[#FECDD3] px-2.5 py-0.5 text-[11px] font-bold text-[#FF4D6D] hover:bg-[#FFE4E9] cursor-pointer"
                  >
                    Switch Account
                  </button>
                </div>
                <p className="text-xs font-semibold text-[#FF4D6D]">
                  {profile.college}
                </p>
                <p className="text-[11px] text-[#57534E]">
                  {profile.location_area}
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#57534E]">
              {profile.bio}
            </p>

            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-[#FFF5F7] p-3 text-center">
                <span className="block text-lg font-extrabold text-[#FF4D6D]">
                  {profile.stats.shipped_shops}
                </span>
                <span className="text-[10px] font-bold text-[#57534E]">
                  Shipped Shops
                </span>
              </div>
              <div className="rounded-2xl bg-[#ECFDF5] p-3 text-center">
                <span className="block text-lg font-extrabold text-[#10B981]">
                  {profile.stats.streak_days}d
                </span>
                <span className="text-[10px] font-bold text-[#57534E]">
                  Sprint Streak
                </span>
              </div>
              <div className="rounded-2xl bg-[#FEF3C7]/60 p-3 text-center">
                <span className="block text-lg font-extrabold text-[#B45309]">
                  {profile.stats.total_commits}
                </span>
                <span className="text-[10px] font-bold text-[#57534E]">
                  GitHub Commits
                </span>
              </div>
            </div>
          </section>

          {/* Visual GitHub Contribution Heatmap & Sprint Ring */}
          <section className="rounded-3xl border border-[#FFE4E9] bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E]">
                Live Activity Graph
              </h2>
              <a
                href={`https://github.com/${profile.github_handle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857] hover:bg-[#D1FAE5]"
              >
                <GitBranch className="h-3 w-3" />
                GitHub ↗
              </a>
            </div>

            <div className="flex items-center gap-4">
              {/* SVG Circular Sprint Ring */}
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#FFF5F7"
                    strokeWidth="7"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.min(163, 45 + profile.stats.shipped_shops * 35)} 163`}
                  />
                </svg>
                <span className="absolute text-xs font-extrabold text-[#1E1B18]">
                  {profile.stats.shipped_shops}🚀
                </span>
              </div>

              {/* 10x4 Watermelon/Mint Contribution Heatmap */}
              <div className="grid flex-1 grid-cols-10 gap-1" aria-label="Contribution heatmap">
                {Array.from({ length: 40 }).map((_, idx) => {
                  const lvl = (idx * 7 + profile.stats.total_commits) % 4;
                  const bg =
                    lvl === 0
                      ? 'bg-[#FFF5F7]'
                      : lvl === 1
                        ? 'bg-[#A7F3D0]'
                        : lvl === 2
                          ? 'bg-[#10B981]'
                          : 'bg-[#FF4D6D]';
                  return <span key={idx} className={`h-3 w-full rounded-xs ${bg}`} />;
                })}
              </div>
            </div>
          </section>

          {/* Achievement Badges */}
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
              Achievement Badges
            </h2>
            <div className="grid grid-cols-1 gap-2">
              {profile.badges.map((badge) => (
                <div
                  key={badge.id}
                  className="flex items-center justify-between rounded-3xl border border-[#FFE4E9] bg-white px-4 py-3 shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF5F7] text-[#FF4D6D]">
                      {badge.icon === 'zap' ? (
                        <Zap className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
                      ) : badge.icon === 'mic' ? (
                        <Mic className="h-5 w-5 text-[#10B981]" aria-hidden="true" />
                      ) : (
                        <Award className="h-5 w-5 text-[#FF4D6D]" aria-hidden="true" />
                      )}
                    </span>
                    <div>
                      <h3 className="text-xs font-extrabold text-[#1E1B18]">
                        {badge.title}
                      </h3>
                      <p className="text-[11px] text-[#57534E]">
                        {badge.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]">
                    Verified
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Shipped Shop Endorsements */}
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#57534E] px-1">
              Shipped Endorsements (Made by @{profile.github_handle})
            </h2>
            {profile.shipped_shops.length === 0 ? (
              <div className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7]/60 p-4 text-center space-y-2">
                <p className="text-xs font-semibold text-[#57534E]">
                  No shipped shops yet for @{profile.github_handle}.
                </p>
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 rounded-full bg-[#FF4D6D] px-4 py-2 text-xs font-extrabold text-white"
                >
                  Discover Sprints →
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {profile.shipped_shops.map((shop) => (
                  <div
                    key={shop.shop_id}
                    className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[#10B981]">
                          {getCategoryLabel(shop.category)} • {shop.location_area}
                        </span>
                        <h3 className="text-sm font-extrabold text-[#1E1B18]">
                          {shop.shop_name}
                        </h3>
                        <span className="text-[10px] font-mono text-[#57534E]">
                          Badge: {shop.badge_hash}
                        </span>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#047857] border border-[#A7F3D0]">
                        Live
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        to={`/shop/${shop.shop_slug}`}
                        className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[#10B981] py-2 text-xs font-extrabold text-white hover:bg-[#059669]"
                      >
                        Open Storefront
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <a
                        href={`https://github.com/${profile.github_handle}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1 rounded-full border border-[#A7F3D0] bg-white px-3.5 py-2 text-xs font-bold text-[#047857] hover:bg-[#ECFDF5]"
                      >
                        <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                        GitHub
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Vendor Intake Modal / Bottom Sheet */}
      <Modal
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        title="Post a Shop (AI Voice Intake)"
      >
        {scaffoldSuccessSlug ? (
          <div className="space-y-4 text-center py-2">
            <CheckCircle2
              className="mx-auto h-12 w-12 text-[#10B981]"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-extrabold text-[#1E1B18]">
                Shop Scaffolded & Live in Discover!
              </h3>
              <p className="mt-1 text-xs text-[#57534E]">
                AI generated <code>requirements.md</code> and opened 3 student sprint chat slots.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setIntakeOpen(false);
                  navigate(`/shop/${scaffoldSuccessSlug}`);
                }}
                className="w-full rounded-full bg-[#FF4D6D] py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Preview Live Storefront
              </button>
              <button
                type="button"
                onClick={() => {
                  setIntakeOpen(false);
                  navigate('/');
                }}
                className="w-full rounded-full border border-[#FFE4E9] bg-[#FFF5F7] py-2.5 text-xs font-bold text-[#1E1B18] cursor-pointer"
              >
                Back to Swipe Deck
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitVendorIntake(e)} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#57534E] mb-1">
                  Shop Name *
                </label>
                <input
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Belagavi Chai Hub"
                  className="w-full rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:border-[#FF4D6D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#57534E] mb-1">
                  Owner Name *
                </label>
                <input
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Suresh Patil"
                  className="w-full rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:border-[#FF4D6D] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#57534E] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ShopCategory)}
                  className="w-full rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:border-[#FF4D6D] focus:outline-none"
                >
                  <option value="food_stall">Food & Darshini</option>
                  <option value="bakery">Bakery & Sweets</option>
                  <option value="kirana">Kirana & Grocery</option>
                  <option value="tailor">Tailor & Alter</option>
                  <option value="pharmacy">Pharmacy</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#57534E] mb-1">
                  GPS Campus Pin
                </label>
                <select
                  value={gpsIndex}
                  onChange={(e) => setGpsIndex(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:border-[#FF4D6D] focus:outline-none"
                >
                  {GPS_PRESETS.map((gps, idx) => (
                    <option key={gps.label} value={idx}>
                      {gps.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#57534E] mb-1">
                  WhatsApp
                </label>
                <input
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  className="w-full rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:border-[#FF4D6D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#57534E] mb-1">
                  UPI ID
                </label>
                <input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full rounded-2xl border border-[#FFE4E9] bg-white px-3 py-2 text-xs focus:border-[#FF4D6D] focus:outline-none"
                />
              </div>
            </div>

            {/* Photo & Brochure Hints */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-[#FFE4E9] bg-[#FFF5F7]/60 p-2.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF4D6D]">
                  <Camera className="h-3 w-3" aria-hidden="true" />
                  Shop Photo
                </span>
                <input
                  value={photoHint}
                  onChange={(e) => setPhotoHint(e.target.value)}
                  className="mt-1 w-full bg-transparent text-[11px] text-[#1E1B18] focus:outline-none"
                />
              </div>
              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-2.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#047857]">
                  <FileText className="h-3 w-3" aria-hidden="true" />
                  PDF / Menu
                </span>
                <input
                  value={brochureHint}
                  onChange={(e) => setBrochureHint(e.target.value)}
                  className="mt-1 w-full bg-transparent text-[11px] text-[#1E1B18] focus:outline-none"
                />
              </div>
            </div>

            {/* 30s Voice Note Language & Transcript */}
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#B45309]">
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  30s Voice Note
                </span>
                <div className="flex gap-1">
                  {(['kn', 'hi', 'mr', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleLanguageChange(code)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                        language === code
                          ? 'bg-[#F59E0B] text-white'
                          : 'bg-white text-[#57534E]'
                      }`}
                    >
                      {LANGUAGE_LABELS[code].native}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-2">
                <textarea
                  rows={3}
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder="Tap Speak and say your shop name, menu items, and prices…"
                  className="flex-1 rounded-xl border border-[#FDE68A] bg-white p-2 text-xs text-[#1E1B18] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  aria-label={isRecording ? 'Stop voice recording' : 'Record voice note'}
                  className={`flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-2.5 text-[10px] font-extrabold transition cursor-pointer ${
                    isRecording
                      ? 'bg-[#FF4D6D] text-white animate-pulse shadow-md shadow-[#FF4D6D]/30'
                      : 'bg-[#F59E0B] text-white hover:bg-[#D97706]'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>{recordingSec}s</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      <span>Speak</span>
                    </>
                  )}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#57534E]">
                  <span>Mic Language:</span>
                  <select
                    value={dictationLang}
                    disabled={isRecording}
                    onChange={(e) =>
                      setDictationLang(
                        e.target.value as 'en-IN' | 'kn-IN' | 'hi-IN' | 'mr-IN'
                      )
                    }
                    className="rounded-lg border border-[#FDE68A] bg-white px-2 py-0.5 text-[10px] font-bold text-[#1E1B18] focus:outline-none"
                  >
                    <option value="en-IN">English / Names (en-IN)</option>
                    <option value="kn-IN">ಕನ್ನಡ (kn-IN)</option>
                    <option value="hi-IN">हिन्दी (hi-IN)</option>
                    <option value="mr-IN">मराठी (mr-IN)</option>
                  </select>
                </label>
                <div className="flex items-center gap-2">
                  {transcribing && (
                    <span className="font-bold text-[#B45309]">
                      Refining exact words…
                    </span>
                  )}
                  {voiceTranscript.trim().length > 0 && !isRecording && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceTranscript('');
                        baseTranscriptRef.current = '';
                        committedTranscriptRef.current = '';
                        latestTranscriptRef.current = '';
                      }}
                      className="font-bold text-[#57534E] hover:text-[#FF4D6D] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {voiceHint && (
                <p className="text-[10px] font-semibold text-[#B45309]">
                  {voiceHint}
                </p>
              )}
            </div>

            <HumanCaptcha
              verified={intakeCaptchaOk}
              onVerify={setIntakeCaptchaOk}
              label="Human Verification (Prevent Bot Spam)"
            />

            <button
              type="submit"
              disabled={submitting || !intakeCaptchaOk}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF4D6D] py-3 text-xs font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {submitting
                ? 'Generating AI requirements.md…'
                : 'Generate AI requirements.md & Open 3-Slot Chat'}
            </button>
            <p className="text-center text-[10px] text-[#57534E] inline-flex items-center justify-center gap-1 w-full">
              <MapPin className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
              Instant 2km campus discovery ring
            </p>
          </form>
        )}
      </Modal>
    </div>
  );
}
