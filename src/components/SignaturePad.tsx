"use client";

import { useRef, useState } from "react";
import { Eraser, PenTool } from "lucide-react";

export function SignaturePad({
  value,
  onChange,
}: {
  value: string;
  onChange: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasNewStrokes, setHasNewStrokes] = useState(false);

  const isSigned = hasNewStrokes || Boolean(value);
  const showingSavedPreview = Boolean(value) && !hasNewStrokes;

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPoint(e);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();

    if (!hasNewStrokes) setHasNewStrokes(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function finishStroke() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL("image/png"));
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasNewStrokes(false);
    onChange("");
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
          <PenTool className="h-3.5 w-3.5 text-[#648237]" />
          Guest Signature *
        </span>
        <div className="flex items-center gap-2">
          {isSigned && (
            <span className="rounded-full bg-[#f2f6ea] px-2 py-0.5 text-[10px] font-bold text-[#536c2c]">
              Signed
            </span>
          )}
          <button
            type="button"
            onClick={clearSignature}
            disabled={!isSigned}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5a5f58] transition hover:bg-[#fafaf8] disabled:opacity-40"
          >
            <Eraser className="h-3 w-3" />
            {showingSavedPreview ? "Re-sign" : "Clear"}
          </button>
        </div>
      </div>

      {showingSavedPreview ? (
        <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#cde0ad] bg-[#f2f6ea]/30 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Guest Signature"
            className="max-h-full max-w-full object-contain"
          />
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-stone-300 bg-[#fafaf8] transition focus-within:border-[#7c9a4d] hover:border-stone-400">
          <canvas
            ref={canvasRef}
            width={900}
            height={260}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="h-40 w-full cursor-crosshair touch-none bg-transparent"
          />
          <div className="pointer-events-none absolute right-6 bottom-5 left-6 border-b border-stone-300/80" />
          {!hasNewStrokes && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
              <p className="text-xs font-semibold text-stone-500">
                Sign here using finger, stylus, or mouse
              </p>
              <p className="text-[10.5px] text-stone-400">
                By signing, guest confirms registration details
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
