"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Bell,
  BellRing,
  Building2,
  CheckCheck,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  type ActivityLogItem,
  getActionBadgeStyle,
} from "@/lib/activity-log-ui";
import { useRealtimeSync, type SyncStatus } from "@/lib/use-realtime-sync";
import { formatDateTime } from "@/lib/utils";

const LAST_READ_KEY_PREFIX = "stayos_admin_log_last_read";
const SOUND_ENABLED_KEY = "stayos_admin_log_sound";
const POLL_INTERVAL_MS = 8000;
const TOAST_TTL_MS = 7000;
const MAX_TOASTS = 3;

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

async function syncWebPushSubscription(): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidKey) return;

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;

    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      }),
    });
  } catch {
    // Ignore push registration errors on unsupported devices
  }
}

type ToastEntry = {
  log: ActivityLogItem;
  toastKey: string;
};

type AdminNotificationsContextValue = {
  logs: ActivityLogItem[];
  lastReadMs: number;
  unreadCount: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  markAllRead: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  syncStatus: SyncStatus;
  devicePermission: NotificationPermission | "unsupported";
  requestDevicePermission: () => Promise<void>;
  toasts: ToastEntry[];
  dismissToast: (toastKey: string) => void;
};

const AdminNotificationsContext =
  createContext<AdminNotificationsContextValue | null>(null);

function playNotificationChime() {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = [784, 1046.5];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.24);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay restriction errors
  }
}

async function sendDeviceNotification(log: ActivityLogItem) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title = `${log.actionLabel} — ${log.hotelName}`;
  const summaryParts = [
    log.roomNumber ? `Room ${log.roomNumber}` : null,
    log.guestName || null,
    `By ${log.performedByName}`,
  ].filter(Boolean);
  const body = summaryParts.join(" • ");

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: "/icons/icon-192x192.png",
          badge: "/icons/icon-192x192.png",
          tag: `stayos-log-${log.id}`,
          data: { url: "/dashboard/logs" },
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: "/icons/icon-192x192.png",
      tag: `stayos-log-${log.id}`,
    });
  } catch {
    // Ignore notification errors in restricted contexts
  }
}

export function AdminNotificationsProvider({
  adminKey,
  children,
}: {
  adminKey: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const storageKey = `${LAST_READ_KEY_PREFIX}:${adminKey || "org_admin"}`;

  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [lastReadMs, setLastReadMs] = useState<number>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [devicePermission, setDevicePermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");

  const initializedRef = useRef(false);
  const knownLogIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(true);
  const pathnameRef = useRef(pathname);
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedSound = localStorage.getItem(SOUND_ENABLED_KEY);
        if (savedSound === "0") {
          setSoundEnabled(false);
        }
      } catch {
        // Ignore storage errors
      }

      if (typeof window !== "undefined" && "Notification" in window) {
        setDevicePermission(Notification.permission);
        if (Notification.permission === "granted") {
          void syncWebPushSubscription();
        }
      } else {
        setDevicePermission("unsupported");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const dismissToast = useCallback((toastKey: string) => {
    const existingTimer = toastTimersRef.current.get(toastKey);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      toastTimersRef.current.delete(toastKey);
    }
    setToasts((prev) => prev.filter((item) => item.toastKey !== toastKey));
  }, []);

  const enqueueToasts = useCallback(
    (incoming: ActivityLogItem[]) => {
      if (incoming.length === 0) return;

      const freshEntries: ToastEntry[] = incoming.slice(0, MAX_TOASTS).map((log) => ({
        log,
        toastKey: log.id,
      }));

      setToasts((prev) => [...freshEntries, ...prev].slice(0, MAX_TOASTS));

      freshEntries.forEach((entry) => {
        const timer = window.setTimeout(() => {
          dismissToast(entry.toastKey);
        }, TOAST_TTL_MS);
        toastTimersRef.current.set(entry.toastKey, timer);
      });

      if (soundEnabledRef.current) {
        playNotificationChime();
      }
      void sendDeviceNotification(incoming[0]);
    },
    [dismissToast]
  );

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/activity-logs/notifications", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      const items: ActivityLogItem[] = Array.isArray(json.notifications)
        ? json.notifications
        : [];

      const newestMs =
        items.length > 0 ? new Date(items[0].createdAt).getTime() : Date.now();

      if (!initializedRef.current) {
        initializedRef.current = true;
        items.forEach((item) => knownLogIdsRef.current.add(item.id));
        setLogs(items);

        let storedReadMs = 0;
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = Number(raw);
            if (Number.isFinite(parsed) && parsed > 0) {
              storedReadMs = parsed;
            }
          }
          if (!storedReadMs) {
            storedReadMs = newestMs;
            localStorage.setItem(storageKey, String(storedReadMs));
          }
        } catch {
          storedReadMs = newestMs;
        }
        setLastReadMs(storedReadMs);
        return;
      }

      const newlyArrived = items.filter(
        (item) => !knownLogIdsRef.current.has(item.id)
      );
      items.forEach((item) => knownLogIdsRef.current.add(item.id));
      setLogs(items);

      if (newlyArrived.length > 0) {
        if (pathnameRef.current === "/dashboard/logs") {
          const markMs = Math.max(newestMs, Date.now());
          setLastReadMs(markMs);
          try {
            localStorage.setItem(storageKey, String(markMs));
          } catch {
            // Ignore
          }
        } else {
          enqueueToasts(newlyArrived);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, [enqueueToasts, storageKey]);

  const markAllRead = useCallback(() => {
    const newestMs =
      logs.length > 0
        ? Math.max(new Date(logs[0].createdAt).getTime(), Date.now())
        : Date.now();
    setLastReadMs(newestMs);
    try {
      localStorage.setItem(storageKey, String(newestMs));
    } catch {
      // Ignore
    }
  }, [logs, storageKey]);

  // Clear unread counter cleanly when visiting Active Logs page
  useEffect(() => {
    if (pathname !== "/dashboard/logs") return;
    const timer = window.setTimeout(() => {
      markAllRead();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, markAllRead]);

  // Initial fetch + periodic polling fallback (essential across serverless instances)
  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void fetchNotifications();
    }, 150);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchNotifications();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const syncStatus = useRealtimeSync(() => {
    void fetchNotifications();
  }, true);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_ENABLED_KEY, next ? "1" : "0");
      } catch {
        // Ignore
      }
      if (next) {
        playNotificationChime();
      }
      return next;
    });
  }, []);

  const requestDevicePermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setDevicePermission("unsupported");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setDevicePermission(result);
      if (result === "granted") {
        await syncWebPushSubscription();
      }
    } catch {
      setDevicePermission(Notification.permission);
    }
  }, []);

  const unreadCount = useMemo(() => {
    if (!lastReadMs) return 0;
    return logs.filter(
      (item) => new Date(item.createdAt).getTime() > lastReadMs
    ).length;
  }, [logs, lastReadMs]);

  const value = useMemo<AdminNotificationsContextValue>(
    () => ({
      logs,
      lastReadMs,
      unreadCount,
      drawerOpen,
      setDrawerOpen,
      markAllRead,
      soundEnabled,
      toggleSound,
      syncStatus,
      devicePermission,
      requestDevicePermission,
      toasts,
      dismissToast,
    }),
    [
      logs,
      lastReadMs,
      unreadCount,
      drawerOpen,
      markAllRead,
      soundEnabled,
      toggleSound,
      syncStatus,
      devicePermission,
      requestDevicePermission,
      toasts,
      dismissToast,
    ]
  );

  return (
    <AdminNotificationsContext.Provider value={value}>
      {children}
    </AdminNotificationsContext.Provider>
  );
}

export function AdminNotificationSidebarButton({
  onBeforeOpen,
}: {
  onBeforeOpen?: () => void;
}) {
  const ctx = useContext(AdminNotificationsContext);
  if (!ctx) return null;

  return (
    <button
      type="button"
      onClick={() => {
        onBeforeOpen?.();
        ctx.setDrawerOpen(true);
      }}
      className="mt-2 flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left text-xs font-semibold text-stone-200 transition hover:border-[#7c9a4d]/50 hover:bg-white/10"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#648237]/25 text-[#a8c673]">
          <Bell className="h-3.5 w-3.5" />
          {ctx.unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-rose-500 ring-2 ring-[#121312]" />
          )}
        </span>
        <span className="truncate">Log Alerts</span>
      </span>

      {ctx.unreadCount > 0 ? (
        <span className="shrink-0 rounded-full bg-[#7c9a4d] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
          {ctx.unreadCount > 99 ? "99+" : ctx.unreadCount}
        </span>
      ) : (
        <span className="shrink-0 text-[10px] font-medium text-stone-400">
          {ctx.syncStatus === "live" ? "Live" : "Sync"}
        </span>
      )}
    </button>
  );
}

export function AdminNotificationHeaderBell() {
  const ctx = useContext(AdminNotificationsContext);
  if (!ctx) return <div className="w-9" />;

  return (
    <button
      type="button"
      onClick={() => ctx.setDrawerOpen(true)}
      aria-label="Open admin log notifications"
      className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-50"
    >
      <Bell className="h-4.5 w-4.5" />
      {ctx.unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#648237] px-1 font-mono text-[10px] font-bold text-white ring-2 ring-white">
          {ctx.unreadCount > 9 ? "9+" : ctx.unreadCount}
        </span>
      )}
    </button>
  );
}

export function AdminNotificationOverlays() {
  const ctx = useContext(AdminNotificationsContext);
  if (!ctx) return null;

  return (
    <>
      {/* Live Floating Log Toast Stack */}
      {ctx.toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-3 top-16 z-[70] flex flex-col gap-2 sm:inset-x-auto sm:top-5 sm:right-5 sm:w-[370px]"
        >
          {ctx.toasts.map(({ log, toastKey }) => (
            <div
              key={toastKey}
              className="pointer-events-auto overflow-hidden rounded-2xl border border-stone-200 bg-white/95 p-3.5 shadow-xl shadow-black/15 backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f2f6ea] text-[#536c2c]">
                    <BellRing className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${getActionBadgeStyle(
                          log.actionType
                        )}`}
                      >
                        {log.actionLabel}
                      </span>
                      {log.roomNumber && (
                        <span className="font-mono text-[11px] font-bold text-[#121312]">
                          #{log.roomNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-[#121312]">
                      {log.hotelName}
                      {log.guestName ? ` • ${log.guestName}` : ""}
                    </p>
                    {log.details && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#5a5f58]">
                        {log.details}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-stone-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-stone-700">
                        <UserCheck className="h-3 w-3 text-[#648237]" />
                        {log.performedByName}
                      </span>
                      <Link
                        href="/dashboard/logs"
                        onClick={() => {
                          ctx.dismissToast(toastKey);
                          ctx.markAllRead();
                        }}
                        className="font-bold text-[#536c2c] hover:underline"
                      >
                        View Log →
                      </Link>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => ctx.dismissToast(toastKey)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slide-over Admin Log Notification Center */}
      {ctx.drawerOpen && (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/45 backdrop-blur-[1px]">
          <div
            className="flex-1"
            onClick={() => ctx.setDrawerOpen(false)}
          />
          <aside className="flex h-full w-full max-w-md flex-col border-l border-stone-200 bg-[#fafaf8] shadow-2xl">
            <div className="border-b border-stone-200 bg-white px-4 py-3.5 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f2f6ea] text-[#536c2c]">
                    <Activity className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-[#121312]">
                        Admin Log Notifications
                      </h2>
                      {ctx.unreadCount > 0 && (
                        <span className="rounded-full bg-[#648237] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          {ctx.unreadCount} new
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Front desk alerts visible only to Organization Admin
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => ctx.setDrawerOpen(false)}
                  aria-label="Close notifications drawer"
                  className="rounded-xl p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={ctx.markAllRead}
                  disabled={ctx.unreadCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-45"
                >
                  <CheckCheck className="h-3.5 w-3.5 text-[#648237]" />
                  Mark all read
                </button>

                <button
                  type="button"
                  onClick={ctx.toggleSound}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  {ctx.soundEnabled ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#648237]" />
                      Sound On
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-stone-400" />
                      Muted
                    </>
                  )}
                </button>

                {ctx.devicePermission === "default" && (
                  <button
                    type="button"
                    onClick={() => void ctx.requestDevicePermission()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] px-2.5 py-1.5 text-[11px] font-bold text-[#496027] transition hover:bg-[#e7efd9]"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    Enable Device Alerts
                  </button>
                )}

                {ctx.devicePermission === "granted" && (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700">
                    Device Alerts On
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3.5 sm:p-4">
              {ctx.logs.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center">
                  <Bell className="h-7 w-7 text-stone-300" />
                  <p className="mt-2 text-xs font-semibold text-stone-700">
                    No activity logs yet
                  </p>
                  <p className="mt-1 text-[11px] text-stone-500">
                    Check-ins, check-outs, room shifts, and charges across your
                    hotels will alert you here in real time.
                  </p>
                </div>
              ) : (
                ctx.logs.map((log) => {
                  const isUnread =
                    ctx.lastReadMs > 0 &&
                    new Date(log.createdAt).getTime() > ctx.lastReadMs;
                  return (
                    <Link
                      key={log.id}
                      href="/dashboard/logs"
                      onClick={() => {
                        ctx.markAllRead();
                        ctx.setDrawerOpen(false);
                      }}
                      className={`block rounded-2xl border p-3.5 transition ${
                        isUnread
                          ? "border-[#cde0ad] bg-[#f7faf2] hover:bg-[#f2f6ea]"
                          : "border-stone-200 bg-white hover:bg-stone-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isUnread && (
                            <span className="h-2 w-2 rounded-full bg-[#648237]" />
                          )}
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${getActionBadgeStyle(
                              log.actionType
                            )}`}
                          >
                            {log.actionLabel}
                          </span>
                          {log.roomNumber && (
                            <span className="font-mono text-[11px] font-bold text-[#121312]">
                              #{log.roomNumber}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-stone-500">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#121312]">
                        <Building2 className="h-3.5 w-3.5 text-[#648237]" />
                        <span>{log.hotelName}</span>
                        {log.guestName && (
                          <span className="font-medium text-stone-600">
                            • {log.guestName}
                          </span>
                        )}
                      </div>

                      {log.details && (
                        <p className="mt-1 text-[11.5px] leading-relaxed text-[#5a5f58]">
                          {log.details}
                        </p>
                      )}

                      <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#536c2c]">
                        <UserCheck className="h-3 w-3" />
                        Front Desk: {log.performedByName}
                      </p>
                    </Link>
                  );
                })
              )}
            </div>

            <div className="border-t border-stone-200 bg-white p-3.5 sm:px-4">
              <Link
                href="/dashboard/logs"
                onClick={() => {
                  ctx.markAllRead();
                  ctx.setDrawerOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-stone-800"
              >
                Open Full Active Logs Page
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
