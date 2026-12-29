const prefix = "afterhours-studio-",
  cacheName = prefix + "adaptive-2";
const shell = [
  "index.html",
  "app.js",
  "devices.js",
  "radio-shelf.js",
  "auto-level.js",
  "quick-find.js",
  "quick-queue.js",
  "quick-moments.js",
  "quick-play.js",
  "mobile-tools.js",
  "dna-nav.js",
  "sheet-touch.js",
  "studio.css",
  "adaptive.css",
  "player-fit.css",
  "podcasts.js",
  "room.css",
  "room.js",
  "storage.js",
  "order.mjs",
  "waveform.mjs",
  "studio-plus.js",
  "taste-journal.mjs",
  "journal.js",
  "profile.mjs",
  "sound.mjs",
  "effects.js",
  "stage.js",
  "link.js",
  "plus.css",
  "assets/dm.woff2",
  "assets/icons.svg",
  "assets/dusk.webp",
  "assets/covers.webp",
  ...Array.from({ length: 5 }, (_, i) => "demo-" + i + ".wav"),
];
const paths = new Set(
  shell.map((s) => new URL(s, self.registration.scope).href),
);
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(shell))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
      await clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const r = event.request;
  const key=r.url===self.registration.scope ? new URL("index.html",self.registration.scope).href : r.url;
  if (r.method !== "GET" || !paths.has(key)) return;
  event.respondWith(
    (async () => {
      const cached = await caches.match(key, { cacheName });
      if (!cached) return fetch(r);
      const range = r.headers.get("Range");
      if (!range) return cached;
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) return fetch(r);
      const blob = await cached.blob(),
        start = +match[1],
        end = Math.min(blob.size - 1, match[2] ? +match[2] : blob.size - 1);
      if (start > end)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": "bytes */" + blob.size },
        });
      return new Response(blob.slice(start, end + 1), {
        status: 206,
        headers: {
          "Content-Type": blob.type,
          "Content-Length": end - start + 1,
          "Content-Range": "bytes " + start + "-" + end + "/" + blob.size,
          "Accept-Ranges": "bytes",
        },
      });
    })(),
  );
});
