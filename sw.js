/* sw.js — RuangSNBT Offline-Ready Service Worker
   Strategi Network-First + Cache Fallback untuk app shell & 4.337 soal lokal.
   Abaikan Google Drive iframe & permintaan lintas origin selain CDN statis. */

const CACHE_NAME = "ruangsnbt-v14";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./auth-store.js",
  "./firebase-sync.js",
  "./study-tools.js",
  "./study-addons.js",
  "./duo-vocab.js",
  "./manifest.json",
  "./icon.svg",
  "./scene-config.js",
  "./scene-state.js",
  "./scene-logic.js",
  "./scene-layout.js",
  "./scene-factory.js",
  "./scene-effects.js",
  "./scene-hud.js",
  "./scene-interaction.js",
  "./scene-lifecycle.js",
  "./scene-accessibility.js",
  "./scene-ambience.js",
  "./scene-controller.js",
  "./data/cheatsheets.js",
  "./data/beginner-curriculum.js",
  "./data/curriculum-en.js",
  "./data/curriculum-id.js",
  "./data/curriculum-pu.js",
  "./data/curriculum-math.js",
  "./data/vocab-en-3000.json",
  "./data/vocab-id-1000.json",
  "./data/vocab-pu-200.json",
  "./data/vocab-math-200.json",
  "./data/index.json",
  "./data/materials.json",
  "./catalog.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html"))),
  );
});
