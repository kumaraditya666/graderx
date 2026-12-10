import { useSyncExternalStore } from "react";

// The user's Gemini API key lives ONLY in this module-level variable (memory).
// It is never written to localStorage, sessionStorage, cookies, IndexedDB or the URL.
// Refreshing or closing the tab clears it, so it has to be pasted again.
let apiKey = "";
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setApiKey(key: string) {
  apiKey = key.trim();
  emit();
}

export function clearApiKey() {
  apiKey = "";
  emit();
}

export function getApiKey(): string {
  return apiKey;
}

export function useHasApiKey(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => apiKey.length > 0
  );
}

// Use this instead of fetch() for every call that needs Gemini.
// The key goes in a header and is used once by the server, then discarded.
export function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-Gemini-Key", apiKey);
  return fetch(url, { ...init, headers });
}
