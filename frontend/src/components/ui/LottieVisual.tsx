import { Lottie } from 'lottie-react';

type LottiePreset = 'pulse' | 'success' | 'spark';

function makeCircleLayer(
  ind: number,
  name: string,
  colorRgb: [number, number, number],
  startScale: number,
  endScale: number,
  startOpacity: number,
  endOpacity: number,
  delayFrame = 0
) {
  return {
    ddd: 0,
    ind,
    ty: 4,
    nm: name,
    sr: 1,
    ks: {
      o: {
        a: 1,
        k: [
          { t: delayFrame, s: [startOpacity], e: [endOpacity] },
          { t: delayFrame + 45, s: [endOpacity] },
        ],
      },
      r: { a: 0, k: 0 },
      p: { a: 0, k: [60, 60, 0] },
      a: { a: 0, k: [0, 0, 0] },
      s: {
        a: 1,
        k: [
          { t: delayFrame, s: [startScale, startScale, 100], e: [endScale, endScale, 100] },
          { t: delayFrame + 45, s: [endScale, endScale, 100] },
        ],
      },
    },
    ao: 0,
    shapes: [
      {
        ty: 'el',
        p: { a: 0, k: [0, 0] },
        s: { a: 0, k: [64, 64] },
        nm: 'Ellipse',
      },
      {
        ty: 'fl',
        c: { a: 0, k: [...colorRgb, 1] },
        o: { a: 0, k: 100 },
        nm: 'Fill',
      },
    ],
    ip: 0,
    op: 60,
    st: 0,
  };
}

const PULSE_ANIMATION = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 60,
  w: 120,
  h: 120,
  nm: 'WatermelonPulse',
  ddd: 0,
  assets: [],
  layers: [
    makeCircleLayer(1, 'OuterRing', [1.0, 0.302, 0.427], 45, 165, 65, 0, 0),
    makeCircleLayer(2, 'MintRing', [0.063, 0.725, 0.506], 35, 130, 75, 0, 12),
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: 'Core',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [85, 85, 100], e: [105, 105, 100] },
            { t: 30, s: [105, 105, 100], e: [85, 85, 100] },
            { t: 60, s: [85, 85, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [42, 42] }, nm: 'Dot' },
        { ty: 'fl', c: { a: 0, k: [1.0, 0.302, 0.427, 1] }, o: { a: 0, k: 100 }, nm: 'Fill' },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
  ],
};

const SUCCESS_ANIMATION = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 60,
  w: 120,
  h: 120,
  nm: 'MintSuccess',
  ddd: 0,
  assets: [],
  layers: [
    makeCircleLayer(1, 'Burst', [0.063, 0.725, 0.506], 60, 155, 70, 0, 0),
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'Badge',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [40, 40, 100], e: [108, 108, 100] },
            { t: 18, s: [108, 108, 100], e: [100, 100, 100] },
            { t: 60, s: [100, 100, 100] },
          ],
        },
      },
      ao: 0,
      shapes: [
        { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [60, 60] }, nm: 'Circle' },
        { ty: 'fl', c: { a: 0, k: [0.063, 0.725, 0.506, 1] }, o: { a: 0, k: 100 }, nm: 'Fill' },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: 'Check',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        {
          ty: 'sh',
          ks: {
            a: 0,
            k: {
              i: [[0, 0], [0, 0], [0, 0]],
              o: [[0, 0], [0, 0], [0, 0]],
              v: [[-14, 1], [-4, 11], [15, -10]],
              c: false,
            },
          },
          nm: 'Path',
        },
        {
          ty: 'st',
          c: { a: 0, k: [1, 1, 1, 1] },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 6 },
          lc: 2,
          lj: 2,
          nm: 'Stroke',
        },
      ],
      ip: 8,
      op: 60,
      st: 0,
    },
  ],
};

const SPARK_ANIMATION = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 60,
  w: 120,
  h: 120,
  nm: 'CitrusSpark',
  ddd: 0,
  assets: [],
  layers: [
    makeCircleLayer(1, 'AmberGlow', [0.961, 0.62, 0.043], 50, 145, 70, 0, 5),
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'Orbit',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: {
          a: 1,
          k: [
            { t: 0, s: [0], e: [360] },
            { t: 60, s: [360] },
          ],
        },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        { ty: 'el', p: { a: 0, k: [24, 0] }, s: { a: 0, k: [14, 14] }, nm: 'Dot1' },
        { ty: 'fl', c: { a: 0, k: [1.0, 0.302, 0.427, 1] }, o: { a: 0, k: 100 }, nm: 'Fill1' },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: 'Orbit2',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: {
          a: 1,
          k: [
            { t: 0, s: [180], e: [540] },
            { t: 60, s: [540] },
          ],
        },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        { ty: 'el', p: { a: 0, k: [24, 0] }, s: { a: 0, k: [14, 14] }, nm: 'Dot2' },
        { ty: 'fl', c: { a: 0, k: [0.063, 0.725, 0.506, 1] }, o: { a: 0, k: 100 }, nm: 'Fill2' },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
  ],
};

const PRESETS: Record<LottiePreset, object> = {
  pulse: PULSE_ANIMATION,
  success: SUCCESS_ANIMATION,
  spark: SPARK_ANIMATION,
};

interface LottieVisualProps {
  preset?: LottiePreset;
  loop?: boolean;
  className?: string;
}

export function LottieVisual({
  preset = 'pulse',
  loop = true,
  className = 'h-16 w-16',
}: LottieVisualProps) {
  return (
    <div className={className} aria-hidden="true">
      <Lottie src={PRESETS[preset]} autoplay loop={loop} className="h-full w-full" />
    </div>
  );
}
