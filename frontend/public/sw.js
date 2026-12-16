// Minimal Service Worker for PWA installability (network-first, never serves stale API data)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always let API and media requests pass straight through to the network
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/")) {
    return;
  }
  event.respondWith(fetch(event.request));
});
