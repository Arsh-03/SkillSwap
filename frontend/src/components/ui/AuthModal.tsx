import { useState } from 'react';
import { Globe, Phone, ShieldAlert, Sparkles, UserCheck } from 'lucide-react';
import { Modal } from './Modal';
import { HumanCaptcha } from './HumanCaptcha';
import { useAuth, type UserRole } from '../../context/AuthContext';

const GOOGLE_DEMO_ACCOUNTS = [
  {
    id: 'demo-maaz',
    name: 'Maaz Kole',
    email: 'maaz.kole@klsgit.edu.in',
    github_handle: 'maazkole',
    college: 'KLS Gogte Institute of Technology, Belagavi',
    avatar_initials: 'MK',
  },
  {
    id: 'demo-rashmi',
    name: 'Rashmi Jiddi',
    email: 'rashmi.jiddi@klsgit.edu.in',
    github_handle: 'rashmijiddi',
    college: 'KLS Gogte Institute of Technology, Belagavi',
    avatar_initials: 'RJ',
  },
  {
    id: 'demo-arsh',
    name: 'Arsh Kotwal',
    email: 'arsh.kotwal@klsgit.edu.in',
    github_handle: 'arshkotwal',
    college: 'KLS Gogte Institute of Technology, Belagavi',
    avatar_initials: 'AK',
  },
];

export function AuthModal() {
  const { isAuthModalOpen, closeAuthModal, loginWithBackend } = useAuth();
  const [role, setRole] = useState<UserRole>('student');
  const [tab, setTab] = useState<'google' | 'phone'>('google');
  const [captchaOk, setCaptchaOk] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Phone OTP state
  const [phone, setPhone] = useState('+91 98450 12345');
  const [nameInput, setNameInput] = useState('Ramesh Shetty');
  const [githubInput, setGithubInput] = useState('maazkole');
  const [otpSent, setOtpSent] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGooglePick = async (acc: (typeof GOOGLE_DEMO_ACCOUNTS)[number]) => {
    if (!captchaOk) {
      setAuthError('Complete the human check first.');
      return;
    }
    setAuthError(null);
    setSubmitting(true);
    try {
      await loginWithBackend({
        name: acc.name,
        role,
        provider: 'google',
        github_handle: role === 'student' ? acc.github_handle : 'vendor-verified',
        email: acc.email,
        college: acc.college,
        avatar_initials: acc.avatar_initials,
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = () => {
    if (!captchaOk) {
      setAuthError('Complete the human check before requesting OTP.');
      return;
    }
    if (phone.trim().length < 10) {
      setAuthError('Enter a valid 10-digit phone number.');
      return;
    }
    setAuthError(null);
    setOtpSent(true);
  };

  const handleVerifyOtp = async () => {
    if (!otpValue.trim()) {
      setAuthError('Enter demo OTP: 4829');
      return;
    }
    const cleanName = nameInput.trim() || 'Campus User';
    const initials = cleanName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
    setAuthError(null);
    setSubmitting(true);
    try {
      await loginWithBackend({
        name: cleanName,
        role,
        provider: 'phone',
        github_handle:
          role === 'student'
            ? githubInput.trim() || 'maazkole'
            : 'vendor-verified',
        phone: phone.trim(),
        otp_code: otpValue.trim(),
        college: 'KLS Gogte Institute of Technology, Belagavi',
        avatar_initials: initials || 'CU',
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid OTP code');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={isAuthModalOpen}
      onClose={closeAuthModal}
      title="Sign in to SkillSwap Street"
    >
      <div className="space-y-4">
        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#FFF5F7] p-1.5">
          <button
            type="button"
            onClick={() => setRole('student')}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              role === 'student'
                ? 'bg-[#FF4D6D] text-white shadow-xs'
                : 'text-[#57534E]'
            }`}
          >
            Student Builder
          </button>
          <button
            type="button"
            onClick={() => setRole('vendor')}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              role === 'vendor'
                ? 'bg-[#10B981] text-white shadow-xs'
                : 'text-[#57534E]'
            }`}
          >
            Shop Vendor
          </button>
        </div>

        {/* Method Tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('google');
              setAuthError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition ${
              tab === 'google'
                ? 'border-[#1E1B18] bg-[#1E1B18] text-white'
                : 'border-[#E7E5E4] bg-white text-[#57534E]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Google Demo
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('phone');
              setAuthError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition ${
              tab === 'phone'
                ? 'border-[#1E1B18] bg-[#1E1B18] text-white'
                : 'border-[#E7E5E4] bg-white text-[#57534E]'
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            Phone + OTP
          </button>
        </div>

        {/* Anti-Bot Human Check */}
        <HumanCaptcha
          verified={captchaOk}
          onVerify={(ok) => {
            setCaptchaOk(ok);
            if (ok) setAuthError(null);
          }}
          label="Human Verification (Blocks Bots)"
        />

        {authError && (
          <div className="flex items-center gap-2 rounded-2xl bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#E11D48]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {authError}
          </div>
        )}

        {tab === 'google' ? (
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-[#57534E]">
              Pick a demo Google account:
            </p>
            {GOOGLE_DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                type="button"
                disabled={submitting}
                onClick={() => void handleGooglePick(acc)}
                className="flex w-full items-center justify-between rounded-2xl border border-[#F3E8EA] bg-white p-3 text-left transition hover:border-[#FF4D6D] disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFE4E9] text-xs font-extrabold text-[#FF4D6D]">
                    {acc.avatar_initials}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1E1B18]">
                      {acc.name}
                    </div>
                    <div className="text-[11px] text-[#57534E]">
                      {acc.email} · @{acc.github_handle}
                    </div>
                  </div>
                </div>
                <UserCheck className="h-4 w-4 text-[#10B981]" />
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-[#57534E]">
                Full Name
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#FF4D6D]"
              />
            </div>

            {role === 'student' && (
              <div>
                <label className="text-[11px] font-bold text-[#57534E]">
                  GitHub Username
                </label>
                <input
                  type="text"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#FF4D6D]"
                />
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-[#57534E]">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#FF4D6D]"
              />
            </div>

            {!otpSent ? (
              <button
                type="button"
                onClick={handleSendOtp}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF4D6D] py-3 text-sm font-bold text-white shadow-sm transition active:scale-98"
              >
                <Sparkles className="h-4 w-4" />
                Send Demo OTP
              </button>
            ) : (
              <div className="space-y-2.5 rounded-2xl bg-[#ECFDF5] p-3">
                <p className="text-xs font-bold text-[#065F46]">
                  Demo SMS OTP: <span className="font-mono text-sm">4829</span>
                </p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={otpValue}
                    onChange={(e) => setOtpValue(e.target.value)}
                    placeholder="Enter 4829"
                    className="flex-1 rounded-xl border border-[#A7F3D0] bg-white px-3 py-2 text-sm font-bold outline-none"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleVerifyOtp()}
                    className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {submitting ? 'Signing in…' : 'Verify'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
