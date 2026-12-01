import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool } from 'lucide-react';

interface SignaturePadProps {
  signerLabel: string;
  submitting?: boolean;
  onConfirm: (dataUrl: string) => void;
  onCancel: () => void;
}

export function SignaturePad({
  signerLabel,
  submitting = false,
  onConfirm,
  onCancel,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 160;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1E1B18';
  }, []);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    onConfirm(canvas.toDataURL('image/png'));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#1E1B18]">
          <PenTool className="h-3.5 w-3.5 text-[#FF4D6D]" />
          Draw {signerLabel} signature below
        </span>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1 rounded-full bg-[#FFF5F7] px-2.5 py-1 text-[11px] font-bold text-[#FF4D6D] hover:bg-[#FFE4E9] cursor-pointer"
        >
          <Eraser className="h-3 w-3" />
          Clear
        </button>
      </div>

      <div className="relative overflow-hidden rounded-3xl border-2 border-dashed border-[#FECDD3] bg-[#FFFDF9]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-40 w-full touch-none cursor-crosshair"
        />
        {!hasStroke && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-semibold text-[#A8A29E]">
            Sign here with finger or mouse
          </span>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-full border border-[#E7E5E4] py-2.5 text-xs font-bold text-[#57534E] hover:bg-[#F5F5F4] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!hasStroke || submitting}
          onClick={handleConfirm}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#10B981] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#059669] disabled:opacity-45 cursor-pointer"
        >
          <Check className="h-3.5 w-3.5" />
          {submitting ? 'Signing…' : 'Confirm Signature'}
        </button>
      </div>
    </div>
  );
}
