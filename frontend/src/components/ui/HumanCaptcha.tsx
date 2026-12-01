import { useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';

interface HumanCaptchaProps {
  verified: boolean;
  onVerify: (ok: boolean) => void;
  label?: string;
}

export function HumanCaptcha({
  verified,
  onVerify,
  label = 'Human Check (Anti-Bot)',
}: HumanCaptchaProps) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 100));
  const [answer, setAnswer] = useState('');

  const challenge = useMemo(() => {
    const a = (seed % 7) + 2;
    const b = ((seed * 3) % 6) + 1;
    return { a, b, sum: a + b };
  }, [seed]);

  const handleChange = (val: string) => {
    setAnswer(val);
    const parsed = Number.parseInt(val.trim(), 10);
    onVerify(parsed === challenge.sum);
  };

  const handleReset = () => {
    setSeed((s) => s + 17);
    setAnswer('');
    onVerify(false);
  };

  return (
    <div
      className={`rounded-2xl border p-3 transition-colors ${
        verified
          ? 'border-[#10B981]/40 bg-[#ECFDF5]'
          : 'border-[#FFE4E9] bg-[#FFF5F7]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E1B18]">
          {verified ? (
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-[#FF4D6D]" />
          )}
          {label}
        </span>
        <button
          type="button"
          onClick={handleReset}
          aria-label="New human check"
          className="rounded-full p-1 text-[#57534E] hover:bg-white/70"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <div className="rounded-xl bg-white px-3 py-1.5 text-sm font-bold text-[#1E1B18] shadow-xs">
          {challenge.a} + {challenge.b} = ?
        </div>
        <input
          type="number"
          inputMode="numeric"
          value={answer}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Answer"
          className="w-24 rounded-xl border border-[#E7E5E4] bg-white px-3 py-1.5 text-sm font-semibold text-[#1E1B18] outline-none focus:border-[#FF4D6D]"
        />
        {verified && (
          <span className="text-xs font-bold text-[#10B981]">Verified</span>
        )}
      </div>
    </div>
  );
}
