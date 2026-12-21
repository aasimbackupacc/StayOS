"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Laptop,
  Share,
  Smartphone,
  X,
} from "lucide-react";

type TargetOs = "windows" | "android" | "mac" | "ios";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

const INSTALLED_KEY = "stayos_pwa_installed";
const SESSION_DISMISS_KEY = "stayos_pwa_dismissed";

function detectClientOs(): TargetOs {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";

  if (
    /iPad|iPhone|iPod/i.test(ua) ||
    (platform === "MacIntel" && navigator.maxTouchPoints > 1)
  ) {
    return "ios";
  }
  if (/android/i.test(ua)) {
    return "android";
  }
  if (/macintosh|mac os x/i.test(ua)) {
    return "mac";
  }
  return "windows";
}

function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    nav.standalone === true ||
    document.referrer.startsWith("android-app://")
  );
}

const OS_META: Record<
  TargetOs,
  {
    label: string;
    badge: string;
    title: string;
    steps: string[];
  }
> = {
  windows: {
    label: "Windows",
    badge: "Windows 10 / 11 App",
    title: "Install on Windows Desktop",
    steps: [
      'Click "Download & Install App" below (or the Install ⊕ icon in the Chrome / Edge address bar).',
      "Confirm Install — launches directly from Start Menu & Desktop taskbar with the StayOS icon.",
    ],
  },
  android: {
    label: "Android",
    badge: "Android App",
    title: "Install on Android Phone / Tablet",
    steps: [
      'Tap "Download & Install App" below (or open Chrome menu ⋮ → "Install app" / "Add to Home screen").',
      "Runs full-screen like a native reception & manager app.",
    ],
  },
  mac: {
    label: "Mac",
    badge: "macOS Desktop App",
    title: "Install on MacBook / iMac",
    steps: [
      'In Chrome / Edge: click "Download & Install App" or the ⊕ icon in the address bar.',
      'In Safari: click File → "Add to Dock" (or Share → Add to Dock) to pin StayOS.',
    ],
  },
  ios: {
    label: "iOS",
    badge: "iPhone / iPad App",
    title: "Install on iPhone or iPad",
    steps: [
      "Open in Safari and tap the Share icon (□↑) at the bottom or top toolbar.",
      'Scroll down, tap "Add to Home Screen", then tap "Add".',
    ],
  },
};

export function PwaInstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [os, setOs] = useState<TargetOs>("windows");
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    // Register service worker so Chrome/Edge/Android enable native PWA installability
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
    }

    const detected = detectClientOs();
    const standalone = isRunningStandalone();
    if (standalone) {
      try {
        localStorage.setItem(INSTALLED_KEY, "1");
      } catch {
        // Ignore storage errors
      }
      return;
    }

    let alreadyInstalled = false;
    let dismissedThisSession = false;
    try {
      alreadyInstalled = localStorage.getItem(INSTALLED_KEY) === "1";
      dismissedThisSession =
        sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
    } catch {
      // Ignore storage errors
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // Browser fired beforeinstallprompt -> app is NOT currently installed
      try {
        localStorage.removeItem(INSTALLED_KEY);
      } catch {
        // Ignore storage errors
      }
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setOs(detected);
      if (!dismissedThisSession) {
        setVisible(true);
      }
    };

    const handleAppInstalled = () => {
      try {
        localStorage.setItem(INSTALLED_KEY, "1");
      } catch {
        // Ignore storage errors
      }
      setDeferredPrompt(null);
      setVisible(false);
    };

    const displayMedia = window.matchMedia("(display-mode: standalone)");
    const handleDisplayChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        handleAppInstalled();
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    displayMedia.addEventListener?.("change", handleDisplayChange);

    let timer: number | undefined;
    if (!alreadyInstalled && !dismissedThisSession) {
      timer = window.setTimeout(() => {
        setOs(detected);
        setVisible(true);
      }, 900);
    }

    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      displayMedia.removeEventListener?.("change", handleDisplayChange);
    };
  }, []);

  function dismissForSession() {
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
    } catch {
      // Ignore
    }
    setVisible(false);
  }

  function markAsInstalled() {
    try {
      localStorage.setItem(INSTALLED_KEY, "1");
    } catch {
      // Ignore
    }
    setVisible(false);
  }

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        markAsInstalled();
      }
    } finally {
      setInstalling(false);
      setDeferredPrompt(null);
    }
  }

  if (!visible) return null;

  const meta = OS_META[os];

  return (
    <div
      role="dialog"
      aria-label="Download Duocore StayOS App"
      className="fixed inset-x-3 bottom-3 z-[9990] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[400px]"
    >
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl shadow-black/20">
        {/* Top Branded Header */}
        <div className="flex items-center justify-between gap-3 bg-[#121312] px-4 py-3.5 text-white">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192x192.png"
              alt="Duocore StayOS App Icon"
              className="h-12 w-12 shrink-0 rounded-xl border border-[#7c9a4d]/40 object-cover shadow-md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-white">
                  Duocore{" "}
                  <span className="font-script font-normal text-[#a8c673]">
                    StayOS
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-[#648237]/30 px-2 py-0.5 text-[10px] font-bold text-[#b8d882]">
                  APP
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-stone-400">
                {meta.badge} • Fast Fullscreen Mode
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissForSession}
            aria-label="Close download popup"
            className="rounded-lg p-1.5 text-stone-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* OS Switcher Pills */}
        <div className="border-b border-stone-100 bg-[#fafaf8] px-4 py-2">
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-stone-200 bg-white p-1">
            {(["windows", "android", "mac", "ios"] as TargetOs[]).map((tab) => {
              const active = os === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOs(tab)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? "bg-[#648237] text-white shadow-2xs"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {tab === "android" || tab === "ios" ? (
                    <Smartphone className="h-3 w-3 shrink-0" />
                  ) : (
                    <Laptop className="h-3 w-3 shrink-0" />
                  )}
                  <span>{OS_META[tab].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Install Action & Guide */}
        <div className="space-y-3 p-4">
          <div>
            <p className="text-xs font-bold text-[#121312]">{meta.title}</p>
            <ol className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-[#5a5f58]">
              {meta.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#f2f6ea] font-mono text-[10px] font-bold text-[#496027]">
                    {i + 1}
                  </span>
                  <span>
                    {os === "ios" && i === 0 ? (
                      <>
                        Open in Safari and tap{" "}
                        <Share className="mx-0.5 inline h-3 w-3 text-[#648237]" />{" "}
                        <strong>Share</strong> at the toolbar.
                      </>
                    ) : (
                      step
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {deferredPrompt ? (
              <button
                type="button"
                disabled={installing}
                onClick={handleInstallClick}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#648237] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#536c2c] disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {installing ? "Installing..." : "Download & Install App"}
              </button>
            ) : (
              <button
                type="button"
                onClick={markAsInstalled}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] px-3 py-2 text-xs font-bold text-[#496027] transition hover:bg-[#e7efd9]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Done, Installed
              </button>
            )}

            <button
              type="button"
              onClick={dismissForSession}
              className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-600 transition hover:bg-stone-50"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
