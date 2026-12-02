import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Globe,
  GraduationCap,
  MapPin,
  Phone,
  ShieldAlert,
  Sparkles,
  Store,
} from 'lucide-react';
import { HumanCaptcha } from '../components/ui/HumanCaptcha';
import { useAuth, type AuthProviderType, type UserRole } from '../context/AuthContext';
import { api } from '../services/api';
import type { LanguageCode, ShopCategory } from '../types/api';

interface GitHubPreview {
  login: string;
  name: string | null;
  avatar_url: string;
  bio: string | null;
  public_repos: number;
  followers: number;
}

const GPS_LANDMARKS = [
  { label: 'Near KLS GIT Gate, Udyambag, Belagavi', lat: 15.8147, lng: 74.4875 },
  { label: 'RPD College Cross, Tilakwadi, Belagavi', lat: 15.8316, lng: 74.5067 },
  { label: 'Tilakwadi 1st Gate, Belagavi', lat: 15.8392, lng: 74.5041 },
] as const;

export function OnboardingPage() {
  const { loginWithBackend, setAuthenticatedUser } = useAuth();
  const [step, setStep] = useState<'role' | 'auth' | 'details'>('role');
  const [role, setRole] = useState<UserRole>('student');
  const [provider, setProvider] = useState<AuthProviderType>('google');
  const [captchaOk, setCaptchaOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittingStudent, setSubmittingStudent] = useState(false);

  // Auth inputs
  const [emailOrName, setEmailOrName] = useState('Maaz Kole');
  const [phone, setPhone] = useState('+91 98450 12345');
  const [otpSent, setOtpSent] = useState(false);
  const [otpValue, setOtpValue] = useState('');

  // Student onboarding inputs (GitHub live fetch)
  const [githubInput, setGithubInput] = useState('maazkole');
  const [college, setCollege] = useState('KLS Gogte Institute of Technology, Belagavi');
  const [fetchingGh, setFetchingGh] = useState(false);
  const [ghPreview, setGhPreview] = useState<GitHubPreview | null>(null);

  // Vendor onboarding inputs (Business + Address)
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<ShopCategory>('food_stall');
  const [businessAddress, setBusinessAddress] = useState<string>(GPS_LANDMARKS[0].label);
  const [landmarkIdx, setLandmarkIdx] = useState(0);
  const [upiId, setUpiId] = useState('shop@okaxis');
  const [language, setLanguage] = useState<LanguageCode>('kn');
  const [voiceNote, setVoiceNote] = useState(
    'Idli Vada 35 rupees, Masala Dosa 55 rupees, Filter Coffee 20 rupees, open 7 AM to 9 PM'
  );
  const [submittingVendor, setSubmittingVendor] = useState(false);

  const handleAuthNext = () => {
    setError(null);
    if (!captchaOk) {
      setError('Complete the human verification check first.');
      return;
    }
    if (provider === 'phone') {
      if (!otpSent) {
        if (phone.trim().length < 10) {
          setError('Enter a valid 10-digit phone number.');
          return;
        }
        setOtpSent(true);
        return;
      }
      if (otpValue.trim() !== '4829') {
        setError('Enter demo OTP: 4829');
        return;
      }
    }
    setStep('details');
  };

  const handleFetchGitHub = async () => {
    const clean = githubInput.trim().replace(/^@/, '');
    if (!clean) return;
    setFetchingGh(true);
    setError(null);
    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`);
      if (!res.ok) {
        throw new Error(`GitHub user "@${clean}" not found`);
      }
      const data = (await res.json()) as GitHubPreview;
      setGhPreview(data);
      if (data.name) setEmailOrName(data.name);
    } catch (err) {
      setGhPreview(null);
      setError(err instanceof Error ? err.message : 'Unable to fetch GitHub profile');
    } finally {
      setFetchingGh(false);
    }
  };

  const handleCompleteStudent = async () => {
    const handle = (ghPreview?.login || githubInput.trim().replace(/^@/, '') || 'maazkole');
    const displayName = ghPreview?.name || emailOrName.trim() || handle;
    const initials = displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');

    setSubmittingStudent(true);
    setError(null);
    try {
      await loginWithBackend({
        name: displayName,
        role: 'student',
        provider,
        github_handle: handle,
        avatar_url: ghPreview?.avatar_url,
        phone: provider === 'phone' ? phone : undefined,
        otp_code: provider === 'phone' ? otpValue.trim() : undefined,
        email: provider === 'google' ? `${handle}@klsgit.edu.in` : undefined,
        college: college.trim() || 'KLS Gogte Institute of Technology, Belagavi',
        avatar_initials: initials || 'ST',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmittingStudent(false);
    }
  };

  const handleCompleteVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) {
      setError('Enter your business name.');
      return;
    }
    setSubmittingVendor(true);
    setError(null);
    const gps = GPS_LANDMARKS[landmarkIdx];
    const owner = emailOrName.trim() || 'Shop Owner';
    const initials = owner
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
    try {
      // Authenticate vendor session first so protected intake endpoint accepts the request
      const loggedInVendor = await loginWithBackend({
        name: owner,
        role: 'vendor',
        provider,
        github_handle: 'vendor-verified',
        phone: phone.trim(),
        otp_code: provider === 'phone' ? otpValue.trim() : undefined,
        business_name: businessName.trim(),
        business_address: businessAddress.trim() || gps.label,
        avatar_initials: initials || 'VN',
      });

      const res = await api.scaffoldShop({
        shop_name: businessName.trim(),
        category,
        owner_name: owner,
        whatsapp_number: phone.replace(/\s+/g, ''),
        upi_id: upiId.trim() || 'shop@okaxis',
        language,
        location_area: businessAddress.trim() || gps.label,
        lat: gps.lat,
        lng: gps.lng,
        photo_hint: 'Storefront photo',
        voice_transcript: voiceNote.trim(),
        voice_duration_sec: 28,
      });

      setAuthenticatedUser({
        ...loggedInVendor,
        business_name: res.shop.name,
        business_address: res.shop.location_area,
        shop_slug: res.shop.slug,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register business');
    } finally {
      setSubmittingVendor(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF5F7]/50 px-4 py-6 text-[#1E1B18]">
      <div className="mx-auto max-w-md space-y-5">
        {/* Watermelon Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FF4D6D] to-[#FB7185] shadow-lg shadow-[#FF4D6D]/25">
            <svg viewBox="0 0 36 36" className="h-9 w-9">
              <path d="M6 12C6 8.686 8.686 6 12 6H24C27.314 6 30 8.686 30 12V14H6V12Z" fill="#FFFDF9" />
              <path d="M7 15C7 22.18 11.925 28 18 28C24.075 28 29 22.18 29 15H7Z" fill="#10B981" />
              <path d="M9.5 15C9.5 20.523 13.306 25 18 25C22.694 25 26.5 20.523 26.5 15H9.5Z" fill="#FFFDF9" />
              <path d="M11.5 15C11.5 19.418 14.41 23 18 23C21.59 23 24.5 19.418 24.5 15H11.5Z" fill="#FF4D6D" />
            </svg>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            SkillSwap <span className="text-[#FF4D6D]">Street</span>
          </h1>
          <p className="text-xs font-semibold text-[#57534E]">
            Step {step === 'role' ? '1' : step === 'auth' ? '2' : '3'} of 3 • Quick Onboarding
          </p>
        </div>

        {/* Main Rounded Card */}
        <div className="rounded-3xl border border-[#FFE4E9] bg-white p-5 shadow-lg shadow-[#FF4D6D]/10 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-2xl bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#E11D48]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {step === 'role' && (
            <div className="space-y-3">
              <h2 className="text-base font-extrabold">Who are you?</h2>
              <button
                type="button"
                onClick={() => setRole('student')}
                className={`flex w-full items-center gap-3.5 rounded-3xl border-2 p-4 text-left transition cursor-pointer ${
                  role === 'student'
                    ? 'border-[#FF4D6D] bg-[#FFF5F7]'
                    : 'border-[#F3E8EA] bg-white'
                }`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF4D6D] text-white">
                  <GraduationCap className="h-6 w-6" />
                </span>
                <div>
                  <span className="block text-sm font-extrabold">Student Builder</span>
                  <span className="text-xs text-[#57534E]">
                    Swipe local shops, build in 48h, earn GitHub badges
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('vendor')}
                className={`flex w-full items-center gap-3.5 rounded-3xl border-2 p-4 text-left transition cursor-pointer ${
                  role === 'vendor'
                    ? 'border-[#10B981] bg-[#ECFDF5]'
                    : 'border-[#F3E8EA] bg-white'
                }`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#10B981] text-white">
                  <Store className="h-6 w-6" />
                </span>
                <div>
                  <span className="block text-sm font-extrabold">Local Shop Vendor</span>
                  <span className="text-xs text-[#57534E]">
                    Post your shop &amp; voice note, get a digital storefront
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStep('auth')}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#FF4D6D] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] cursor-pointer"
              >
                Continue as {role === 'student' ? 'Student' : 'Vendor'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === 'auth' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold">Verify &amp; Sign In</h2>
                <button
                  type="button"
                  onClick={() => setStep('role')}
                  className="text-xs font-bold text-[#FF4D6D]"
                >
                  Change Role
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setProvider('google');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-full border py-2.5 text-xs font-bold cursor-pointer ${
                    provider === 'google'
                      ? 'border-[#1E1B18] bg-[#1E1B18] text-white'
                      : 'border-[#E7E5E4] text-[#57534E]'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Google Demo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProvider('phone');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-full border py-2.5 text-xs font-bold cursor-pointer ${
                    provider === 'phone'
                      ? 'border-[#1E1B18] bg-[#1E1B18] text-white'
                      : 'border-[#E7E5E4] text-[#57534E]'
                  }`}
                >
                  <Phone className="h-3.5 w-3.5" />
                  Phone + OTP
                </button>
              </div>

              {provider === 'google' ? (
                <div>
                  <label className="text-[11px] font-bold text-[#57534E]">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={emailOrName}
                    onChange={(e) => setEmailOrName(e.target.value)}
                    placeholder="e.g. Maaz Kole"
                    className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#FF4D6D]"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#57534E]">
                      WhatsApp / Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#FF4D6D]"
                    />
                  </div>
                  {otpSent && (
                    <div className="rounded-2xl bg-[#ECFDF5] p-3 space-y-1.5">
                      <p className="text-xs font-bold text-[#065F46]">
                        Demo SMS OTP: <span className="font-mono text-sm">4829</span>
                      </p>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={otpValue}
                        onChange={(e) => setOtpValue(e.target.value)}
                        placeholder="Enter 4829"
                        className="w-full rounded-xl border border-[#A7F3D0] bg-white px-3 py-2 text-sm font-bold outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              <HumanCaptcha
                verified={captchaOk}
                onVerify={(ok) => {
                  setCaptchaOk(ok);
                  if (ok) setError(null);
                }}
              />

              <button
                type="button"
                onClick={handleAuthNext}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF4D6D] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] cursor-pointer"
              >
                {provider === 'phone' && !otpSent ? 'Send Demo OTP' : 'Next: Profile Details'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === 'details' && role === 'student' && (
            <div className="space-y-4">
              <h2 className="text-base font-extrabold">Student GitHub Setup</h2>

              <div>
                <label className="text-[11px] font-bold text-[#57534E]">
                  GitHub Username
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={githubInput}
                    onChange={(e) => setGithubInput(e.target.value)}
                    placeholder="e.g. maazkole"
                    className="flex-1 rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#FF4D6D]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleFetchGitHub()}
                    disabled={fetchingGh}
                    className="rounded-2xl bg-[#10B981] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
                  >
                    {fetchingGh ? 'Fetching…' : 'Fetch GitHub'}
                  </button>
                </div>
              </div>

              {ghPreview && (
                <div className="flex items-center gap-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                  <img
                    src={ghPreview.avatar_url}
                    alt={ghPreview.login}
                    className="h-12 w-12 rounded-full border-2 border-white shadow-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold">
                        {ghPreview.name || ghPreview.login}
                      </span>
                      <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                    </div>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      @{ghPreview.login} • {ghPreview.public_repos} repos •{' '}
                      {ghPreview.followers} followers
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-[#57534E]">
                  College / Campus
                </label>
                <input
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#FF4D6D]"
                />
              </div>

              <button
                type="button"
                disabled={submittingStudent}
                onClick={() => void handleCompleteStudent()}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF4D6D] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF4D6D]/25 hover:bg-[#E11D48] disabled:opacity-60 cursor-pointer"
              >
                <GitBranch className="h-4 w-4" />
                {submittingStudent ? 'Signing In…' : 'Enter SkillSwap Street →'}
              </button>
            </div>
          )}

          {step === 'details' && role === 'vendor' && (
            <form onSubmit={(e) => void handleCompleteVendor(e)} className="space-y-3">
              <h2 className="text-base font-extrabold">Your Business Details</h2>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-[#57534E]">
                    Shop Name
                  </label>
                  <input
                    required
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Sri Sai Tiffins"
                    className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[#57534E]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ShopCategory)}
                    className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="food_stall">Food Stall</option>
                    <option value="chai_tapri">Chai / Cafe</option>
                    <option value="tailor">Tailor</option>
                    <option value="stationery">Stationery</option>
                    <option value="bakery">Bakery</option>
                    <option value="hardware">Repair / Hardware</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#57534E] inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#FF4D6D]" />
                  Business Address &amp; Pin
                </label>
                <input
                  required
                  type="text"
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold outline-none focus:border-[#10B981]"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {GPS_LANDMARKS.map((lm, idx) => (
                    <button
                      key={lm.label}
                      type="button"
                      onClick={() => {
                        setLandmarkIdx(idx);
                        setBusinessAddress(lm.label);
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                        landmarkIdx === idx
                          ? 'bg-[#10B981] text-white'
                          : 'bg-[#FFF5F7] text-[#57534E]'
                      }`}
                    >
                      {lm.label.split(',')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-[#57534E]">
                    UPI ID
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[#57534E]">
                    Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#57534E]">
                  Voice Note / Menu Summary
                </label>
                <textarea
                  rows={2}
                  value={voiceNote}
                  onChange={(e) => setVoiceNote(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3 py-2 text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingVendor}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#10B981]/25 hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                {submittingVendor ? 'Posting Shop…' : 'Post Shop & Go Live →'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
