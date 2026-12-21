"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "stayos_checkin_pinned";
const EVENT_NAME = "stayos-checkin-pin-change";

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(EVENT_NAME, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(EVENT_NAME, handler);
  };
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "true";
}

function getServerSnapshot(): boolean {
  return false;
}

export function setCheckInPinned(pinned: boolean) {
  if (typeof window === "undefined") return;
  if (pinned) {
    window.localStorage.setItem(STORAGE_KEY, "true");
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function useIsCheckInPinned(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
