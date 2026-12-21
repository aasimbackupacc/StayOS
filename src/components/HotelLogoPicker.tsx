"use client";

import { useRef, useState } from "react";
import {
  Check,
  Crop,
  ImagePlus,
  RotateCcw,
  Trash2,
  ZoomIn,
} from "lucide-react";

type CropStyle = "square" | "wide" | "circle";

const CROP_PRESETS: {
  id: CropStyle;
  label: string;
  aspectClass: string;
  outW: number;
  outH: number;
}[] = [
  {
    id: "wide",
    label: "Wide (16:9)",
    aspectClass: "aspect-video w-full max-w-[300px]",
    outW: 640,
    outH: 360,
  },
  {
    id: "square",
    label: "Square (1:1)",
    aspectClass: "aspect-square w-48",
    outW: 400,
    outH: 400,
  },
  {
    id: "circle",
    label: "Circle",
    aspectClass: "aspect-square w-48 rounded-full",
    outW: 400,
    outH: 400,
  },
];

export function HotelLogoPicker({
  value,
  onChange,
  emptyLabel = "Upload Hotel Logo (with preview & crop)",
  previewSubtitle = "Cropped preview will appear on your hotel card",
  alt = "Hotel logo preview",
}: {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  emptyLabel?: string;
  previewSubtitle?: string;
  alt?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [rawSrc, setRawSrc] = useState<string | null>(null);
  const [cropStyle, setCropStyle] = useState<CropStyle>("wide");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ px: 0, py: 0, ox: 0, oy: 0 });

  const activePreset =
    CROP_PRESETS.find((p) => p.id === cropStyle) ?? CROP_PRESETS[0];

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawSrc(reader.result);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStart.current = {
      px: e.clientX,
      py: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.px;
    const dy = e.clientY - dragStart.current.py;
    setOffset({
      x: dragStart.current.ox + dx,
      y: dragStart.current.oy + dy,
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  }

  function applyCrop() {
    const img = imgRef.current;
    const frame = frameRef.current;
    if (!img || !frame || !img.naturalWidth || !img.naturalHeight) return;

    const frameRect = frame.getBoundingClientRect();
    const outW = activePreset.outW;
    const outH = activePreset.outH;

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, outW, outH);

    if (cropStyle === "circle") {
      ctx.beginPath();
      ctx.arc(outW / 2, outH / 2, outW / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
    }

    // Fill clean white canvas behind logo so transparent edges stay crisp
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);

    // Base fit ("contain" inside frame) scaled by user zoom & panned by offset
    const frameAspect = frameRect.width / frameRect.height;
    const imgAspect = img.naturalWidth / img.naturalHeight;

    let baseDrawW: number;
    let baseDrawH: number;
    if (imgAspect > frameAspect) {
      baseDrawW = frameRect.width;
      baseDrawH = frameRect.width / imgAspect;
    } else {
      baseDrawH = frameRect.height;
      baseDrawW = frameRect.height * imgAspect;
    }

    const scaleToOut = outW / frameRect.width;
    const drawW = baseDrawW * zoom * scaleToOut;
    const drawH = baseDrawH * zoom * scaleToOut;
    const drawX = (outW - drawW) / 2 + offset.x * scaleToOut;
    const drawY = (outH - drawH) / 2 + offset.y * scaleToOut;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const resultUrl = canvas.toDataURL("image/png");
    onChange(resultUrl);
    setRawSrc(null);
  }

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Interactive Cropper View */}
      {rawSrc ? (
        <div className="rounded-xl border border-stone-200 bg-[#fafaf8] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#121312]">
              <Crop className="h-3.5 w-3.5 text-[#648237]" />
              Crop &amp; Position Logo
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white p-0.5 text-[11px]">
              {CROP_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setCropStyle(preset.id);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className={`rounded-md px-2 py-1 font-semibold transition ${
                    cropStyle === preset.id
                      ? "bg-[#121312] text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-col items-center">
            <div
              ref={frameRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative flex cursor-grab items-center justify-center overflow-hidden border-2 border-dashed border-[#7c9a4d] bg-white select-none active:cursor-grabbing ${
                cropStyle === "circle" ? "rounded-full" : "rounded-xl"
              } ${activePreset.aspectClass}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={rawSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                }}
                className="max-h-full max-w-full object-contain pointer-events-none"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-stone-500">
              Drag image to reposition inside frame
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 items-center gap-2 min-w-[160px]">
              <ZoomIn className="h-3.5 w-3.5 shrink-0 text-stone-500" />
              <input
                type="range"
                min={0.6}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#7c9a4d]"
                aria-label="Zoom logo"
              />
              <span className="w-10 text-right font-mono text-[11px] font-semibold text-stone-600">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
              <button
                type="button"
                onClick={() => setRawSrc(null)}
                className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyCrop}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7c9a4d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#648237]"
              >
                <Check className="h-3.5 w-3.5" /> Use Logo
              </button>
            </div>
          </div>
        </div>
      ) : value ? (
        /* Cropped Preview Card */
        <div className="flex items-center justify-between gap-4 rounded-xl border border-[#cde0ad] bg-[#f2f6ea]/60 p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-white p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={value}
                alt={alt}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div>
              <p className="text-xs font-bold text-[#121312]">Logo ready</p>
              <p className="text-[11px] text-[#5a5f58]">{previewSubtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Change
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label="Remove logo"
              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        /* Empty Upload Trigger */
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-stone-300 bg-[#fafaf8] px-4 py-4 text-xs font-semibold text-stone-600 transition hover:border-[#7c9a4d] hover:bg-[#f2f6ea]/50 hover:text-[#121312]"
        >
          <ImagePlus className="h-4 w-4 text-[#648237]" />
          <span>{emptyLabel}</span>
        </button>
      )}
    </div>
  );
}
