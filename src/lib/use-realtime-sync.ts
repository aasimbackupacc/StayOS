"use client";

import { useEffect, useRef, useState } from "react";

export type SyncStatus = "connecting" | "live" | "reconnecting";

export function useRealtimeSync(
  onSync: () => void,
  enabled = true
): SyncStatus {
  const [status, setStatus] = useState<SyncStatus>("connecting");
  const onSyncRef = useRef(onSync);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const triggerSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        onSyncRef.current();
      }, 150);
    };

    const es = new EventSource("/api/sync/stream");

    const handleConnected = () => {
      setStatus("live");
    };

    const handleSync = () => {
      setStatus("live");
      triggerSync();
    };

    const handleError = () => {
      setStatus("reconnecting");
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        triggerSync();
      }
    };

    es.addEventListener("connected", handleConnected);
    es.addEventListener("sync", handleSync);
    es.onerror = handleError;
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      es.removeEventListener("connected", handleConnected);
      es.removeEventListener("sync", handleSync);
      document.removeEventListener("visibilitychange", handleVisibility);
      es.close();
    };
  }, [enabled]);

  return status;
}
