// Hält die App auf dem Gerät vor. Ist der Server erreichbar, kommt immer die aktuelle Fassung.
const SPEICHER = "waage-app";
const DATEIEN = ["./", "style.css", "app.js", "logik.js", "etikett.js", "waage.js", "drucker.js", "demo.js", "preisliste.js", "verbindung.js",
  "vendor/niimbluelib-0.50.1.min.js", "app.webmanifest", "icon-192.png", "icon-512.png"]; // relativ zu sw.js

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const speicher = await caches.open(SPEICHER);
    try {
      const antwort = await fetch(e.request);
      if (antwort.ok) await speicher.put(e.request, antwort.clone());
      return antwort;
    } catch (fehler) {
      const alt = await speicher.match(e.request, { ignoreSearch: true });
      if (alt) return alt;
      throw fehler;
    }
  })());
});
