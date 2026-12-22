"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Eye,
  Loader2,
  RotateCcw,
  SwitchCamera,
  Trash2,
  Upload,
  X,
} from "lucide-react";

export function IdDocumentCapture({
  fileName,
  dataUrl,
  onChange,
  onError,
}: {
  fileName: string;
  dataUrl: string;
  onChange: (fileName: string, dataUrl: string) => void;
  onError: (msg: string) => void;
}) {
  const streamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  useEffect(() => {
    return () => stopStream();
  }, []);

  function attachVideoRef(el: HTMLVideoElement | null) {
    videoElRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onError("ID document must be under 4 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onChange(
        file.name,
        typeof reader.result === "string" ? reader.result : ""
      );
    };
    reader.readAsDataURL(file);
  }

  async function openCamera(targetFacing: "environment" | "user" = facingMode) {
    onError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      onError(
        "Camera is not supported in this browser. Please use Attach File instead."
      );
      return;
    }

    stopStream();
    setFacingMode(targetFacing);
    setCapturedUrl(null);
    setCameraOpen(true);
    setCameraLoading(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        videoElRef.current.play().catch(() => {});
      }
      setCameraLoading(false);
    } catch {
      stopStream();
      setCameraOpen(false);
      setCameraLoading(false);
      onError(
        "Camera access was denied or no camera was found. Please use Attach File instead."
      );
    }
  }

  function flipCamera() {
    const nextFacing = facingMode === "environment" ? "user" : "environment";
    openCamera(nextFacing);
  }

  function closeCamera() {
    stopStream();
    setCapturedUrl(null);
    setCameraLoading(false);
    setCameraOpen(false);
  }

  function capturePhoto() {
    const video = videoElRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxWidth = 1440;
    const scale =
      video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const photoDataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setCapturedUrl(photoDataUrl);
  }

  function retakePhoto() {
    setCapturedUrl(null);
  }

  function confirmPhoto() {
    if (!capturedUrl) return;
    onChange(`id-photo-${Date.now()}.jpg`, capturedUrl);
    closeCamera();
  }

  const isImage = dataUrl.startsWith("data:image");

  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
        ID Document Photo / Scan (JPG, PNG, PDF)
      </label>

      {fileName ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#cde0ad] bg-[#f2f6ea]/50 p-2.5">
          <div className="flex items-center gap-3 overflow-hidden">
            {isImage ? (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="group relative shrink-0 overflow-hidden rounded-lg border border-stone-200"
                title="Click to preview ID"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={dataUrl}
                  alt="ID Preview"
                  className="h-11 w-16 object-cover transition group-hover:scale-105"
                />
              </button>
            ) : (
              <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-[#e5efd4] text-[10px] font-bold text-[#3f5320]">
                PDF
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#121312]">
                {fileName}
              </p>
              <p className="text-[11px] text-[#536c2c]">
                Ready for verification
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isImage && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-[#fafaf8]"
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
            )}
            <button
              type="button"
              onClick={() => openCamera()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#cde0ad] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#536c2c] hover:bg-[#f2f6ea]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake
            </button>
            <button
              type="button"
              onClick={() => onChange("", "")}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-[#fafaf8] px-4 py-3.5 text-left transition hover:border-[#7c9a4d] hover:bg-[#f2f6ea]/50">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-stone-600 shadow-2xs ring-1 ring-stone-200 transition group-hover:text-[#536c2c] group-hover:ring-[#cde0ad]">
              <Upload className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold text-[#121312] group-hover:text-[#536c2c]">
                Upload ID File
              </span>
              <span className="block text-[11px] text-stone-500">
                JPG, PNG or PDF (max 4 MB)
              </span>
            </span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => openCamera()}
            className="group flex items-center gap-3 rounded-2xl border border-[#cde0ad] bg-[#f2f6ea]/65 px-4 py-3.5 text-left transition hover:border-[#7c9a4d] hover:bg-[#e5efd4]/70"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#648237] text-white shadow-xs">
              <Camera className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold text-[#3f5320]">
                Capture with Camera
              </span>
              <span className="block text-[11px] text-[#5a6f35]">
                Front or rear tablet camera
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Camera Capture & Preview Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-[#648237]" />
                <h3 className="text-sm font-bold text-[#121312]">
                  {capturedUrl ? "Preview ID Photo" : "Capture ID Document"}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                {!capturedUrl && (
                  <button
                    type="button"
                    disabled={cameraLoading}
                    onClick={flipCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#fafaf8] px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
                    title="Flip camera (Front / Rear)"
                  >
                    <SwitchCamera className="h-3.5 w-3.5 text-[#648237]" />
                    <span>
                      {facingMode === "environment" ? "Rear" : "Front"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeCamera}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="bg-[#121312] p-3">
              <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-[#121312]">
                {cameraLoading ? (
                  <div className="flex flex-col items-center gap-2 text-xs text-stone-300">
                    <Loader2 className="h-6 w-6 animate-spin text-[#a8c673]" />
                    <span>Starting camera...</span>
                  </div>
                ) : capturedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={capturedUrl}
                    alt="Captured ID Preview"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <>
                    <video
                      ref={attachVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-5 rounded-xl border-2 border-dashed border-white/50" />
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-4">
              {capturedUrl ? (
                <>
                  <button
                    type="button"
                    onClick={retakePhoto}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-700 hover:bg-[#fafaf8]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={confirmPhoto}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#648237] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#536c2c]"
                  >
                    <Check className="h-4 w-4" />
                    Use This Photo
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={closeCamera}
                    className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={cameraLoading}
                    onClick={flipCamera}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8] disabled:opacity-50"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    Flip Camera
                  </button>
                  <button
                    type="button"
                    disabled={cameraLoading}
                    onClick={capturePhoto}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#648237] disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    Capture Photo
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Size Attached ID Preview Modal */}
      {previewOpen && isImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
              <h3 className="truncate text-sm font-bold text-[#121312]">
                ID Preview — {fileName}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-[#121312] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dataUrl}
                alt="Attached ID Preview"
                className="mx-auto max-h-[60vh] rounded-lg object-contain"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setPreviewOpen(false);
                  openCamera();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#cde0ad] px-4 py-2 text-xs font-bold text-[#536c2c] hover:bg-[#f2f6ea]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retake with Camera
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-xl bg-[#121312] px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
