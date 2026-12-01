import { LottieVisual } from './LottieVisual';

interface WatermelonSeedPulseProps {
  label?: string;
  size?: 'sm' | 'md';
}

export function WatermelonSeedPulse({
  label = 'Loading fresh shops…',
  size = 'md',
}: WatermelonSeedPulseProps) {
  const isSm = size === 'sm';
  return (
    <div
      className={`flex flex-col items-center justify-center ${
        isSm ? 'gap-2 py-3' : 'gap-3 py-8'
      }`}
      role="status"
      aria-live="polite"
    >
      <LottieVisual
        preset="spark"
        className={isSm ? 'h-12 w-12' : 'h-16 w-16'}
      />
      {label && (
        <p className="text-xs font-semibold tracking-wide text-[#57534E]">
          {label}
        </p>
      )}
    </div>
  );
}

interface ExpandingRadiusRippleProps {
  radiusKm: 2 | 5 | 10;
  label?: string;
}

export function ExpandingRadiusRipple({
  radiusKm,
  label,
}: ExpandingRadiusRippleProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-6" role="status">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <LottieVisual preset="pulse" className="absolute inset-0 h-24 w-24" />
        <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-[#FF4D6D] text-white font-extrabold text-xs shadow-lg shadow-[#FF4D6D]/30">
          {radiusKm} km
        </div>
      </div>
      <p className="text-xs font-semibold text-[#57534E]">
        {label ?? `Scanning within ${radiusKm} km campus ring…`}
      </p>
    </div>
  );
}

interface FlowingWaveShimmerProps {
  lines?: number;
}

export function FlowingWaveShimmer({ lines = 3 }: FlowingWaveShimmerProps) {
  return (
    <div
      className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7]/70 p-4 space-y-3"
      aria-hidden="true"
    >
      <div className="h-44 w-full rounded-2xl animate-wave-shimmer" />
      <div className="space-y-2">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className={`h-3.5 rounded-full animate-wave-shimmer ${
              idx === 0 ? 'w-3/4' : idx === 1 ? 'w-1/2' : 'w-2/3'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
