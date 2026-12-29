// Cache version: bump this string (or let scripts/prepare-site.py stamp the
// git SHA on deploy) so phones drop the old precache and pick up new lessons.
const CACHE_VERSION = "polymath-v4-visuals";

const SHELL = [
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./js/app.js",
  "./js/fsrs.js",
  "./js/store.js",
  "./js/resources.js",
  "./js/visuals.js",
  "./content/visuals.json",
  "./content/looks.json",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./content/fields.json",
  "./content/curriculum.json",
  "./content/lessons-index.json",
  "./resources.md",
];

async function precache() {
  const cache = await caches.open(CACHE_VERSION);
  await cache.addAll(SHELL);
  const indexUrl = new URL("./content/lessons-index.json", self.location);
  const indexResponse = await cache.match(indexUrl);
  const index = await indexResponse.json();
  const lessonUrls = (index.files || []).map((file) => new URL(file, self.location).href);
  if (lessonUrls.length) await cache.addAll(lessonUrls);
  const imageUrls = (index.images || []).map((file) => new URL(file, self.location).href);
  if (imageUrls.length) await cache.addAll(imageUrls);
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

async function fromCacheOrNetwork(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const shell = await cache.match("./index.html");
      if (shell) return shell;
    }
    throw new Error("offline and not cached");
  }
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(fromCacheOrNetwork(event.request));
});
